import { afterEach, describe, expect, it, vi } from 'vitest';
import { verifyTurnstile } from '../worker/identity';

const origin = 'https://chickmart.example.invalid';
const env = { TURNSTILE_SECRET: 'unit-test-secret', TURNSTILE_SITE_KEY: 'unit-test-site-key' };
afterEach(() => vi.unstubAllGlobals());

describe('Turnstile Siteverify', () => {
  it('submits the received token and requires the expected host and action', async () => {
    const siteverify = vi.fn(async () =>
      Response.json({ success: true, hostname: new URL(origin).hostname, action: 'demo' }),
    );
    vi.stubGlobal('fetch', siteverify);
    await expect(verifyTurnstile(env, 'demo-token', 'demo', origin)).resolves.toBeUndefined();
    expect(siteverify).toHaveBeenCalledWith(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      expect.objectContaining({
        method: 'POST',
        body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: 'demo-token' }),
      }),
    );
  });
  it.each([
    { success: false, hostname: new URL(origin).hostname, action: 'demo' },
    { success: true, hostname: 'other.example.invalid', action: 'demo' },
    { success: true, hostname: new URL(origin).hostname, action: 'register' },
  ])('rejects an invalid Siteverify response', async (result) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json(result)),
    );
    await expect(verifyTurnstile(env, 'demo-token', 'demo', origin)).rejects.toMatchObject({
      status: 422,
    });
  });
});
