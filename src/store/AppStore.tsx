/**
 * Application store. Everything is read from and written to the Supabase database:
 * the collections are loaded for the signed-in role (row-level security decides what
 * that is), and every action writes to the database, updates the screen straight away
 * and then refreshes from the server.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type {
  ActivityLog, AppNotification, Bank, Customer, DailyActivity, Employee, Enquiry, EnquiryStatus, EnquiryType, FinanceApplication, FinanceLead, FinanceStatus, FollowUp,
  GoldLead, Interaction, LeadSource, Manager, Review, Role, ServiceRequest, Session, Vehicle, VehicleCategory,
} from '@/types';
import { publicError } from '@/lib/errors';
import { fmtDate, now } from '@/lib/date';
import { SUPABASE_KEY, SUPABASE_URL, supabase } from '@/lib/supabase';
import { cancelSale, fetchSales, saveSale, type Sale, type SaleInput } from '@/services/sales';
import { secondStepMissing } from '@/lib/mfa';
import { tooLongUnused } from '@/lib/idle';
import { staffAdmin } from '@/services/staffAdmin';
import { bootVehicles, BOOKING_STATUS_FROM_LEGACY, api, fetchProfile, fetchPublic, fetchScoped, rowId, sessionFromProfile, type Profile, type RequestKind, type DeletedKind } from '@/services/live';
import { forgetLists } from '@/lib/useAsync';
import { detailRow, type CustomerFields } from '@/lib/customer';
import { inr, uid } from '@/lib/format';

export interface DataState {
  vehicles: Vehicle[];
  banks: Bank[];
  dailyActivity: DailyActivity[];
  business: { month: string; revenue: number; unitsSold: number }[];
  customers: Customer[];
  managers: Manager[];
  employees: Employee[];
  enquiries: Enquiry[];
  followUps: FollowUp[];
  interactions: Interaction[];
  financeApps: FinanceApplication[];
  /** every finance enquiry (current and older lists) in one short form, for counts and reports */
  financeLeads: FinanceLead[];
  serviceRequests: ServiceRequest[];
  goldLeads: GoldLead[];
  reviews: Review[];
  notifications: AppNotification[];
  activity: ActivityLog[];
  saved: string[];
  session: Session | null;
  /** the password was right, but this account uses two-step login and the code is still missing: treated as signed out */
  codeNeeded: boolean;
  /** single sales this person may see; null while the database has no sales list (then only monthly totals are kept) */
  sales: Sale[] | null;
  /** the list exists but could not be loaded this time */
  salesFailed: boolean;
  settings: { businessName: string; phone: string; whatsapp: string; email: string; address: string; autoAssign: boolean; reviewInvites: boolean; overdueAlerts: boolean };
}

const SAVED_KEY = 'lw.live.saved';

/** Empty until the database answers; business details come from the settings table. */
const emptyState = (): DataState => ({
  vehicles: [], banks: [], dailyActivity: [], business: [], customers: [], managers: [], employees: [], enquiries: [], followUps: [],
  interactions: [], financeApps: [], financeLeads: [], serviceRequests: [], goldLeads: [], reviews: [], notifications: [], activity: [],
  saved: (() => { try { return JSON.parse(localStorage.getItem(SAVED_KEY) || '[]'); } catch { return []; } })(),
  session: null, codeNeeded: false, sales: null, salesFailed: false,
  settings: { businessName: 'Lovewanshi Enterprises and Auto Dealer', phone: '', whatsapp: '', email: '', address: '', autoAssign: true, reviewInvites: true, overdueAlerts: true },
});

export interface Toast { id: string; text: string; kind: 'success' | 'info' | 'error' }
export interface ReviewInvite { topic: Review['topic']; reason: string }

type NewEnquiry = Pick<Enquiry, 'customerName' | 'phone' | 'type' | 'message'> & Partial<Pick<Enquiry, 'vehicleId' | 'category' | 'location' | 'budget' | 'source'>> & { details?: CustomerFields };

export interface WalkIn {
  name: string; phone: string; location: string; source: LeadSource; type: EnquiryType; category: VehicleCategory; message: string;
  vehicleId?: string; budget?: number; employeeId?: string;
  /** father's name and address, as far as the customer told them */
  details?: CustomerFields;
  /** the day the customer said they will come, decide or pay (YYYY-MM-DD) */
  promisedOn?: string;
  reminder?: { dueAt: string; nextAction: string };
}

/** The buyer as typed in the sale form. With a mobile number they become a customer; without, only the name is kept with the sale. */
export interface SaleBuyer { phone: string; details: CustomerFields }

function toVehicleRow(v: Partial<Vehicle>) {
  const m: Record<string, string> = { brand: 'brand', model: 'model', category: 'category', condition: 'condition', year: 'year', price: 'price', location: 'location', fuel: 'fuel', power: 'power', transmission: 'transmission', usage: 'usage', owners: 'owners', color: 'color', specs: 'specs', description: 'description', featured: 'featured', financeAvailable: 'finance_available', status: 'status', photos: 'photo_urls' };
  return Object.fromEntries(Object.entries(v).filter(([k]) => m[k]).map(([k, val]) => [m[k], val]));
}

function makeActions(set: (fn: (s: DataState) => DataState) => void, get: () => DataState, toast: (t: string, k?: Toast['kind']) => void, reload: () => Promise<void>) {
  const stamp = () => now().toISOString();
  const me = () => get().session?.name ?? 'Team';
  const myRole = () => get().session?.role ?? 'system';
  const errText = (e: unknown) => publicError(e, 'Something went wrong');
  /** Live mode: run the database write, then refresh from the server. */
  const remote = (fn: () => Promise<unknown>, ok?: string, logAction?: [string, string]) => {
    void (async () => {
      try {
        await fn();
        if (logAction && myRole() !== 'customer') await api.log(me(), myRole(), logAction[0], logAction[1]);
        if (ok) toast(ok);
      } catch (e) {
        toast(errText(e), 'error');
      }
      await reload();
    })();
  };
  const interaction = (customerId: string, type: Interaction['type'], text: string, amount?: number) =>
    api.insert('interactions', { customer_id: customerId, type, text, by_name: me(), amount: amount ?? null });
  /** The person with this mobile number, or a new customer. Details that were typed in are kept either way; nothing saved before is emptied. */
  const personFor = async (x: { name: string; phone: string; location: string; source: LeadSource; interest?: string; employeeId: string; details?: CustomerFields }) => {
    const phone = x.phone.replace(/\D/g, '').slice(-10);
    const details = detailRow(x.details ?? {}, true);
    const found = await api.customerByPhone(phone);
    if (found) {
      try { if (Object.keys(details).length) await api.update('customers', found.id as string, details); } catch (e) { throw new Error(errText(e)); }
      return { id: found.id as string, name: found.name as string, known: true, employeeId: (found.employee_id as string | null) ?? '' };
    }
    const id = crypto.randomUUID(); // made here: the database does not have to show the new row back to the person saving it
    try {
      await api.insert('customers', { id, name: x.name.trim(), phone, location: x.location, source: x.source, status: 'lead', employee_id: x.employeeId || null, ...(x.interest ? { interest: x.interest } : {}), ...details });
    } catch (e) {
      if (/duplicate key/i.test((e as Error).message)) throw new Error('This mobile number already belongs to a customer another colleague looks after. Ask the owner or your manager to assign them to you.');
      throw new Error(errText(e));
    }
    return { id, name: x.name.trim(), known: false, employeeId: x.employeeId };
  };
  /** The buyer of a sale: a chosen customer whose details may have been completed, or a new one when there is a mobile number. */
  const buyerFor = async (b: SaleBuyer | undefined, x: SaleInput, interest?: string): Promise<string> => {
    if (!b) return x.customerId;
    if (x.customerId) {
      const c = get().customers.find((q) => q.id === x.customerId);
      const row = detailRow(b.details), before = detailRow(c ?? {});
      if (c && Object.keys(row).some((k) => row[k] !== before[k])) { try { await api.update('customers', x.customerId, row); } catch (e) { throw new Error(errText(e)); } }
      return x.customerId;
    }
    if (!b.phone) return '';
    return (await personFor({ name: x.buyer, phone: b.phone, location: (b.details.village ?? '').trim(), source: x.via === 'website' ? 'website' : 'walk-in', interest, employeeId: x.employeeId, details: b.details })).id;
  };
  const actorName = () => get().session?.name ?? 'Website visitor';
  const log = (s: DataState, action: string, target: string): DataState => ({
    ...s,
    activity: [{ id: uid('a'), actor: s.session?.name ?? 'Website visitor', role: s.session?.role ?? 'system', action, target, at: stamp() }, ...s.activity],
  });
  const notify = (s: DataState, n: Omit<AppNotification, 'id' | 'at' | 'read'>): DataState => ({
    ...s, notifications: [{ ...n, id: uid('nt'), at: stamp(), read: false }, ...s.notifications],
  });

  return {
    // ---------- session ----------
    logout() {
      // forget the saved session on this device at once, so a reload straight after logging out cannot restore it;
      // signOut then ends the session on the server
      let token: string | undefined;
      try {
        token = (JSON.parse(localStorage.getItem('lw.auth') ?? sessionStorage.getItem('lw.auth') ?? '{}') as { access_token?: string }).access_token;
        localStorage.removeItem('lw.auth'); sessionStorage.removeItem('lw.auth');
      } catch { /* storage blocked */ }
      if (token) void fetch(`${SUPABASE_URL}/auth/v1/logout`, { method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` }, keepalive: true }).catch(() => undefined);
      void supabase.auth.signOut({ scope: 'local' });
      set((s) => ({ ...s, session: null, codeNeeded: false, sales: null }));
      toast('You have been logged out', 'info');
    },
    updateProfile(patch: Partial<Session>) {
      remote(async () => {
        const { data } = await supabase.auth.getUser();
        if (!data.user) return;
        await api.update('profiles', data.user.id, { full_name: patch.name, phone: patch.phone ?? null, email: patch.email ?? null });
      }, 'Profile updated');
      set((s) => {
        if (!s.session) return s;
        const session = { ...s.session, ...patch };
        const customers = s.session.role === 'customer' ? s.customers.map((c) => (c.id === s.session!.userId ? { ...c, name: session.name, email: session.email, phone: session.phone ?? c.phone } : c)) : s.customers;
        return { ...s, session, customers };
      });
      toast('Profile updated');
    },
    toggleSaved(id: string) {
      const s0 = get();
      const has0 = s0.saved.includes(id);
      const saved = has0 ? s0.saved.filter((x) => x !== id) : [id, ...s0.saved];
      set((s) => ({ ...s, saved }));
      localStorage.setItem(SAVED_KEY, JSON.stringify(saved));
      const cid = s0.session?.role === 'customer' && s0.customers.some((c) => c.id === s0.session!.userId) ? s0.session.userId : null;
      if (cid) remote(() => (has0 ? api.remove('saved_vehicles', { customer_id: cid, vehicle_id: id }) : api.insert('saved_vehicles', { customer_id: cid, vehicle_id: id })));
      toast(has0 ? 'Removed from saved vehicles' : 'Saved to your shortlist', 'info');
    },

    // ---------- enquiries ----------
    async addEnquiry(e: NewEnquiry): Promise<string> {
      const ref = await api.submitEnquiry({ name: e.customerName, phone: e.phone, type: e.type, message: e.message, vehicleId: e.vehicleId, location: e.location, budget: e.budget, details: e.details });
      await reload();
      return ref;
    },
    /**
     * A customer who visited, phoned or wrote directly: staff save the person (or find them by mobile number) and what they
     * asked for. Uses the tables and permissions staff already have; throws a sentence for the form when it cannot be saved.
     */
    async addWalkIn(w: WalkIn): Promise<void> {
      const s = get();
      const vehicle = s.vehicles.find((v) => v.id === w.vehicleId);
      const found = await personFor({ ...w, employeeId: w.employeeId ?? '', interest: vehicle?.category ?? (w.type === 'purchase' || w.type === 'sell' || w.type === 'general' ? w.category : w.type) });
      const employeeId = w.employeeId || found.employeeId;
      const emp = s.employees.find((e) => e.id === employeeId);
      const enquiryId = crypto.randomUUID();
      try {
        await api.insert('enquiries', { id: enquiryId, customer_id: found.id, vehicle_id: vehicle?.id ?? null, category: vehicle?.category ?? w.category, type: w.type, source: w.source, employee_id: employeeId || null, manager_id: emp?.managerId || null,
          location: w.location, budget: w.budget ?? null, message: w.message.trim(), ...(w.promisedOn ? { promised_on: w.promisedOn } : {}) });
      } catch (e) { throw new Error(errText(e)); }
      // the visit is saved now; the history, the log and the message to the employee must not turn it into an error
      await interaction(found.id, w.source === 'walk-in' ? 'visit' : w.source === 'phone' ? 'call' : w.source === 'whatsapp' ? 'whatsapp' : 'enquiry', w.message.trim()).catch(() => undefined);
      if (employeeId && employeeId !== s.session?.userId) await api.insert('notifications', { recipient_role: 'employee', recipient_id: employeeId, title: 'New enquiry assigned', body: `${found.name} assigned to you.`, kind: 'enquiry', link: '/app/employee/enquiries' }).catch(() => undefined);
      let reminded = true;
      if (w.reminder && employeeId) {
        try {
          await api.insert('follow_ups', { customer_id: found.id, enquiry_id: enquiryId, employee_id: employeeId, requirement: vehicle ? `${vehicle.brand} ${vehicle.model}` : w.message.trim().slice(0, 200), due_at: w.reminder.dueAt, next_action: w.reminder.nextAction, priority: 'medium' });
          await interaction(found.id, 'reminder', `Reminder set: ${new Date(w.reminder.dueAt).toLocaleString('en-IN', { weekday: 'long', hour: 'numeric', minute: '2-digit' })} — ${w.reminder.nextAction}`).catch(() => undefined);
        } catch { reminded = false; }
      }
      await api.log(me(), myRole(), 'added a customer enquiry for', found.name);
      if (reminded) toast(w.reminder ? 'Customer enquiry and reminder saved' : 'Customer enquiry saved');
      else toast('The enquiry is saved, but the reminder is not. Please add it under Follow-ups.', 'error');
      await reload();
    },
    /**
     * A completed sale. Marks the vehicle as sold, adds the price to that month's total and notes it on the buyer.
     * Nothing about the buyer goes into the public vehicle record.
     */
    async recordSale(x: { vehicleId?: string; title: string; price: number; date: string; customerId?: string; closeEnquiries: boolean; list?: SaleInput & { id: string }; buyer?: SaleBuyer }): Promise<void> {
      const s = get();
      let listed = false;
      let customerId = x.customerId;
      const vehicle = s.vehicles.find((v) => v.id === x.vehicleId);
      if (x.list) customerId = await buyerFor(x.buyer, x.list, vehicle?.category ?? (x.list.kind === 'part' ? 'service' : undefined)) || undefined;
      try {
        // with the sales list, the database saves the sale, the month's total and the vehicle's status in one step
        if (x.list) listed = (await saveSale(x.list.id, { ...x.list, customerId: customerId ?? '', enquiryId: x.list.enquiryId && rowId(x.list.enquiryId) }, true)) !== null;
        // without it: the total first. If this fails, nothing else has changed and the owner can simply try again
        if (!listed) await api.addToMonth(x.date.slice(0, 7), x.price, 1);
      } catch (e) { throw new Error(errText(e)); }
      const missed: string[] = [];
      const step = async (label: string, fn: () => Promise<unknown>) => { try { await fn(); } catch { missed.push(label); } };
      if (x.vehicleId && !listed) await step('vehicle status', () => api.update('vehicles', x.vehicleId!, { status: 'sold' }));
      if (customerId) {
        const buyerId = customerId;
        await step('customer status', () => api.update('customers', buyerId, { status: 'customer' }));
        await step('customer history', () => interaction(buyerId, 'note', `Bought ${x.title} on ${fmtDate(x.date)}`, x.price));
        if (x.closeEnquiries) for (const e of s.enquiries.filter((q) => !['converted', 'lost'].includes(q.status) && (q.id === x.list?.enquiryId || (x.vehicleId && q.customerId === buyerId && q.vehicleId === x.vehicleId)))) await step(`enquiry ${e.id}`, () => api.setEnquiryStatus(e.id, 'converted'));
      }
      if (!listed) await api.log(me(), myRole(), 'recorded the sale of', `${x.title} (${inr(x.price)})`);
      if (missed.length) toast(`The sale is ${listed ? 'saved' : 'in the monthly total'}, but this was not updated: ${missed.join(', ')}. Please change it by hand.`, 'error');
      else toast('Sale recorded');
      await reload();
    },
    /** Correct a sale in the list, for example when the buyer pays the rest. */
    async updateSale(id: string, x: SaleInput, buyer?: SaleBuyer): Promise<void> {
      const customerId = await buyerFor(buyer, x);
      try { await saveSale(id, { ...x, customerId }, false); } catch (e) { throw new Error(errText(e)); }
      toast('Sale updated');
      await reload();
    },
    /** Owner: cancel a sale entered by mistake or taken back. It stays in the list as cancelled. */
    async cancelSale(id: string, reason: string, available: boolean): Promise<void> {
      try { await cancelSale(id, reason, available); } catch (e) { throw new Error(errText(e)); }
      toast('Sale cancelled');
      await reload();
    },
    /** Owner: enter or correct one month's sales total. */
    async setMonthlySales(month: string, revenue: number, units: number): Promise<void> {
      try { await api.setMonth(month, revenue, units); } catch (e) { throw new Error(errText(e)); }
      await api.log(me(), myRole(), 'updated the sales total for', month);
      toast('Monthly figures saved');
      await reload();
    },
    updateEnquiryStatus(id: string, status: EnquiryStatus) {
      const enq = get().enquiries.find((e) => e.id === id);
      remote(async () => { await api.setEnquiryStatus(id, status); if (enq) await interaction(enq.customerId, 'status', `Enquiry ${id} marked ${status}`); }, `Enquiry ${id} updated to “${status}”`, [`changed status to ${status} for`, id]);
      set((s) => {
        const enq = s.enquiries.find((e) => e.id === id);
        if (!enq) return s;
        const next = {
          ...s,
          enquiries: s.enquiries.map((e) => (e.id === id ? { ...e, status } : e)),
          interactions: [{ id: uid('i'), customerId: enq.customerId, type: 'status' as const, text: `Enquiry ${id} marked ${status}`, by: actorName(), at: stamp() }, ...s.interactions],
        };
        return log(next, `changed status to ${status} for`, id);
      });
      toast(`Enquiry ${id} updated to “${status}”`);
    },
    /** Takes an enquiry out of the lists; the owner or the manager can bring it back. */
    async deleteEnquiry(id: string, reason: string): Promise<void> {
      try { await api.deleteEnquiry(id, reason); } catch (e) { throw new Error(errText(e)); }
      set((s) => ({ ...s, enquiries: s.enquiries.filter((e) => e.id !== id) }));
      toast('Enquiry deleted');
      await reload();
    },
    async restoreEnquiry(id: string): Promise<void> {
      try { await api.restoreEnquiry(id); } catch (e) { throw new Error(errText(e)); }
      toast('The enquiry is back in the list');
      await reload();
    },
    /** Takes a customer, sale, reminder or service booking out of every list; the owner or the manager can bring it back. */
    async deleteItem(kind: DeletedKind, id: string, vehicleBack = false): Promise<void> {
      try { await api.deleteItem(kind, id, vehicleBack); } catch (e) { throw new Error(errText(e)); }
      set((s) => (kind === 'customer' ? { ...s, customers: s.customers.filter((c) => c.id !== id), enquiries: s.enquiries.filter((e) => e.customerId !== id), followUps: s.followUps.filter((f) => f.customerId !== id) }
        : kind === 'follow_up' ? { ...s, followUps: s.followUps.filter((f) => f.id !== id) } : kind === 'sale' ? { ...s, sales: s.sales && s.sales.filter((x) => x.id !== id) } : s));
      toast(({ customer: 'Customer deleted', sale: 'Sale deleted', follow_up: 'Reminder deleted', service_booking: 'Service booking deleted' })[kind]);
      await reload();
    },
    async restoreItem(id: string): Promise<void> {
      try { await api.restoreItem(id); } catch (e) { throw new Error(errText(e)); }
      toast('It is back in the list');
      await reload();
    },
    assignEnquiry(id: string, employeeId: string) {
      const emp = get().employees.find((e) => e.id === employeeId);
      remote(async () => {
        await api.update('enquiries', id, { employee_id: employeeId, manager_id: emp?.managerId || null });
        await api.insert('notifications', { recipient_role: 'employee', recipient_id: employeeId, title: 'New enquiry assigned', body: `${id} assigned to you.`, kind: 'enquiry', link: '/app/employee/enquiries' }).catch(() => undefined);
      }, 'Enquiry reassigned', [`assigned ${id} to`, emp?.name ?? '']);
      set((s) => {
        const emp = s.employees.find((e) => e.id === employeeId)!;
        let next = { ...s, enquiries: s.enquiries.map((e) => (e.id === id ? { ...e, employeeId, managerId: emp.managerId } : e)) };
        next = notify(next, { role: 'employee', userId: employeeId, title: 'New enquiry assigned', body: `${id} assigned to you.`, kind: 'enquiry', link: '/app/employee/enquiries' });
        return log(next, `assigned ${id} to`, emp.name);
      });
      toast('Enquiry reassigned');
    },
    updateCustomerStatus(id: string, status: Customer['status']) {
      remote(() => api.update('customers', id, { status }), 'Customer status updated');
      set((s) => log({ ...s, customers: s.customers.map((c) => (c.id === id ? { ...c, status } : c)) }, `updated customer status to ${status} for`, s.customers.find((c) => c.id === id)?.name ?? id));
      toast('Customer status updated');
    },

    /** Staff: correct a customer's name, village, father's name and address. Throws a sentence for the form. */
    async updateCustomer(id: string, x: { name: string; location: string; details: CustomerFields }): Promise<void> {
      try { await api.update('customers', id, { name: x.name.trim().replace(/\s+/g, ' '), location: x.location, ...detailRow(x.details) }); } catch (e) { throw new Error(errText(e)); }
      await api.log(me(), myRole(), 'updated the details of', x.name.trim());
      toast('Customer details saved');
      await reload();
    },
    /** The day the customer promised; empty takes it away. */
    setPromisedDate(id: string, date: string) {
      set((s) => ({ ...s, enquiries: s.enquiries.map((e) => (e.id === id ? { ...e, promisedOn: date || undefined } : e)) }));
      remote(() => api.update('enquiries', id, { promised_on: date || null }), 'Promised date saved');
    },
    /** Owner or manager: a client, or all clients and open work of an employee, goes to another employee. */
    async moveClients(to: string, x: { customerId?: string; fromId?: string }): Promise<number> {
      let n: number;
      try { n = await api.moveClients(to, x); } catch (e) { throw new Error(errText(e)); }
      if (x.customerId) toast('Client moved');
      await reload();
      return n;
    },
    /** The signed-in customer changes or cancels something they sent. Throws a sentence for the form. */
    async editRequest(kind: RequestKind, id: string, values: Record<string, string>): Promise<void> {
      try { await api.editRequest(kind, id, values); } catch (e) { throw new Error(errText(e)); }
      toast('Your changes are saved');
      await reload();
    },
    async cancelRequest(kind: RequestKind, id: string, reason: string): Promise<void> {
      try { await api.cancelRequest(kind, id, reason); } catch (e) { throw new Error(errText(e)); }
      toast(kind === 'review' ? 'Your review is deleted' : 'Your request is cancelled');
      await reload();
    },
    async saveMyDetails(name: string, v: CustomerFields): Promise<void> {
      try { await api.saveMyDetails(name, v); } catch (e) { throw new Error(errText(e)); }
      toast('Your details have been saved');
      await reload();
    },

    // ---------- follow-ups ----------
    addFollowUp(f: Omit<FollowUp, 'id' | 'notes' | 'status'> & { note?: string }) {
      return remote(async () => {
        const row = await api.insertReturning('follow_ups', { customer_id: f.customerId, enquiry_id: f.enquiryId ? rowId(f.enquiryId) : null, employee_id: f.employeeId, requirement: f.requirement, quoted_price: f.quotedPrice ?? null, due_at: f.dueAt, next_action: f.nextAction, priority: f.priority });
        if (f.note) await api.insert('negotiation_notes', { follow_up_id: row.id, employee_id: f.employeeId, text: f.note, amount: f.quotedPrice ?? null });
        await interaction(f.customerId, 'reminder', `Reminder set: ${new Date(f.dueAt).toLocaleString('en-IN', { weekday: 'long', hour: 'numeric', minute: '2-digit' })} — ${f.nextAction}`);
      }, 'Reminder created', ['created follow-up reminder for', f.customerName]);
    },
    completeFollowUp(id: string) {
      const fu = get().followUps.find((x) => x.id === id);
      remote(async () => { await api.update('follow_ups', id, { status: 'completed' }); if (fu) await interaction(fu.customerId, 'call', `Follow-up completed: ${fu.nextAction}`); }, 'Follow-up marked as completed', ['completed follow-up with', fu?.customerName ?? '']);
      set((s) => {
        const fu = s.followUps.find((f) => f.id === id)!;
        const next = { ...s, followUps: s.followUps.map((f) => (f.id === id ? { ...f, status: 'completed' as const } : f)), interactions: [{ id: uid('i'), customerId: fu.customerId, type: 'call' as const, text: `Follow-up completed: ${fu.nextAction}`, by: actorName(), at: stamp() }, ...s.interactions] };
        return log(next, 'completed follow-up with', fu.customerName);
      });
      toast('Follow-up marked as completed');
    },
    rescheduleFollowUp(id: string, dueAt: string, reason?: string) {
      const fu = get().followUps.find((x) => x.id === id);
      const text = `Rescheduled to ${new Date(dueAt).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}${reason ? ` — ${reason}` : ''}`;
      remote(async () => {
        await api.update('follow_ups', id, { due_at: dueAt, status: 'rescheduled' });
        await api.insert('negotiation_notes', { follow_up_id: id, employee_id: fu?.employeeId ?? null, text });
        if (fu) await interaction(fu.customerId, 'reminder', text);
      }, 'Follow-up rescheduled', ['rescheduled follow-up with', fu?.customerName ?? '']);
      set((s) => {
        const fu = s.followUps.find((f) => f.id === id)!;
        const text = `Rescheduled to ${new Date(dueAt).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}${reason ? ` — ${reason}` : ''}`;
        const next = {
          ...s,
          followUps: s.followUps.map((f) => (f.id === id ? { ...f, dueAt, status: 'rescheduled' as const, notes: [...f.notes, { id: uid('n'), text, by: f.employeeId, at: stamp() }] } : f)),
          interactions: [{ id: uid('i'), customerId: fu.customerId, type: 'reminder' as const, text, by: actorName(), at: stamp() }, ...s.interactions],
        };
        return log(next, 'rescheduled follow-up with', fu.customerName);
      });
      toast('Follow-up rescheduled');
    },
    addNegotiationNote(id: string, text: string, amount?: number) {
      const fu = get().followUps.find((x) => x.id === id);
      remote(async () => {
        await api.insert('negotiation_notes', { follow_up_id: id, employee_id: fu?.employeeId ?? null, text, amount: amount ?? null });
        if (amount) await api.update('follow_ups', id, { quoted_price: amount });
        if (fu) await interaction(fu.customerId, amount ? 'quote' : 'note', text, amount);
      }, 'Negotiation note saved', ['added negotiation note for', fu?.customerName ?? '']);
      set((s) => {
        const fu = s.followUps.find((f) => f.id === id)!;
        const next = {
          ...s,
          followUps: s.followUps.map((f) => (f.id === id ? { ...f, quotedPrice: amount ?? f.quotedPrice, notes: [...f.notes, { id: uid('n'), text, by: f.employeeId, at: stamp(), amount }] } : f)),
          interactions: [{ id: uid('i'), customerId: fu.customerId, type: amount ? ('quote' as const) : ('note' as const), text, by: actorName(), at: stamp(), amount }, ...s.interactions],
        };
        return log(next, 'added negotiation note for', fu.customerName);
      });
      toast('Negotiation note saved');
    },

    // ---------- finance ----------
    async addFinanceApp(a: Omit<FinanceApplication, 'id' | 'status' | 'appliedAt' | 'documents' | 'history' | 'notes' | 'employeeId' | 'customerId'>): Promise<string> {
      const ref = await api.submitFinance({ name: a.customerName, phone: a.phone, category: a.vehicleCategory, vehicleName: a.vehicleName, vehiclePrice: a.vehiclePrice, loanAmount: a.loanAmount, bankId: a.bankId, employment: a.employment, location: a.location, info: a.info });
      await reload();
      return ref;
    },
    updateFinanceStatus(id: string, status: FinanceStatus, note?: string) {
      remote(() => api.setFinanceStatus(id, status, note), `Application ${id} → ${status.replace('-', ' ')}`);
      set((s) => {
        const app = s.financeApps.find((f) => f.id === id)!;
        let next: DataState = { ...s, financeApps: s.financeApps.map((f) => (f.id === id ? { ...f, status, history: [...f.history, { status, at: stamp(), by: actorName(), note }] } : f)) };
        next = notify(next, { role: 'customer', userId: app.customerId, title: 'Finance application update', body: `${id} is now “${status.replace('-', ' ')}”.`, kind: 'finance', link: '/app/customer/finance' });
        if (s.session?.role === 'bank') next = notify(next, { role: 'owner', title: 'Bank updated an application', body: `${id} · ${app.customerName} → ${status}`, kind: 'finance', link: '/app/owner/finance' });
        return log(next, `moved ${id} to ${status} for`, app.customerName);
      });
      toast(`Application ${id} → ${status.replace('-', ' ')}`);
    },
    addFinanceNote(id: string, text: string) {
      remote(() => api.insert('finance_notes', { application_id: rowId(id), by_name: me(), text }), 'Note added');
      set((s) => ({ ...s, financeApps: s.financeApps.map((f) => (f.id === id ? { ...f, notes: [...f.notes, { by: actorName(), text, at: stamp() }] } : f)) }));
      toast('Note added');
    },
    setDocumentStatus(id: string, name: string, status: 'pending' | 'received' | 'verified') {
      remote(() => api.setDocument(id, name, status));
      set((s) => ({ ...s, financeApps: s.financeApps.map((f) => (f.id === id ? { ...f, documents: f.documents.map((d) => (d.name === name ? { ...d, status } : d)) } : f)) }));
    },

    // ---------- service ----------
    async addServiceRequest(r: Omit<ServiceRequest, 'id' | 'status' | 'createdAt' | 'employeeId' | 'customerId'>): Promise<string> {
      const ref = await api.submitService({ name: r.customerName, phone: r.phone, vehicleType: r.vehicleType, brand: r.brand, model: r.model, requirement: r.requirement, preferredDate: r.preferredDate, location: r.location, notes: r.notes });
      await reload();
      return ref;
    },
    updateServiceStatus(id: string, status: ServiceRequest['status']) {
      const r = get().serviceRequests.find((x) => x.id === id);
      remote(async () => {
        // customer notification and timeline entry come from the database trigger
        await api.update('service_bookings', id, { status: BOOKING_STATUS_FROM_LEGACY[status] });
      }, `Service ${id} → ${status}`, [`marked service ${status} for`, r?.customerName ?? id]);
      set((s) => {
        const r = s.serviceRequests.find((x) => x.id === id)!;
        let next: DataState = { ...s, serviceRequests: s.serviceRequests.map((x) => (x.id === id ? { ...x, status } : x)) };
        if (status === 'completed') next = notify(next, { role: 'customer', userId: r.customerId, title: 'Service completed', body: `${id} is complete. We’d love your feedback.`, kind: 'service', link: '/app/customer/reviews' });
        return log(next, `marked service ${status} for`, r.customerName);
      });
      toast(`Service ${id} → ${status}`);
    },

    // ---------- gold ----------
    async addGoldLead(g: Omit<GoldLead, 'id' | 'status' | 'createdAt' | 'employeeId' | 'customerId'> & { details?: CustomerFields }): Promise<string> {
      const ref = await api.submitGold({ name: g.name, phone: g.phone, grams: g.goldGrams, loanAmount: g.loanAmount, bankId: g.bankId, location: g.location, details: g.details });
      await reload();
      return ref;
    },
    updateGoldStatus(id: string, status: GoldLead['status']) {
      remote(() => api.update('gold_leads', id, { status }), `Gold lead ${id} → ${status}`, [`moved gold lead ${id} to`, status]);
      set((s) => log({ ...s, goldLeads: s.goldLeads.map((g) => (g.id === id ? { ...g, status } : g)) }, `moved gold lead ${id} to`, status));
      toast(`Gold lead ${id} → ${status}`);
    },

    // ---------- reviews ----------
    async addReview(r: Omit<Review, 'id' | 'date' | 'status'>): Promise<void> {
      await api.submitReview({ name: r.name, location: r.location, rating: r.rating, text: r.text, topic: r.topic });
      toast('Thank you! Your review has been submitted for moderation.');
      await reload();
    },
    setReviewStatus(id: string, status: Review['status']) {
      remote(() => api.update('reviews', id, { status }), status === 'approved' ? 'Review approved and published' : status === 'hidden' ? 'Review hidden from website' : 'Review moved to pending', [`${status === 'approved' ? 'approved' : status === 'hidden' ? 'hid' : 'reset'} review from`, get().reviews.find((r) => r.id === id)?.name ?? '']);
      set((s) => log({ ...s, reviews: s.reviews.map((r) => (r.id === id ? { ...r, status } : r)) }, `${status === 'approved' ? 'approved' : status === 'hidden' ? 'hid' : 'reset'} review from`, s.reviews.find((r) => r.id === id)?.name ?? id));
      toast(status === 'approved' ? 'Review approved and published' : status === 'hidden' ? 'Review hidden from website' : 'Review moved to pending');
    },
    respondReview(id: string, response: string) {
      remote(() => api.update('reviews', id, { response }), 'Response saved');
      set((s) => ({ ...s, reviews: s.reviews.map((r) => (r.id === id ? { ...r, response } : r)) }));
      toast('Response saved');
    },

    // ---------- notifications ----------
    markRead(id: string) {
      set((s) => ({ ...s, notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) }));
      remote(() => api.update('notifications', id, { read: true }));
    },
    markAllRead(role: Role, userId?: string) {
      const ids = get().notifications.filter((n) => !n.read).map((n) => n.id);
      set((s) => ({ ...s, notifications: s.notifications.map((n) => ({ ...n, read: true })) }));
      void role; void userId;
      return remote(async () => { for (const nid of ids) await api.update('notifications', nid, { read: true }); });
    },
    deleteNotifications(ids: string[]) {
      set((s) => ({ ...s, notifications: s.notifications.filter((n) => !ids.includes(n.id)) }));
      remote(() => api.deleteNotifications(ids), ids.length > 1 ? 'Messages deleted' : 'Message deleted');
    },
    sendMessage(role: Role, userId: string, title: string, body: string) {
      remote(() => api.insert('notifications', { recipient_role: role, recipient_id: userId, title, body, kind: 'message' }), 'Message sent');
      set((s) => notify(s, { role, userId, title, body, kind: 'message' }));
      toast('Message sent');
    },

    // ---------- catalogue & team ----------
    addVehicle(v: Omit<Vehicle, 'id' | 'listedAt'>) {
      return remote(() => api.insert('vehicles', toVehicleRow(v)), 'Vehicle added to inventory', ['added vehicle', `${v.brand} ${v.model}`]);
    },
    updateVehicle(id: string, patch: Partial<Vehicle>) {
      remote(() => api.update('vehicles', id, toVehicleRow(patch)), 'Vehicle updated');
      set((s) => log({ ...s, vehicles: s.vehicles.map((v) => (v.id === id ? { ...v, ...patch } : v)) }, 'updated vehicle', s.vehicles.find((v) => v.id === id)?.model ?? id));
      toast('Vehicle updated');
    },
    removeVehicle(id: string) {
      return remote(() => api.remove('vehicles', { id }), 'Vehicle removed', ['removed vehicle', get().vehicles.find((v) => v.id === id)?.model ?? id]);
    },
    /** Owner: these managers manage the team of `lead` from now on, or (null) each their own. */
    shareTeam(ids: string[], lead: string | null) {
      const name = (id: string) => get().managers.find((m) => m.id === id)?.name ?? '';
      return remote(() => Promise.all(ids.map((id) => api.update('managers', id, { team_with: lead }))), lead ? 'Both managers now manage the same team' : 'The teams are separate now', [lead ? 'shared one team between' : 'separated the team of', [...ids, ...(lead ? [lead] : [])].map(name).join(', ')]);
    },
    /** Owner: these employees belong to this manager from now on. Their customers and open enquiries come with them. */
    async moveToTeam(manager: { id?: string; code?: string }, ids: string[]): Promise<void> {
      const s = get();
      try {
        const id = manager.id ?? await api.managerId(manager.code!);
        await api.setTeam(id, ids);
        const names = s.employees.filter((e) => ids.includes(e.id)).map((e) => `${e.name} (${e.code})`).join(', ');
        await api.insert('notifications', { recipient_role: 'manager', recipient_id: id, title: 'New in your team', body: names.slice(0, 400), kind: 'activity', link: '/app/manager/team' }).catch(() => undefined);
        await api.log(me(), myRole(), 'moved into the team of', `${s.managers.find((m) => m.id === id)?.name ?? manager.code ?? ''}: ${names}`);
        toast('The team is saved');
      } catch (x) { toast('The employees could not be moved. Please open the manager and choose the team again.', 'error'); throw new Error(errText(x)); } finally { await reload(); }
    },
    addEmployee(e: Pick<Employee, 'name' | 'phone' | 'email' | 'managerId' | 'location' | 'designation'>) {
      return remote(() => api.insert('employees', { name: e.name, phone: e.phone, email: e.email || null, manager_id: e.managerId, location: e.location, designation: e.designation }), 'Employee added', ['added employee', e.name]);
    },
    setEmployeeStatus(id: string, status: Employee['status']) {
      remote(() => api.update('employees', id, { status }), 'Employee status updated');
      set((s) => log({ ...s, employees: s.employees.map((e) => (e.id === id ? { ...e, status } : e)) }, `set status ${status} for`, s.employees.find((e) => e.id === id)?.name ?? id));
      toast('Employee status updated');
    },
    /** Owner, or a manager for the own team: hands over the clients, then closes the login (the database signs them out and keeps their history). */
    async removeEmployee(id: string, to?: string): Promise<void> {
      const e = get().employees.find((x) => x.id === id);
      try {
        if (to) await api.moveClients(to, { fromId: id });
        if (myRole() === 'manager') await staffAdmin('deactivate', { code: e?.code }); // writes the log and tells the owner itself
        else await api.update('employees', id, { status: 'inactive' });
      } catch (x) { throw new Error(errText(x)); }
      if (myRole() !== 'manager') {
        await api.log(me(), myRole(), 'removed employee', `${e?.name ?? ''} (${e?.code ?? ''})`);
        if (e?.managerId) await api.insert('notifications', { recipient_role: 'manager', recipient_id: e.managerId, title: 'Employee removed from your team', body: `${e.code} · ${e.name}`, kind: 'activity', link: '/app/manager/team' }).catch(() => undefined);
      }
      toast('Employee removed');
      await reload();
    },
    addManager(m: Pick<Manager, 'name' | 'phone' | 'email' | 'location' | 'designation'>) {
      return remote(() => api.insert('managers', { name: m.name, phone: m.phone, email: m.email || null, location: m.location, designation: m.designation }), 'Manager added', ['added manager', m.name]);
    },
    updateSettings(patch: Partial<DataState['settings']>) {
      set((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
      const map: Record<string, string> = { businessName: 'business_name', phone: 'phone', whatsapp: 'whatsapp', email: 'email', address: 'address', autoAssign: 'auto_assign', reviewInvites: 'review_invites', overdueAlerts: 'overdue_alerts' };
      const row = Object.fromEntries(Object.entries(patch).map(([k, v]) => [map[k], v]));
      return remote(() => api.update('settings', 'true', { ...row, updated_at: new Date().toISOString() }), 'Settings saved');
    },
  };
}

export type Actions = ReturnType<typeof makeActions>;
interface Ctx {
  state: DataState;
  actions: Actions;
  toasts: Toast[];
  toast: (t: string, k?: Toast['kind']) => void;
  dismissToast: (id: string) => void;
  reviewInvite: ReviewInvite | null;
  inviteReview: (inv: ReviewInvite) => void;
  closeReviewInvite: () => void;
  /** the sign-in state has been resolved */
  authReady: boolean;
  /** public data (vehicles, banks, reviews) has loaded at least once */
  publicReady: boolean;
  reload: () => Promise<void>;
}
const StoreCtx = createContext<Ctx | null>(null);

export function AppStoreProvider({ children }: { children: ReactNode }) {
  // vehicles shown on this page are already in its HTML (bootVehicles); the database refresh below replaces them
  const [state, setState] = useState<DataState>(() => ({ ...emptyState(), vehicles: bootVehicles() }));
  const ref = useRef(state);
  ref.current = state;
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [reviewInvite, setReviewInvite] = useState<ReviewInvite | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [publicReady, setPublicReady] = useState(false);
  const shownTo = useRef<string | undefined>(undefined);

  /**
   * (Re)load everything this visitor may see. The questions to the database go out together instead of one after another:
   * from India each round trip costs about a fifth of a second. Nothing is shown until the server has confirmed the login.
   */
  const reload = useCallback(async () => {
    const loadPublic = async () => {
      try {
        const pub = await fetchPublic();
        const st = pub.settings;
        setState((s) => ({
          ...s, vehicles: pub.vehicles, banks: pub.banks, reviews: pub.reviews,
          settings: st ? { businessName: st.business_name, phone: st.phone, whatsapp: st.whatsapp, email: st.email, address: st.address, autoAssign: st.auto_assign, reviewInvites: st.review_invites, overdueAlerts: st.overdue_alerts } : s.settings,
        }));
      } catch (e) { console.error(e); } finally { setPublicReady(true); }
    };
    const loadMine = async () => {
      try {
        const known = (await supabase.auth.getSession()).data.session?.user.id;
        const salesFor = (p: Profile | null) => (p && ['owner', 'manager', 'employee'].includes(p.role) ? fetchSales().catch(() => 'failed' as const) : null);
        let early: ReturnType<typeof salesFor> = null;
        const [{ data }, mine, scoped] = await Promise.all([supabase.auth.getUser(), known ? fetchProfile(known).then((p) => { early = salesFor(p); return p; }) : null, known ? fetchScoped() : null]);
        const codeNeeded = !!data.user && await secondStepMissing(data.user);
        const same = !!data.user && data.user.id === known;
        let profile = !data.user || codeNeeded ? null : same ? mine : await fetchProfile();
        // a dashboard that nobody used for too long is closed before anything of it is shown
        const token = profile && profile.role !== 'customer' ? (await supabase.auth.getSession()).data.session?.access_token : undefined;
        if (token && tooLongUnused(token)) { await supabase.auth.signOut({ scope: 'local' }); profile = null; }
        if (profile?.id !== shownTo.current) { forgetLists(); shownTo.current = profile?.id; }
        if (!profile) {
          setState((s) => ({ ...s, codeNeeded, sales: null, session: null, customers: [], managers: [], employees: [], enquiries: [], followUps: [], interactions: [], financeApps: [], financeLeads: [], serviceRequests: [], goldLeads: [], notifications: [], activity: [], dailyActivity: [], business: [] }));
          return;
        }
        const provider = data.user?.app_metadata?.provider;
        const session = sessionFromProfile(profile, provider === 'google' ? 'google' : provider === 'phone' ? 'otp' : 'email');
        const own = same && scoped ? scoped : await fetchScoped();
        const sales = await (same ? early : salesFor(profile));
        setState((s) => ({ ...s, ...own, sales: sales === 'failed' ? s.sales ?? [] : sales, salesFailed: sales === 'failed', codeNeeded: false, saved: own.saved.length || session.role === 'customer' ? own.saved : s.saved, session }));
      } catch (e) { console.error(e); }
    };
    await Promise.all([loadPublic(), loadMine()]);
  }, []);

  useEffect(() => {
    let first = true;
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'TOKEN_REFRESHED') return;
      void reload().finally(() => { if (first) { first = false; setAuthReady(true); } });
    });
    return () => sub.subscription.unsubscribe();
  }, [reload]);

  const dismissToast = useCallback((id: string) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const recent = useRef<Record<string, number>>({});
  const toast = useCallback((text: string, kind: Toast['kind'] = 'success') => {
    // a message can be shown optimistically and again when the server confirms; show it once
    const t0 = Date.now();
    if (recent.current[text] && t0 - recent.current[text] < 5000) return;
    recent.current[text] = t0;
    const id = uid('t');
    setToasts((t) => [...t.slice(-2), { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3600);
  }, []);

  const actions = useMemo(() => makeActions((fn) => setState((s) => fn(s)), () => ref.current, toast, reload), [toast, reload]);

  /** Review invitations: only after meaningful completed activities, at most once per topic per browser session. */
  const inviteReview = useCallback((inv: ReviewInvite) => {
    if (!ref.current.settings.reviewInvites) return;
    const k = `lw.invited.${inv.topic}`;
    if (sessionStorage.getItem(k)) return;
    sessionStorage.setItem(k, '1');
    setTimeout(() => setReviewInvite(inv), 900);
  }, []);

  const value = useMemo<Ctx>(() => ({ state, actions, toasts, toast, dismissToast, reviewInvite, inviteReview, closeReviewInvite: () => setReviewInvite(null), authReady, publicReady, reload }), [state, actions, toasts, toast, dismissToast, reviewInvite, inviteReview, authReady, publicReady, reload]);
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('useStore outside provider');
  return c;
}
