import { z } from 'zod';
import {
  audit,
  flag,
  identifier,
  image,
  input,
  json,
  list,
  offset,
  Problem,
  sql,
  status,
  text,
  type Env,
} from './base';
import { orderDetail } from './market';
import type { Identity } from './identity';

const product = z.object({
  category_id: identifier,
  name: text(100),
  description: text(2000),
  unit: text(40),
  city: text(80),
  price: z.number().int().min(1).max(100000000),
  low_stock: z.number().int().min(0).max(1000000),
  featured: flag,
  active: flag,
  image,
  alt: text(120),
});
const article = z.object({
  title: text(120),
  category: text(60),
  summary: text(240),
  body: text(10000),
  image,
  published: flag,
  products: z.array(identifier).max(8).default([]),
});
const reportSQL = `SELECT date(created_at,'+8 hours') AS period,COUNT(*) AS orders,
  SUM(CASE WHEN status<>'cancelled' THEN total ELSE 0 END) AS booked,
  SUM(CASE WHEN status='delivered' THEN total ELSE 0 END) AS revenue
  FROM orders WHERE workspace=? AND date(created_at,'+8 hours')>=date('now','+8 hours','-90 days')
  GROUP BY period ORDER BY period`;

export async function admin(
  env: Env,
  req: Request,
  url: URL,
  user: Identity,
  area: string,
  id?: string,
) {
  if (user.role !== 'admin') throw new Problem(403, 'Administrator access is required.');
  const db = env.DB;
  const w = user.workspace;
  const uid = user.id;
  const method = req.method;
  if (id) (area === 'customers' ? z.string().regex(/^[a-zA-Z0-9-]{1,80}$/) : identifier).parse(id);
  const log = (action: string, target: string) => audit(db, w, uid, action, target);
  const isWrite = (method === 'POST' && !id) || (method === 'PATCH' && !!id);
  if (method === 'GET') {
    if (area === 'dashboard' && !id) {
      const [totals, daily, monthly, best, recent, low] = await db.batch([
        sql(
          db,
          `SELECT COUNT(*) AS orders,COALESCE(SUM(CASE WHEN status<>'cancelled' THEN total END),0) AS booked,
          COALESCE(SUM(CASE WHEN status='delivered' THEN total END),0) AS revenue,
          (SELECT COUNT(*) FROM users WHERE isAnonymous=0 AND NOT EXISTS(SELECT 1 FROM administrators a WHERE a.user_id=users.id) AND ?='market')
          +(SELECT COUNT(DISTINCT user_id) FROM orders WHERE workspace=? AND ?<>'market') AS customers FROM orders WHERE workspace=?`,
          w,
          w,
          w,
          w,
        ),
        sql(db, reportSQL, w),
        sql(
          db,
          `SELECT strftime('%Y-%m',created_at,'+8 hours') AS period,COUNT(*) AS orders,
          SUM(CASE WHEN status='delivered' THEN total ELSE 0 END) AS revenue FROM orders WHERE workspace=?
          AND created_at>=date('now','start of month','-11 months','-1 day') GROUP BY period ORDER BY period`,
          w,
        ),
        sql(
          db,
          `SELECT i.product_id,i.name,SUM(i.quantity) AS units,SUM(i.quantity*i.price) AS revenue FROM order_items i
          JOIN orders o ON o.workspace=i.workspace AND o.id=i.order_id
          WHERE i.workspace=? AND o.status='delivered' GROUP BY i.product_id ORDER BY units DESC LIMIT 10`,
          w,
        ),
        sql(
          db,
          'SELECT id,status,total,created_at FROM orders WHERE workspace=? ORDER BY created_at DESC LIMIT 8',
          w,
        ),
        sql(
          db,
          'SELECT id,name,stock,low_stock FROM products WHERE workspace=? AND active=1 AND stock<=low_stock ORDER BY stock LIMIT 20',
          w,
        ),
      ]);
      return json({
        totals: totals.results[0],
        daily: daily.results,
        monthly: monthly.results,
        best: best.results,
        recent: recent.results,
        low: low.results,
      });
    }
    if (area === 'report' && !id) {
      const rows = await list<{ period: string; orders: number; booked: number; revenue: number }>(
        db,
        reportSQL,
        w,
      );
      const csv = [
        'Date,Orders,Booked sales (PHP),Delivered revenue (PHP)',
        ...rows.map((r) =>
          [r.period, r.orders, (r.booked / 100).toFixed(2), (r.revenue / 100).toFixed(2)].join(','),
        ),
      ];
      return new Response(csv.join('\r\n'), {
        headers: {
          'Content-Type': 'text/csv;charset=utf-8',
          'Content-Disposition': 'attachment; filename="chickmart-sales.csv"',
        },
      });
    }
    if (area === 'orders' && id) return orderDetail(db, w, id);
    const queries: Record<string, string> = {
      products: `SELECT p.*,i.path AS image,i.alt FROM products p LEFT JOIN product_images i
        ON p.workspace=i.workspace AND p.id=i.product_id AND i.position=0 WHERE p.workspace=? ORDER BY p.name`,
      categories: 'SELECT id,name,icon FROM categories WHERE workspace=? ORDER BY name',
      inventory: `SELECT m.id,p.name,m.delta,m.reason,m.created_at FROM inventory_movements m
        JOIN products p ON p.workspace=m.workspace AND p.id=m.product_id WHERE m.workspace=? ORDER BY m.id DESC`,
      orders:
        'SELECT id,recipient,status,total,created_at FROM orders WHERE workspace=? ORDER BY created_at DESC,id',
      customers: `SELECT id,name,CASE WHEN isAnonymous=1 THEN '' ELSE email END AS email FROM users WHERE
        ((?='market' AND isAnonymous=0 AND NOT EXISTS(SELECT 1 FROM administrators a WHERE a.user_id=users.id))
          OR EXISTS(SELECT 1 FROM workspaces WHERE owner_id=users.id AND workspaces.id=?))
        ORDER BY createdAt DESC,id`,
      reviews: `SELECT r.product_id,r.user_id,p.name AS product,u.name,r.rating,r.body,r.status,r.created_at FROM reviews r
        JOIN products p ON p.workspace=r.workspace AND p.id=r.product_id JOIN users u ON u.id=r.user_id
        WHERE r.workspace=? ORDER BY r.created_at DESC,r.product_id`,
      articles: `SELECT a.*,COALESCE((SELECT json_group_array(product_id) FROM article_products
        WHERE workspace=a.workspace AND article_id=a.id),'[]') AS products_json FROM articles a WHERE a.workspace=? ORDER BY a.title`,
      audit: `SELECT l.id,u.name,l.action,l.target,l.created_at FROM audit_logs l LEFT JOIN users u ON u.id=l.actor_id
        WHERE l.workspace=? ORDER BY l.id DESC`,
    };
    if (!id && Object.hasOwn(queries, area))
      return json(
        await list(
          db,
          queries[area] + ' LIMIT 40 OFFSET ?',
          ...(area === 'customers' ? [w, w] : [w]),
          offset(url),
        ),
      );
  }
  if (area === 'products' && isWrite) {
    const p = await input(req, product);
    const key = id ?? crypto.randomUUID();
    const values = [
      p.category_id,
      p.name,
      p.description,
      p.unit,
      p.city,
      p.price,
      p.low_stock,
      p.featured,
      p.active,
    ];
    if (id && !(await sql(db, 'SELECT 1 FROM products WHERE workspace=? AND id=?', w, id).first()))
      throw new Problem(404, 'Product not found.');
    await db.batch([
      id
        ? sql(
            db,
            `UPDATE products SET category_id=?,name=?,description=?,unit=?,city=?,price=?,low_stock=?,featured=?,active=?
        WHERE workspace=? AND id=?`,
            ...values,
            w,
            id,
          )
        : sql(
            db,
            `INSERT INTO products(workspace,id,category_id,name,description,unit,city,price,low_stock,featured,active)
        VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
            w,
            key,
            ...values,
          ),
      sql(
        db,
        `INSERT INTO product_images VALUES(?,?,0,?,?) ON CONFLICT(workspace,product_id,position) DO UPDATE SET path=excluded.path,alt=excluded.alt`,
        w,
        key,
        p.image,
        p.alt,
      ),
      log(id ? 'Updated product' : 'Created product', key),
    ]);
    return json({ id: key }, id ? 200 : 201);
  }
  if (area === 'products' && id && method === 'DELETE') {
    await db.batch([
      sql(db, 'UPDATE products SET active=0 WHERE workspace=? AND id=?', w, id),
      log('Archived product', id),
    ]);
    return json({ ok: true });
  }
  if (area === 'categories' && isWrite) {
    const data = await input(
      req,
      z.object({
        name: text(60),
        icon: z.enum([
          'birds.png',
          'eggs.png',
          'chick.png',
          'ducks.png',
          'feed.png',
          'machine.png',
        ]),
      }),
    );
    const key = id ?? crypto.randomUUID();
    await db.batch([
      id
        ? sql(
            db,
            'UPDATE categories SET name=?,icon=? WHERE workspace=? AND id=?',
            data.name,
            data.icon,
            w,
            id,
          )
        : sql(db, 'INSERT INTO categories VALUES(?,?,?,?)', w, key, data.name, data.icon),
      log(id ? 'Updated category' : 'Created category', key),
    ]);
    return json({ id: key });
  }
  if (area === 'categories' && id && method === 'DELETE') {
    await db.batch([
      sql(db, 'DELETE FROM categories WHERE workspace=? AND id=?', w, id),
      log('Removed category', id),
    ]);
    return json({ ok: true });
  }
  if (area === 'inventory' && !id && method === 'POST') {
    const data = await input(
      req,
      z.object({
        productId: identifier,
        delta: z
          .number()
          .int()
          .min(-1000000)
          .max(1000000)
          .refine((n) => n !== 0),
        reason: text(150),
      }),
    );
    await db.batch([
      sql(
        db,
        'INSERT INTO inventory_movements(workspace,product_id,delta,reason,actor_id) VALUES(?,?,?,?,?)',
        w,
        data.productId,
        data.delta,
        data.reason,
        uid,
      ),
      log('Adjusted inventory', data.productId),
    ]);
    return json({ ok: true });
  }
  if (area === 'orders' && id && method === 'PATCH') {
    const data = await input(req, z.object({ status }));
    if (!(await sql(db, 'SELECT 1 FROM orders WHERE workspace=? AND id=?', w, id).first()))
      throw new Problem(404, 'Order not found.');
    await db.batch([
      sql(
        db,
        'UPDATE orders SET status=?,updated_by=? WHERE workspace=? AND id=?',
        data.status,
        uid,
        w,
        id,
      ),
      log('Order status ' + data.status, id),
    ]);
    return json({ ok: true });
  }
  if (area === 'customers' && id && method === 'PATCH') {
    const data = await input(req, z.object({ revokeSessions: z.literal(true) }));
    if (id === uid || !data.revokeSessions || user.demo)
      throw new Problem(403, 'This account cannot be managed here.');
    const target = await sql(
      db,
      'SELECT 1 FROM users WHERE id=? AND isAnonymous=0 AND NOT EXISTS(SELECT 1 FROM administrators WHERE user_id=?)',
      id,
      id,
    ).first();
    if (!target) throw new Problem(404, 'Customer not found.');
    await db.batch([
      sql(db, 'DELETE FROM sessions WHERE userId=?', id),
      log('Revoked customer sessions', id),
    ]);
    return json({ ok: true });
  }
  if (area === 'reviews' && !id && method === 'PATCH') {
    const data = await input(
      req,
      z.object({
        productId: identifier,
        userId: text(80),
        status: z.enum(['published', 'hidden', 'pending']),
      }),
    );
    await db.batch([
      sql(
        db,
        'UPDATE reviews SET status=? WHERE workspace=? AND product_id=? AND user_id=?',
        data.status,
        w,
        data.productId,
        data.userId,
      ),
      log('Review ' + data.status, data.productId),
    ]);
    return json({ ok: true });
  }
  if (area === 'articles' && isWrite) {
    const a = await input(req, article);
    const key = id ?? crypto.randomUUID();
    if (id && !(await sql(db, 'SELECT 1 FROM articles WHERE workspace=? AND id=?', w, id).first()))
      throw new Problem(404, 'Article not found.');
    const values = [a.title, a.category, a.summary, a.body, a.image, a.published];
    await db.batch([
      id
        ? sql(
            db,
            'UPDATE articles SET title=?,category=?,summary=?,body=?,image=?,published=? WHERE workspace=? AND id=?',
            ...values,
            w,
            id,
          )
        : sql(
            db,
            'INSERT INTO articles(workspace,id,title,category,summary,body,image,published) VALUES(?,?,?,?,?,?,?,?)',
            w,
            key,
            ...values,
          ),
      sql(db, 'DELETE FROM article_products WHERE workspace=? AND article_id=?', w, key),
      ...Array.from(new Set(a.products), (p) =>
        sql(db, 'INSERT INTO article_products VALUES(?,?,?)', w, key, p),
      ),
      log(id ? 'Updated article' : 'Created article', key),
    ]);
    return json({ id: key });
  }
  if (area === 'articles' && id && method === 'DELETE') {
    await db.batch([
      sql(db, 'DELETE FROM articles WHERE workspace=? AND id=?', w, id),
      log('Removed article', id),
    ]);
    return json({ ok: true });
  }
  return null;
}
