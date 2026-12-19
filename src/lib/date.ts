/**
 * The demo runs on a fixed "demo clock" so the scripted data (e.g. the Ram Sharma
 * callback on Monday 11:00 AM) is always consistent. It is the upcoming (or current)
 * Monday at 09:30 local time. Phase 2: replace DEMO_NOW with `new Date()`.
 */
function computeDemoNow() {
  const d = new Date();
  d.setHours(9, 30, 0, 0);
  // scripts/generate-seed.ts anchors the database seed to today instead of the next Monday
  if ((globalThis as { __LW_SEED_TODAY__?: boolean }).__LW_SEED_TODAY__) return d;
  const day = d.getDay(); // 0 Sun .. 6 Sat
  const add = day === 1 ? 0 : (8 - day) % 7;
  d.setDate(d.getDate() + add);
  return d;
}
export const DEMO_NOW = computeDemoNow();
let realClock = false;
/** Live mode runs on the real clock; demo mode keeps the fixed demo clock. */
export function enableRealClock() { realClock = true; }
export const isRealClock = () => realClock;
export const now = () => (realClock ? new Date() : new Date(DEMO_NOW));

export function daysAgo(n: number, h = 10, m = 0) {
  const d = now();
  d.setDate(d.getDate() - n);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}
export function daysAhead(n: number, h = 10, m = 0) {
  return daysAgo(-n, h, m);
}
export function monthKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
/** last n month keys, oldest first */
export function lastMonths(n: number) {
  const out: string[] = [];
  const d = now();
  d.setDate(1);
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(d);
    x.setMonth(d.getMonth() - i);
    out.push(monthKey(x));
  }
  return out;
}
export function monthLabel(key: string, long = false) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleString('en-IN', { month: long ? 'long' : 'short', year: long ? 'numeric' : undefined });
}
export function isSameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
export function isToday(iso: string) {
  return isSameDay(new Date(iso), now());
}
export function fmtDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  return new Date(iso).toLocaleDateString('en-IN', opts);
}
export function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();
}
export function fmtDateTime(iso: string) {
  return `${fmtDate(iso, { day: 'numeric', month: 'short' })}, ${fmtTime(iso)}`;
}
export function fmtWeekday(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', { weekday: 'long' });
}
export function relTime(iso: string) {
  const diff = (now().getTime() - new Date(iso).getTime()) / 1000;
  const abs = Math.abs(diff);
  const fut = diff < 0;
  const f = (v: number, u: string) => (fut ? `in ${v}${u}` : `${v}${u} ago`);
  if (abs < 60) return 'just now';
  if (abs < 3600) return f(Math.round(abs / 60), 'm');
  if (abs < 86400) return f(Math.round(abs / 3600), 'h');
  if (abs < 86400 * 30) return f(Math.round(abs / 86400), 'd');
  return fmtDate(iso);
}
export function toInputDate(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function toInputTime(iso: string) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
export function fromInputs(date: string, time: string) {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = (time || '10:00').split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm).toISOString();
}
