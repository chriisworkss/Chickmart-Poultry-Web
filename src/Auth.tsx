import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ArrowRight, LayoutDashboard, ShoppingBasket } from 'lucide-react';
import { api, useData, useSession } from './data';
import { Dialog, errorMessage, ErrorNotice, PageHeading, Query, useNotify } from './ui';

interface Turnstile {
  render(el: HTMLElement, options: Record<string, unknown>): string;
  remove(id: string): void;
  reset(id: string): void;
}
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}
let widgetScript: Promise<void> | undefined;
function loadWidget() {
  if (window.turnstile) return Promise.resolve();
  widgetScript ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      widgetScript = undefined;
      script.remove();
      reject(new Error('Could not load verification.'));
    };
    document.head.appendChild(script);
  });
  return widgetScript;
}
function Challenge({
  siteKey,
  action,
  onToken,
  attempt,
}: {
  siteKey: string;
  action: string;
  onToken: (s: string) => void;
  attempt: number;
}) {
  const element = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!siteKey) return;
    let mounted = true;
    let id: string | undefined;
    loadWidget()
      .then(() => {
        if (mounted && element.current)
          id = window.turnstile?.render(element.current, {
            sitekey: siteKey,
            action,
            callback: onToken,
            'expired-callback': () => onToken(''),
            'error-callback': () => {
              onToken('');
              setFailed(true);
            },
            theme: 'light',
            size: element.current.clientWidth < 300 ? 'compact' : 'flexible',
          });
      })
      .catch(() => {
        if (mounted) setFailed(true);
      });
    return () => {
      mounted = false;
      if (id !== undefined) window.turnstile?.remove(id);
    };
  }, [siteKey, action, onToken, attempt]);
  return (
    <>
      {siteKey && <div ref={element} />}{' '}
      {failed && (
        <ErrorNotice message="Could not load verification. Refresh the page and try again." />
      )}
    </>
  );
}
export function DemoDialog({ close, reset = false }: { close: () => void; reset?: boolean }) {
  const config = useData<{ turnstileSiteKey: string }>('/config');
  const nav = useNavigate();
  const client = useQueryClient();
  const notify = useNotify();
  const [token, setToken] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  async function start(mode?: 'customer' | 'admin') {
    setBusy(true);
    try {
      const result = await api<{ mode: string }>(reset ? '/demo/reset' : '/demo', 'POST', {
        mode,
        token,
      });
      client.removeQueries();
      await client.invalidateQueries();
      close();
      nav(result.mode === 'admin' ? '/admin' : '/market');
      notify(reset ? 'Your demo has been reset.' : 'Your private demo is ready.');
    } catch (e) {
      notify(errorMessage(e), true);
      setToken('');
      setAttempt((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title={reset ? 'Reset your demo?' : 'Explore the ChickMart demo'} close={close}>
      <p>
        {reset
          ? 'Start again with the original fictional data. Changes in your current demo will be deleted.'
          : 'Choose an experience. Your one-hour workspace contains fictional data and is private to this session.'}
      </p>
      <Query query={config}>
        {({ turnstileSiteKey }) => (
          <>
            <Challenge
              siteKey={turnstileSiteKey}
              action="demo"
              onToken={setToken}
              attempt={attempt}
            />
            {reset ? (
              <button
                className="button primary"
                disabled={busy || (!!turnstileSiteKey && !token)}
                onClick={() => void start()}
              >
                Reset workspace
              </button>
            ) : (
              <div className="demo-choices">
                <button
                  disabled={busy || (!!turnstileSiteKey && !token)}
                  onClick={() => void start('customer')}
                >
                  <ShoppingBasket />
                  <span>
                    <strong>Customer experience</strong>
                    <small>Shop, check out and track orders.</small>
                  </span>
                  <ArrowRight size={17} />
                </button>
                <button
                  disabled={busy || (!!turnstileSiteKey && !token)}
                  onClick={() => void start('admin')}
                >
                  <LayoutDashboard />
                  <span>
                    <strong>Administrator experience</strong>
                    <small>Manage products, inventory and orders.</small>
                  </span>
                  <ArrowRight size={17} />
                </button>
              </div>
            )}
          </>
        )}
      </Query>
    </Dialog>
  );
}
const authSchema = z.object({
  name: z.string().trim().max(80),
  email: z.email(),
  password: z.string().min(12, 'Use at least 12 characters.').max(128),
});
export function AuthPage({ register = false }: { register?: boolean }) {
  const client = useQueryClient();
  const session = useSession();
  const config = useData<{ turnstileSiteKey: string }>('/config');
  const nav = useNavigate();
  const notify = useNotify();
  const [token, setToken] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const form = useForm<z.infer<typeof authSchema>>({
    resolver: zodResolver(authSchema),
    defaultValues: { name: '', email: '', password: '' },
  });
  if (session.data) return <Navigate to="/account" replace />;
  function submit(event: FormEvent<HTMLFormElement>) {
    void form.handleSubmit(async (data) => {
      if (register && data.name.length < 2) {
        form.setError('name', { message: 'Enter your name.' });
        return;
      }
      setError('');
      try {
        await api('/auth/' + (register ? 'sign-up' : 'sign-in') + '/email', 'POST', {
          email: data.email,
          password: data.password,
          ...(register ? { name: data.name } : {}),
          token,
        });
        await client.invalidateQueries();
        nav('/account');
        notify(register ? 'Your account is ready.' : 'Welcome back.');
      } catch (e) {
        setError(errorMessage(e));
        setToken('');
        setAttempt((n) => n + 1);
      }
    })(event);
  }
  return (
    <div className="container auth-page">
      <div className="auth-image" aria-hidden="true" />
      <section className="auth-form">
        <PageHeading
          title={register ? 'Create an account' : 'Welcome back'}
          tag="YOUR CHICKMART ACCOUNT"
        />
        <Query query={config}>
          {({ turnstileSiteKey }) => (
            <form className="form-stack" onSubmit={submit}>
              {register && (
                <label>
                  Name
                  <input autoComplete="name" {...form.register('name')} />
                  {form.formState.errors.name && (
                    <small className="field-error">{form.formState.errors.name.message}</small>
                  )}
                </label>
              )}
              <label>
                Email address
                <input type="email" autoComplete="email" {...form.register('email')} />
                {form.formState.errors.email && (
                  <small className="field-error">{form.formState.errors.email.message}</small>
                )}
              </label>
              <label>
                Password
                <input
                  type="password"
                  autoComplete={register ? 'new-password' : 'current-password'}
                  {...form.register('password')}
                />
                {form.formState.errors.password && (
                  <small className="field-error">{form.formState.errors.password.message}</small>
                )}
              </label>
              <Challenge
                siteKey={turnstileSiteKey}
                action={register ? 'register' : 'login'}
                onToken={setToken}
                attempt={attempt}
              />
              {error && <ErrorNotice message={error} />}
              <button
                className="button primary"
                disabled={form.formState.isSubmitting || (!!turnstileSiteKey && !token)}
              >
                {register ? 'Create account' : 'Sign in'}
              </button>
            </form>
          )}
        </Query>
        <p>
          {register ? 'Already have an account?' : 'New to ChickMart?'}{' '}
          <Link to={register ? '/login' : '/register'}>
            {register ? 'Sign in' : 'Create an account'}
          </Link>
        </p>
      </section>
    </div>
  );
}
