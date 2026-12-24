/**
 * RC Limit Management — data access.
 *
 * Every figure on screen comes from the database: rc_overview() returns the live
 * sanctioned / utilised / recovered / pending / available amounts for the accounts
 * the signed-in person may see (row-level security decides), and rc_ledger holds the
 * append-only transaction history. All writes go through rc_* database functions that
 * re-check permissions and limits. Client-side sums (statements, trends) use integer
 * paise so there is no floating-point drift.
 */
import { supabase } from '@/lib/supabase';

export type RcRole = 'owner' | 'manager' | 'employee' | 'bank';
export const rcBase = (role: RcRole) => `/app/${role}/rc`;

export interface RcAccount {
  account_id: string; partner_id: string; partner_name: string; account_name: string; account_number_last4: string | null;
  branch: string | null; product_category: string | null; status: 'active' | 'suspended' | 'closed'; valid_from: string | null; valid_to: string | null;
  low_limit_pct: number; sanctioned: number; utilized_total: number; recovered: number; pending_recovery: number; outstanding: number; available: number;
  utilization_pct: number | null; is_low: boolean; days_to_expiry: number | null; can_record: boolean; can_verify: boolean; can_manage_limits: boolean;
}
export type RcKind = 'initial_limit' | 'limit_enhancement' | 'limit_reduction' | 'limit_renewal' | 'utilization' | 'pending_recovery' | 'confirmed_recovery' | 'reversal';
export interface RcEntry {
  id: string; seq: number; txn_no: string; account_id: string; partner_id: string; kind: RcKind; amount: number; txn_date: string;
  reference: string | null; customer_ref: string | null; vehicle_ref: string | null; remarks: string | null; document_path: string | null;
  parent_id: string | null; limit_before: number | null; limit_after: number | null; valid_to_after: string | null; exception_reason: string | null;
  created_by_name: string; verified_by_name: string | null; verified_at: string | null; created_at: string;
}
export interface RcPartnerAccess { partner_id: string; partner_name: string; can_view: boolean; can_record: boolean; can_verify: boolean; can_manage_limits: boolean }
export interface RcAccessRow { id: string; partner_id: string; manager_id: string | null; employee_id: string | null; can_record: boolean; can_verify: boolean; can_manage_limits: boolean }

export const KIND_LABEL: Record<RcKind, string> = {
  initial_limit: 'Initial sanctioned limit', limit_enhancement: 'Limit enhancement', limit_reduction: 'Limit reduction', limit_renewal: 'Limit renewal',
  utilization: 'New utilisation', pending_recovery: 'Recovery (pending verification)', confirmed_recovery: 'Confirmed recovery', reversal: 'Correction / reversal',
};

// ---------------------------------------------------------------- money (integer paise)
export const toPaise = (v: number | string | null | undefined) => Math.round(Number(v ?? 0) * 100);
export const fromPaise = (p: number) => p / 100;
/** ₹ with Indian grouping (₹12,34,567 or ₹12,34,567.50). */
export function rupee(v: number | string | null | undefined) {
  const p = toPaise(v);
  const neg = p < 0; const abs = Math.abs(p);
  const s = (abs / 100).toLocaleString('en-IN', { minimumFractionDigits: abs % 100 ? 2 : 0, maximumFractionDigits: 2 });
  return `${neg ? '−' : ''}₹${s}`;
}
/** Short form for cards: ₹12.5 L, ₹1.2 Cr. */
export function rupeeShort(v: number) {
  const n = Math.abs(v); const sign = v < 0 ? '−' : '';
  if (n >= 1e7) return `${sign}₹${(n / 1e7).toFixed(2).replace(/\.?0+$/, '')} Cr`;
  if (n >= 1e5) return `${sign}₹${(n / 1e5).toFixed(2).replace(/\.?0+$/, '')} L`;
  return rupee(v);
}
/** Parse what a person typed ("1,50,000.5") into a 2-decimal number, or null. */
export function parseAmount(s: string): number | null {
  const t = s.replace(/[,\s₹]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Number(t);
}

// ---------------------------------------------------------------- reads
const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
export async function fetchOverview(): Promise<RcAccount[]> {
  const { data, error } = await supabase.rpc('rc_overview');
  if (error) throw error;
  return ((data ?? []) as RcAccount[]).map((a) => ({
    ...a, low_limit_pct: num(a.low_limit_pct), sanctioned: num(a.sanctioned), utilized_total: num(a.utilized_total), recovered: num(a.recovered),
    pending_recovery: num(a.pending_recovery), outstanding: num(a.outstanding), available: num(a.available), utilization_pct: a.utilization_pct === null ? null : num(a.utilization_pct),
  }));
}
export async function fetchMyAccess(): Promise<RcPartnerAccess[]> {
  const { data, error } = await supabase.rpc('rc_my_access');
  if (error) throw error;
  return (data ?? []) as RcPartnerAccess[];
}
export async function fetchLedger(accountId?: string): Promise<RcEntry[]> {
  let q = supabase.from('rc_ledger').select('*').order('seq', { ascending: false }).limit(5000);
  if (accountId) q = q.eq('account_id', accountId);
  const { data, error } = await q;
  if (error) throw error;
  return ((data ?? []) as RcEntry[]).map((e) => ({ ...e, amount: num(e.amount), limit_before: e.limit_before === null ? null : num(e.limit_before), limit_after: e.limit_after === null ? null : num(e.limit_after) }));
}
export async function fetchAccessRows(): Promise<RcAccessRow[]> {
  const { data, error } = await supabase.from('rc_access').select('*');
  if (error) throw error;
  return (data ?? []) as RcAccessRow[];
}
export async function fetchRcActivity(limit = 300) {
  const { data, error } = await supabase.from('finance_audit_log').select('id, table_name, action, actor_name, partner_id, new_data, old_data, created_at')
    .like('table_name', 'rc_%').order('created_at', { ascending: false }).limit(limit);
  if (error) throw error;
  return (data ?? []) as { id: number; table_name: string; action: string; actor_name: string | null; partner_id: string | null; new_data: Record<string, unknown> | null; old_data: Record<string, unknown> | null; created_at: string }[];
}

// ---------------------------------------------------------------- entry state
export function entryState(e: RcEntry, all: RcEntry[]): { reversedBy?: RcEntry; confirmedBy?: RcEntry; label: string; tone: 'green' | 'amber' | 'red' | 'gray' | 'navy' } {
  const reversedBy = all.find((x) => x.kind === 'reversal' && x.parent_id === e.id);
  const confirmedBy = e.kind === 'pending_recovery' ? all.find((x) => x.kind === 'confirmed_recovery' && x.parent_id === e.id) : undefined;
  if (e.kind === 'reversal') return { label: 'Correction', tone: 'gray' };
  if (reversedBy) return { reversedBy, label: e.kind === 'pending_recovery' ? 'Rejected' : 'Reversed', tone: 'red' };
  if (e.kind === 'pending_recovery') return confirmedBy ? { confirmedBy, label: 'Verified', tone: 'green' } : { label: 'Awaiting verification', tone: 'amber' };
  if (e.kind === 'confirmed_recovery') return { label: 'Verified', tone: 'green' };
  return { label: 'Recorded', tone: 'navy' };
}

/** Effect of one entry on the outstanding amount and the sanctioned limit (paise). Reversals undo their parent. */
function effect(e: RcEntry, byId: Map<string, RcEntry>): { out: number; sanc: number | null } {
  const a = toPaise(e.amount);
  switch (e.kind) {
    case 'utilization': return { out: a, sanc: null };
    case 'confirmed_recovery': return { out: -a, sanc: null };
    case 'initial_limit': case 'limit_enhancement': case 'limit_reduction': case 'limit_renewal': return { out: 0, sanc: toPaise(e.limit_after) };
    case 'reversal': {
      const p = e.parent_id ? byId.get(e.parent_id) : undefined;
      if (!p) return { out: 0, sanc: null };
      if (p.kind === 'utilization') return { out: -toPaise(p.amount), sanc: null };
      if (p.kind === 'confirmed_recovery') return { out: toPaise(p.amount), sanc: null };
      if (p.kind === 'pending_recovery') return { out: 0, sanc: null };
      return { out: 0, sanc: toPaise(e.limit_after) };
    }
    default: return { out: 0, sanc: null };
  }
}

export interface StatementLine { entry: RcEntry; change: number; utilised: number; recovered: number; pending: number; outstanding: number; sanctioned: number; available: number }
export interface Statement { from: string; to: string; opening: { outstanding: number; sanctioned: number }; lines: StatementLine[]; closing: { outstanding: number; sanctioned: number; available: number }; totals: { utilised: number; recovered: number; pendingRecorded: number } }
/** Statement for one account between two dates (inclusive), with running balances (rupees). */
export function buildStatement(entries: RcEntry[], from: string, to: string): Statement {
  const asc = [...entries].sort((a, b) => a.seq - b.seq);
  const byId = new Map(asc.map((e) => [e.id, e]));
  let out = 0; let sanc = 0;
  for (const e of asc) if (e.txn_date < from) { const f = effect(e, byId); out += f.out; if (f.sanc !== null) sanc = f.sanc; }
  const opening = { outstanding: fromPaise(out), sanctioned: fromPaise(sanc) };
  const lines: StatementLine[] = []; let tu = 0; let tr = 0; let tp = 0;
  for (const e of asc.filter((x) => x.txn_date >= from && x.txn_date <= to).sort((a, b) => (a.txn_date === b.txn_date ? a.seq - b.seq : a.txn_date < b.txn_date ? -1 : 1))) {
    const f = effect(e, byId); out += f.out; if (f.sanc !== null) sanc = f.sanc;
    const u = e.kind === 'utilization' ? f.out : 0;
    const r = e.kind === 'confirmed_recovery' ? toPaise(e.amount) : 0;
    const p = e.kind === 'pending_recovery' ? toPaise(e.amount) : 0;
    tu += u; tr += r; tp += p;
    lines.push({ entry: e, change: fromPaise(f.out), utilised: fromPaise(u), recovered: fromPaise(r), pending: fromPaise(p), outstanding: fromPaise(out), sanctioned: fromPaise(sanc), available: fromPaise(sanc - out) });
  }
  return { from, to, opening, lines, closing: { outstanding: fromPaise(out), sanctioned: fromPaise(sanc), available: fromPaise(sanc - out) }, totals: { utilised: fromPaise(tu), recovered: fromPaise(tr), pendingRecorded: fromPaise(tp) } };
}

/** Utilisation and confirmed recoveries per month (rupees), net of reversals, for the last `months` months. */
export function monthlyTrend(entries: RcEntry[], months = 6) {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const keys: string[] = [];
  const d = new Date(); d.setDate(1);
  for (let i = months - 1; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); keys.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`); }
  const util = new Map(keys.map((k) => [k, 0])); const rec = new Map(keys.map((k) => [k, 0]));
  for (const e of entries) {
    const k = e.txn_date.slice(0, 7);
    const add = (m: Map<string, number>, p: number) => { if (m.has(k)) m.set(k, m.get(k)! + p); };
    if (e.kind === 'utilization') add(util, toPaise(e.amount));
    if (e.kind === 'confirmed_recovery') add(rec, toPaise(e.amount));
    if (e.kind === 'reversal' && e.parent_id) {
      const p = byId.get(e.parent_id);
      if (p?.kind === 'utilization') add(util, -toPaise(p.amount));
      if (p?.kind === 'confirmed_recovery') add(rec, -toPaise(p.amount));
    }
  }
  return { keys, utilisation: keys.map((k) => fromPaise(util.get(k)!)), recovered: keys.map((k) => fromPaise(rec.get(k)!)) };
}

// ---------------------------------------------------------------- writes
const rpc = async <T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> => {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data as T;
};
export interface RecordInput {
  account: string; kind: Exclude<RcKind, 'initial_limit'>; amount: number | null; date: string; reference?: string; customer?: string; vehicle?: string;
  remarks?: string; document?: string | null; parent?: string | null; validTo?: string | null; exceptionReason?: string | null; clientKey: string;
}
export const rcRecord = (i: RecordInput) => rpc<string>('rc_record', {
  p_account: i.account, p_kind: i.kind, p_amount: i.amount, p_txn_date: i.date, p_reference: i.reference || null, p_customer_ref: i.customer || null,
  p_vehicle_ref: i.vehicle || null, p_remarks: i.remarks || null, p_document: i.document || null, p_parent: i.parent || null, p_valid_to: i.validTo || null,
  p_exception_reason: i.exceptionReason || null, p_client_key: i.clientKey,
});
export const rcCreateAccount = (i: { partner: string; name: string; limit: number; date: string; last4?: string; branch?: string; category?: string; validFrom?: string | null; validTo?: string | null; lowPct?: number; reference?: string; remarks?: string; document?: string | null; clientKey: string }) =>
  rpc<string>('rc_create_account', {
    p_partner: i.partner, p_name: i.name, p_limit: i.limit, p_txn_date: i.date, p_last4: i.last4 || null, p_branch: i.branch || null, p_category: i.category || null,
    p_valid_from: i.validFrom || null, p_valid_to: i.validTo || null, p_low_pct: i.lowPct ?? 10, p_reference: i.reference || null, p_remarks: i.remarks || null, p_document: i.document || null, p_client_key: i.clientKey,
  });
export const rcUpdateAccount = (i: { account: string; name: string; last4: string; branch: string; category: string; validFrom: string | null; lowPct: number; status: string; reason?: string }) =>
  rpc('rc_update_account', { p_account: i.account, p_name: i.name, p_last4: i.last4, p_branch: i.branch, p_category: i.category, p_valid_from: i.validFrom, p_low_pct: i.lowPct, p_status: i.status, p_reason: i.reason || null });
export const rcSetAccess = (partner: string, who: { manager?: string; employee?: string }, grant: boolean, rights: { record?: boolean; verify?: boolean; limits?: boolean } = {}) =>
  rpc('rc_set_access', { p_partner: partner, p_manager: who.manager ?? null, p_employee: who.employee ?? null, p_grant: grant, p_can_record: !!rights.record, p_can_verify: !!rights.verify, p_can_manage_limits: !!rights.limits });

/** Upload a supporting document to the private rc-documents bucket. Returns the stored path. */
export async function uploadRcDocument(partnerId: string, accountId: string | null, file: File): Promise<string> {
  if (file.size > 10 * 1024 * 1024) throw new Error('The document must be smaller than 10 MB.');
  if (!/^(application\/pdf|image\/(jpeg|png|webp))$/.test(file.type)) throw new Error('Upload a PDF, JPG, PNG or WebP file.');
  const ext = file.type === 'application/pdf' ? 'pdf' : file.type.split('/')[1].replace('jpeg', 'jpg');
  const path = `${partnerId}/${accountId ?? 'new'}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from('rc-documents').upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(/row-level security|not authorized|403/i.test(error.message) ? 'You are not authorised to upload documents for this finance partner.' : 'Upload failed. Please try again.');
  return path;
}
export async function openRcDocument(path: string) {
  const { data, error } = await supabase.storage.from('rc-documents').createSignedUrl(path, 300);
  if (error || !data) throw new Error('You cannot open this document.');
  window.open(data.signedUrl, '_blank', 'noopener');
}

export function rcError(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e ?? '');
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Could not reach the server. Check your internet connection and try again.';
  if (/permission denied|row-level security/i.test(m)) return 'You are not authorised to do that.';
  return m.replace(/^.*?ERROR:\s*/, '') || 'Something went wrong. Please try again.';
}
