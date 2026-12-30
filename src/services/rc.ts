/**
 * RC Limit Management — data access.
 *
 * Every figure on screen comes from the database: rc_overview() returns the live
 * sanctioned / utilized / recovered / pending / available amounts for the accounts
 * the signed-in person may see (row-level security decides), and rc_ledger holds the
 * append-only transaction history. All writes go through rc_* database functions that
 * re-check permissions and limits. Every limit is full again on the 1st of the month: an entry counts only in its own month. A settlement (rc_settlements) changes the figures only through the ledger. Client-side sums (statements, trends) use integer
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
  facility_ref: string | null; category_ids: string[]; product_ids: string[]; interest_rate: number | null; repayment_terms: string | null;
  overdraft_limit: number; held_amount: number; internal_notes: string | null;
}
export interface RcCategory { id: string; name: string; sort: number; active: boolean }
export interface RcProduct { id: string; category_id: string; name: string; active: boolean }
export interface RcDocument { id: string; account_id: string; name: string; path: string; created_by_name: string; created_at: string }
export type RcSettlementStatus = 'draft' | 'submitted' | 'under_verification' | 'partially_settled' | 'settled' | 'rejected' | 'disputed' | 'restored';
export interface RcSettlement {
  id: string; settlement_no: string; account_id: string; partner_id: string; amount: number; payment_date: string; reference: string | null; remarks: string | null; document_path: string | null;
  status: RcSettlementStatus; verified_amount: number; restored_amount: number; last_note: string | null; entry_id: string | null; created_by: string | null; created_by_name: string; created_at: string;
  verified_by_name: string | null; restored_by_name: string | null;
}
export interface RcSettlementEvent { id: number; settlement_id: string; action: string; status: RcSettlementStatus; amount: number | null; note: string | null; actor_name: string; created_at: string }
export type RcStep = 'start' | 'confirm' | 'dispute' | 'restore' | 'confirm_restore' | 'reject';
export const SETTLEMENT_LABEL: Record<RcSettlementStatus, string> = {
  draft: 'Draft', submitted: 'Submitted', under_verification: 'Under verification', partially_settled: 'Partly confirmed', settled: 'Confirmed', rejected: 'Rejected', disputed: 'Disputed', restored: 'Available again',
};
export const settlementOpen = (s: RcSettlement) => !['draft', 'rejected', 'restored'].includes(s.status);
export type RcKind = 'initial_limit' | 'limit_enhancement' | 'limit_reduction' | 'limit_renewal' | 'utilization' | 'pending_recovery' | 'confirmed_recovery' | 'reversal';
/** monthly_renewal is not stored: the screens show it on the 1st of every month, when the full limit is available again. */
export type RcLineKind = RcKind | 'monthly_renewal';
export interface RcEntry {
  id: string; seq: number; txn_no: string; account_id: string; partner_id: string; kind: RcLineKind; amount: number; txn_date: string;
  reference: string | null; customer_ref: string | null; vehicle_ref: string | null; remarks: string | null; document_path: string | null;
  parent_id: string | null; limit_before: number | null; limit_after: number | null; valid_to_after: string | null; exception_reason: string | null;
  created_by_name: string; verified_by_name: string | null; verified_at: string | null; created_at: string;
  category_id: string | null; product_name: string | null; invoice_no: string | null; invoice_date: string | null; employee_name: string | null;
}
export interface RcPartnerAccess { partner_id: string; partner_name: string; can_view: boolean; can_record: boolean; can_verify: boolean; can_manage_limits: boolean }
export interface RcAccessRow { id: string; partner_id: string; manager_id: string | null; employee_id: string | null; can_view: boolean; can_record: boolean; can_verify: boolean; can_manage_limits: boolean }

export interface RcDeleted { account_id: string; partner_name: string; account_name: string; sanctioned: number; reason: string; deleted_by_name: string; deleted_at: string }

export const KIND_LABEL: Record<RcLineKind, string> = {
  initial_limit: 'Initial sanctioned limit', limit_enhancement: 'Limit enhancement', limit_reduction: 'Limit reduction', limit_renewal: 'Limit renewal',
  utilization: 'Limit used', pending_recovery: 'Utilization of limit, submitted', confirmed_recovery: 'Limit available again', reversal: 'Correction / reversal', monthly_renewal: 'Monthly renewal',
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
    interest_rate: a.interest_rate === null ? null : num(a.interest_rate), overdraft_limit: num(a.overdraft_limit), held_amount: num(a.held_amount), category_ids: a.category_ids ?? [], product_ids: a.product_ids ?? [],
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
const rows = async <T,>(q: PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> => { const { data, error } = await q; if (error) throw error; return (data ?? []) as T[]; };
/** The product lists; names can be added on the Products tab, no code is needed. */
export const fetchCategories = () => rows<RcCategory>(supabase.from('rc_categories').select('id, name, sort, active').order('sort').order('name'));
export const fetchProducts = () => rows<RcProduct>(supabase.from('rc_products').select('id, category_id, name, active').order('name'));
export const fetchDocuments = (accountId: string) => rows<RcDocument>(supabase.from('rc_documents').select('id, account_id, name, path, created_by_name, created_at').eq('account_id', accountId).order('created_at', { ascending: false }));
export async function fetchSettlements(accountId?: string): Promise<RcSettlement[]> {
  let q = supabase.from('rc_settlements').select('*').order('created_at', { ascending: false }).limit(2000);
  if (accountId) q = q.eq('account_id', accountId);
  return (await rows<RcSettlement>(q)).map((x) => ({ ...x, amount: num(x.amount), verified_amount: num(x.verified_amount), restored_amount: num(x.restored_amount) }));
}
export const fetchSettlementEvents = (id: string) => rows<RcSettlementEvent>(supabase.from('rc_settlement_events').select('*').eq('settlement_id', id).order('id'));
export const fetchDeletedRc = async () => (await rows<RcDeleted>(supabase.rpc('rc_deleted_accounts'))).map((x) => ({ ...x, sanctioned: num(x.sanctioned) }));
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
export function entryState(e: RcEntry, all: RcEntry[]): { reversedBy?: RcEntry; label: string; tone: 'green' | 'amber' | 'red' | 'gray' | 'navy'; done?: boolean } {
  const reversedBy = all.find((x) => x.kind === 'reversal' && x.parent_id === e.id);
  if (e.kind === 'reversal') return { label: 'Correction', tone: 'gray' };
  if (e.kind === 'pending_recovery') {
    // a part that was restored and taken back later does not become open again
    const parts = all.filter((x) => x.kind === 'confirmed_recovery' && x.parent_id === e.id), given = parts.reduce((a, x) => a + toPaise(x.amount), 0), done = given >= toPaise(e.amount);
    if (reversedBy) return { reversedBy, label: given ? 'Partly confirmed' : 'Rejected', tone: given ? 'green' : 'red', done };
    return done ? { label: 'Confirmed', tone: 'green', done } : { label: given ? 'Partly confirmed' : 'Waiting for confirmation', tone: 'amber', done };
  }
  if (reversedBy) return { reversedBy, label: 'Corrected', tone: 'red' };
  if (e.kind === 'confirmed_recovery') return { label: 'Confirmed', tone: 'green' };
  return { label: 'Recorded', tone: 'navy' };
}

/** The month an entry counts in: a repayment in the month of the entry it pays back, a correction in the month of what it corrects. */
export const monthOf = (d: string) => d.slice(0, 7);
export function countsIn(e: RcEntry, byId: Map<string, RcEntry>): string {
  const p = e.parent_id && (e.kind === 'confirmed_recovery' || e.kind === 'reversal') ? byId.get(e.parent_id) : undefined;
  return p ? countsIn(p, byId) : monthOf(e.txn_date);
}
/** Effect of one entry on the used amount of its month and on the sanctioned limit (paise). Reversals undo their parent. */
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

/** The 1st of every month after `first`, up to `to`. */
function monthStarts(first: string, to: string): string[] {
  const l: string[] = []; let [y, m] = first.split('-').map(Number);
  for (;;) { m++; if (m > 12) { m = 1; y++; } const d = `${y}-${String(m).padStart(2, '0')}-01`; if (d > to) return l; l.push(d); }
}
export interface StatementLine { entry: RcEntry; change: number; outstanding: number; sanctioned: number; available: number }
export interface Statement { from: string; to: string; opening: { outstanding: number; sanctioned: number }; lines: StatementLine[]; closing: { outstanding: number; sanctioned: number; available: number }; totals: { utilized: number; recovered: number; pendingRecorded: number; renewed: number } }
/** Statement for one account between two dates (inclusive), with running balances (rupees). On the 1st of a month the used amount starts again at zero. */
export function buildStatement(entries: RcEntry[], from: string, to: string): Statement {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const first = entries.reduce((d, e) => (e.txn_date < d ? e.txn_date : d), to);
  const renewals = entries.length ? monthStarts(first, to).map((d) => ({ id: `renewal-${d}`, seq: 0, txn_no: '', account_id: entries[0].account_id, partner_id: entries[0].partner_id, kind: 'monthly_renewal', amount: 0, txn_date: d,
    reference: null, customer_ref: null, vehicle_ref: null, remarks: null, document_path: null, parent_id: null, limit_before: null, limit_after: null, valid_to_after: null, exception_reason: null,
    created_by_name: 'System', verified_by_name: null, verified_at: null, created_at: `${d}T00:00:00+05:30`, category_id: null, product_name: null, invoice_no: null, invoice_date: null, employee_name: null } as RcEntry)) : [];
  let out = 0; let sanc = 0; let limitSeq = -1;
  const apply = (e: RcEntry) => {
    if (e.kind === 'monthly_renewal') { const was = out; out = 0; return -was; }
    const f = effect(e, byId);
    if (f.sanc !== null && e.seq > limitSeq) { sanc = f.sanc; limitSeq = e.seq; }
    if (countsIn(e, byId) !== monthOf(e.txn_date)) return 0; // it belongs to an earlier month, which is closed
    out += f.out; return f.out;
  };
  const all = [...entries, ...renewals].filter((e) => e.txn_date <= to).sort((a, b) => (a.txn_date === b.txn_date ? a.seq - b.seq : a.txn_date < b.txn_date ? -1 : 1));
  for (const e of all) if (e.txn_date < from) apply(e);
  const opening = { outstanding: fromPaise(out), sanctioned: fromPaise(sanc) };
  const lines: StatementLine[] = []; let tu = 0; let tr = 0; let tp = 0; let tn = 0;
  for (const e of all) if (e.txn_date >= from) {
    const change = apply(e);
    if (e.kind === 'utilization') tu += change;
    if (e.kind === 'confirmed_recovery') tr += toPaise(e.amount);
    if (e.kind === 'pending_recovery') tp += toPaise(e.amount);
    if (e.kind === 'monthly_renewal') tn -= change;
    lines.push({ entry: e.kind === 'monthly_renewal' ? { ...e, amount: fromPaise(-change) } : e, change: fromPaise(change), outstanding: fromPaise(out), sanctioned: fromPaise(sanc), available: fromPaise(sanc - out) });
  }
  return { from, to, opening, lines, closing: { outstanding: fromPaise(out), sanctioned: fromPaise(sanc), available: fromPaise(sanc - out) }, totals: { utilized: fromPaise(tu), recovered: fromPaise(tr), pendingRecorded: fromPaise(tp), renewed: fromPaise(tn) } };
}

/** Used and available-again amounts per month (rupees), net of corrections, for the last `months` months. */
export function monthlyTrend(entries: RcEntry[], months = 6) {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const keys: string[] = [];
  const d = new Date(); d.setDate(1);
  for (let i = months - 1; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); keys.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`); }
  const util = new Map(keys.map((k) => [k, 0])); const rec = new Map(keys.map((k) => [k, 0]));
  for (const e of entries) {
    const k = countsIn(e, byId);
    const add = (m: Map<string, number>, p: number) => { if (m.has(k)) m.set(k, m.get(k)! + p); };
    if (e.kind === 'utilization') add(util, toPaise(e.amount));
    if (e.kind === 'confirmed_recovery') add(rec, toPaise(e.amount));
    if (e.kind === 'reversal' && e.parent_id) {
      const p = byId.get(e.parent_id);
      if (p?.kind === 'utilization') add(util, -toPaise(p.amount));
      if (p?.kind === 'confirmed_recovery') add(rec, -toPaise(p.amount));
    }
  }
  return { keys, utilization: keys.map((k) => fromPaise(util.get(k)!)), recovered: keys.map((k) => fromPaise(rec.get(k)!)) };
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
  category?: string | null; product?: string | null; productName?: string; invoiceNo?: string; invoiceDate?: string | null; employee?: string | null;
}
export const rcRecord = (i: RecordInput) => rpc<string>('rc_record', {
  p_account: i.account, p_kind: i.kind, p_amount: i.amount, p_txn_date: i.date, p_reference: i.reference || null, p_customer_ref: i.customer || null,
  p_vehicle_ref: i.vehicle || null, p_remarks: i.remarks || null, p_document: i.document || null, p_parent: i.parent || null, p_valid_to: i.validTo || null,
  p_exception_reason: i.exceptionReason || null, p_client_key: i.clientKey, p_category: i.category || null, p_product: i.product || null, p_product_name: i.productName || null,
  p_invoice_no: i.invoiceNo || null, p_invoice_date: i.invoiceDate || null, p_employee: i.employee || null,
});
/** What the form for an RC account holds, for a new one and for changes. */
export interface AccountInput {
  name: string; last4: string; branch: string; validFrom: string | null; validTo: string | null; lowPct: number; facilityRef: string; categories: string[]; products: string[]; interest: number | null; terms: string; notes: string;
}
export const rcCreateAccount = (i: AccountInput & { partner: string; limit: number; date: string; remarks: string; clientKey: string }) => rpc<string>('rc_create_account', {
  p_partner: i.partner, p_name: i.name, p_limit: i.limit, p_txn_date: i.date, p_last4: i.last4 || null, p_branch: i.branch || null, p_valid_from: i.validFrom, p_valid_to: i.validTo, p_low_pct: i.lowPct,
  p_reference: i.facilityRef || null, p_remarks: i.remarks || null, p_client_key: i.clientKey, p_facility_ref: i.facilityRef || null, p_categories: i.categories, p_products: i.products, p_interest: i.interest,
  p_terms: i.terms || null, p_notes: i.notes || null,
});
export const rcSaveDetails = (account: string, i: AccountInput & { status: string; reason: string; overdraft: number; held: number }) => rpc('rc_save_details', {
  p_account: account, p_name: i.name, p_last4: i.last4 || null, p_branch: i.branch || null, p_valid_from: i.validFrom, p_low_pct: i.lowPct, p_status: i.status, p_reason: i.reason || null, p_facility_ref: i.facilityRef || null,
  p_categories: i.categories, p_products: i.products, p_interest: i.interest, p_terms: i.terms || null, p_notes: i.notes || null, p_overdraft: i.overdraft, p_held: i.held, p_valid_to: i.validTo,
});
export const rcDeleteAccount = (account: string, reason: string) => rpc('rc_delete_account', { p_account: account, p_reason: reason });
export const rcRestoreAccount = (account: string) => rpc('rc_restore_account', { p_account: account });
export const rcAddPartner = (name: string) => rpc<string>('rc_add_partner', { p_name: name });
export const rcSaveCategory = (id: string | null, name: string, active = true) => rpc<string>('rc_save_category', { p_id: id, p_name: name, p_active: active });
export const rcSaveProduct = (id: string | null, category: string, name: string, active = true) => rpc<string>('rc_save_product', { p_id: id, p_category: category, p_name: name, p_active: active });
export const rcAddDocument = async (partner: string, account: string, file: File, name = file.name) => rpc<string>('rc_add_document', { p_account: account, p_name: name.slice(0, 160), p_path: await uploadRcDocument(partner, account, file) });
export const rcSaveSettlement = (i: { id: string | null; account: string; amount: number; date: string; reference: string; remarks: string; document: string | null; submit: boolean; clientKey: string }) => rpc<string>('rc_save_settlement', {
  p_id: i.id, p_account: i.account, p_amount: i.amount, p_payment_date: i.date, p_reference: i.reference || null, p_remarks: i.remarks || null, p_document: i.document, p_submit: i.submit, p_client_key: i.clientKey });
export const rcDiscardSettlement = (id: string) => rpc('rc_discard_settlement', { p_id: id });
export const rcSettlementStep = (id: string, action: RcStep, amount: number | null, note: string) => rpc('rc_settlement_step', { p_id: id, p_action: action, p_amount: amount, p_note: note || null });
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
