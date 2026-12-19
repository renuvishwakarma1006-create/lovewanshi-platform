export function inr(n: number, compact = false) {
  if (compact) {
    if (n >= 1e7) return `₹${(n / 1e7).toFixed(n % 1e7 === 0 ? 0 : 2)} Cr`;
    if (n >= 1e5) return `₹${(n / 1e5).toFixed(n % 1e5 === 0 ? 0 : 1)} L`;
    if (n >= 1e3) return `₹${(n / 1e3).toFixed(0)}K`;
  }
  return '₹' + n.toLocaleString('en-IN');
}
export const num = (n: number) => n.toLocaleString('en-IN');
export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
export const initials = (name: string) => name.replace(/[^\p{L}\s]/gu, ' ').split(/\s+/).filter(Boolean).map((p) => p[0]).slice(0, 2).join('').toUpperCase() || '?';
export const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;
export const title = (s: string) => s.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
export const isValidMobile = (s: string) => /^[6-9]\d{9}$/.test(s.replace(/\D/g, '').slice(-10));
export const fmtPhone = (s: string) => {
  const d = s.replace(/\D/g, '').slice(-10);
  return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : s;
};
