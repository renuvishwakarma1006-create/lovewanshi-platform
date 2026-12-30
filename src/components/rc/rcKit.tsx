/** Small pieces shared by the RC screens and forms. */
import type { ReactNode } from 'react';
import { cn } from '@/lib/format';
import { fromPaise, rupee, toPaise, type RcAccount, type RcCategory, type RcPartnerAccess, type RcProduct, type RcSettlement, type RcEntry } from '@/services/rc';

export interface RcData { accounts: RcAccount[]; ledger: RcEntry[]; access: RcPartnerAccess[]; settlements: RcSettlement[]; categories: RcCategory[]; products: RcProduct[] }
export const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); // India date
export const thisMonth = () => today().slice(0, 7);
/** The next 1st of a month: every RC limit is full again on that day. */
export const nextRenewal = () => { const [y, m] = today().split('-').map(Number); return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`; };
export const monthText = (d: string) => new Date(`${d.slice(0, 7)}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
export const FILES = 'application/pdf,image/jpeg,image/png,image/webp';

export const Row = ({ k, v }: { k: string; v: ReactNode }) => <div className="flex justify-between gap-3 sm:block"><dt className="text-ink-faint">{k}</dt><dd className="font-medium text-ink">{v}</dd></div>;

export function Effect({ label, before, after }: { label: string; before: number; after: number }) {
  const changed = toPaise(before) !== toPaise(after);
  return <div className={cn('rounded-xl border p-3', changed ? 'border-gold-300 bg-gold-50' : 'border-line')}><p className="text-xs text-ink-faint">{label}</p><p className="text-sm tabular-nums">{rupee(before)} → <b className={after < 0 ? 'text-red-600' : ''}>{rupee(after)}</b></p></div>;
}

/** The categories an account may be used for; none chosen means all of them. */
export const coveredBy = (a: RcAccount, all: RcCategory[]) => (a.category_ids.length ? all.filter((c) => a.category_ids.includes(c.id)) : all.filter((c) => c.active));
/** Why nothing can be used from this account today, or ''. The database checks it again. */
export function blocked(a: RcAccount, on = today()) {
  if (a.status === 'closed') return 'This RC is closed.';
  if (a.status === 'suspended') return 'This RC is suspended.';
  if (a.valid_to && a.valid_to < on) return 'This RC limit has expired. Renew it first.';
  if (a.valid_from && a.valid_from > on) return 'This RC limit has not started yet.';
  return '';
}
/** What can still be used: the available limit and the overdraft the owner has allowed. */
export const usable = (a: RcAccount) => fromPaise(toPaise(a.available) + toPaise(a.overdraft_limit));

/** What stands in the list “DSA code”: the code, and the name of the RC. */
export const dsaText = (a: RcAccount) => [a.facility_ref, a.account_name].filter(Boolean).join(' · ');
/** Finance partner first, then the RC account. Both lists hold only what the person may use. */
export const partnersOf = (accounts: RcAccount[]) => [...new Map(accounts.map((a) => [a.partner_id, a.partner_name])).entries()];
