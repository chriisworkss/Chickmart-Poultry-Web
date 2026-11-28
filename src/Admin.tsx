import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownToLine,
  ArrowLeft,
  Boxes,
  ChartNoAxesCombined,
  ClipboardList,
  FileText,
  Layers,
  LayoutDashboard,
  MessageSquare,
  Package,
  ScrollText,
  Users,
} from 'lucide-react';
import {
  api,
  date,
  money,
  orderLabel,
  useData,
  useSession,
  type Category,
  type OrderDetail,
  type OrderStatus,
  type Product,
} from './data';
import { Status, statusText } from './Account';
import { Dialog, Empty, errorMessage, PageHeading, Pager, Query, useNotify } from './ui';

const navigation = [
  ['', 'Overview', LayoutDashboard],
  ['products', 'Products', Package],
  ['categories', 'Categories', Layers],
  ['inventory', 'Inventory', Boxes],
  ['orders', 'Orders', ClipboardList],
  ['customers', 'Customers', Users],
  ['reviews', 'Reviews', MessageSquare],
  ['articles', 'Articles', FileText],
  ['reports', 'Sales reports', ChartNoAxesCombined],
  ['audit', 'Audit log', ScrollText],
] as const;
type Section = (typeof navigation)[number][0];
type Row = Record<string, string | number | null>;
type Column = { label: string; render: (row: Row) => ReactNode };
const value = (row: Row, key: string) => String(row[key] ?? '');
const col = (label: string, key: string): Column => ({ label, render: (r) => r[key] });
const when: Column = { label: 'Date', render: (r) => date(value(r, 'created_at')) };
const orderStatus: Column = {
  label: 'Status',
  render: (r) => <Status status={value(r, 'status') as OrderStatus} />,
};
function Table({ rows, columns }: { rows: Row[]; columns: Column[] }) {
  if (!rows.length) return <Empty title="No records yet" />;
  return (
    <div className="table-scroll" tabIndex={0} role="region" aria-label="Records">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.label} scope="col">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={String(r.id ?? (r.product_id ? String(r.product_id) + String(r.user_id) : i))}>
              {columns.map((c) => (
                <td key={c.label}>{c.render(r)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
interface Point extends Row {
  period: string;
  orders: number;
  revenue: number;
}
interface Dashboard {
  totals: { orders: number; customers: number; booked: number; revenue: number };
  daily: Point[];
  monthly: Point[];
  best: Row[];
  recent: Row[];
  low: Row[];
}
const totalColumn: Column = { label: 'Total', render: (r) => money(Number(r.total)) };
const orderColumn: Column = {
  label: 'Order',
  render: (r) => <Link to={'/admin/orders/' + r.id}>{orderLabel(String(r.id))}</Link>,
};
function DashboardPage({ report = false }: { report?: boolean }) {
  const result = useData<Dashboard>('/admin/dashboard');
  const [period, setPeriod] = useState<'daily' | 'monthly'>('daily');
  return (
    <>
      <PageHeading tag="CHICKMART MANAGEMENT" title={report ? 'Sales reports' : 'Overview'}>
        {report
          ? 'Review orders and sales in Philippine time.'
          : 'Track sales, orders and inventory across your workspace.'}
      </PageHeading>
      <Query query={result}>
        {(d) => (
          <>
            {report ? (
              <a className="button primary" href="/api/admin/report" download>
                <ArrowDownToLine size={18} /> Export daily CSV
              </a>
            ) : (
              <div className="stats">
                {[
                  ['Booked sales', money(d.totals.booked)],
                  ['Delivered revenue', money(d.totals.revenue)],
                  ['Total orders', d.totals.orders],
                  ['Customers', d.totals.customers],
                ].map(([label, n]) => (
                  <div className="panel" key={label}>
                    <span>{label}</span>
                    <strong>{n}</strong>
                  </div>
                ))}
              </div>
            )}
            <div className="section-head compact">
              <div>
                <h2>Sales performance</h2>
              </div>
              <select
                aria-label="Chart period"
                value={period}
                onChange={(e) => setPeriod(e.target.value as 'daily' | 'monthly')}
              >
                <option value="daily">Daily · 90 days</option>
                <option value="monthly">Monthly · 12 months</option>
              </select>
            </div>
            {d[period].length ? (
              <div className="chart-grid">
                <section className="panel">
                  <h3>Delivered revenue (₱)</h3>
                  <div className="chart" aria-hidden="true">
                    <ResponsiveContainer width="100%" height={240}>
                      <AreaChart data={d[period].map((p) => ({ ...p, revenue: p.revenue / 100 }))}>
                        <CartesianGrid strokeDasharray="4 4" vertical={false} />
                        <XAxis dataKey="period" />
                        <YAxis width={60} />
                        <Tooltip />
                        <Area
                          type="monotone"
                          dataKey="revenue"
                          color="#183d2b"
                          stroke="#183d2b"
                          fill="#d9e9d9"
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </section>
                <section className="panel">
                  <h3>Orders</h3>
                  <div className="chart" aria-hidden="true">
                    <ResponsiveContainer width="100%" height={240}>
                      <BarChart data={d[period]}>
                        <CartesianGrid strokeDasharray="4 4" vertical={false} />
                        <XAxis dataKey="period" />
                        <YAxis allowDecimals={false} />
                        <Tooltip />
                        <Bar dataKey="orders" fill="#438a5e" isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              </div>
            ) : (
              <Empty title="No sales in this period" />
            )}
            {report ? (
              <Table
                rows={d[period]}
                columns={[
                  col('Period', 'period'),
                  col('Orders', 'orders'),
                  { label: 'Revenue', render: (r) => money(Number(r.revenue)) },
                ]}
              />
            ) : (
              <div className="admin-panels">
                <section>
                  <h2>Recent transactions</h2>
                  <Table rows={d.recent} columns={[orderColumn, orderStatus, totalColumn, when]} />
                </section>
                <section>
                  <h2>Low-stock alerts</h2>
                  <Table
                    rows={d.low}
                    columns={[
                      col('Product', 'name'),
                      col('In stock', 'stock'),
                      col('Threshold', 'low_stock'),
                    ]}
                  />
                </section>
                <section>
                  <h2>Best sellers</h2>
                  <Table
                    rows={d.best}
                    columns={[
                      col('Product', 'name'),
                      col('Units delivered', 'units'),
                      { label: 'Revenue', render: (r) => money(Number(r.revenue)) },
                    ]}
                  />
                </section>
              </div>
            )}
          </>
        )}
      </Query>
    </>
  );
}
const icons = ['birds.png', 'eggs.png', 'chick.png', 'ducks.png', 'feed.png', 'machine.png'];
const media = [
  'native.jpg',
  'eggs.jpg',
  'chicks.jpg',
  'duck.jpg',
  'grain.jpg',
  'feeder.jpg',
  'bedding.jpg',
  'eggrecommend.png',
  'chickrecomend.png',
  'farmmanangement.jpg',
  'tipsfarm.jpg',
];
function TextField({
  name,
  label,
  row,
  max,
  area = false,
}: {
  name: string;
  label: string;
  row?: Row;
  max: number;
  area?: boolean;
}) {
  const properties = {
    name,
    defaultValue: row ? value(row, name) : '',
    required: true,
    maxLength: max,
  };
  return (
    <label>
      {label}
      {area ? <textarea rows={5} {...properties} /> : <input {...properties} />}
    </label>
  );
}
function CheckField({
  name,
  label,
  row,
  fallback = false,
}: {
  name: string;
  label: string;
  row?: Row;
  fallback?: boolean;
}) {
  return (
    <label className="check">
      <input type="checkbox" name={name} defaultChecked={row ? !!row[name] : fallback} />
      {label}
    </label>
  );
}
function Options({
  name,
  label,
  items,
  current,
  multiple = false,
}: {
  name: string;
  label: string;
  items: { id: string; name: string }[];
  current?: string | string[];
  multiple?: boolean;
}) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={current} multiple={multiple} required={!multiple}>
        {items.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
    </label>
  );
}
const mediaOptions = media.map((name) => ({ id: '/media/' + name, name }));
function RecordEditor({ section, row, close }: { section: Section; row?: Row; close: () => void }) {
  const notify = useNotify();
  const client = useQueryClient();
  const categories = useData<Category[]>('/categories', section === 'products');
  const products = useData<Pick<Product, 'id' | 'name'>[]>(
    '/admin/products',
    section === 'inventory' || section === 'articles',
  );
  const mutation = useMutation({
    mutationFn: ({ path, method, data }: { path: string; method: string; data: unknown }) =>
      api(path, method, data),
    onSuccess: () => {
      void client.invalidateQueries();
      close();
      notify('Changes saved.');
    },
    onError: (e) => notify(errorMessage(e), true),
  });
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const data: Record<string, unknown> = Object.fromEntries(f);
    if (section === 'products') {
      data.price = Math.round(Number(f.get('price')) * 100);
      data.low_stock = Number(f.get('low_stock'));
      data.featured = f.has('featured');
      data.active = f.has('active');
    }
    if (section === 'articles') {
      data.products = f.getAll('products');
      data.published = f.has('published');
    }
    if (section === 'inventory') data.delta = Number(f.get('delta'));
    mutation.mutate({
      path: '/admin/' + section + (row && section !== 'inventory' ? '/' + row.id : ''),
      method: row && section !== 'inventory' ? 'PATCH' : 'POST',
      data,
    });
  }
  const title =
    section === 'inventory'
      ? 'Adjust stock'
      : (row ? 'Edit ' : 'Add ') +
        (
          { products: 'product', categories: 'category', articles: 'article' } as Record<
            string,
            string
          >
        )[section];
  return (
    <Dialog title={title} close={close}>
      <form className="form-stack" onSubmit={submit}>
        {section === 'products' && (
          <>
            <TextField name="name" label="Product name" row={row} max={100} />
            <Query query={categories}>
              {(items) => (
                <Options
                  name="category_id"
                  label="Category"
                  items={items}
                  current={row ? value(row, 'category_id') : undefined}
                />
              )}
            </Query>
            <TextField name="description" label="Description" row={row} max={2000} area />
            <div className="field-grid">
              <TextField name="unit" label="Unit" row={row} max={40} />
              <TextField name="city" label="Farm location" row={row} max={80} />
              <label>
                Price (₱)
                <input
                  name="price"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="1000000"
                  required
                  defaultValue={row ? Number(row.price) / 100 : undefined}
                />
              </label>
              <label>
                Low-stock threshold
                <input
                  name="low_stock"
                  type="number"
                  required
                  min="0"
                  max="1000000"
                  defaultValue={row ? Number(row.low_stock) : 5}
                />
              </label>
            </div>
            <Options
              name="image"
              label="Catalog image"
              items={mediaOptions}
              current={row ? value(row, 'image') : undefined}
            />
            <TextField name="alt" label="Image description" row={row} max={120} />
            <CheckField name="active" label="Visible in marketplace" row={row} fallback />
            <CheckField name="featured" label="Feature on home page" row={row} />
            {!row && (
              <p className="hint">New products start at zero stock. Add stock under Inventory.</p>
            )}
          </>
        )}
        {section === 'categories' && (
          <>
            <TextField name="name" label="Category name" row={row} max={60} />
            <Options
              name="icon"
              label="Category icon"
              items={icons.map((i) => ({ id: i, name: i }))}
              current={row ? value(row, 'icon') : undefined}
            />
          </>
        )}
        {section === 'inventory' && (
          <>
            <Query query={products}>
              {(items) => (
                <Options
                  name="productId"
                  label="Product"
                  items={items}
                  current={row ? value(row, 'id') : undefined}
                />
              )}
            </Query>
            <label>
              Stock change (+ or −)
              <input name="delta" type="number" min="-1000000" max="1000000" required />
            </label>
            <TextField name="reason" label="Reason" max={150} />
          </>
        )}
        {section === 'articles' && (
          <>
            <TextField name="title" label="Article title" row={row} max={120} />
            <TextField name="category" label="Topic" row={row} max={60} />
            <TextField name="summary" label="Summary" row={row} max={240} area />
            <TextField name="body" label="Article body" row={row} max={10000} area />
            <Options
              name="image"
              label="Cover image"
              items={mediaOptions}
              current={row ? value(row, 'image') : undefined}
            />
            <Query query={products}>
              {(items) => (
                <Options
                  name="products"
                  label="Recommended products"
                  items={items}
                  current={JSON.parse(String(row?.products_json ?? '[]')) as string[]}
                  multiple
                />
              )}
            </Query>
            <CheckField name="published" label="Published" row={row} />
          </>
        )}
        <button
          className="button primary"
          disabled={
            mutation.isPending ||
            (section === 'products' && !categories.data) ||
            (['inventory', 'articles'].includes(section) && !products.data)
          }
        >
          Save changes
        </button>
      </form>
    </Dialog>
  );
}
function AdminRecords({ section }: { section: Section }) {
  const [page, setPage] = useState(0);
  const result = useData<Row[]>('/admin/' + section + '?offset=' + page * 40);
  const stock = useData<Row[]>('/admin/products', section === 'inventory');
  const client = useQueryClient();
  const notify = useNotify();
  const session = useSession();
  const [editor, setEditor] = useState<Row | null>();
  const [confirm, setConfirm] = useState<{
    title: string;
    path: string;
    method: string;
    data?: unknown;
  }>();
  const update = useMutation({
    mutationFn: ({ path, method, data }: { path: string; method: string; data?: unknown }) =>
      api(path, method, data),
    onSuccess: () => {
      void client.invalidateQueries();
      setConfirm(undefined);
      notify('Changes saved.');
    },
    onError: (e) => notify(errorMessage(e), true),
  });
  const editColumn: Column = {
    label: 'Actions',
    render: (r) => (
      <div className="actions">
        <button className="text-button" onClick={() => setEditor(r)}>
          Edit
        </button>
        {(section !== 'products' || !!r.active) && (
          <button
            className="text-button"
            onClick={() =>
              setConfirm({
                title: section === 'products' ? 'Archive product?' : 'Remove this record?',
                path: '/admin/' + section + '/' + r.id,
                method: 'DELETE',
              })
            }
          >
            {section === 'products' ? 'Archive' : 'Remove'}
          </button>
        )}
      </div>
    ),
  };
  const columns: Partial<Record<Section, Column[]>> = {
    products: [
      col('Name', 'name'),
      { label: 'Price', render: (r) => money(Number(r.price)) },
      col('In stock', 'stock'),
      { label: 'Visibility', render: (r) => (r.active ? 'Active' : 'Archived') },
      editColumn,
    ],
    categories: [col('Name', 'name'), col('Icon', 'icon'), editColumn],
    inventory: [col('Product', 'name'), col('Change', 'delta'), col('Reason', 'reason'), when],
    orders: [orderColumn, col('Recipient', 'recipient'), orderStatus, totalColumn, when],
    customers: [
      col('Name', 'name'),
      col('Email', 'email'),
      ...(session.data?.demo
        ? []
        : [
            {
              label: 'Actions',
              render: (r: Row) => (
                <button
                  className="text-button"
                  onClick={() =>
                    setConfirm({
                      title: 'Revoke active sessions?',
                      path: '/admin/customers/' + r.id,
                      method: 'PATCH',
                      data: { revokeSessions: true },
                    })
                  }
                >
                  Revoke sessions
                </button>
              ),
            },
          ]),
    ],
    reviews: [
      col('Product', 'product'),
      col('Reviewer', 'name'),
      col('Rating', 'rating'),
      col('Review', 'body'),
      col('Status', 'status'),
      {
        label: 'Moderation',
        render: (r) => (
          <div className="actions">
            {['published', 'hidden']
              .filter((s) => s !== r.status)
              .map((s) => (
                <button
                  className="text-button"
                  key={s}
                  disabled={update.isPending}
                  onClick={() =>
                    update.mutate({
                      path: '/admin/reviews',
                      method: 'PATCH',
                      data: { status: s, productId: r.product_id, userId: r.user_id },
                    })
                  }
                >
                  {s === 'published' ? 'Publish' : 'Hide'}
                </button>
              ))}
          </div>
        ),
      },
    ],
    articles: [
      col('Title', 'title'),
      col('Topic', 'category'),
      { label: 'Visibility', render: (r) => (r.published ? 'Published' : 'Draft') },
      editColumn,
    ],
    audit: [when, col('Administrator', 'name'), col('Action', 'action'), col('Target', 'target')],
  };
  const label = navigation.find((n) => n[0] === section)?.[1];
  const add = {
    products: 'Add product',
    categories: 'Add category',
    inventory: 'Adjust stock',
    articles: 'Add article',
  }[section as 'products' | 'categories' | 'inventory' | 'articles'];
  return (
    <>
      <PageHeading title={label ?? 'Management'} />
      {add && (
        <button className="button primary admin-add" onClick={() => setEditor(null)}>
          {add}
        </button>
      )}
      {section === 'inventory' && (
        <section className="admin-stock">
          <h2>Current stock</h2>
          <Query query={stock}>
            {(rows) => (
              <Table
                rows={rows}
                columns={[
                  col('Product', 'name'),
                  col('In stock', 'stock'),
                  col('Low threshold', 'low_stock'),
                  {
                    label: 'Actions',
                    render: (r) => (
                      <button className="text-button" onClick={() => setEditor(r)}>
                        Adjust
                      </button>
                    ),
                  },
                ]}
              />
            )}
          </Query>
          <h2>Movement history</h2>
        </section>
      )}
      <Query query={result}>
        {(rows) => (
          <>
            <Table rows={rows} columns={columns[section] ?? []} />
            <Pager page={page} length={rows.length} size={40} change={setPage} />
          </>
        )}
      </Query>
      {editor !== undefined && (
        <RecordEditor
          section={section}
          row={editor ?? undefined}
          close={() => setEditor(undefined)}
        />
      )}
      {confirm && (
        <Dialog title={confirm.title} close={() => setConfirm(undefined)}>
          <button
            className="button danger"
            onClick={() => update.mutate(confirm)}
            disabled={update.isPending}
          >
            Confirm change
          </button>
        </Dialog>
      )}
    </>
  );
}
const nextStatus: Record<OrderStatus, OrderStatus[]> = {
  placed: ['packed', 'cancelled'],
  packed: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};
function AdminOrder({ id }: { id: string }) {
  const query = useData<OrderDetail>('/admin/orders/' + id);
  const client = useQueryClient();
  const notify = useNotify();
  const [confirm, setConfirm] = useState<OrderStatus>();
  const update = useMutation({
    mutationFn: (status: OrderStatus) => api('/admin/orders/' + id, 'PATCH', { status }),
    onSuccess: () => {
      setConfirm(undefined);
      void client.invalidateQueries();
      notify('Order updated.');
    },
    onError: (e) => notify(errorMessage(e), true),
  });
  return (
    <>
      <Link className="back" to="/admin/orders">
        <ArrowLeft size={16} /> Orders
      </Link>
      <PageHeading title={orderLabel(id)} />
      <Query query={query}>
        {({ order, items, history }) => (
          <div className="order-layout">
            <section className="panel">
              <h2>Order summary</h2>
              <p>
                {order.recipient}
                <br />
                {order.shipping_address}
              </p>
              <ul className="plain-list">
                {items.map((i) => (
                  <li className="order-item" key={i.product_id}>
                    {i.name}
                    <span>
                      {i.quantity} × {money(i.price)}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="total">
                Total <strong>{money(order.total)}</strong>
              </p>
            </section>
            <section className="panel">
              <h2>Order status</h2>
              <Status status={order.status} />
              <ol className="timeline">
                {history.map((h, i) => (
                  <li key={i}>
                    {statusText[h.status]} <small>{date(h.created_at)}</small>
                  </li>
                ))}
              </ol>
              <div className="actions">
                {nextStatus[order.status].map((s) => (
                  <button
                    className={'button ' + (s === 'cancelled' ? 'outline' : 'primary')}
                    key={s}
                    onClick={() => setConfirm(s)}
                  >
                    {s === 'cancelled' ? 'Cancel order' : 'Mark ' + statusText[s].toLowerCase()}
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}
      </Query>
      {confirm && (
        <Dialog
          title={'Set status to ' + statusText[confirm].toLowerCase() + '?'}
          close={() => setConfirm(undefined)}
        >
          {confirm === 'cancelled' && <p>Items will return to available stock.</p>}
          <button
            className="button primary"
            onClick={() => update.mutate(confirm)}
            disabled={update.isPending}
          >
            Update order
          </button>
        </Dialog>
      )}
    </>
  );
}
export default function Admin() {
  const { section = '', id } = useParams();
  const current = navigation.find((n) => n[0] === section)?.[0];
  return (
    <div className="admin-layout container">
      <aside>
        <nav aria-label="Administration">
          {navigation.map(([route, label, Icon]) => (
            <NavLink key={route} to={'/admin' + (route ? '/' + route : '')} end={!route}>
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <section className="admin-main">
        {current === undefined ? (
          <Empty title="Section not found" />
        ) : current === 'orders' && id ? (
          <AdminOrder id={id} />
        ) : !current || current === 'reports' ? (
          <DashboardPage key={current} report={current === 'reports'} />
        ) : (
          <AdminRecords key={current} section={current} />
        )}
      </section>
    </div>
  );
}
