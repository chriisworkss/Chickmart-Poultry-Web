import { z } from 'zod';
import {
  identifier,
  input,
  json,
  list,
  offset,
  Problem,
  search,
  sql,
  text,
  type Env,
} from './base';
import type { Identity } from './identity';

export const listing = `
SELECT p.id,p.category_id,p.name,p.description,p.unit,p.city,p.price,p.stock,p.featured,
  c.name AS category,i.path AS image,i.alt,
  (SELECT ROUND(AVG(r.rating),1) FROM reviews r WHERE r.workspace=p.workspace AND r.product_id=p.id AND r.status='published') AS rating,
  (SELECT COUNT(*) FROM reviews r WHERE r.workspace=p.workspace AND r.product_id=p.id AND r.status='published') AS review_count
FROM products p JOIN categories c ON c.workspace=p.workspace AND c.id=p.category_id
LEFT JOIN product_images i ON i.workspace=p.workspace AND i.product_id=p.id AND i.position=0`;

export async function market(
  env: Env,
  request: Request,
  url: URL,
  workspace: string,
  area: string,
  id?: string,
) {
  if (request.method !== 'GET') return null;
  const db = env.DB;
  if (area === 'categories')
    return json(
      await list(
        db,
        'SELECT id,name,icon FROM categories WHERE workspace=? ORDER BY rowid',
        workspace,
      ),
    );
  if (area === 'products' && !id) {
    const order =
      (
        {
          price: 'p.price ASC',
          'price-desc': 'p.price DESC',
          newest: 'p.created_at DESC',
        } as Record<string, string>
      )[url.searchParams.get('sort') ?? ''] ?? 'p.featured DESC,p.rowid';
    // Only allow SQL fragments from the fixed list above.
    const sort = typeof order === 'string' ? order : 'p.featured DESC,p.rowid';
    const q = search(url);
    return json(
      await list(
        db,
        `${listing} WHERE p.workspace=? AND p.active=1
      AND (?='' OR instr(lower(p.name||' '||p.description||' '||c.name),lower(?))>0)
      AND (?='' OR p.category_id=?) AND (?=0 OR p.stock>0)
      ORDER BY ${sort},p.id LIMIT 24 OFFSET ?`,
        workspace,
        q,
        q,
        url.searchParams.get('category') ?? '',
        url.searchParams.get('category') ?? '',
        Number(url.searchParams.get('available') === '1'),
        offset(url),
      ),
    );
  }
  if (area === 'products' && id) {
    const product = await sql(
      db,
      `${listing} WHERE p.workspace=? AND p.id=? AND p.active=1`,
      workspace,
      id,
    ).first();
    if (!product) throw new Problem(404, 'Product not found.');
    const reviews = await list(
      db,
      `SELECT u.name,r.rating,r.body,r.created_at FROM reviews r JOIN users u ON u.id=r.user_id
      WHERE r.workspace=? AND r.product_id=? AND r.status='published' ORDER BY r.created_at DESC LIMIT 30`,
      workspace,
      id,
    );
    return json({ product, reviews });
  }
  if (area === 'articles' && !id) {
    const q = search(url);
    return json(
      await list(
        db,
        `SELECT id,title,category,summary,image FROM articles WHERE workspace=? AND published=1
      AND (?='' OR instr(lower(title||' '||category||' '||summary),lower(?))>0)
      AND (?='' OR category=?) ORDER BY created_at DESC,id LIMIT 24 OFFSET ?`,
        workspace,
        q,
        q,
        url.searchParams.get('category') ?? '',
        url.searchParams.get('category') ?? '',
        offset(url),
      ),
    );
  }
  if (area === 'article-categories')
    return json(
      await list(
        db,
        'SELECT DISTINCT category AS name FROM articles WHERE workspace=? AND published=1 ORDER BY category',
        workspace,
      ),
    );
  if (area === 'articles' && id) {
    const article = await sql(
      db,
      'SELECT * FROM articles WHERE workspace=? AND id=? AND published=1',
      workspace,
      id,
    ).first();
    if (!article) throw new Problem(404, 'Article not found.');
    const recommendations = await list(
      db,
      `${listing} JOIN article_products ap ON ap.workspace=p.workspace AND ap.product_id=p.id
      WHERE p.workspace=? AND ap.article_id=? AND p.active=1 LIMIT 8`,
      workspace,
      id,
    );
    return json({ article, recommendations });
  }
  return null;
}

const address = z.object({
  label: text(40),
  recipient: text(80),
  line: text(160),
  municipality: text(80),
  province: text(80),
  postal_code: z.string().regex(/^\d{4}$/, 'Enter a four-digit Philippine postal code.'),
});
const item = z.object({ quantity: z.number().int().min(1).max(99) });
export async function customer(
  env: Env,
  request: Request,
  url: URL,
  user: Identity,
  area: string,
  id?: string,
) {
  const db = env.DB;
  const w = user.workspace;
  const uid = user.id;
  const method = request.method;
  if (id) identifier.parse(id);
  if (area === 'profile' && method === 'PATCH') {
    const data = await input(request, z.object({ name: text(80) }));
    await sql(
      db,
      'UPDATE users SET name=?,updatedAt=? WHERE id=?',
      data.name,
      Date.now(),
      uid,
    ).run();
    return json({ ok: true });
  }
  if (area === 'addresses' && method === 'GET' && !id)
    return json(
      await list(
        db,
        'SELECT * FROM addresses WHERE user_id=? ORDER BY created_at DESC LIMIT 20',
        uid,
      ),
    );
  if (area === 'addresses' && ['POST', 'PATCH'].includes(method)) {
    const a = await input(request, address);
    const params = [a.label, a.recipient, a.line, a.municipality, a.province, a.postal_code];
    if (method === 'PATCH' && id) {
      const result = await sql(
        db,
        'UPDATE addresses SET label=?,recipient=?,line=?,municipality=?,province=?,postal_code=? WHERE id=? AND user_id=?',
        ...params,
        id,
        uid,
      ).run();
      if (!result.meta.changes) throw new Problem(404, 'Address not found.');
    } else if (method === 'POST' && !id) {
      const result = await sql(
        db,
        `INSERT INTO addresses(id,user_id,label,recipient,line,municipality,province,postal_code)
        SELECT ?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM addresses WHERE user_id=?) < 20`,
        crypto.randomUUID(),
        uid,
        ...params,
        uid,
      ).run();
      if (!result.meta.changes) throw new Problem(409, 'You can save up to 20 addresses.');
    } else throw new Problem(404, 'Endpoint not found.');
    return json({ ok: true });
  }
  if (area === 'addresses' && id && method === 'DELETE') {
    await sql(db, 'DELETE FROM addresses WHERE id=? AND user_id=?', id, uid).run();
    return json({ ok: true });
  }
  if (area === 'cart' && method === 'GET' && !id)
    return json(
      await list(
        db,
        `${listing}, cart_items
    WHERE p.workspace=? AND cart_items.workspace=p.workspace AND cart_items.product_id=p.id AND cart_items.user_id=?`.replace(
          'SELECT p.id',
          'SELECT cart_items.quantity,p.active,p.id',
        ),
        w,
        uid,
      ),
    );
  if (area === 'cart' && id && ['PUT', 'DELETE'].includes(method)) {
    if (method === 'DELETE')
      await sql(
        db,
        'DELETE FROM cart_items WHERE workspace=? AND user_id=? AND product_id=?',
        w,
        uid,
        id,
      ).run();
    else {
      const { quantity } = await input(request, item);
      const result = await sql(
        db,
        `INSERT INTO cart_items(workspace,user_id,product_id,quantity)
        SELECT workspace,?,id,? FROM products WHERE workspace=? AND id=? AND active=1 AND stock>=?
        ON CONFLICT(workspace,user_id,product_id) DO UPDATE SET quantity=excluded.quantity`,
        uid,
        quantity,
        w,
        id,
        quantity,
      ).run();
      if (!result.meta.changes) throw new Problem(409, 'That quantity is no longer available.');
    }
    return json({ ok: true });
  }
  if (area === 'wishlist' && method === 'GET' && !id)
    return json(
      await list(
        db,
        `${listing} JOIN wishlists f ON f.workspace=p.workspace AND f.product_id=p.id
    WHERE p.workspace=? AND f.user_id=? AND p.active=1 ORDER BY p.name LIMIT 100`,
        w,
        uid,
      ),
    );
  if (area === 'wishlist' && id && ['PUT', 'DELETE'].includes(method)) {
    if (method === 'DELETE')
      await sql(
        db,
        'DELETE FROM wishlists WHERE workspace=? AND user_id=? AND product_id=?',
        w,
        uid,
        id,
      ).run();
    else
      await sql(
        db,
        `INSERT OR IGNORE INTO wishlists SELECT workspace,?,id FROM products WHERE workspace=? AND id=? AND active=1
      AND (SELECT COUNT(*) FROM wishlists WHERE workspace=? AND user_id=?) < 100`,
        uid,
        w,
        id,
        w,
        uid,
      ).run();
    return json({ ok: true });
  }
  if (area === 'orders' && method === 'GET') {
    if (!id)
      return json(
        await list(
          db,
          'SELECT id,status,total,created_at FROM orders WHERE workspace=? AND user_id=? ORDER BY created_at DESC,id LIMIT 30 OFFSET ?',
          w,
          uid,
          offset(url),
        ),
      );
    return orderDetail(db, w, id, uid);
  }
  if (area === 'checkout' && method === 'POST' && !id) {
    const { addressId, key, expectedTotal } = await input(
      request,
      z.object({ addressId: z.uuid(), key: z.uuid(), expectedTotal: z.number().int().positive() }),
    );
    const orderId = crypto.randomUUID();
    const existing = () =>
      sql(
        db,
        'SELECT id FROM orders WHERE workspace=? AND user_id=? AND idempotency_key=?',
        w,
        uid,
        key,
      ).first<{ id: string }>();
    const previous = await existing();
    if (previous) return json(previous);
    const result = await sql(
      db,
      `INSERT INTO orders(workspace,id,user_id,idempotency_key,recipient,shipping_address,total)
      SELECT ?,?,?,?,a.recipient,a.line||', '||a.municipality||', '||a.province||' '||a.postal_code,SUM(c.quantity*p.price)
      FROM addresses a JOIN cart_items c ON c.workspace=? AND c.user_id=a.user_id JOIN products p ON p.workspace=c.workspace AND p.id=c.product_id
      WHERE a.id=? AND a.user_id=? GROUP BY a.id HAVING SUM(c.quantity*p.price)=?
      ON CONFLICT(workspace,user_id,idempotency_key) DO NOTHING`,
      w,
      orderId,
      uid,
      key,
      w,
      addressId,
      uid,
      expectedTotal,
    ).run();
    if (result.meta.changes) return json({ id: orderId }, 201);
    const retry = await existing();
    if (retry) return json(retry);
    throw new Problem(
      409,
      'Your cart or address changed. Review the details before placing your order.',
    );
  }
  if (area === 'reviews' && id && method === 'PUT') {
    const { rating, body } = await input(
      request,
      z.object({ rating: z.number().int().min(1).max(5), body: text(1200) }),
    );
    const result = await sql(
      db,
      `INSERT INTO reviews(workspace,product_id,user_id,rating,body)
      SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM order_items i JOIN orders o ON o.workspace=i.workspace AND o.id=i.order_id
      WHERE o.workspace=? AND o.user_id=? AND o.status='delivered' AND i.product_id=?)
      ON CONFLICT(workspace,product_id,user_id) DO UPDATE SET rating=excluded.rating,body=excluded.body,status='pending',created_at=CURRENT_TIMESTAMP`,
      w,
      id,
      uid,
      rating,
      body,
      w,
      uid,
      id,
    ).run();
    if (!result.meta.changes)
      throw new Problem(403, 'You can review a product after your order is delivered.');
    return json({ ok: true });
  }
  return null;
}
export async function orderDetail(db: D1Database, workspace: string, id: string, user?: string) {
  const order = await sql(
    db,
    'SELECT id,recipient,shipping_address,total,status,created_at FROM orders WHERE workspace=? AND id=? AND (? IS NULL OR user_id=?)',
    workspace,
    id,
    user ?? null,
    user ?? null,
  ).first();
  if (!order) throw new Problem(404, 'Order not found.');
  const [items, history] = await db.batch([
    sql(
      db,
      'SELECT product_id,name,quantity,price FROM order_items WHERE workspace=? AND order_id=? ORDER BY name',
      workspace,
      id,
    ),
    sql(
      db,
      'SELECT status,created_at FROM order_status_history WHERE workspace=? AND order_id=? ORDER BY id',
      workspace,
      id,
    ),
  ]);
  return json({ order, items: items.results, history: history.results });
}
