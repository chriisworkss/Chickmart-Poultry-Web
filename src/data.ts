import { useQuery } from '@tanstack/react-query';

export interface Session {
  id: string;
  name: string;
  email: string;
  role: 'customer' | 'admin';
  workspace: string;
  demo: 'customer' | 'admin' | null;
  expiresAt: number | null;
}
export interface Category {
  id: string;
  name: string;
  icon: string;
}
export interface Product {
  id: string;
  category_id: string;
  category: string;
  name: string;
  description: string;
  unit: string;
  city: string;
  price: number;
  stock: number;
  featured: number;
  image: string | null;
  alt: string | null;
  rating: number | null;
  review_count: number;
}
export interface CartItem extends Product {
  quantity: number;
  active: number;
}
export interface Review {
  name: string;
  rating: number;
  body: string;
  created_at: string;
}
export interface Article {
  id: string;
  title: string;
  category: string;
  summary: string;
  body: string;
  image: string;
}
export interface Address {
  id: string;
  label: string;
  recipient: string;
  line: string;
  municipality: string;
  province: string;
  postal_code: string;
}
export type OrderStatus = 'placed' | 'packed' | 'shipped' | 'delivered' | 'cancelled';
export interface Order {
  id: string;
  status: OrderStatus;
  total: number;
  created_at: string;
  recipient?: string;
  shipping_address?: string;
}
export interface OrderDetail {
  order: Order;
  items: { product_id: string; name: string; quantity: number; price: number }[];
  history: { status: OrderStatus; created_at: string }[];
}

export const money = (n: number) =>
  new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(n / 100);
export function date(value: string) {
  const iso = value.includes('T') ? value : value.replace(' ', 'T') + 'Z';
  return new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'Asia/Manila' }).format(
    new Date(iso),
  );
}
export async function api<T>(path: string, method = 'GET', payload?: unknown): Promise<T> {
  const response = await fetch('/api' + path, {
    method,
    credentials: 'same-origin',
    ...(payload !== undefined
      ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }
      : {}),
  });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(
      data && typeof data === 'object' && 'message' in data && typeof data.message === 'string'
        ? data.message
        : 'This request could not be completed.',
    );
  return data as T;
}
export function useData<T>(path: string, enabled = true) {
  return useQuery({ queryKey: [path], queryFn: () => api<T>(path), enabled });
}
export const useSession = () => useData<Session | null>('/auth/get-session');
export const orderLabel = (id: string) =>
  id === 'demo-example'
    ? 'CM-DEMO'
    : 'CM-' + id.slice(0, id.startsWith('demo-') ? id.length : 8).toUpperCase();
