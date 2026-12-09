const DASH = '—';

export const pct = (x, digits = 2) => (x == null ? DASH : `${(x * 100).toFixed(digits)}%`);

export const int = (n) => (n == null ? DASH : Math.round(n).toLocaleString('en-US'));

export const compact = (n) =>
  n == null ? DASH : new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n);

export const ms = (n) => (n == null ? 'no data' : `${int(n)} ms`);

export const usd = (n, digits = 2) => {
  if (n == null) return DASH;
  const s = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return n < 0 ? `−$${s}` : `$${s}`;
};

export const times = (r) => (r == null ? DASH : `${r.toFixed(1)}×`);

// "↑ 79%" / "↓ 6%" / "↑ 3.2×" for a this-week / last-week ratio.
export const change = (r) => {
  if (r == null) return DASH;
  const p = Math.round(Math.abs(r - 1) * 100);
  if (p === 0) return 'flat';
  if (r >= 2) return `↑ ${r.toFixed(1)}×`;
  return `${r > 1 ? '↑' : '↓'} ${p}%`;
};

export const shortDate = (d) =>
  d ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : DASH;

export const dateSpan = (from, to) => `${shortDate(from)} – ${shortDate(to)}`;
