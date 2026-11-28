import { ZodError } from 'zod';
import { boundedBody, json, Problem, sql, type Env } from './base';
import { authFor, authRoute, demo, identity } from './identity';
import { customer, market } from './market';
import { admin } from './admin';

async function api(request: Request, env: Env, url: URL) {
  const origin = env.APP_ORIGIN || url.origin;
  if (origin !== url.origin) throw new Problem(421, 'Use the configured application address.');
  if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method))
    throw new Problem(405, 'Method not supported.');
  if (request.method !== 'GET') {
    if (
      request.headers.get('origin') !== origin ||
      request.headers.get('sec-fetch-site') === 'cross-site'
    )
      throw new Problem(403, 'Cross-origin requests are blocked.');
    if (request.method !== 'DELETE') request = await boundedBody(request);
  }
  const [, , area, sub, id, extra] = url.pathname.split('/');
  if (extra !== undefined || (id && area !== 'admin' && area !== 'auth'))
    throw new Problem(404, 'Endpoint not found.');
  if (area === 'config' && !sub && request.method === 'GET')
    return json({ turnstileSiteKey: env.TURNSTILE_SITE_KEY ?? '' });
  if (area === 'health' && !sub && request.method === 'GET') {
    const ready = await sql(env.DB, "SELECT id FROM workspaces WHERE id='market'").first();
    if (!ready) throw new Problem(503, 'The catalog is unavailable.');
    return json({ status: 'ok' });
  }
  const publicArea = ['products', 'categories', 'articles', 'article-categories'].includes(area);
  if (publicArea && !request.headers.has('cookie')) {
    const response = await market(env, request, url, 'market', area, sub);
    if (response) return response;
  }
  const auth = authFor(env, origin);
  const user = request.headers.has('cookie') ? await identity(env, auth, request) : null;
  if (area === 'auth') return authRoute(env, auth, request, origin, url.pathname, user);
  if (area === 'demo' && request.method === 'POST' && (!sub || sub === 'reset'))
    return demo(env, auth, request, origin, user, sub === 'reset');
  if (publicArea) {
    const response = await market(env, request, url, user?.workspace ?? 'market', area, sub);
    if (response) return response;
  }
  if (!user) throw new Problem(401, 'Sign in or start a demo to continue.');
  const response =
    area === 'admin' && sub
      ? await admin(env, request, url, user, sub, id)
      : await customer(env, request, url, user, area, sub);
  if (!response) throw new Problem(404, 'Endpoint not found.');
  return response;
}

export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/') && url.pathname !== '/api')
      return env.ASSETS.fetch(request);
    let response: Response;
    try {
      response = await api(request, env, url);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (error instanceof Problem) response = json({ message }, error.status);
      else if (error instanceof ZodError) response = json({ message: 'Invalid request.' }, 422);
      else if (/stock_unavailable/.test(message))
        response = json(
          { message: 'One or more items are no longer available in the requested quantity.' },
          409,
        );
      else if (/invalid_order_transition/.test(message))
        response = json({ message: 'That order status change is unavailable.' }, 409);
      else if (/cart_limit/.test(message))
        response = json({ message: 'A cart can contain up to 30 different products.' }, 409);
      else if (/constraint failed/i.test(message))
        response = json(
          { message: 'The change conflicts with existing records or stock limits.' },
          409,
        );
      else {
        console.error({
          event: 'request_failed',
          method: request.method,
          errorType: error instanceof Error ? error.name : 'Unknown',
        });
        response = json({ message: 'Something went wrong. Try again.' }, 500);
      }
    }
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', 'no-store');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Frame-Options', 'DENY');
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    return new Response(response.body, { status: response.status, headers });
  },
  async scheduled(_event: ScheduledController, env: Env) {
    const now = Date.now();
    const db = env.DB;
    const stale =
      'isAnonymous=1 AND createdAt<? AND NOT EXISTS(SELECT 1 FROM workspaces WHERE owner_id=users.id)';
    await db.batch([
      sql(
        db,
        'DELETE FROM workspaces WHERE id IN (SELECT id FROM workspaces WHERE expires_at<=? LIMIT 250)',
        now,
      ),
      sql(
        db,
        `DELETE FROM users WHERE id IN (SELECT id FROM users WHERE ${stale} LIMIT 250)`,
        now - 3_600_000,
      ),
      sql(
        db,
        'DELETE FROM sessions WHERE id IN (SELECT id FROM sessions WHERE expiresAt<=? LIMIT 1000)',
        now,
      ),
      sql(
        db,
        'DELETE FROM rate_limits WHERE key IN (SELECT key FROM rate_limits WHERE window<? LIMIT 1000)',
        Math.floor(now / 600000) - 2,
      ),
    ]);
  },
} satisfies ExportedHandler<Env>;
