import { z } from 'zod';

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  BETTER_AUTH_SECRET: string;
  APP_ORIGIN?: string;
  TURNSTILE_SECRET?: string;
  TURNSTILE_SITE_KEY?: string;
}
export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
type Value = string | number | null;
export const sql = (db: D1Database, query: string, ...values: Value[]) =>
  db.prepare(query).bind(...values);
export async function list<T>(db: D1Database, query: string, ...values: Value[]) {
  return (await sql(db, query, ...values).all<T>()).results;
}
export const json = (value: unknown, status = 200) => Response.json(value, { status });
export async function input<T>(request: Request, schema: z.ZodType<T>) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    throw new Problem(422, parsed.error.issues[0]?.message ?? 'Check your input.');
  return parsed.data;
}
export const text = (max: number) => z.string().trim().min(1).max(max);
export const identifier = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/);
export const image = z.string().regex(/^\/media\/[a-zA-Z0-9-]+\.(png|jpg|webp)$/);
export const flag = z.boolean().transform(Number);
export const status = z.enum(['placed', 'packed', 'shipped', 'delivered', 'cancelled']);
export function offset(url: URL) {
  return Math.max(
    0,
    Math.min(10000, Number.parseInt(url.searchParams.get('offset') ?? '0', 10) || 0),
  );
}
export const search = (url: URL) => (url.searchParams.get('q') ?? '').trim().slice(0, 80);
export function audit(
  db: D1Database,
  workspace: string,
  actor: string,
  action: string,
  target: string,
) {
  return sql(
    db,
    'INSERT INTO audit_logs(workspace,actor_id,action,target) VALUES(?,?,?,?)',
    workspace,
    actor,
    action,
    target,
  );
}

export async function limit(env: Env, request: Request, scope: string, max: number) {
  const address = request.headers.get('cf-connecting-ip') ?? 'local';
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(scope + ':' + address + ':' + env.BETTER_AUTH_SECRET),
  );
  const key = Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('');
  const window = Math.floor(Date.now() / 600_000);
  const row = await sql(
    env.DB,
    `
    INSERT INTO rate_limits VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET
    hits=CASE WHEN excluded.window > window THEN 1 ELSE hits+1 END, window=MAX(window,excluded.window)
    RETURNING hits`,
    key,
    window,
  ).first<{ hits: number }>();
  if (!row || row.hits > max)
    throw new Problem(429, 'Too many attempts. Try again in a few minutes.');
}

export async function boundedBody(request: Request) {
  if (
    request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !==
      'application/json' ||
    !request.body
  ) {
    throw new Problem(415, 'Send a JSON request.');
  }
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let content = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 16384) {
      await reader.cancel();
      throw new Problem(413, 'Request is too large.');
    }
    content += decoder.decode(value, { stream: true });
  }
  return new Request(request.url, {
    method: request.method,
    headers: request.headers,
    body: content + decoder.decode(),
  });
}
