/**
 * Live data layer: reads from and writes to Supabase, and maps database rows to the
 * frontend types in src/types. Row-level security in the database limits every query
 * to what the signed-in role may see, so these functions never filter by role themselves.
 */
import { supabase } from '@/lib/supabase';
import { guarded } from '@/lib/formPass';
import { GOLD_CONSENT_TEXT, PRIVACY_VERSION } from '@/lib/privacy';
import { trackLead, trackReview, type LeadForm } from '@/lib/track';
import { lastMonths } from '@/lib/date';
import type {
  ActivityLog, AppNotification, Bank, Customer, DailyActivity, Employee, Enquiry, EnquiryStatus, FinanceApplication, FinanceStatus,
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
  location: r.location, fuel: r.fuel, power: r.power ?? '', transmission: r.transmission ?? '', usage: r.usage ?? '', owners: r.owners,
  color: r.color, specs: r.specs ?? {}, description: r.description ?? '', featured: r.featured, financeAvailable: r.finance_available,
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
const mapManager = (r: Row): Manager => ({ id: r.id, name: r.name, phone: r.phone, email: r.email ?? '', location: r.location, joinedAt: r.joined_at, hue: r.hue, designation: r.designation, code: r.code ?? undefined });
const fmt10 = (p: string) => (p && p.length === 10 ? `+91 ${p.slice(0, 5)} ${p.slice(5)}` : p);
const mapCustomer = (r: Row): Customer => ({ id: r.id, name: r.name, phone: fmt10(r.phone), email: r.email ?? undefined, location: r.location, joinedAt: r.joined_at, source: r.source, status: r.status, employeeId: r.employee_id ?? '', interest: r.interest });

function metricsFor(rows: Row[]): MonthlyMetrics[] {
  return lastMonths(6).map((month) => {
    const r = rows.find((x) => String(x.month).startsWith(month));
    return {
      month, totalCalls: r?.total_calls ?? 0, successfulCalls: r?.successful_calls ?? 0, unansweredCalls: r?.unanswered_calls ?? 0,
      newEnquiries: r?.new_enquiries ?? 0, enquiriesHandled: r?.enquiries_handled ?? 0, enquiriesConverted: r?.enquiries_converted ?? 0,
      pendingCases: r?.pending_cases ?? 0, followUpsCompleted: r?.follow_ups_completed ?? 0, financeLeads: r?.finance_leads ?? 0, serviceLeads: r?.service_leads ?? 0,
    };
  });
}
const mapEmployee = (r: Row, metrics: Row[]): Employee => ({
  id: r.id, code: r.code, name: r.name, managerId: r.manager_id, location: r.location, phone: r.phone, email: r.email ?? '', status: r.status,
  joinedAt: r.joined_at, hue: r.hue, designation: r.designation, metrics: metricsFor(metrics.filter((m) => m.employee_id === r.id)),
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

export async function fetchProfile(): Promise<Profile | null> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  const { data } = await supabase.from('profiles').select('*').eq('id', u.user.id).maybeSingle();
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
  financeApps: FinanceApplication[]; serviceRequests: ServiceRequest[]; goldLeads: GoldLead[]; notifications: AppNotification[]; activity: ActivityLog[];
  dailyActivity: DailyActivity[]; business: { month: string; revenue: number; unitsSold: number }[]; saved: string[];
}

/** Everything the signed-in role may see (RLS decides). Tables the role can't read simply come back empty. */
export async function fetchScoped(): Promise<ScopedData> {
  const all = <T extends Row>(q: PromiseLike<{ data: T[] | null; error: unknown }>) => Promise.resolve(q).then((r) => r.data ?? []);
  const [cust, mgr, emp, met, enq, fu, notes, inter, fin, docs, hist, fnotes, srv, gold, nts, act, daily, biz, saved] = await Promise.all([
    all(supabase.from('customers').select('*').order('joined_at', { ascending: false })),
    all(supabase.from('managers').select('*').order('name')),
    all(supabase.from('employees').select('*').order('code')),
    all(supabase.from('employee_monthly_metrics').select('*')),
    all(supabase.from('enquiries').select('*').order('created_at', { ascending: false }).limit(2000)),
    all(supabase.from('follow_ups').select('*').order('due_at')),
    all(supabase.from('negotiation_notes').select('*').order('created_at')),
    all(supabase.from('interactions').select('*').order('created_at', { ascending: false }).limit(3000)),
    all(supabase.from('finance_applications').select('*').order('applied_at', { ascending: false })),
    all(supabase.from('finance_documents').select('*')),
    all(supabase.from('finance_status_history').select('*').order('created_at')),
    all(supabase.from('finance_notes').select('*').order('created_at')),
    all(supabase.from('service_bookings').select('*, category:service_categories(vehicle_category)').order('created_at', { ascending: false })),
    all(supabase.from('gold_leads').select('*').order('created_at', { ascending: false })),
    all(supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(200)),
    all(supabase.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(300)),
    all(supabase.from('employee_daily_activity').select('*').order('day', { ascending: false }).limit(1000)),
    all(supabase.from('business_monthly').select('*').order('month')),
    all(supabase.from('saved_vehicles').select('vehicle_id')),
  ]);
  const custById = new Map(cust.map((c) => [c.id, c]));
  return {
    customers: cust.map(mapCustomer),
    managers: mgr.map(mapManager),
    employees: emp.map((e) => mapEmployee(e, met)),
    enquiries: enq.map((e) => ({
      id: remember(e), customerId: e.customer_id, customerName: custById.get(e.customer_id)?.name ?? 'Customer', phone: fmt10(custById.get(e.customer_id)?.phone ?? ''),
      vehicleId: e.vehicle_id ?? undefined, category: e.category, type: e.type, source: e.source, status: e.status, managerId: e.manager_id ?? '',
      employeeId: e.employee_id ?? '', location: e.location, createdAt: e.created_at, budget: e.budget ?? undefined, quotedPrice: e.quoted_price ?? undefined, message: e.message,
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
    dailyActivity: daily.map((d) => ({ date: `${d.day}T10:00:00`, employeeId: d.employee_id, calls: d.calls, connected: d.connected, enquiries: d.enquiries, followUps: d.follow_ups, visits: d.visits })),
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

export const api = {
  submitEnquiry: async (a: { name: string; phone: string; type: string; message: string; vehicleId?: string; location?: string; budget?: number }) =>
    lead(a.type === 'general' && !a.vehicleId ? 'general_enquiry' : 'vehicle_enquiry', undefined, check(await guarded('vehicle_enquiry', supabase.rpc('submit_enquiry', { p_name: a.name, p_phone: digits(a.phone), p_type: a.type, p_message: a.message, p_vehicle_id: a.vehicleId ?? null, p_location: a.location ?? null, p_budget: a.budget ?? null })))) as string,
  submitFinance: async (a: { name: string; phone: string; category: string; vehicleName: string; vehiclePrice: number; loanAmount: number; bankId: string; employment: string; location?: string; info?: string }) =>
    lead('finance_enquiry', a.category, check(await supabase.rpc('submit_finance_application', { p_name: a.name, p_phone: digits(a.phone), p_vehicle_category: a.category, p_vehicle_name: a.vehicleName, p_vehicle_price: a.vehiclePrice, p_loan_amount: a.loanAmount, p_bank_id: a.bankId, p_employment: a.employment, p_location: a.location ?? null, p_info: a.info ?? null }))) as string,
  submitService: async (a: { name: string; phone: string; vehicleType: string; brand: string; model: string; requirement: string; preferredDate: string; location?: string; notes?: string }) =>
    lead('service_request', a.vehicleType, check(await guarded('service_booking', supabase.rpc('submit_service_request', { p_name: a.name, p_phone: digits(a.phone), p_vehicle_type: a.vehicleType, p_brand: a.brand, p_model: a.model, p_requirement: a.requirement, p_preferred_date: a.preferredDate, p_location: a.location ?? null, p_notes: a.notes ?? '' })))) as string,
  submitGold: async (a: { name: string; phone: string; grams: number; loanAmount: number; bankId: string; location?: string }) => {
    const base = { p_name: a.name, p_phone: digits(a.phone), p_gold_grams: a.grams, p_loan_amount: a.loanAmount, p_bank_id: a.bankId || null, p_location: a.location ?? null };
    // the form is sent only after the consent box is ticked; the database stores the consent with the time and the policy version
    const r = await guarded('gold_loan', supabase.rpc('submit_gold_lead', { ...base, p_consent: true, p_consent_text: GOLD_CONSENT_TEXT + (document.documentElement.lang.startsWith('hi') ? ' (shown in Hindi)' : ''), p_privacy_version: PRIVACY_VERSION }));
    // PGRST202: this database does not have the consent fields yet, so use the function it has
    const res = r.error?.code === 'PGRST202' ? await guarded('gold_loan', supabase.rpc('submit_gold_lead', base)) : r;
    return lead('gold_loan', undefined, check(res)) as string;
  },
  submitReview: async (a: { name: string; location: string; rating: number; text: string; topic: string }) => { const r = check(await guarded('review', supabase.rpc('submit_review', { p_name: a.name, p_location: a.location, p_rating: a.rating, p_text: a.text, p_topic: a.topic }))); trackReview(); return r; },

  update: async (table: string, id: string, patch: Row, key = 'id') => { check(await supabase.from(table).update(patch).eq(key, rowId(id))); },
  insert: async (table: string, row: Row | Row[]) => { check(await supabase.from(table).insert(row)); },
  remove: async (table: string, match: Row) => { check(await supabase.from(table).delete().match(match)); },
  insertReturning: async (table: string, row: Row) => check(await supabase.from(table).insert(row).select().single()) as Row,

  setEnquiryStatus: (ref: string, status: EnquiryStatus) => api.update('enquiries', ref, { status }),
  setFinanceStatus: async (ref: string, status: FinanceStatus, note?: string) => { check(await supabase.rpc('update_finance_status', { p_application_id: rowId(ref), p_status: status, p_note: note ?? null })); },
  setDocument: async (ref: string, name: string, status: string) => { check(await supabase.from('finance_documents').update({ status, updated_at: new Date().toISOString() }).match({ application_id: rowId(ref), name })); },
  log: (actor: string, role: string, action: string, target: string) => supabase.from('activity_logs').insert({ actor, actor_role: role, action, target }).then(() => undefined),
};
