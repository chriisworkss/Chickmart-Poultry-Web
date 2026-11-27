import { Component, lazy, Suspense, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, CircleUserRound, Heart, Menu, ShoppingBag, X } from 'lucide-react';
import { Account, Addresses, Cart, OrderPage, Orders } from './Account';
import { AuthPage, DemoDialog } from './Auth';
import { api, useData, useSession, type CartItem } from './data';
import { ArticlePage, Home, Hub, Marketplace, ProductPage, Wishlist } from './Marketplace';
import { Empty, ErrorNotice, Notifications, Query, errorMessage, useNotify } from './ui';
import './styles.css';

const Admin = lazy(() => import('./Admin'));
const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 15000 } } });
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="container section">
        <ErrorNotice
          message="This page could not be displayed."
          retry={() => window.location.reload()}
        />
      </main>
    ) : (
      this.props.children
    );
  }
}
function Require({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  const session = useSession();
  return (
    <Query query={session}>
      {(user) =>
        !user ? (
          <div className="container section">
            <Empty title="Sign in to continue">
              <Link className="button primary" to="/login">
                Sign in
              </Link>
            </Empty>
          </div>
        ) : admin && user.role !== 'admin' ? (
          <div className="container section">
            <Empty title="Administrator access required">
              <Link to="/market" className="button primary">
                Return to marketplace
              </Link>
            </Empty>
          </div>
        ) : (
          children
        )
      }
    </Query>
  );
}
function Brand() {
  return (
    <Link className="brand" to="/">
      <img src="/media/chickicon.png" alt="" />
      <span>
        Chick<span>Mart</span>{' '}
        <small>POULTRY MARKETPLACE</small>
      </span>
    </Link>
  );
}
function App() {
  const session = useSession();
  const cart = useData<CartItem[]>('/cart', !!session.data);
  const [menu, setMenu] = useState(false);
  const [demo, setDemo] = useState<'start' | 'reset'>();
  const nav = useNavigate();
  const qc = useQueryClient();
  const notify = useNotify();
  const [signing, setSigning] = useState(false);
  async function signOut(showDemo = false) {
    setSigning(true);
    try {
      await api('/auth/sign-out', 'POST', {});
      qc.removeQueries();
      await qc.invalidateQueries();
      setMenu(false);
      nav('/');
      if (showDemo) setDemo('start');
      else notify('Signed out.');
    } catch (e) {
      notify(errorMessage(e), true);
    } finally {
      setSigning(false);
    }
  }
  function openDemo() {
    if (session.data?.demo) void signOut(true);
    else setDemo('start');
  }
  return (
    <>
      <a href="#main" className="skip">
        Skip to content
      </a>
      <header className="site-header">
        <div className="container header-inner">
          <Brand />
          <button
            className="icon hamburger"
            aria-label={menu ? 'Close navigation' : 'Open navigation'}
            aria-expanded={menu}
            aria-controls="site-nav"
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
          <nav
            id="site-nav"
            aria-label="Main"
            className={menu ? 'nav open' : 'nav'}
            onClick={() => setMenu(false)}
          >
            <NavLink to="/" end>
              Home
            </NavLink>
            <NavLink to="/market">Marketplace</NavLink>
            <NavLink to="/learn">Knowledge Hub</NavLink>
            {session.data?.role === 'admin' && <NavLink to="/admin">Admin portal</NavLink>}
          </nav>
          <div className="header-actions">
            {session.data ? (
              <>
                <Link to="/wishlist" className="icon wishlist-icon" aria-label="Wishlist">
                  <Heart size={21} />
                </Link>
                <Link to="/account" className="icon" aria-label="My account">
                  <CircleUserRound size={22} />
                </Link>
              </>
            ) : (
              <Link className="header-sign" to="/login" aria-label="Sign in">
                <CircleUserRound size={20} />
                <span>Sign in</span>
              </Link>
            )}
            <Link className="icon cart-icon" to="/cart" aria-label="Shopping cart">
              <ShoppingBag size={22} />
              {!!cart.data?.length && (
                <small>{cart.data.reduce((a, b) => a + b.quantity, 0)}</small>
              )}
            </Link>
            {session.data ? (
              <button
                className="button outline header-demo"
                disabled={signing}
                onClick={() => void signOut()}
              >
                Sign out
              </button>
            ) : (
              <button className="button primary header-demo" onClick={openDemo}>
                Explore demo <ArrowUpRight size={15} />
              </button>
            )}
          </div>
        </div>
      </header>
      {session.data?.demo && (
        <div className="demo-strip">
          <div className="container">
            <span>
              <strong>{session.data.demo === 'admin' ? 'Administrator' : 'Customer'} demo</strong> ·
              Private workspace · Expires in one hour
            </span>
            <div>
              <button disabled={signing} onClick={openDemo}>
                Switch experience
              </button>
              <button onClick={() => setDemo('reset')}>Reset demo</button>
            </div>
          </div>
        </div>
      )}
      <main id="main" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Home openDemo={openDemo} />} />
          <Route path="/market" element={<Marketplace />} />
          <Route path="/products/:id" element={<ProductPage />} />
          <Route path="/learn" element={<Hub />} />
          <Route path="/learn/:id" element={<ArticlePage />} />
          <Route path="/login" element={<AuthPage key="login" />} />
          <Route path="/register" element={<AuthPage key="register" register />} />
          <Route
            path="/cart"
            element={
              <Require>
                <Cart />
              </Require>
            }
          />
          <Route
            path="/wishlist"
            element={
              <Require>
                <Wishlist />
              </Require>
            }
          />
          <Route
            path="/account"
            element={
              <Require>
                <Account />
              </Require>
            }
          />
          <Route
            path="/account/addresses"
            element={
              <Require>
                <Addresses />
              </Require>
            }
          />
          <Route
            path="/account/orders"
            element={
              <Require>
                <Orders />
              </Require>
            }
          />
          <Route
            path="/account/orders/:id"
            element={
              <Require>
                <OrderPage />
              </Require>
            }
          />
          <Route
            path="/admin/:section?/:id?"
            element={
              <Require admin>
                <Suspense
                  fallback={
                    <div className="container section" aria-busy="true">
                      <div className="skeleton" />
                    </div>
                  }
                >
                  <Admin />
                </Suspense>
              </Require>
            }
          />
          <Route
            path="*"
            element={
              <div className="container section">
                <Empty title="Page not found">
                  <Link className="button primary" to="/">
                    Back home
                  </Link>
                </Empty>
              </div>
            }
          />
        </Routes>
      </main>
      <footer>
        <div className="container footer-inner">
          <div>
            <Brand />
            <p>A poultry marketplace and learning hub inspired by Philippine growers.</p>
          </div>
          <nav aria-label="Footer">
            <Link to="/market">Marketplace</Link>
            <Link to="/learn">Knowledge Hub</Link>
            <button onClick={openDemo}>Explore demo</button>
          </nav>
        </div>
        <div className="container footer-base">
          <span>ChickMart · Portfolio demonstration</span>
          <span>PHP · Philippines</span>
        </div>
      </footer>
      {demo && <DemoDialog reset={demo === 'reset'} close={() => setDemo(undefined)} />}
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <Boundary>
    <BrowserRouter>
      <QueryClientProvider client={client}>
        <Notifications>
          <App />
        </Notifications>
      </QueryClientProvider>
    </BrowserRouter>
  </Boundary>,
);
