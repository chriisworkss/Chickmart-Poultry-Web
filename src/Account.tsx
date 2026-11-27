import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2, Heart, MapPin, Package, Trash2 } from 'lucide-react';
import {
  api,
  date,
  money,
  orderLabel,
  useData,
  useSession,
  type Address,
  type CartItem,
  type Order,
  type OrderDetail,
} from './data';
import { Dialog, Empty, errorMessage, PageHeading, Pager, Query, useNotify } from './ui';

export const statusText = {
  placed: 'Placed',
  packed: 'Packed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};
export function Status({ status }: { status: Order['status'] }) {
  return <span className={'status status-' + status}>{statusText[status]}</span>;
}
function AccountNav() {
  return (
    <nav className="account-nav" aria-label="Account">
      <Link to="/account">Overview</Link>
      <Link to="/account/orders">Orders</Link>
      <Link to="/account/addresses">Addresses</Link>
      <Link to="/wishlist">Wishlist</Link>
    </nav>
  );
}
export function Account() {
  const session = useSession();
  const notify = useNotify();
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: (name: string) => api('/profile', 'PATCH', { name }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['/auth/get-session'] });
      notify('Profile updated.');
    },
    onError: (e) => notify(errorMessage(e), true),
  });
  return (
    <section className="container section interior">
      <PageHeading tag="YOUR ACCOUNT" title={'Hello, ' + (session.data?.name ?? 'grower')}>
        Manage your profile, delivery addresses and orders.
      </PageHeading>
      <AccountNav />
      <div className="account-grid">
        <Link to="/account/orders">
          <Package />
          <strong>Order history</strong>
          <span>Track purchases and delivery status.</span>
        </Link>
        <Link to="/account/addresses">
          <MapPin />
          <strong>Addresses</strong>
          <span>Manage saved delivery addresses.</span>
        </Link>
        <Link to="/wishlist">
          <Heart />
          <strong>Wishlist</strong>
          <span>Revisit products you saved.</span>
        </Link>
      </div>
      <form
        className="panel form-stack narrow"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(String(new FormData(e.currentTarget).get('name')));
        }}
      >
        <h2>Profile details</h2>
        <label>
          Name
          <input name="name" defaultValue={session.data?.name} required maxLength={80} />
        </label>
        {session.data?.email && (
          <label>
            Email address
            <input value={session.data.email} readOnly type="email" />
          </label>
        )}
        <button className="button primary" disabled={save.isPending}>
          Save profile
        </button>
      </form>
    </section>
  );
}
const addressFields = [
  ['label', 'Address label', 40],
  ['recipient', 'Recipient name', 80],
  ['line', 'Street address', 160],
  ['municipality', 'City or municipality', 80],
  ['province', 'Province', 80],
  ['postal_code', 'Postal code', 4],
] as const;
export function Addresses() {
  const query = useData<Address[]>('/addresses');
  const notify = useNotify();
  const client = useQueryClient();
  const [edit, setEdit] = useState<Address | null>();
  const [remove, setRemove] = useState<Address>();
  const update = useMutation({
    mutationFn: ({ method, id, payload }: { method: string; id?: string; payload?: unknown }) =>
      api('/addresses' + (id ? '/' + id : ''), method, payload),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['/addresses'] });
      setEdit(undefined);
      setRemove(undefined);
      notify('Addresses updated.');
    },
    onError: (e) => notify(errorMessage(e), true),
  });
  return (
    <section className="container section interior">
      <PageHeading title="Delivery addresses" />
      <AccountNav />
      <button className="button primary" onClick={() => setEdit(null)}>
        Add address
      </button>
      <Query query={query}>
        {(data) =>
          data.length ? (
            <div className="address-grid">
              {data.map((a) => (
                <div className="panel" key={a.id}>
                  <h3>{a.label}</h3>
                  <p>
                    {a.recipient}
                    <br />
                    {a.line}
                    <br />
                    {a.municipality}, {a.province} {a.postal_code}
                  </p>
                  <div className="actions">
                    <button className="button outline" onClick={() => setEdit(a)}>
                      Edit
                    </button>
                    <button className="button subtle" onClick={() => setRemove(a)}>
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <Empty title="No addresses yet" />
          )
        }
      </Query>
      {edit !== undefined && (
        <Dialog title={edit ? 'Edit address' : 'Add address'} close={() => setEdit(undefined)}>
          <form
            className="form-stack"
            onSubmit={(e) => {
              e.preventDefault();
              update.mutate({
                method: edit ? 'PATCH' : 'POST',
                id: edit?.id,
                payload: Object.fromEntries(new FormData(e.currentTarget)),
              });
            }}
          >
            {addressFields.map(([key, label, max]) => (
              <label key={key}>
                {label}
                <input
                  name={key}
                  defaultValue={edit?.[key]}
                  required
                  maxLength={max}
                  pattern={key === 'postal_code' ? '[0-9]{4}' : undefined}
                  inputMode={key === 'postal_code' ? 'numeric' : undefined}
                />
              </label>
            ))}
            <button className="button primary" disabled={update.isPending}>
              Save address
            </button>
          </form>
        </Dialog>
      )}
      {remove && (
        <Dialog title="Remove this address?" close={() => setRemove(undefined)}>
          <p>{remove.label} will be removed from your address book.</p>
          <button
            className="button danger"
            disabled={update.isPending}
            onClick={() => update.mutate({ method: 'DELETE', id: remove.id })}
          >
            Remove address
          </button>
        </Dialog>
      )}
    </section>
  );
}
function CartLine({
  item,
  onUpdate,
  busy,
  remove,
}: {
  item: CartItem;
  onUpdate: (q: number) => void;
  busy: boolean;
  remove: () => void;
}) {
  return (
    <li className="cart-line">
      <img src={item.image ?? '/media/chickicon.png'} alt="" />
      <div>
        <Link to={'/products/' + item.id}>
          <strong>{item.name}</strong>
        </Link>
        <p>
          {money(item.price)} / {item.unit}
        </p>
        {(!item.active || item.stock < item.quantity) && (
          <small className="field-error">Quantity unavailable. {item.stock} in stock.</small>
        )}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onUpdate(Number(new FormData(e.currentTarget).get('quantity')));
        }}
      >
        <label className="quantity">
          Quantity
          <input
            type="number"
            name="quantity"
            defaultValue={item.quantity}
            min="1"
            max={Math.min(99, item.stock)}
            required
          />
        </label>
        <button className="text-button" disabled={busy || !item.active || !item.stock}>
          Update
        </button>
      </form>
      <strong>{money(item.price * item.quantity)}</strong>
      <button aria-label={'Remove ' + item.name} className="icon" onClick={remove}>
        <Trash2 size={19} />
      </button>
    </li>
  );
}
export function Cart() {
  const cart = useData<CartItem[]>('/cart');
  const addresses = useData<Address[]>('/addresses');
  const nav = useNavigate();
  const notify = useNotify();
  const client = useQueryClient();
  const key = useRef(crypto.randomUUID());
  const [checkout, setCheckout] = useState<{ addressId: string; expectedTotal: number }>();
  const update = useMutation({
    mutationFn: ({ id, q }: { id: string; q?: number }) =>
      api('/cart/' + id, q ? 'PUT' : 'DELETE', q ? { quantity: q } : undefined),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['/cart'] });
      notify('Cart updated.');
    },
    onError: (e) => notify(errorMessage(e), true),
  });
  const order = useMutation({
    mutationFn: () => api<{ id: string }>('/checkout', 'POST', { ...checkout, key: key.current }),
    onSuccess: (data) => {
      void client.invalidateQueries();
      setCheckout(undefined);
      nav('/account/orders/' + data.id + '?confirmed=1');
    },
    onError: (e) => {
      notify(errorMessage(e), true);
      setCheckout(undefined);
      void client.invalidateQueries({ queryKey: ['/cart'] });
    },
  });
  function confirm(e: FormEvent<HTMLFormElement>, total: number) {
    e.preventDefault();
    setCheckout({
      addressId: String(new FormData(e.currentTarget).get('address')),
      expectedTotal: total,
    });
  }
  return (
    <section className="container section interior">
      <PageHeading title="Shopping cart">
        Review your items before placing a simulated order.
      </PageHeading>
      <Query query={cart}>
        {(data) => {
          const total = data.reduce((sum, row) => sum + row.price * row.quantity, 0);
          return data.length ? (
            <div className="cart-layout">
              <ul className="panel plain-list">
                {data.map((item) => (
                  <CartLine
                    item={item}
                    key={item.id + ':' + item.quantity}
                    onUpdate={(q) => update.mutate({ id: item.id, q })}
                    busy={update.isPending}
                    remove={() => update.mutate({ id: item.id })}
                  />
                ))}
              </ul>
              <div className="panel">
                <h2>Order summary</h2>
                <p className="total">
                  Total <strong>{money(total)}</strong>
                </p>
                <p className="hint">
                  Portfolio checkout. No payment is collected and nothing is shipped.
                </p>
                <Query query={addresses}>
                  {(items) =>
                    items.length ? (
                      <form className="form-stack" onSubmit={(e) => confirm(e, total)}>
                        <label>
                          Delivery address
                          <select name="address" required>
                            {items.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.label} · {a.municipality}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button
                          className="button primary"
                          disabled={data.some((item) => !item.active || item.stock < item.quantity)}
                        >
                          Review demo order <ArrowRight size={16} />
                        </button>
                      </form>
                    ) : (
                      <Link className="button outline" to="/account/addresses">
                        Add a delivery address
                      </Link>
                    )
                  }
                </Query>
              </div>
            </div>
          ) : (
            <Empty title="Your cart is empty">
              <Link className="button primary" to="/market">
                Shop marketplace
              </Link>
            </Empty>
          );
        }}
      </Query>
      {checkout && (
        <Dialog
          title="Place this demo order?"
          close={() => {
            if (!order.isPending) setCheckout(undefined);
          }}
        >
          <p>
            Order total {money(checkout.expectedTotal)}. This updates your order history and
            available stock.
          </p>
          <button
            className="button primary"
            disabled={order.isPending}
            onClick={() => order.mutate()}
          >
            {order.isPending ? 'Placing order…' : 'Place demo order'}
          </button>
        </Dialog>
      )}
    </section>
  );
}
export function Orders() {
  const [page, setPage] = useState(0);
  const query = useData<Order[]>('/orders?offset=' + page * 30);
  return (
    <section className="container section interior">
      <PageHeading title="Order history" />
      <AccountNav />
      <Query query={query}>
        {(data) => (
          <>
            {data.length ? (
              <div className="panel order-list">
                {data.map((o) => (
                  <Link to={'/account/orders/' + o.id} key={o.id}>
                    <strong>{orderLabel(o.id)}</strong>
                    <span>{date(o.created_at)}</span>
                    <Status status={o.status} />
                    <strong>{money(o.total)}</strong>
                    <ArrowRight size={16} />
                  </Link>
                ))}
              </div>
            ) : (
              <Empty title="No orders yet">
                <Link className="button primary" to="/market">
                  Shop marketplace
                </Link>
              </Empty>
            )}
            <Pager page={page} length={data.length} size={30} change={setPage} />
          </>
        )}
      </Query>
    </section>
  );
}
export function OrderPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const query = useData<OrderDetail>('/orders/' + id);
  return (
    <section className="container section interior">
      <Link className="back" to="/account/orders">
        ← Order history
      </Link>
      <PageHeading title={'Order ' + orderLabel(id ?? '')} />
      <Query query={query}>
        {({ order, items, history }) => (
          <>
            {params.get('confirmed') && (
              <div role="status" className="notice">
                <CheckCircle2 /> Demo order placed.
              </div>
            )}
            <div className="order-layout">
              <section className="panel">
                <h2>Items</h2>
                <ul className="plain-list">
                  {items.map((item) => (
                    <li className="order-item" key={item.product_id}>
                      <Link to={'/products/' + item.product_id}>{item.name}</Link>
                      <span>
                        {item.quantity} × {money(item.price)}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="total">
                  Total <strong>{money(order.total)}</strong>
                </p>
                <p>
                  {order.recipient}
                  <br />
                  {order.shipping_address}
                </p>
              </section>
              <section className="panel">
                <h2>Order tracking</h2>
                <Status status={order.status} />
                <ol className="timeline">
                  {history.map((h, i) => (
                    <li key={i}>
                      <strong>{statusText[h.status]}</strong>
                      <small>{date(h.created_at)}</small>
                    </li>
                  ))}
                </ol>
              </section>
            </div>
          </>
        )}
      </Query>
    </section>
  );
}
