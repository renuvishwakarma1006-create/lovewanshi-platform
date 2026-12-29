import type { Enquiry, LeadSource, VehicleCategory } from '@/types';
import { lastMonths, monthKey, now } from './date';

export const SOURCE_LABEL: Record<LeadSource, string> = { website: 'Website', 'walk-in': 'Walk-in', phone: 'Phone call', whatsapp: 'WhatsApp', referral: 'Referral', facebook: 'Facebook' };
export const CAT_LABEL: Record<VehicleCategory | 'other', string> = { tractor: 'Tractors', car: 'Cars', matador: 'Matador', pickup: 'Loading Vehicles', jcb: 'JCB', harvester: 'Harvesters', other: 'Other' };

/** What a customer is interested in, as stored, in the words of the website. */
export const interestName = (s: string) => (s === 'pickup' ? 'Loading vehicle' : s);

export function enquiriesByMonth(enqs: Enquiry[], n = 6) {
  const months = lastMonths(n);
  return months.map((m) => ({ month: m, total: enqs.filter((e) => monthKey(new Date(e.createdAt)) === m).length, converted: enqs.filter((e) => monthKey(new Date(e.createdAt)) === m && e.status === 'converted').length }));
}
export function enquiriesByDay(enqs: Enquiry[], days = 30) {
  const out: { date: Date; count: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = now(); d.setDate(d.getDate() - i); d.setHours(0, 0, 0, 0);
    const e = new Date(d); e.setDate(e.getDate() + 1);
    out.push({ date: d, count: enqs.filter((x) => { const t = new Date(x.createdAt); return t >= d && t < e; }).length });
  }
  return out;
}
export function enquiriesByWeek(enqs: Enquiry[], weeks = 12) {
  const out: { label: string; count: number; converted: number }[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const end = now(); end.setDate(end.getDate() - i * 7); end.setHours(23, 59, 59);
    const start = new Date(end); start.setDate(start.getDate() - 6); start.setHours(0, 0, 0, 0);
    const inWeek = enqs.filter((x) => { const t = new Date(x.createdAt); return t >= start && t <= end; });
    out.push({ label: start.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), count: inWeek.length, converted: inWeek.filter((x) => x.status === 'converted').length });
  }
  return out;
}
export function countBy<T, K extends string>(arr: T[], key: (t: T) => K) {
  const m = {} as Record<K, number>;
  arr.forEach((x) => { const k = key(x); m[k] = (m[k] ?? 0) + 1; });
  return m;
}
export function inRange(iso: string, days: number) {
  return now().getTime() - new Date(iso).getTime() <= days * 864e5;
}
export function downloadCsv(name: string, rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}
