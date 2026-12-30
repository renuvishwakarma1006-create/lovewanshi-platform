/**
 * Live data layer: reads from and writes to Supabase, and maps database rows to the
 * frontend types in src/types. Row-level security in the database limits every query
 * to what the signed-in role may see, so these functions never filter by role themselves.
 */
import { supabase } from '@/lib/supabase';
import { usageText } from '@/lib/vehicle-url.js';
import { guarded } from '@/lib/formPass';
import { GOLD_CONSENT_TEXT, PRIVACY_VERSION } from '@/lib/privacy';
import { trackLead, trackReview, type LeadForm } from '@/lib/track';
import { lastMonths, monthKey, now, toInputDate } from '@/lib/date';
import { CUSTOMER_FIELDS, detailRow, type CustomerFields } from '@/lib/customer';
import type {
  ActivityLog, AppNotification, Bank, Customer, DailyActivity, Employee, Enquiry, EnquiryStatus, FinanceApplication, FinanceLead, FinanceStatus,
  FollowUp, GoldLead, Interaction, Manager, MonthlyMetrics, Review, Role, ServiceRequest, Session, Vehicle,
} from '@/types';

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Reference numbers (ENQ-…, FIN-…, SRV-…, GLD-…) are shown in the UI; this maps them back to row ids. */
const refToId = new Map<string, string>();
export const rowId = (refOrId: string) => refToId.get(refOrId) ?? refOrId;
const remember = (r: Row) => { if (r.ref) refToId.set(r.ref, r.id); return r.ref ?? r.id; };

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

// ---------------- mappers ----------------
const mapVehicle = (r: Row): Vehicle => ({
  id: r.id, brand: r.brand, model: r.model, category: r.category, condition: r.condition, year: r.year, price: r.price,
  location: r.location, fuel: r.fuel, power: r.power ?? '', transmission: r.transmission ?? '', usage: usageText(r.usage), owners: r.owners,
  color: r.color, specs: { ...(r.specs ?? {}), ...(r.specs?.Usage !== undefined ? { Usage: usageText(r.specs.Usage) } : {}) }, description: r.description ?? '', featured: r.featured, financeAvailable: r.finance_available,
  listedAt: r.listed_at, status: r.status, photos: (r.photo_urls ?? []).filter(Boolean),
});
/**
 * Live partners come from public.finance_directory(): only verified, published facts.
 * `rate` is filled only from an officially verified product rate that is confirmed as available
 * through LOVEWANSHI; otherwise it stays empty so no rate is ever shown or used in calculations.
 */
const mapBank = (r: Row): Bank => {
  const avail = ((r.products ?? []) as Row[]).filter((p) => p.available_through_lovewanshi);
  const rates = avail.map((p) => p.interest_rate_min).filter((x) => x !== null && x !== undefined).map(Number);
  return {
    id: r.id, name: r.display_name, short: r.display_name, branch: '', contactPerson: '', phone: '', color: '#073B32', official: !!r.official_partner,
    rate: rates.length ? `from ${Math.min(...rates)}% p.a.` : '',
    products: avail.map((p) => (p.vehicle_category === 'gold' ? 'Gold loan' : String(p.product_name))),
  };
};
const mapReview = (r: Row): Review => ({ id: r.id, name: r.name, location: r.location, rating: r.rating, text: r.text, topic: r.topic, date: r.created_at, status: r.status, response: r.response ?? undefined, customerId: r.customer_id ?? undefined });
const mapManager = (r: Row): Manager => ({ id: r.id, name: r.name, phone: r.phone, email: r.email ?? '', location: r.location, joinedAt: r.joined_at, hue: r.hue, designation: r.designation, code: r.code ?? undefined, teamWith: r.team_with });
const fmt10 = (p: string) => (p && p.length === 10 ? `+91 ${p.slice(0, 5)} ${p.slice(5)}` : p);
const mapCustomer = (r: Row): Customer => ({ id: r.id, name: r.name, phone: fmt10(r.phone), email: r.email ?? undefined, location: r.location, joinedAt: r.joined_at, source: r.source, status: r.status, employeeId: r.employee_id ?? '', interest: r.interest,
  ...Object.fromEntries(CUSTOMER_FIELDS.map((f) => [f.key, r[f.col] ?? undefined])) });

/** Steps of the older finance applications, in the words of the current finance enquiries. */
const FIN_STATUS_NOW: Record<string, string> = { submitted: 'new', 'documents-required': 'documents-pending', completed: 'disbursed' };

/** The records an employee's figures are counted from. */
interface Work { enquiries: Row[]; followUps: Row[]; finance: FinanceLead[]; services: Row[] }
const worked = (e: Row) => e.status !== 'new';
const OPEN = ['contacted', 'negotiation', 'pending'];
/** A follow-up has no "completed on" date: it counts on the day it was due, or today when it was completed early. */
const doneAt = (f: Row) => { const d = new Date(f.due_at); return d > now() ? now() : d; };

/**
 * Six months of figures for one employee. Calls come from the monthly table (filled by "Log call"); everything else is
 * counted from the enquiries, follow-ups, finance enquiries and bookings assigned to them, by the month each was received.
 * A larger figure already stored in the monthly table is kept.
 */
function metricsFor(rows: Row[], w: Work): MonthlyMetrics[] {
  return lastMonths(6).map((month) => {
    const r = rows.find((x) => String(x.month).startsWith(month));
    const inMonth = (iso: string | Date) => monthKey(new Date(iso)) === month;
    const enq = w.enquiries.filter((e) => inMonth(e.created_at));
    const most = (stored: number | undefined, counted: number) => Math.max(stored ?? 0, counted);
    return {
      month, totalCalls: r?.total_calls ?? 0, successfulCalls: r?.successful_calls ?? 0, unansweredCalls: r?.unanswered_calls ?? 0,
      newEnquiries: most(r?.new_enquiries, enq.length), enquiriesHandled: most(r?.enquiries_handled, enq.filter(worked).length), enquiriesConverted: most(r?.enquiries_converted, enq.filter((e) => e.status === 'converted').length),
      pendingCases: most(r?.pending_cases, enq.filter((e) => OPEN.includes(e.status)).length), followUpsCompleted: most(r?.follow_ups_completed, w.followUps.filter((f) => f.status === 'completed' && inMonth(doneAt(f))).length),
      financeLeads: most(r?.finance_leads, w.finance.filter((f) => inMonth(f.createdAt)).length), serviceLeads: most(r?.service_leads, w.services.filter((s) => inMonth(s.created_at)).length),
    };
  });
}
/** The daily work log: stored rows (calls), completed with the enquiries received and follow-ups done on each of the last 30 days. */
function dailyFor(stored: DailyActivity[], employeeId: string, w: Work): DailyActivity[] {
  const byDay = new Map(stored.map((d) => [d.date.slice(0, 10), { ...d }]));
  const from = now(); from.setDate(from.getDate() - 30);
  const count = (at: string | Date, key: 'enquiries' | 'followUps', seen: Record<string, number>) => {
    if (new Date(at) < from) return;
    const day = toInputDate(new Date(at).toISOString());
    const row = byDay.get(day) ?? { date: `${day}T10:00:00`, employeeId, calls: 0, connected: 0, enquiries: 0, followUps: 0, visits: 0 };
    seen[day] = (seen[day] ?? 0) + 1;
    row[key] = Math.max(row[key], seen[day]);
    byDay.set(day, row);
  };
  const seenE: Record<string, number> = {}; const seenF: Record<string, number> = {};
  w.enquiries.forEach((e) => count(e.created_at, 'enquiries', seenE));
  w.followUps.filter((f) => f.status === 'completed').forEach((f) => count(doneAt(f), 'followUps', seenF));
  return [...byDay.values()].sort((a, b) => b.date.localeCompare(a.date));
}
const mapEmployee = (r: Row, metrics: Row[], w: Work): Employee => ({
  id: r.id, code: r.code, name: r.name, managerId: r.manager_id, location: r.location, phone: r.phone, email: r.email ?? '', status: r.status,
  joinedAt: r.joined_at, hue: r.hue, designation: r.designation, metrics: metricsFor(metrics.filter((m) => m.employee_id === r.id), w),
});

/**
 * Vehicles written into the page's HTML at build time (scripts/seo-build.mjs, <script id="lw-vehicles">): the vehicles
 * that page shows, so vehicle, category and inventory pages can draw their photos at once instead of waiting for the
 * database. The live data replaces them a moment later (fetchPublic), so a vehicle sold since the build disappears then.
 */
export function bootVehicles(): Vehicle[] {
  try {
    const el = typeof document !== 'undefined' ? document.getElementById('lw-vehicles') : null;
    const rows = el?.textContent ? (JSON.parse(el.textContent) as Row[]) : [];
    return Array.isArray(rows) ? rows.filter((r) => r && r.id && r.status !== 'sold').map(mapVehicle) : [];
  } catch { return []; }
}

export interface PublicData { vehicles: Vehicle[]; banks: Bank[]; reviews: Review[]; settings: Row | null }

export async function fetchPublic(): Promise<PublicData> {
  const [v, b, r, s] = await Promise.all([
    supabase.from('vehicles').select('*').order('listed_at', { ascending: false }),
    supabase.rpc('finance_directory', { p_slug: null }),
    supabase.from('reviews').select('*').order('created_at', { ascending: false }),
    supabase.from('settings').select('*').maybeSingle(),
  ]);
  return { vehicles: (check(v) ?? []).map(mapVehicle), banks: ((check(b) ?? []) as Row[]).map(mapBank), reviews: (check(r) ?? []).map(mapReview), settings: s.data };
}

export interface Profile { id: string; role: Role; full_name: string | null; phone: string | null; email: string | null; manager_id: string | null; employee_id: string | null; bank_id: string | null; customer_id: string | null; date_of_birth?: string | null; avatar_url?: string | null; phone_verified?: boolean; email_verified?: boolean; staff_code?: string | null; is_active?: boolean }

export async function fetchProfile(userId?: string): Promise<Profile | null> {
  const id = userId ?? (await supabase.auth.getUser()).data.user?.id;
  if (!id) return null;
  const { data } = await supabase.from('profiles').select('*').eq('id', id).maybeSingle();
  // a deactivated account is signed out everywhere it is still open
  if (data && (data as Profile).is_active === false) { await supabase.auth.signOut(); return null; }
  return (data as Profile) ?? null;
}

export function sessionFromProfile(p: Profile, method: Session['method']): Session {
  const userId = p.role === 'owner' ? 'owner' : p.role === 'manager' ? p.manager_id : p.role === 'employee' ? p.employee_id : p.role === 'bank' ? p.bank_id : p.customer_id ?? p.id;
  return { role: p.role, userId: userId ?? p.id, name: p.full_name || p.email || 'Customer', phone: p.phone ?? undefined, email: p.email ?? undefined, method,
    avatarUrl: p.avatar_url ?? undefined, dateOfBirth: p.date_of_birth ?? undefined, phoneVerified: !!p.phone_verified, emailVerified: !!p.email_verified, authUserId: p.id, staffCode: p.staff_code ?? undefined };
}

export interface ScopedData {
  customers: Customer[]; managers: Manager[]; employees: Employee[]; enquiries: Enquiry[]; followUps: FollowUp[]; interactions: Interaction[];
  financeApps: FinanceApplication[]; financeLeads: FinanceLead[]; serviceRequests: ServiceRequest[]; goldLeads: GoldLead[]; notifications: AppNotification[]; activity: ActivityLog[];
  dailyActivity: DailyActivity[]; business: { month: string; revenue: number; unitsSold: number }[]; saved: string[];
}

/**
 * The rows of the signed-in person, table by table. my_data() answers them all in one request; a database without it is
 * asked for each table (21 requests at once, which make each other wait).
 */
async function myRows(): Promise<Record<string, Row[]>> {
  const one = await supabase.rpc('my_data');
  if (!one.error && one.data) return one.data as Record<string, Row[]>;
  const q = (t: string, cols = '*') => supabase.from(t).select(cols);
  const ask: Record<string, PromiseLike<{ data: unknown }>> = {
    customers: q('customers').order('joined_at', { ascending: false }), managers: q('managers').order('name'), employees: q('employees').order('code'), employee_monthly_metrics: q('employee_monthly_metrics'),
    enquiries: q('enquiries').order('created_at', { ascending: false }).limit(2000), follow_ups: q('follow_ups').order('due_at'), negotiation_notes: q('negotiation_notes').order('created_at'),
    interactions: q('interactions').order('created_at', { ascending: false }).limit(3000), finance_applications: q('finance_applications').order('applied_at', { ascending: false }), finance_documents: q('finance_documents'),
    finance_status_history: q('finance_status_history').order('created_at'), finance_notes: q('finance_notes').order('created_at'),
    service_bookings: q('service_bookings', '*, category:service_categories(vehicle_category)').order('created_at', { ascending: false }), gold_leads: q('gold_leads').order('created_at', { ascending: false }),
    notifications: q('notifications').order('created_at', { ascending: false }).limit(200), activity_logs: q('activity_logs').order('created_at', { ascending: false }).limit(300),
    employee_daily_activity: q('employee_daily_activity').order('day', { ascending: false }).limit(1000), business_monthly: q('business_monthly').order('month'), saved_vehicles: q('saved_vehicles', 'vehicle_id'),
    finance_enquiries: q('finance_enquiries', 'id, ref, customer_id, employee_id, status, loan_amount, created_at').order('created_at', { ascending: false }).limit(3000),
    finance_enquiry_assignments: q('finance_enquiry_assignments', 'enquiry_id, partner_id, active'),
  };
  return Object.fromEntries(await Promise.all(Object.entries(ask).map(async ([t, p]) => [t, ((await p).data ?? []) as Row[]] as const)));
}

/** Everything the signed-in role may see (RLS decides). Tables the role can't read simply come back empty. */
export async function fetchScoped(): Promise<ScopedData> {
  const { customers: cust, managers: mgr, employees: emp, employee_monthly_metrics: met, enquiries: enq, follow_ups: fu, negotiation_notes: notes, interactions: inter, finance_applications: fin, finance_documents: docs,
    finance_status_history: hist, finance_notes: fnotes, service_bookings: srv, gold_leads: gold, notifications: nts, activity_logs: act, employee_daily_activity: daily, business_monthly: biz, saved_vehicles: saved,
    finance_enquiries: finEnq, finance_enquiry_assignments: finAsg } = await myRows();
  const custById = new Map(cust.map((c) => [c.id, c]));
  // the current finance enquiries and the older applications, as one list for counts and reports
  const financeLeads: FinanceLead[] = [
    ...finEnq.map((f) => ({ id: f.ref ?? f.id, customerId: f.customer_id, employeeId: f.employee_id ?? '', partnerIds: finAsg.filter((a) => a.enquiry_id === f.id && a.active).map((a) => a.partner_id as string),
      status: f.status, loanAmount: Number(f.loan_amount) || 0, createdAt: f.created_at })),
    ...fin.map((f) => ({ id: f.ref ?? f.id, customerId: f.customer_id, employeeId: f.employee_id ?? '', partnerIds: f.bank_id ? [f.bank_id as string] : [],
      status: FIN_STATUS_NOW[f.status as string] ?? f.status, loanAmount: Number(f.loan_amount) || 0, createdAt: f.applied_at })),
  ];
  const workOf = (id: string): Work => ({ enquiries: enq.filter((e) => e.employee_id === id), followUps: fu.filter((f) => f.employee_id === id),
    finance: financeLeads.filter((f) => f.employeeId === id), services: srv.filter((s) => s.employee_id === id) });
  const work = new Map(emp.map((e) => [e.id as string, workOf(e.id)]));
  const dailyRows: DailyActivity[] = daily.map((d) => ({ date: `${d.day}T10:00:00`, employeeId: d.employee_id, calls: d.calls, connected: d.connected, enquiries: d.enquiries, followUps: d.follow_ups, visits: d.visits }));
  return {
    customers: cust.map(mapCustomer),
    managers: mgr.map(mapManager),
    employees: emp.map((e) => mapEmployee(e, met, work.get(e.id)!)),
    financeLeads,
    enquiries: enq.map((e) => ({
      id: remember(e), customerId: e.customer_id, customerName: custById.get(e.customer_id)?.name ?? 'Customer', phone: fmt10(custById.get(e.customer_id)?.phone ?? ''),
      vehicleId: e.vehicle_id ?? undefined, category: e.category, type: e.type, source: e.source, status: e.status, managerId: e.manager_id ?? '',
      employeeId: e.employee_id ?? '', location: e.location, createdAt: e.created_at, budget: e.budget ?? undefined, quotedPrice: e.quoted_price ?? undefined, message: e.message, promisedOn: e.promised_on ?? undefined,
    })),
    followUps: fu.map((f) => ({
      id: f.id, customerId: f.customer_id, enquiryId: f.enquiry_id ?? undefined, customerName: custById.get(f.customer_id)?.name ?? 'Customer',
      phone: fmt10(custById.get(f.customer_id)?.phone ?? ''), requirement: f.requirement, quotedPrice: f.quoted_price ?? undefined, employeeId: f.employee_id,
      dueAt: f.due_at, nextAction: f.next_action, status: f.status, priority: f.priority,
      notes: notes.filter((n) => n.follow_up_id === f.id).map((n) => ({ id: n.id, text: n.text, by: n.employee_id ?? '', at: n.created_at, amount: n.amount ?? undefined })),
    })),
    interactions: inter.map((i) => ({ id: i.id, customerId: i.customer_id, type: i.type, text: i.text, by: i.by_name, at: i.created_at, amount: i.amount ?? undefined })),
    financeApps: fin.map((a) => ({
      id: remember(a), customerId: a.customer_id, customerName: custById.get(a.customer_id)?.name ?? 'Customer', phone: fmt10(custById.get(a.customer_id)?.phone ?? ''),
      location: a.location, vehicleCategory: a.vehicle_category, vehicleName: a.vehicle_name, vehiclePrice: a.vehicle_price, loanAmount: a.loan_amount, bankId: a.bank_id,
      employment: a.employment, status: a.status, appliedAt: a.applied_at, employeeId: a.employee_id ?? '', info: a.info ?? undefined,
      documents: docs.filter((d) => d.application_id === a.id).map((d) => ({ name: d.name, status: d.status })),
      history: hist.filter((h) => h.application_id === a.id).map((h) => ({ status: h.status, at: h.created_at, by: h.by_name, note: h.note ?? undefined })),
      notes: fnotes.filter((n) => n.application_id === a.id).map((n) => ({ by: n.by_name, text: n.text, at: n.created_at })),
    })),
    // service_bookings, summarised in the older ServiceRequest shape used by dashboards and reports
    serviceRequests: srv.map((r) => ({
      id: remember(r), customerId: r.customer_id, customerName: r.name ?? custById.get(r.customer_id)?.name ?? 'Customer', phone: fmt10(r.phone ?? custById.get(r.customer_id)?.phone ?? ''),
      vehicleType: r.category?.vehicle_category ?? 'tractor', brand: r.brand_name, model: r.model_name, requirement: r.service_summary, preferredDate: r.preferred_date, location: r.location ?? '', notes: r.problem ?? '',
      status: LEGACY_SERVICE_STATUS[r.status as string] ?? 'requested', createdAt: r.created_at, employeeId: r.employee_id ?? '', estimate: undefined,
    })),
    goldLeads: gold.map((g) => ({
      id: remember(g), customerId: g.customer_id, name: custById.get(g.customer_id)?.name ?? 'Customer', phone: fmt10(custById.get(g.customer_id)?.phone ?? ''),
      goldGrams: Number(g.gold_grams), loanAmount: g.loan_amount, bankId: g.bank_id ?? '', location: g.location, status: g.status, createdAt: g.created_at,
      employeeId: g.employee_id ?? '', notes: g.notes ?? undefined,
    })),
    notifications: nts.map((n) => ({ id: n.id, role: n.recipient_role, userId: n.recipient_id ?? undefined, title: n.title, body: n.body, kind: n.kind, at: n.created_at, read: n.read, link: n.link ?? undefined })),
    activity: act.map((a) => ({ id: a.id, actor: a.actor, role: a.actor_role, action: a.action, target: a.target, at: a.created_at })),
    dailyActivity: emp.flatMap((e) => dailyFor(dailyRows.filter((d) => d.employeeId === e.id), e.id, work.get(e.id)!)),
    business: biz.map((b) => ({ month: String(b.month).slice(0, 7), revenue: Number(b.revenue), unitsSold: b.units_sold })),
    saved: saved.map((s) => s.vehicle_id),
  };
}

// ---------------- writes ----------------
const digits = (p: string) => p.replace(/\D/g, '').slice(-10);

const LEGACY_SERVICE_STATUS: Record<string, ServiceRequest['status']> = {
  new: 'requested', 'under-review': 'requested', confirmed: 'scheduled', 'vehicle-received': 'scheduled', inspection: 'in-progress', 'in-progress': 'in-progress',
  'waiting-parts': 'in-progress', completed: 'completed', cancelled: 'cancelled',
};
export const BOOKING_STATUS_FROM_LEGACY: Record<ServiceRequest['status'], string> = { requested: 'new', scheduled: 'confirmed', 'in-progress': 'in-progress', completed: 'completed', cancelled: 'cancelled' };

/** Counts a sent form in Google Analytics (kind of form only, never the person's details) and passes the result through. */
const lead = <T,>(form: LeadForm, category: string | undefined, result: T): T => { trackLead(form, category); return result; };

export interface DeletedEnquiry { id: string; ref: string; reason: string; deleted_by_name: string; deleted_at: string; customers: { name: string; phone: string | null } | null }
export type DeletedKind = 'customer' | 'sale' | 'follow_up' | 'service_booking';
export interface DeletedItem { id: string; label: string; deleted_by_name: string; deleted_at: string }
export type RequestKind = 'enquiry' | 'finance' | 'service' | 'gold' | 'part' | 'review';
export const api = {
  submitEnquiry: async (a: { name: string; phone: string; type: string; message: string; vehicleId?: string; location?: string; budget?: number; details?: CustomerFields }) => {
    const base = { p_name: a.name, p_phone: digits(a.phone), p_type: a.type, p_message: a.message, p_vehicle_id: a.vehicleId ?? null, p_location: a.location ?? null, p_budget: a.budget ?? null };
    const r = await guarded('vehicle_enquiry', supabase.rpc('submit_enquiry', { ...base, p_details: detailRow(a.details ?? {}, true) }));
    // PGRST202: this database does not take the address yet; the enquiry itself must never be lost
    const res = r.error?.code === 'PGRST202' ? await guarded('vehicle_enquiry', supabase.rpc('submit_enquiry', base)) : r;
    return lead(a.type === 'general' && !a.vehicleId ? 'general_enquiry' : 'vehicle_enquiry', undefined, check(res)) as string;
  },
  submitFinance: async (a: { name: string; phone: string; category: string; vehicleName: string; vehiclePrice: number; loanAmount: number; bankId: string; employment: string; location?: string; info?: string }) =>
    lead('finance_enquiry', a.category, check(await supabase.rpc('submit_finance_application', { p_name: a.name, p_phone: digits(a.phone), p_vehicle_category: a.category, p_vehicle_name: a.vehicleName, p_vehicle_price: a.vehiclePrice, p_loan_amount: a.loanAmount, p_bank_id: a.bankId, p_employment: a.employment, p_location: a.location ?? null, p_info: a.info ?? null }))) as string,
  submitService: async (a: { name: string; phone: string; vehicleType: string; brand: string; model: string; requirement: string; preferredDate: string; location?: string; notes?: string }) =>
    lead('service_request', a.vehicleType, check(await guarded('service_booking', supabase.rpc('submit_service_request', { p_name: a.name, p_phone: digits(a.phone), p_vehicle_type: a.vehicleType, p_brand: a.brand, p_model: a.model, p_requirement: a.requirement, p_preferred_date: a.preferredDate, p_location: a.location ?? null, p_notes: a.notes ?? '' })))) as string,
  submitGold: async (a: { name: string; phone: string; grams: number; loanAmount: number; bankId: string; location?: string; details?: CustomerFields }) => {
    const base = { p_name: a.name, p_phone: digits(a.phone), p_gold_grams: a.grams, p_loan_amount: a.loanAmount, p_bank_id: a.bankId || null, p_location: a.location ?? null };
    // the form is sent only after the consent box is ticked; the database stores the consent with the time and the policy version
    const full = { ...base, p_consent: true, p_consent_text: GOLD_CONSENT_TEXT + (document.documentElement.lang.startsWith('hi') ? ' (shown in Hindi)' : ''), p_privacy_version: PRIVACY_VERSION };
    const r = await guarded('gold_loan', supabase.rpc('submit_gold_lead', { ...full, p_details: detailRow(a.details ?? {}, true) }));
    // PGRST202: this database does not take the address yet, so use the function it has
    const res = r.error?.code === 'PGRST202' ? await guarded('gold_loan', supabase.rpc('submit_gold_lead', full)) : r;
    return lead('gold_loan', undefined, check(res)) as string;
  },
  submitReview: async (a: { name: string; location: string; rating: number; text: string; topic: string }) => { const r = check(await guarded('review', supabase.rpc('submit_review', { p_name: a.name, p_location: a.location, p_rating: a.rating, p_text: a.text, p_topic: a.topic }))); trackReview(); return r; },

  update: async (table: string, id: string, patch: Row, key = 'id') => { check(await supabase.from(table).update(patch).eq(key, rowId(id))); },
  managerId: async (code: string): Promise<string> => (check(await supabase.from('managers').select('id').eq('code', code).single()) as Row).id,
  /** These employees and their open enquiries go to this manager; finished enquiries stay with the manager who had them. */
  setTeam: async (managerId: string, ids: string[]) => {
    check(await supabase.from('employees').update({ manager_id: managerId }).in('id', ids));
    check(await supabase.from('enquiries').update({ manager_id: managerId }).in('employee_id', ids).not('status', 'in', '(converted,lost)'));
  },
  insert: async (table: string, row: Row | Row[]) => { check(await supabase.from(table).insert(row)); },
  remove: async (table: string, match: Row) => { check(await supabase.from(table).delete().match(match)); },
  /** Adds a sale to the month's totals. The old figures must still be the same, so two sales saved together are never lost. */
  addToMonth: async (month: string, amount: number, units: number) => {
    for (let i = 0; i < 4; i++) {
      const cur = check(await supabase.from('business_monthly').select('revenue, units_sold').eq('month', `${month}-01`).maybeSingle()) as Row | null;
      if (!cur) {
        const r = await supabase.from('business_monthly').insert({ month: `${month}-01`, revenue: amount, units_sold: units });
        if (!r.error) return;
        if (r.error.code !== '23505') throw new Error(r.error.message); // 23505: another sale opened this month just now
      } else {
        const done = check(await supabase.from('business_monthly').update({ revenue: Number(cur.revenue) + amount, units_sold: cur.units_sold + units })
          .eq('month', `${month}-01`).eq('revenue', cur.revenue).eq('units_sold', cur.units_sold).select('month')) as Row[] | null;
        if (done?.length) return;
      }
    }
    throw new Error('The monthly total could not be saved. Please try again.');
  },
  setMonth: async (month: string, revenue: number, units: number) => { check(await supabase.from('business_monthly').upsert({ month: `${month}-01`, revenue, units_sold: units }, { onConflict: 'month' })); },
  /**
   * The office record with this mobile number, if the signed-in person may see it. A record that belongs to a website account
   * is not used: the number of an account is not proven, so office notes must not land in it because of a number alone.
   */
  customerByPhone: async (phone: string) => ((check(await supabase.from('customers').select('*').eq('phone', digits(phone)).order('joined_at')) as Row[]).find((c) => !c.is_account) ?? null) as Row | null,
  insertReturning: async (table: string, row: Row) => check(await supabase.from(table).insert(row).select().single()) as Row,

  setEnquiryStatus: (ref: string, status: EnquiryStatus) => api.update('enquiries', ref, { status }),
  /** Father's name and address as written in one enquiry (not for finance partner staff). */
  enquiryDetails: async (id: string) => check(await supabase.from('enquiry_details').select('father_name, address, village, tehsil, district, state, pincode').eq('id', rowId(id)).maybeSingle()) as Record<string, string | null> | null,
  deleteEnquiry: async (id: string, reason: string) => { check(await supabase.rpc('delete_enquiry', { p_id: rowId(id), p_reason: reason })); },
  restoreEnquiry: async (id: string) => { check(await supabase.rpc('restore_enquiry', { p_id: id })); },
  /** Enquiries that were taken out of the lists; only the owner and the managers of the team get any. */
  deletedEnquiries: async () => (check(await supabase.from('deleted_enquiries').select('id, ref, reason, deleted_by_name, deleted_at, customers(name, phone)').order('deleted_at', { ascending: false }).limit(300)) ?? []) as unknown as DeletedEnquiry[],
  /** Takes an entry out of every list, with everything that belongs to it; vehicleBack: the vehicle of a sale is offered again. */
  deleteItem: async (kind: DeletedKind, id: string, vehicleBack = false) => { check(await supabase.rpc('delete_item', { p_kind: kind, p_id: id, p_available: vehicleBack })); },
  restoreItem: async (id: string) => { check(await supabase.rpc('restore_item', { p_id: id })); },
  deletedItems: async (kind: DeletedKind) => (check(await supabase.rpc('deleted_items_list', { p_kind: kind })) ?? []) as DeletedItem[],
  deleteNotifications: async (ids: string[]) => { for (let i = 0; i < ids.length; i += 100) check(await supabase.from('notifications').delete().in('id', ids.slice(i, i + 100))); },
  setFinanceStatus: async (ref: string, status: FinanceStatus, note?: string) => { check(await supabase.rpc('update_finance_status', { p_application_id: rowId(ref), p_status: status, p_note: note ?? null })); },
  setDocument: async (ref: string, name: string, status: string) => { check(await supabase.from('finance_documents').update({ status, updated_at: new Date().toISOString() }).match({ application_id: rowId(ref), name })); },
  /** One client (customerId) or everything of one employee (fromId) goes to another employee, in one step. */
  moveClients: async (to: string, x: { customerId?: string; fromId?: string }) => check(await supabase.rpc('move_clients', { p_to: to, p_customer: x.customerId ?? null, p_from: x.fromId ?? null })) as number,
  /** The signed-in customer: own details and own requests. The database checks whose they are and whether they can still be changed. */
  saveMyDetails: async (name: string, v: CustomerFields) => { check(await supabase.rpc('save_my_details', { p: { name, ...detailRow(v) } })); },
  editRequest: async (kind: RequestKind, id: string, values: Record<string, string>) => { check(await supabase.rpc('edit_my_request', { p_kind: kind, p_id: rowId(id), p: values })); },
  cancelRequest: async (kind: RequestKind, id: string, reason: string) => { check(await supabase.rpc('cancel_my_request', { p_kind: kind, p_id: rowId(id), p_reason: reason || null })); },
  log: (actor: string, role: string, action: string, target: string) => supabase.from('activity_logs').insert({ actor, actor_role: role, action, target }).then(() => undefined),
};
