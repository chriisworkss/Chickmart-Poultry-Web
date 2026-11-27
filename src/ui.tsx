import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import type { UseQueryResult } from '@tanstack/react-query';

const Notify = createContext<(message: string, error?: boolean) => void>(() => {});
export const useNotify = () => useContext(Notify);
export function Notifications({ children }: { children: ReactNode }) {
  const [toast, set] = useState<{ message: string; error: boolean; id: number }>();
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => set(undefined), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  return (
    <Notify.Provider value={(message, error = false) => set({ message, error, id: Date.now() })}>
      {children}
      {toast && (
        <div
          className={'toast ' + (toast.error ? 'toast-error' : '')}
          role={toast.error ? 'alert' : 'status'}
        >
          {toast.error ? <AlertCircle /> : <CheckCircle2 />}
          {toast.message}
          <button className="icon" aria-label="Dismiss notification" onClick={() => set(undefined)}>
            <X size={18} />
          </button>
        </div>
      )}
    </Notify.Provider>
  );
}
export function ErrorNotice({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="notice error" role="alert">
      <AlertCircle size={20} />
      <span>{message}</span>
      {retry && (
        <button className="text-button" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}
export function Query<T>({
  query,
  children,
  grid = false,
}: {
  query: UseQueryResult<T, Error>;
  children: (data: T) => ReactNode;
  grid?: boolean;
}) {
  if (query.isPending)
    return (
      <div aria-label="Loading" aria-busy="true" className={grid ? 'product-grid' : ''}>
        {Array.from({ length: grid ? 4 : 1 }, (_, i) => (
          <div key={i} className="skeleton" />
        ))}
      </div>
    );
  if (query.isError)
    return <ErrorNotice message={query.error.message} retry={() => void query.refetch()} />;
  return children(query.data);
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      {children}
    </div>
  );
}
export function PageHeading({
  tag,
  title,
  children,
}: {
  tag?: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <header className="page-heading">
      {tag && <p className="eyebrow">{tag}</p>}
      <h1>{title}</h1>
      {children && <div className="heading-note">{children}</div>}
    </header>
  );
}
export function Dialog({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      requestAnimationFrame(() => {
        if (previous instanceof HTMLElement && previous.isConnected)
          previous.focus({ preventScroll: true });
      });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button className="icon" onClick={close} aria-label="Close">
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function Pager({
  page,
  length,
  size,
  change,
}: {
  page: number;
  length: number;
  size: number;
  change: (page: number) => void;
}) {
  if (!page && length < size) return null;
  return (
    <nav className="pager" aria-label="Pagination">
      <button className="button outline" disabled={!page} onClick={() => change(page - 1)}>
        Previous
      </button>
      <span>Page {page + 1}</span>
      <button className="button outline" disabled={length < size} onClick={() => change(page + 1)}>
        Next
      </button>
    </nav>
  );
}
export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong.';
