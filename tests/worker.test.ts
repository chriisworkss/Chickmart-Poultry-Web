import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import type { Miniflare } from 'miniflare';
// @ts-expect-error Local tooling runs directly in Node.
import { createRuntime } from '../tooling/runtime.mjs';

let runtime: Miniflare;
let root: string;
let origin: string;
type Result<T> = { status: number; data: T; cookie: string };
async function request<T = Record<string, unknown>>(
  route: string,
  options: { method?: string; payload?: unknown; cookie?: string; source?: string } = {},
): Promise<Result<T>> {
  const response = await fetch(origin + '/api' + route, {
    method: options.method ?? 'GET',
    headers: {
      origin: options.source ?? origin,
      ...(options.cookie ? { cookie: options.cookie } : {}),
      ...(options.payload === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: options.payload === undefined ? undefined : JSON.stringify(options.payload),
  });
  const data = (await response.json()) as T;
  return {
    status: response.status,
    data,
    cookie: response.headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .filter((c) => c.includes('session_token'))
      .join('; '),
  };
}
async function start(mode: 'customer' | 'admin') {
  const result = await request('/demo', { method: 'POST', payload: { mode } });
  expect(result.status, result.data.message as string).toBe(201);
  expect(result.cookie).toContain('session_token');
  return result.cookie;
}
beforeAll(async () => {
  await mkdir('.runtime', { recursive: true });
  root = await mkdtemp(path.resolve('.runtime', 'tests-'));
  runtime = await createRuntime({ directory: root });
  origin = (await runtime.ready).origin;
});
afterAll(async () => {
  if (runtime) await runtime.dispose();
  if (root) await rm(root, { recursive: true, force: true });
});

describe('Worker and D1', () => {
  it('filters the catalog and rejects unauthenticated or cross-origin operations', async () => {
    const result = await request<{ id: string }[]>('/products?category=eggs&q=brown');
    expect(result.data.map((p) => p.id)).toEqual(['brown-eggs']);
    expect((await request('/admin/dashboard')).status).toBe(401);
    expect(
      (
        await request('/demo', {
          source: 'https://elsewhere.invalid',
          method: 'POST',
          payload: { mode: 'admin' },
        })
      ).status,
    ).toBe(403);
  });
  it('registers a customer, signs in, revokes the session, and ignores attempted role assignment', async () => {
    const email = 'grower@example.invalid';
    const password = 'A unique test password! 72';
    const signup = await request('/auth/sign-up/email', {
      method: 'POST',
      payload: { email, password, name: 'Fictional Grower', role: 'admin' },
    });
    expect(signup.status, JSON.stringify(signup.data)).toBe(200);
    expect((await request('/auth/get-session', { cookie: signup.cookie })).data.role).toBe(
      'customer',
    );
    expect((await request('/admin/dashboard', { cookie: signup.cookie })).status).toBe(403);
    expect(
      (await request('/auth/sign-out', { method: 'POST', cookie: signup.cookie, payload: {} }))
        .status,
    ).toBe(200);
    expect((await request('/orders', { cookie: signup.cookie })).status).toBe(401);
    expect(
      (await request('/auth/sign-in/email', { method: 'POST', payload: { email, password } }))
        .status,
    ).toBe(200);
  });
  it('handles concurrent checkout, stock deduction, price validation and order isolation', async () => {
    const cookie = await start('customer');
    expect(
      (await request('/cart/brown-eggs', { cookie, method: 'PUT', payload: { quantity: -1 } }))
        .status,
    ).toBe(422);
    expect(
      (await request('/cart/brown-eggs', { cookie, method: 'PUT', payload: { quantity: 3 } }))
        .status,
    ).toBe(200);
    const addresses = await request<{ id: string }[]>('/addresses', { cookie });
    const payload = {
      addressId: addresses.data[0].id,
      expectedTotal: 85500,
      key: crypto.randomUUID(),
    };
    expect(
      (
        await request('/checkout', {
          cookie,
          method: 'POST',
          payload: { ...payload, expectedTotal: 1 },
        })
      ).status,
    ).toBe(409);
    const replies = await Promise.all([
      request('/checkout', { cookie, method: 'POST', payload }),
      request('/checkout', { cookie, method: 'POST', payload }),
    ]);
    expect(replies.map((r) => r.status).sort()).toEqual([200, 201]);
    const id = replies[0].data.id as string;
    expect(id).toBe(replies[1].data.id);
    expect((await request('/orders/' + id, { cookie })).data.order).toMatchObject({
      status: 'placed',
      total: 85500,
    });
    expect((await request('/orders/' + id)).status).toBe(401);
    const another = await start('admin');
    expect((await request('/orders/' + id, { cookie: another })).status).toBe(404);
    expect((await request('/admin/orders/' + id, { cookie: another })).status).toBe(404);
    expect((await request('/products/brown-eggs', { cookie })).data.product).toMatchObject({
      stock: 37,
    });
    expect((await request('/products/brown-eggs')).data.product).toMatchObject({ stock: 42 });
  });
  it('prevents overselling when two different customers compete for the same market stock', async () => {
    const db = await runtime.getD1Database('DB');
    const cookies = [];
    for (const n of [1, 2]) {
      const signup = await request('/auth/sign-up/email', {
        method: 'POST',
        payload: {
          email: 'race' + n + '@example.invalid',
          password: 'Test password > 12 characters',
          name: 'Race Customer',
        },
      });
      expect(signup.status).toBe(200);
      cookies.push(signup.cookie);
    }
    const entries = await Promise.all(
      cookies.map(async (cookie) => {
        const address = {
          label: 'Farm',
          recipient: 'Race Customer',
          line: '1 Sample Road',
          municipality: 'Bay',
          province: 'Laguna',
          postal_code: '4033',
        };
        await request('/addresses', { method: 'POST', cookie, payload: address });
        const saved = await request<{ id: string }[]>('/addresses', { cookie });
        expect(
          (
            await request('/cart/gravity-feeder', {
              method: 'PUT',
              cookie,
              payload: { quantity: 4 },
            })
          ).status,
        ).toBe(200);
        return {
          cookie,
          payload: { addressId: saved.data[0].id, key: crypto.randomUUID(), expectedTotal: 190000 },
        };
      }),
    );
    const result = await Promise.all(
      entries.map((e) => request('/checkout', { ...e, method: 'POST' })),
    );
    expect(result.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(
      await db
        .prepare("SELECT stock FROM products WHERE workspace='market' AND id='gravity-feeder'")
        .first('stock'),
    ).toBe(0);
  });
  it('manages products, stock, reports and moderation inside a resettable administrator demo', async () => {
    const cookie = await start('admin');
    const product = {
      category_id: 'eggs',
      name: 'Sample product',
      description: 'A test product.',
      unit: 'dozen',
      city: 'Bay, Laguna',
      price: 10000,
      low_stock: 2,
      featured: false,
      active: true,
      image: '/media/eggs.jpg',
      alt: 'Eggs',
    };
    const create = await request('/admin/products', { method: 'POST', cookie, payload: product });
    expect(create.status, JSON.stringify(create.data)).toBe(201);
    const productId = create.data.id as string;
    expect(
      (
        await request('/admin/inventory', {
          method: 'POST',
          cookie,
          payload: { productId, delta: -1, reason: 'Invalid negative stock' },
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await request('/admin/inventory', {
          method: 'POST',
          cookie,
          payload: { productId, delta: 5, reason: 'Seed test inventory' },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await request('/admin/products/' + productId, {
          method: 'PATCH',
          cookie,
          payload: { ...product, name: 'Updated product' },
        })
      ).status,
    ).toBe(200);
    expect((await request('/products/' + productId, { cookie })).data.product).toMatchObject({
      name: 'Updated product',
      stock: 5,
    });
    expect((await request('/products/' + productId)).status).toBe(404);
    expect((await request('/admin/dashboard', { cookie })).data.totals).toMatchObject({
      orders: 3,
      revenue: 175500,
      customers: 1,
    });
    const report = await fetch(origin + '/api/admin/report', { headers: { cookie } });
    expect(await report.text()).toContain('570.00');
    const orderPath = '/admin/orders/demo-chicken';
    const changeOrder = (status: string) =>
      request(orderPath, { method: 'PATCH', cookie, payload: { status } });
    expect((await changeOrder('delivered')).status).toBe(409);
    expect((await changeOrder('packed')).status).toBe(200);
    expect((await changeOrder('cancelled')).status).toBe(200);
    expect((await request(orderPath, { cookie })).data.history).toMatchObject([
      { status: 'placed' },
      { status: 'packed' },
      { status: 'cancelled' },
    ]);
    expect((await request('/products/native-chicken', { cookie })).data.product).toMatchObject({
      stock: 19,
    });
    expect(
      (
        await request('/reviews/brown-eggs', {
          method: 'PUT',
          cookie,
          payload: { rating: 5, body: 'A fictional product review.' },
        })
      ).status,
    ).toBe(200);
    const who = await request('/auth/get-session', { cookie });
    expect(
      (
        await request('/admin/reviews', {
          method: 'PATCH',
          cookie,
          payload: { productId: 'brown-eggs', userId: who.data.id, status: 'published' },
        })
      ).status,
    ).toBe(200);
    expect((await request('/products/brown-eggs', { cookie })).data.product).toMatchObject({
      rating: 5,
    });
    const reset = await request('/demo/reset', { method: 'POST', cookie, payload: {} });
    expect(reset.status, JSON.stringify(reset.data)).toBe(201);
    expect((await request('/admin/dashboard', { cookie })).status).toBe(401);
    expect((await request('/products/' + productId, { cookie: reset.cookie })).status).toBe(404);
  });
});
