import { describe, expect, it } from 'vitest';
import { date, money, orderLabel } from '../src/data';

describe('Philippine display conventions', () => {
  it('formats integer centavos without passing floating-point prices between layers', () => {
    expect(money(28501)).toBe('₱285.01');
    expect(money(100025)).toBe('₱1,000.25');
  });
  it('renders UTC database timestamps in Philippine time', () => {
    expect(date('2026-11-27 17:12:00')).toContain('28');
  });
  it('presents a compact order reference while preserving the full route key', () => {
    expect(orderLabel('7f0a234b-dda0-4ee1-8bf2-d21821dc461a')).toBe('CM-7F0A234B');
    expect(orderLabel('demo-example')).toBe('CM-DEMO');
  });
});
