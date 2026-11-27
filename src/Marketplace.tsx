import { useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  BookOpen,
  ChevronRight,
  Heart,
  MapPin,
  PackageCheck,
  ShoppingBag,
  Sprout,
  Star,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  api,
  money,
  useData,
  useSession,
  type Article,
  type CartItem,
  type Category,
  type Product,
  type Review,
} from './data';
import { Empty, errorMessage, PageHeading, Pager, Query, useNotify } from './ui';

const arrow = <ArrowRight size={18} />;
const knownImage = (image: string | null) => image ?? '/media/chickicon.png';
export function ProductCard({ p }: { p: Product }) {
  const session = useSession();
  const client = useQueryClient();
  const notify = useNotify();
  const wishlist = useData<Product[]>('/wishlist', !!session.data);
  const saved = wishlist.data?.some((item) => item.id === p.id);
  const toggle = useMutation({
    mutationFn: () => api('/wishlist/' + p.id, saved ? 'DELETE' : 'PUT', saved ? undefined : {}),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['/wishlist'] });
      notify(saved ? 'Removed from wishlist.' : 'Saved to wishlist.');
    },
    onError: (e) => notify(errorMessage(e), true),
  });
  return (
    <article className="product-card">
      <div className="product-art">
        <Link to={'/products/' + p.id} tabIndex={-1} aria-hidden="true">
          <img loading="lazy" src={knownImage(p.image)} alt="" />
        </Link>
        <span className={'stock ' + (p.stock <= 0 ? 'out' : p.stock <= 5 ? 'low' : '')}>
          {p.stock <= 0 ? 'Out of stock' : p.stock <= 5 ? 'Low stock' : 'In stock'}
        </span>
        {session.data ? (
          <button
            className={'favorite ' + (saved ? 'saved' : '')}
            type="button"
            aria-label={(saved ? 'Remove from wishlist: ' : 'Save to wishlist: ') + p.name}
            aria-pressed={!!saved}
            disabled={toggle.isPending}
            onClick={() => toggle.mutate()}
          >
            <Heart size={18} />
          </button>
        ) : (
          <Link to="/login" className="favorite" aria-label={'Sign in to save ' + p.name}>
            <Heart size={18} />
          </Link>
        )}
      </div>
      <div className="product-info">
        <div className="product-meta">
          <span>{p.category}</span>
          {p.review_count > 0 && (
            <span>
              <Star size={13} /> {p.rating} ({p.review_count})
            </span>
          )}
        </div>
        <h3>
          <Link to={'/products/' + p.id}>{p.name}</Link>
        </h3>
        <small>
          <MapPin size={14} />
          {p.city}
        </small>
        <div className="product-bottom">
          <div>
            <strong>{money(p.price)}</strong>
            <span> / {p.unit}</span>
          </div>
          <Link className="product-link" to={'/products/' + p.id} aria-label={'View ' + p.name}>
            {arrow}
          </Link>
        </div>
      </div>
    </article>
  );
}
function ProductGrid({ items }: { items: Product[] }) {
  return (
    <div className="product-grid">
      {items.map((p) => (
        <ProductCard key={p.id} p={p} />
      ))}
    </div>
  );
}
export function Home({ openDemo }: { openDemo: () => void }) {
  const categories = useData<Category[]>('/categories');
  const products = useData<Product[]>('/products');
  const articles = useData<Article[]>('/articles');
  return (
    <>
      <section className="container hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <div className="hero-kicker">
            <Sprout size={17} /> THE PHILIPPINE POULTRY MARKETPLACE
          </div>
          <h1 id="hero-title">
            From the farm.
            <br /> <em>For your flock.</em>
          </h1>
          <p>
            Find farm-fresh poultry, quality feeds, and the essentials to grow a healthy flock, all
            in one place.
          </p>
          <div className="hero-actions">
            <Link className="button primary" to="/market">
              Shop marketplace {arrow}
            </Link>
            <button className="button outline" onClick={openDemo}>
              Explore demo
            </button>
          </div>
          <a href="#categories" className="hero-down">
            <ArrowDown size={17} /> Browse categories
          </a>
        </div>
        <div className="hero-photo">
          <img src="/media/native.jpg" alt="A native hen in a sunlit Philippine farm grove" />
          <div className="photo-caption">
            <MapPin size={16} /> Inspired by Philippine small farms
          </div>
        </div>
      </section>
      <div className="trust">
        <div className="container trust-grid">
          <span>
            <Sprout /> Philippine farm listings
          </span>
          <span>
            <PackageCheck /> Stock you can check
          </span>
          <span>
            <BookOpen /> Practical poultry guides
          </span>
          <span>
            <ShieldCheck /> Simulated checkout
          </span>
        </div>
      </div>
      <section id="categories" className="container section">
        <div className="section-head">
          <div>
            <p className="eyebrow">FIND YOUR FARM ESSENTIALS</p>
            <h2>Shop by category</h2>
          </div>
          <Link to="/market">All products {arrow}</Link>
        </div>
        <Query query={categories}>
          {(data) => (
            <div className="category-grid">
              {data.map((c) => (
                <Link to={'/market?category=' + c.id} key={c.id}>
                  <img alt="" src={'/media/' + c.icon} />
                  <strong>{c.name}</strong>
                </Link>
              ))}
            </div>
          )}
        </Query>
      </section>
      <section className="featured">
        <div className="container section">
          <div className="section-head">
            <div>
              <p className="eyebrow">FROM THE MARKETPLACE</p>
              <h2>Featured products</h2>
            </div>
            <Link to="/market">Browse marketplace {arrow}</Link>
          </div>
          <Query query={products} grid>
            {(data) =>
              data.filter((p) => p.featured).length ? (
                <ProductGrid items={data.filter((p) => p.featured).slice(0, 4)} />
              ) : (
                <Empty title="No featured products yet" />
              )
            }
          </Query>
        </div>
      </section>
      <section className="container section">
        <div className="section-head">
          <div>
            <p className="eyebrow">THE POULTRY KNOWLEDGE HUB</p>
            <h2>Learn as you grow</h2>
          </div>
          <Link to="/learn">Read the guides {arrow}</Link>
        </div>
        <Query query={articles}>{(data) => <Articles items={data.slice(0, 3)} />}</Query>
      </section>
    </>
  );
}
export function Marketplace() {
  const [params, setParams] = useSearchParams();
  const [term, setTerm] = useState(params.get('q') ?? '');
  const page = Number(params.get('page') ?? 0) || 0;
  const query = new URLSearchParams(params);
  query.delete('page');
  query.set('offset', String(page * 24));
  const products = useData<Product[]>('/products?' + query.toString());
  const categories = useData<Category[]>('/categories');
  function filter(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  }
  return (
    <section className="container section interior">
      <PageHeading tag="THE CHICKMART MARKET" title="Marketplace">
        Browse Philippine poultry, feed, and farm essentials.
      </PageHeading>
      <div className="filterbar">
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            filter('q', term.trim());
          }}
        >
          <Search size={18} />
          <input
            aria-label="Search products"
            placeholder="Search products"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
          <button className="button primary">Search</button>
        </form>
        <Query query={categories}>
          {(data) => (
            <select
              aria-label="Product category"
              value={params.get('category') ?? ''}
              onChange={(e) => filter('category', e.target.value)}
            >
              <option value="">All categories</option>
              {data.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </Query>
        <select
          aria-label="Sort products"
          value={params.get('sort') ?? ''}
          onChange={(e) => filter('sort', e.target.value)}
        >
          <option value="">Featured first</option>
          <option value="price">Price low to high</option>
          <option value="price-desc">Price high to low</option>
          <option value="newest">Newest first</option>
        </select>
        <label className="check">
          <input
            type="checkbox"
            checked={params.get('available') === '1'}
            onChange={(e) => filter('available', e.target.checked ? '1' : '')}
          />{' '}
          In stock only
        </label>
      </div>
      <Query query={products} grid>
        {(data) => (
          <>
            {data.length ? (
              <ProductGrid items={data} />
            ) : (
              <Empty title="No matching products">
                <button
                  className="button outline"
                  onClick={() => {
                    setTerm('');
                    setParams({});
                  }}
                >
                  Clear filters
                </button>
              </Empty>
            )}
            <Pager
              page={page}
              length={data.length}
              size={24}
              change={(n) => filter('page', n ? String(n) : '')}
            />
          </>
        )}
      </Query>
    </section>
  );
}
export function ProductPage() {
  const { id } = useParams();
  const session = useSession();
  const cart = useData<CartItem[]>('/cart', !!session.data);
  const query = useData<{ product: Product; reviews: Review[] }>('/products/' + id);
  const [quantity, setQuantity] = useState(1);
  const notify = useNotify();
  const client = useQueryClient();
  const add = useMutation({
    mutationFn: () =>
      api('/cart/' + id, 'PUT', {
        quantity: quantity + (cart.data?.find((p) => p.id === id)?.quantity ?? 0),
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['/cart'] });
      notify('Added to your cart.');
    },
    onError: (e) => notify(errorMessage(e), true),
  });
  const review = useMutation({
    mutationFn: ({ rating, body }: { rating: number; body: string }) =>
      api('/reviews/' + id, 'PUT', { rating, body }),
    onSuccess: () => notify('Review sent for moderation.'),
    onError: (e) => notify(errorMessage(e), true),
  });
  function submitReview(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    review.mutate({ rating: Number(fields.get('rating')), body: String(fields.get('body')) });
  }
  return (
    <section className="container section interior">
      <Link className="back" to="/market">
        Marketplace <ChevronRight size={15} />
      </Link>
      <Query query={query}>
        {({ product: p, reviews }) => (
          <>
            <div className="detail">
              <img className="detail-image" src={knownImage(p.image)} alt={p.alt ?? p.name} />
              <div>
                <PageHeading tag={p.category} title={p.name} />
                <p className="location">
                  <MapPin size={17} /> {p.city}
                </p>
                <p>{p.description}</p>
                <p className="detail-price">
                  {money(p.price)} <small>/ {p.unit}</small>
                </p>
                <p className="availability">
                  {p.stock > 0 ? p.stock + ' available' : 'Out of stock'}
                </p>
                {session.data ? (
                  <div className="actions">
                    <label className="quantity">
                      Quantity
                      <input
                        type="number"
                        min="1"
                        max={Math.min(p.stock, 99)}
                        value={quantity}
                        onChange={(e) => setQuantity(Number(e.target.value))}
                      />
                    </label>
                    <button
                      className="button primary"
                      disabled={
                        p.stock <= 0 ||
                        quantity < 1 ||
                        quantity > p.stock ||
                        !Number.isInteger(quantity) ||
                        add.isPending ||
                        !cart.data
                      }
                      onClick={() => add.mutate()}
                    >
                      <ShoppingBag size={18} /> Add to cart
                    </button>
                    <Link className="button outline" to="/cart">
                      View cart
                    </Link>
                  </div>
                ) : (
                  <Link className="button primary" to="/login">
                    Sign in to shop {arrow}
                  </Link>
                )}
              </div>
            </div>
            <div className="reviews">
              <h2>Customer reviews</h2>
              {reviews.length ? (
                <ul className="plain-list">
                  {reviews.map((r, i) => (
                    <li key={i}>
                      <strong>
                        {r.name} · {r.rating}/5
                      </strong>
                      <p>{r.body}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No published reviews yet.</p>
              )}
              {session.data && (
                <form className="form-stack review-form" onSubmit={submitReview}>
                  <h3>Review your purchase</h3>
                  <label>
                    Rating
                    <select name="rating">
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option value={n} key={n}>
                          {n} / 5
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Your review
                    <textarea name="body" required maxLength={1200} />
                  </label>
                  <button className="button primary" disabled={review.isPending}>
                    Submit review
                  </button>
                </form>
              )}
            </div>
          </>
        )}
      </Query>
    </section>
  );
}
export function Wishlist() {
  const query = useData<Product[]>('/wishlist');
  return (
    <section className="container section interior">
      <PageHeading title="Wishlist" />
      <Query query={query} grid>
        {(data) =>
          data.length ? (
            <ProductGrid items={data} />
          ) : (
            <Empty title="Your wishlist is empty">
              <Link className="button primary" to="/market">
                Browse marketplace
              </Link>
            </Empty>
          )
        }
      </Query>
    </section>
  );
}
function Articles({ items }: { items: Article[] }) {
  return (
    <div className="article-grid">
      {items.map((a) => (
        <article key={a.id} className="article-card">
          <Link to={'/learn/' + a.id}>
            <img src={a.image} alt="" loading="lazy" />
            <div>
              <p className="eyebrow">{a.category}</p>
              <h3>{a.title}</h3>
              <p>{a.summary}</p>
              <span>Read guide {arrow}</span>
            </div>
          </Link>
        </article>
      ))}
    </div>
  );
}
export function Hub() {
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(0);
  const query = useData<Article[]>(
    '/articles?' + new URLSearchParams({ q, category, offset: String(page * 24) }),
  );
  const categories = useData<{ name: string }[]>('/article-categories');
  return (
    <section className="container section interior">
      <PageHeading tag="THE CHICKMART FIELD GUIDE" title="Poultry Knowledge Hub">
        Practical reading for your first flock and your next season.
      </PageHeading>
      <div className="filterbar">
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            setQ(term);
            setPage(0);
          }}
        >
          <Search size={18} />
          <input
            aria-label="Search guides"
            placeholder="Search guides"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
          <button className="button primary">Search</button>
        </form>
        <Query query={categories}>
          {(data) => (
            <select
              aria-label="Guide category"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All topics</option>
              {data.map((c) => (
                <option key={c.name}>{c.name}</option>
              ))}
            </select>
          )}
        </Query>
      </div>
      <Query query={query} grid>
        {(data) => (
          <>
            {data.length ? <Articles items={data} /> : <Empty title="No guides found" />}
            <Pager page={page} length={data.length} size={24} change={setPage} />
          </>
        )}
      </Query>
    </section>
  );
}
export function ArticlePage() {
  const { id } = useParams();
  const query = useData<{ article: Article; recommendations: Product[] }>('/articles/' + id);
  return (
    <article className="container section interior">
      <Link className="back" to="/learn">
        Knowledge Hub <ChevronRight size={15} />
      </Link>
      <Query query={query}>
        {({ article: a, recommendations }) => (
          <>
            <div className="article-detail">
              <PageHeading tag={a.category} title={a.title}>
                {a.summary}
              </PageHeading>
              <img src={a.image} alt="" />
              <div className="prose">
                {a.body.split(/\n\s*\n/).map((p, i) => (
                  <p key={i}>{p.trim()}</p>
                ))}
              </div>
            </div>
            {recommendations.length > 0 && (
              <section className="section">
                <h2>Suggested supplies</h2>
                <ProductGrid items={recommendations} />
              </section>
            )}
          </>
        )}
      </Query>
    </article>
  );
}
