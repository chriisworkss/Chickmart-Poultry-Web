import { betterAuth } from 'better-auth';
import { anonymous } from 'better-auth/plugins/anonymous';
import { z } from 'zod';
import { audit, input, json, limit, Problem, sql, type Env } from './base';

export function authFor(env: Env, origin: string) {
  if (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32)
    throw new Problem(503, 'Authentication is unavailable.');
  return betterAuth({
    baseURL: origin,
    secret: env.BETTER_AUTH_SECRET,
    database: env.DB,
    user: { modelName: 'users' },
    session: { modelName: 'sessions', expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
    account: { modelName: 'accounts' },
    verification: { modelName: 'verifications' },
    advanced: {
      useSecureCookies: origin.startsWith('https:'),
      ipAddress: { disableIpTracking: true },
    },
    emailAndPassword: { enabled: true, minPasswordLength: 12, maxPasswordLength: 128 },
    plugins: [anonymous({ disableDeleteAnonymousUser: true })],
    rateLimit: { enabled: false },
  });
}
type Auth = ReturnType<typeof authFor>;
export interface Identity {
  id: string;
  name: string;
  email: string;
  role: 'customer' | 'admin';
  workspace: string;
  demo: 'customer' | 'admin' | null;
  expiresAt: number | null;
}
export async function identity(env: Env, auth: Auth, request: Request): Promise<Identity | null> {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return null;
  const user = session.user;
  if (user.isAnonymous) {
    const workspace = await sql(
      env.DB,
      'SELECT id,mode,expires_at FROM workspaces WHERE owner_id=? AND expires_at>?',
      user.id,
      Date.now(),
    ).first<{ id: string; mode: 'customer' | 'admin'; expires_at: number }>();
    if (!workspace) return null;
    return {
      id: user.id,
      name: user.name,
      email: '',
      role: workspace.mode,
      workspace: workspace.id,
      demo: workspace.mode,
      expiresAt: workspace.expires_at,
    };
  }
  const admin = await sql(env.DB, 'SELECT 1 FROM administrators WHERE user_id=?', user.id).first();
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: admin ? 'admin' : 'customer',
    workspace: 'market',
    demo: null,
    expiresAt: null,
  };
}
export async function verifyTurnstile(
  env: Pick<Env, 'TURNSTILE_SECRET' | 'TURNSTILE_SITE_KEY'>,
  token: string,
  action: string,
  origin: string,
) {
  if (!env.TURNSTILE_SECRET && !env.TURNSTILE_SITE_KEY) return;
  if (!env.TURNSTILE_SECRET || !env.TURNSTILE_SITE_KEY)
    throw new Problem(503, 'Verification is unavailable.');
  if (!token || token.length > 2048) throw new Problem(422, 'Complete the verification challenge.');
  const result = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token }),
    signal: AbortSignal.timeout(5000),
  });
  const data = await result.json<{ success: boolean; hostname?: string; action?: string }>();
  if (!data.success || data.hostname !== new URL(origin).hostname || data.action !== action) {
    throw new Problem(422, 'Verification expired. Try the challenge again.');
  }
}
const challenge = z.object({ token: z.string().max(2048).default('') });
export async function demo(
  env: Env,
  auth: Auth,
  request: Request,
  origin: string,
  current: Identity | null,
  reset: boolean,
) {
  if (reset && !current?.demo) throw new Problem(403, 'Start a demo first.');
  if (current && !current.demo)
    throw new Problem(409, 'Sign out before starting an isolated demo.');
  await limit(env, request, 'demo', 12);
  const body = await input(
    request,
    challenge.extend({ mode: z.enum(['customer', 'admin']).optional() }),
  );
  const mode = reset ? current?.demo : body.mode;
  if (!mode) throw new Problem(422, 'Choose a demo experience.');
  await verifyTurnstile(env, body.token, 'demo', origin);
  const headers = new Headers(request.headers);
  headers.delete('cookie');
  const response = await auth.api.signInAnonymous({ headers, asResponse: true });
  if (!response.ok) throw new Problem(503, 'Could not start a demo.');
  const { user } = await response.json<{ user: { id: string } }>();
  const db = env.DB;
  const workspace = crypto.randomUUID();
  const until = Date.now() + 3_600_000;
  try {
    const seedOrder = (id: string, total: number, days: string) =>
      sql(
        db,
        `INSERT INTO orders(workspace,id,user_id,idempotency_key,recipient,shipping_address,total,created_at)
      VALUES(?,?,?,?,?,?,?,datetime('now',?))`,
        workspace,
        id,
        user.id,
        id,
        'Sample Customer',
        'Silang, Cavite',
        total,
        days,
      );
    const seedStatus = (id: string, status: string) =>
      sql(db, 'UPDATE orders SET status=? WHERE workspace=? AND id=?', status, workspace, id);
    await db.batch([
      sql(db, 'INSERT INTO workspaces VALUES(?,?,?,?)', workspace, user.id, mode, until),
      sql(
        db,
        "INSERT INTO categories SELECT ?,id,name,icon FROM categories WHERE workspace='template'",
        workspace,
      ),
      sql(
        db,
        "INSERT INTO products SELECT ?,id,category_id,name,description,unit,city,price,stock,low_stock,featured,active,created_at FROM products WHERE workspace='template'",
        workspace,
      ),
      sql(
        db,
        "INSERT INTO product_images SELECT ?,product_id,position,path,alt FROM product_images WHERE workspace='template'",
        workspace,
      ),
      sql(
        db,
        "INSERT INTO articles SELECT ?,id,title,category,summary,body,image,published,created_at FROM articles WHERE workspace='template'",
        workspace,
      ),
      sql(
        db,
        "INSERT INTO article_products SELECT ?,article_id,product_id FROM article_products WHERE workspace='template'",
        workspace,
      ),
      sql(
        db,
        "INSERT INTO addresses(id,user_id,label,recipient,line,municipality,province,postal_code) VALUES(?,?,'Demo Farm','Sample Customer','12 Fictional Farm Road','Silang','Cavite','4118')",
        crypto.randomUUID(),
        user.id,
      ),
      sql(db, "INSERT INTO cart_items VALUES(?,?,'brown-eggs',2)", workspace, user.id),
      seedOrder('demo-example', 57000, '-2 days'),
      seedStatus('demo-example', 'packed'),
      seedStatus('demo-example', 'shipped'),
      seedStatus('demo-example', 'delivered'),
      sql(db, "INSERT INTO cart_items VALUES(?,?,'starter-feed',3)", workspace, user.id),
      seedOrder('demo-feed', 118500, '-8 days'),
      seedStatus('demo-feed', 'packed'),
      seedStatus('demo-feed', 'shipped'),
      seedStatus('demo-feed', 'delivered'),
      sql(db, "INSERT INTO cart_items VALUES(?,?,'native-chicken',1)", workspace, user.id),
      seedOrder('demo-chicken', 42000, '-1 day'),
      audit(db, workspace, user.id, 'Created demo', mode),
      ...(current?.demo
        ? [
            sql(
              db,
              'DELETE FROM workspaces WHERE id=? AND owner_id=?',
              current.workspace,
              current.id,
            ),
            sql(db, 'DELETE FROM users WHERE id=? AND isAnonymous=1', current.id),
          ]
        : []),
    ]);
  } catch (error) {
    await sql(db, 'DELETE FROM users WHERE id=? AND isAnonymous=1', user.id).run();
    throw error;
  }
  const result = json({ mode, expiresAt: until }, 201);
  for (const cookie of response.headers.getSetCookie()) result.headers.append('Set-Cookie', cookie);
  return result;
}
export async function authRoute(
  env: Env,
  auth: Auth,
  request: Request,
  origin: string,
  path: string,
  current: Identity | null,
) {
  if (path === '/api/auth/sign-out' && request.method === 'POST') return auth.handler(request);
  if (path === '/api/auth/get-session' && request.method === 'GET') return json(current);
  const action =
    path === '/api/auth/sign-up/email'
      ? 'register'
      : path === '/api/auth/sign-in/email'
        ? 'login'
        : '';
  if (!action || request.method !== 'POST') throw new Problem(404, 'Endpoint not found.');
  if (current) throw new Problem(409, 'Sign out before signing in again.');
  await limit(env, request, action, action === 'login' ? 10 : 5);
  const data = await input(
    request,
    challenge.extend({
      email: z
        .email()
        .max(254)
        .transform((email) => email.toLowerCase()),
      password: z.string().min(12).max(128),
      name: z.string().trim().min(2).max(80).optional(),
    }),
  );
  if (action === 'register' && !data.name) throw new Problem(422, 'Enter your name.');
  await verifyTurnstile(env, data.token, action, origin);
  const next = new Request(request.url, {
    method: 'POST',
    headers: request.headers,
    body: JSON.stringify({
      email: data.email,
      password: data.password,
      name: data.name,
    }),
  });
  return auth.handler(next);
}
