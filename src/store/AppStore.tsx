/**
 * Frontend-only application store (Phase 1).
 *
 * Every mutation the UI performs goes through the action functions below. In
 * Phase 2 each action becomes an API call (e.g. Supabase insert/update) and the
 * collections are hydrated from the server — components keep calling the same
 * actions, so no UI rebuild is required.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type {
  ActivityLog, AppNotification, Bank, Customer, DailyActivity, Employee, Enquiry, EnquiryStatus, FinanceApplication, FinanceStatus, FollowUp,
  GoldLead, Interaction, Manager, Review, Role, ServiceRequest, Session, Vehicle,
} from '@/types';
import * as seed from '@/data/seed';
import { VEHICLES } from '@/data/catalog';
import { now } from '@/lib/date';
import { isLive } from '@/lib/mode';
import { SUPABASE_KEY, SUPABASE_URL, supabase } from '@/lib/supabase';
import { BOOKING_STATUS_FROM_LEGACY, api, fetchProfile, fetchPublic, fetchScoped, rowId, sessionFromProfile } from '@/services/live';
import { uid } from '@/lib/format';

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
  serviceRequests: ServiceRequest[];
  goldLeads: GoldLead[];
  reviews: Review[];
  notifications: AppNotification[];
  activity: ActivityLog[];
  saved: string[];
  session: Session | null;
  settings: { businessName: string; phone: string; whatsapp: string; email: string; address: string; autoAssign: boolean; reviewInvites: boolean; overdueAlerts: boolean };
}

const initial = (): DataState => ({
  vehicles: VEHICLES,
  banks: seed.BANKS,
  dailyActivity: seed.DAILY_ACTIVITY,
  business: seed.MONTHLY_BUSINESS,
  customers: seed.CUSTOMERS,
  managers: seed.MANAGERS,
  employees: seed.EMPLOYEES,
  enquiries: seed.ENQUIRIES,
  followUps: seed.FOLLOWUPS,
  interactions: seed.INTERACTIONS,
  financeApps: seed.FINANCE_APPS,
  serviceRequests: seed.SERVICE_REQUESTS,
  goldLeads: seed.GOLD_LEADS,
  reviews: seed.REVIEWS,
  notifications: seed.NOTIFICATIONS,
  activity: seed.ACTIVITY,
  saved: ['v011', 'v013'],
  session: null,
  settings: {
    businessName: seed.BUSINESS.full, phone: seed.BUSINESS.phone, whatsapp: seed.BUSINESS.whatsapp, email: seed.BUSINESS.email,
    address: seed.BUSINESS.address, autoAssign: true, reviewInvites: true, overdueAlerts: true,
  },
});

const KEY = 'lw.demo.state.v4';
const SAVED_KEY = 'lw.live.saved';

/** Live mode starts empty and is filled from Supabase. */
const liveInitial = (): DataState => ({
  ...initial(),
  vehicles: [], banks: [], dailyActivity: [], business: [], customers: [], managers: [], employees: [], enquiries: [], followUps: [],
  interactions: [], financeApps: [], serviceRequests: [], goldLeads: [], reviews: [], notifications: [], activity: [],
  saved: (() => { try { return JSON.parse(localStorage.getItem(SAVED_KEY) || '[]'); } catch { return []; } })(),
  session: null,
});

function load(): DataState {
  if (isLive) return liveInitial();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...initial(), ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return initial();
}

export const DEMO_IDENTITIES: Record<Role, Session> = {
  owner: { role: 'owner', userId: 'owner', name: seed.OWNER.name, phone: seed.OWNER.phone, method: 'demo' },
  manager: { role: 'manager', userId: seed.DEMO_MANAGER_ID, name: 'Vikram Singh Thakur', phone: '+91 94250 31872', method: 'demo' },
  employee: { role: 'employee', userId: seed.DEMO_EMPLOYEE_ID, name: 'Amit Verma', method: 'demo' },
  bank: { role: 'bank', userId: seed.DEMO_BANK_ID, name: 'State Bank of India', method: 'demo' },
  customer: { role: 'customer', userId: seed.DEMO_CUSTOMER_ID, name: 'Mohan Lal Patel', phone: seed.CUSTOMERS[1].phone, method: 'demo' },
};

export interface Toast { id: string; text: string; kind: 'success' | 'info' | 'error' }
export interface ReviewInvite { topic: Review['topic']; reason: string }

type NewEnquiry = Pick<Enquiry, 'customerName' | 'phone' | 'type' | 'message'> & Partial<Pick<Enquiry, 'vehicleId' | 'category' | 'location' | 'budget' | 'source'>>;

function toVehicleRow(v: Partial<Vehicle>) {
  const m: Record<string, string> = { brand: 'brand', model: 'model', category: 'category', condition: 'condition', year: 'year', price: 'price', location: 'location', fuel: 'fuel', power: 'power', transmission: 'transmission', usage: 'usage', owners: 'owners', color: 'color', specs: 'specs', description: 'description', featured: 'featured', financeAvailable: 'finance_available', status: 'status' };
  return Object.fromEntries(Object.entries(v).filter(([k]) => m[k]).map(([k, val]) => [m[k], val]));
}

function makeActions(set: (fn: (s: DataState) => DataState) => void, get: () => DataState, toast: (t: string, k?: Toast['kind']) => void, reload: () => Promise<void>) {
  const stamp = () => now().toISOString();
  const LIVE = isLive;
  const me = () => get().session?.name ?? 'Team';
  const myRole = () => get().session?.role ?? 'system';
  const errText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');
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
  const actorName = () => get().session?.name ?? 'Website visitor';
  const log = (s: DataState, action: string, target: string): DataState => ({
    ...s,
    activity: [{ id: uid('a'), actor: s.session?.name ?? 'Website visitor', role: s.session?.role ?? 'system', action, target, at: stamp() }, ...s.activity],
  });
  const notify = (s: DataState, n: Omit<AppNotification, 'id' | 'at' | 'read'>): DataState => ({
    ...s, notifications: [{ ...n, id: uid('nt'), at: stamp(), read: false }, ...s.notifications],
  });

  /** find or create a customer record for a phone number */
  const ensureCustomer = (s: DataState, name: string, phone: string, location?: string, interest?: Customer['interest']): [DataState, Customer] => {
    const digits = phone.replace(/\D/g, '').slice(-10);
    const sessionCustomer = s.session?.role === 'customer' ? s.customers.find((c) => c.id === s.session!.userId) : undefined;
    const found = sessionCustomer ?? s.customers.find((c) => c.phone.replace(/\D/g, '').slice(-10) === digits);
    if (found) return [s, found];
    const emp = s.employees.filter((e) => e.status === 'active')[s.customers.length % 11] ?? s.employees[0];
    const c: Customer = {
      id: uid('c'), name, phone: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`, location: location || 'Bawdikheda', joinedAt: stamp(),
      source: 'website', status: 'lead', employeeId: emp.id, interest: interest ?? 'tractor',
    };
    return [{ ...s, customers: [c, ...s.customers] }, c];
  };

  return {
    // ---------- session ----------
    login(session: Session) {
      if (LIVE) return; // live sign-in goes through Supabase Auth (see pages/auth)
      set((s) => {
        let next = { ...s, session };
        if (session.role === 'customer' && !s.customers.some((c) => c.id === session.userId)) {
          const c: Customer = { id: session.userId, name: session.name, phone: session.phone ?? '', email: session.email, location: 'Bawdikheda', joinedAt: stamp(), source: 'website', status: 'lead', employeeId: 'e1', interest: 'tractor' };
          next = { ...next, customers: [c, ...next.customers] };
        }
        return log(next, 'signed in as', session.role);
      });
    },
    logout() {
      if (LIVE) {
        // forget the saved session on this device at once, so a reload straight after logging out cannot restore it;
        // signOut then ends the session on the server
        let token: string | undefined;
        try {
          token = (JSON.parse(localStorage.getItem('lw.auth') ?? sessionStorage.getItem('lw.auth') ?? '{}') as { access_token?: string }).access_token;
          localStorage.removeItem('lw.auth'); sessionStorage.removeItem('lw.auth');
        } catch { /* storage blocked */ }
        if (token) void fetch(`${SUPABASE_URL}/auth/v1/logout`, { method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` }, keepalive: true }).catch(() => undefined);
        void supabase.auth.signOut({ scope: 'local' });
      }
      set((s) => ({ ...s, session: null }));
      toast('You have been logged out', 'info');
    },
    switchRole(role: Role) { set((s) => ({ ...s, session: DEMO_IDENTITIES[role] })); },
    updateProfile(patch: Partial<Session>) {
      if (LIVE) {
        remote(async () => {
          const { data } = await supabase.auth.getUser();
          if (!data.user) return;
          await api.update('profiles', data.user.id, { full_name: patch.name, phone: patch.phone ?? null, email: patch.email ?? null });
        }, 'Profile updated');
      }
      set((s) => {
        if (!s.session) return s;
        const session = { ...s.session, ...patch };
        const customers = s.session.role === 'customer' ? s.customers.map((c) => (c.id === s.session!.userId ? { ...c, name: session.name, email: session.email, phone: session.phone ?? c.phone } : c)) : s.customers;
        return { ...s, session, customers };
      });
      toast('Profile updated');
    },
    toggleSaved(id: string) {
      if (LIVE) {
        const s0 = get();
        const has0 = s0.saved.includes(id);
        const saved = has0 ? s0.saved.filter((x) => x !== id) : [id, ...s0.saved];
        set((s) => ({ ...s, saved }));
        localStorage.setItem(SAVED_KEY, JSON.stringify(saved));
        const cid = s0.session?.role === 'customer' && s0.customers.some((c) => c.id === s0.session!.userId) ? s0.session.userId : null;
        if (cid) remote(() => (has0 ? api.remove('saved_vehicles', { customer_id: cid, vehicle_id: id }) : api.insert('saved_vehicles', { customer_id: cid, vehicle_id: id })));
        toast(has0 ? 'Removed from saved vehicles' : 'Saved to your shortlist', 'info');
        return;
      }
      const has = get().saved.includes(id);
      set((s) => ({ ...s, saved: has ? s.saved.filter((x) => x !== id) : [id, ...s.saved] }));
      toast(has ? 'Removed from saved vehicles' : 'Saved to your shortlist', 'info');
    },

    // ---------- enquiries ----------
    async addEnquiry(e: NewEnquiry): Promise<string> {
      if (LIVE) {
        const ref = await api.submitEnquiry({ name: e.customerName, phone: e.phone, type: e.type, message: e.message, vehicleId: e.vehicleId, location: e.location, budget: e.budget });
        await reload();
        return ref;
      }
      let id = '';
      set((s0) => {
        const v = e.vehicleId ? s0.vehicles.find((x) => x.id === e.vehicleId) : undefined;
        const [s, c] = ensureCustomer(s0, e.customerName, e.phone, e.location, v?.category);
        const emp = s.employees.find((x) => x.id === c.employeeId) ?? s.employees[0];
        id = `ENQ-${1001 + s.enquiries.length + 1}`;
        const enq: Enquiry = {
          id, customerId: c.id, customerName: c.name, phone: c.phone, vehicleId: e.vehicleId, category: e.category ?? v?.category ?? 'other',
          type: e.type, source: e.source ?? 'website', status: 'new', managerId: emp.managerId, employeeId: emp.id,
          location: e.location || c.location, createdAt: stamp(), budget: e.budget, message: e.message,
        };
        let next: DataState = { ...s, enquiries: [enq, ...s.enquiries], interactions: [{ id: uid('i'), customerId: c.id, type: 'enquiry', text: `${e.type === 'purchase' ? 'Purchase' : e.type[0].toUpperCase() + e.type.slice(1)} enquiry${v ? ` for ${v.brand} ${v.model}` : ''} via website`, by: 'Website', at: stamp() }, ...s.interactions] };
        next = notify(next, { role: 'owner', title: 'New enquiry received', body: `${id} · ${c.name}${v ? ` · ${v.brand} ${v.model}` : ''}`, kind: 'enquiry', link: '/app/owner/enquiries' });
        next = notify(next, { role: 'employee', userId: emp.id, title: 'New enquiry assigned', body: `${id} · ${c.name} — call within 30 minutes.`, kind: 'enquiry', link: '/app/employee/enquiries' });
        next = notify(next, { role: 'manager', userId: emp.managerId, title: 'New case', body: `${id} assigned to ${emp.name}.`, kind: 'enquiry', link: '/app/manager/cases' });
        return log(next, 'submitted enquiry', `${id} (${c.name})`);
      });
      return id;
    },
    updateEnquiryStatus(id: string, status: EnquiryStatus) {
      if (LIVE) {
        const enq = get().enquiries.find((e) => e.id === id);
        remote(async () => { await api.setEnquiryStatus(id, status); if (enq) await interaction(enq.customerId, 'status', `Enquiry ${id} marked ${status}`); }, `Enquiry ${id} updated to “${status}”`, [`changed status to ${status} for`, id]);
      }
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
    assignEnquiry(id: string, employeeId: string) {
      if (LIVE) {
        const emp = get().employees.find((e) => e.id === employeeId);
        remote(async () => {
          await api.update('enquiries', id, { employee_id: employeeId, manager_id: emp?.managerId || null });
          await api.insert('notifications', { recipient_role: 'employee', recipient_id: employeeId, title: 'New enquiry assigned', body: `${id} assigned to you.`, kind: 'enquiry', link: '/app/employee/enquiries' }).catch(() => undefined);
        }, 'Enquiry reassigned', [`assigned ${id} to`, emp?.name ?? '']);
      }
      set((s) => {
        const emp = s.employees.find((e) => e.id === employeeId)!;
        let next = { ...s, enquiries: s.enquiries.map((e) => (e.id === id ? { ...e, employeeId, managerId: emp.managerId } : e)) };
        next = notify(next, { role: 'employee', userId: employeeId, title: 'New enquiry assigned', body: `${id} assigned to you.`, kind: 'enquiry', link: '/app/employee/enquiries' });
        return log(next, `assigned ${id} to`, emp.name);
      });
      toast('Enquiry reassigned');
    },
    updateCustomerStatus(id: string, status: Customer['status']) {
      if (LIVE) remote(() => api.update('customers', id, { status }), 'Customer status updated');
      set((s) => log({ ...s, customers: s.customers.map((c) => (c.id === id ? { ...c, status } : c)) }, `updated customer status to ${status} for`, s.customers.find((c) => c.id === id)?.name ?? id));
      toast('Customer status updated');
    },

    // ---------- follow-ups ----------
    addFollowUp(f: Omit<FollowUp, 'id' | 'notes' | 'status'> & { note?: string }) {
      if (LIVE) {
        return remote(async () => {
          const row = await api.insertReturning('follow_ups', { customer_id: f.customerId, enquiry_id: f.enquiryId ? rowId(f.enquiryId) : null, employee_id: f.employeeId, requirement: f.requirement, quoted_price: f.quotedPrice ?? null, due_at: f.dueAt, next_action: f.nextAction, priority: f.priority });
          if (f.note) await api.insert('negotiation_notes', { follow_up_id: row.id, employee_id: f.employeeId, text: f.note, amount: f.quotedPrice ?? null });
          await interaction(f.customerId, 'reminder', `Reminder set: ${new Date(f.dueAt).toLocaleString('en-IN', { weekday: 'long', hour: 'numeric', minute: '2-digit' })} — ${f.nextAction}`);
        }, 'Reminder created', ['created follow-up reminder for', f.customerName]);
      }
      set((s) => {
        const { note, ...rest } = f;
        const fu: FollowUp = { ...rest, id: uid('FU'), status: 'scheduled', notes: note ? [{ id: uid('n'), text: note, by: f.employeeId, at: stamp(), amount: f.quotedPrice }] : [] };
        const next = { ...s, followUps: [fu, ...s.followUps], interactions: [{ id: uid('i'), customerId: f.customerId, type: 'reminder' as const, text: `Reminder set: ${new Date(f.dueAt).toLocaleString('en-IN', { weekday: 'long', hour: 'numeric', minute: '2-digit' })} — ${f.nextAction}`, by: actorName(), at: stamp() }, ...s.interactions] };
        return log(next, 'created follow-up reminder for', f.customerName);
      });
      toast('Reminder created');
    },
    completeFollowUp(id: string) {
      if (LIVE) {
        const fu = get().followUps.find((x) => x.id === id);
        remote(async () => { await api.update('follow_ups', id, { status: 'completed' }); if (fu) await interaction(fu.customerId, 'call', `Follow-up completed: ${fu.nextAction}`); }, 'Follow-up marked as completed', ['completed follow-up with', fu?.customerName ?? '']);
      }
      set((s) => {
        const fu = s.followUps.find((f) => f.id === id)!;
        const next = { ...s, followUps: s.followUps.map((f) => (f.id === id ? { ...f, status: 'completed' as const } : f)), interactions: [{ id: uid('i'), customerId: fu.customerId, type: 'call' as const, text: `Follow-up completed: ${fu.nextAction}`, by: actorName(), at: stamp() }, ...s.interactions] };
        return log(next, 'completed follow-up with', fu.customerName);
      });
      toast('Follow-up marked as completed');
    },
    rescheduleFollowUp(id: string, dueAt: string, reason?: string) {
      if (LIVE) {
        const fu = get().followUps.find((x) => x.id === id);
        const text = `Rescheduled to ${new Date(dueAt).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}${reason ? ` — ${reason}` : ''}`;
        remote(async () => {
          await api.update('follow_ups', id, { due_at: dueAt, status: 'rescheduled' });
          await api.insert('negotiation_notes', { follow_up_id: id, employee_id: fu?.employeeId ?? null, text });
          if (fu) await interaction(fu.customerId, 'reminder', text);
        }, 'Follow-up rescheduled', ['rescheduled follow-up with', fu?.customerName ?? '']);
      }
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
      if (LIVE) {
        const fu = get().followUps.find((x) => x.id === id);
        remote(async () => {
          await api.insert('negotiation_notes', { follow_up_id: id, employee_id: fu?.employeeId ?? null, text, amount: amount ?? null });
          if (amount) await api.update('follow_ups', id, { quoted_price: amount });
          if (fu) await interaction(fu.customerId, amount ? 'quote' : 'note', text, amount);
        }, 'Negotiation note saved', ['added negotiation note for', fu?.customerName ?? '']);
      }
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
      if (LIVE) {
        const ref = await api.submitFinance({ name: a.customerName, phone: a.phone, category: a.vehicleCategory, vehicleName: a.vehicleName, vehiclePrice: a.vehiclePrice, loanAmount: a.loanAmount, bankId: a.bankId, employment: a.employment, location: a.location, info: a.info });
        await reload();
        return ref;
      }
      let id = '';
      set((s0) => {
        const [s, c] = ensureCustomer(s0, a.customerName, a.phone, a.location, a.vehicleCategory);
        id = `FIN-${2401 + s.financeApps.length}`;
        const bank = seed.BANKS.find((b) => b.id === a.bankId)!;
        const app: FinanceApplication = {
          ...a, id, customerId: c.id, status: 'submitted', appliedAt: stamp(), employeeId: c.employeeId,
          documents: ['Aadhaar card', 'PAN card', 'Bank statement (6 months)', 'Income proof / Land records (Khasra-B1)', 'Passport photographs', 'Vehicle quotation'].map((name) => ({ name, status: 'pending' as const })),
          history: [{ status: 'submitted', at: stamp(), by: 'Website' }], notes: [],
        };
        let next: DataState = { ...s, financeApps: [app, ...s.financeApps] };
        next = notify(next, { role: 'owner', title: 'New finance lead', body: `${id} · ${a.customerName} · ₹${a.loanAmount.toLocaleString('en-IN')} → ${bank.short}`, kind: 'finance', link: '/app/owner/finance' });
        next = notify(next, { role: 'bank', userId: a.bankId, title: 'New finance application', body: `${id} · ${a.customerName} · ${a.vehicleName}`, kind: 'finance', link: `/app/bank/applications/${id}` });
        next = notify(next, { role: 'employee', userId: c.employeeId, title: 'New finance lead', body: `${a.customerName} applied for ${a.vehicleName} finance.`, kind: 'finance', link: '/app/employee/finance-leads' });
        return log(next, 'submitted finance application', `${id} (${a.customerName})`);
      });
      return id;
    },
    updateFinanceStatus(id: string, status: FinanceStatus, note?: string) {
      if (LIVE) remote(() => api.setFinanceStatus(id, status, note), `Application ${id} → ${status.replace('-', ' ')}`);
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
      if (LIVE) remote(() => api.insert('finance_notes', { application_id: rowId(id), by_name: me(), text }), 'Note added');
      set((s) => ({ ...s, financeApps: s.financeApps.map((f) => (f.id === id ? { ...f, notes: [...f.notes, { by: actorName(), text, at: stamp() }] } : f)) }));
      toast('Note added');
    },
    setDocumentStatus(id: string, name: string, status: 'pending' | 'received' | 'verified') {
      if (LIVE) remote(() => api.setDocument(id, name, status));
      set((s) => ({ ...s, financeApps: s.financeApps.map((f) => (f.id === id ? { ...f, documents: f.documents.map((d) => (d.name === name ? { ...d, status } : d)) } : f)) }));
    },

    // ---------- service ----------
    async addServiceRequest(r: Omit<ServiceRequest, 'id' | 'status' | 'createdAt' | 'employeeId' | 'customerId'>): Promise<string> {
      if (LIVE) {
        const ref = await api.submitService({ name: r.customerName, phone: r.phone, vehicleType: r.vehicleType, brand: r.brand, model: r.model, requirement: r.requirement, preferredDate: r.preferredDate, location: r.location, notes: r.notes });
        await reload();
        return ref;
      }
      let id = '';
      set((s0) => {
        const [s, c] = ensureCustomer(s0, r.customerName, r.phone, r.location, 'service');
        id = `SRV-${3101 + s.serviceRequests.length}`;
        let next: DataState = { ...s, serviceRequests: [{ ...r, id, customerId: c.id, status: 'requested', createdAt: stamp(), employeeId: c.employeeId }, ...s.serviceRequests] };
        next = notify(next, { role: 'owner', title: 'New service request', body: `${id} · ${r.customerName} · ${r.brand} ${r.model}`, kind: 'service', link: '/app/owner/service' });
        next = notify(next, { role: 'employee', userId: c.employeeId, title: 'New service lead', body: `${r.customerName} — ${r.requirement}`, kind: 'service', link: '/app/employee/service-leads' });
        return log(next, 'booked service', `${id} (${r.customerName})`);
      });
      return id;
    },
    updateServiceStatus(id: string, status: ServiceRequest['status']) {
      if (LIVE) {
        const r = get().serviceRequests.find((x) => x.id === id);
        remote(async () => {
          // customer notification and timeline entry come from the database trigger
          await api.update('service_bookings', id, { status: BOOKING_STATUS_FROM_LEGACY[status] });
        }, `Service ${id} → ${status}`, [`marked service ${status} for`, r?.customerName ?? id]);
      }
      set((s) => {
        const r = s.serviceRequests.find((x) => x.id === id)!;
        let next: DataState = { ...s, serviceRequests: s.serviceRequests.map((x) => (x.id === id ? { ...x, status } : x)) };
        if (status === 'completed') next = notify(next, { role: 'customer', userId: r.customerId, title: 'Service completed', body: `${id} is complete. We’d love your feedback.`, kind: 'service', link: '/app/customer/reviews' });
        return log(next, `marked service ${status} for`, r.customerName);
      });
      toast(`Service ${id} → ${status}`);
    },

    // ---------- gold ----------
    async addGoldLead(g: Omit<GoldLead, 'id' | 'status' | 'createdAt' | 'employeeId' | 'customerId'>): Promise<string> {
      if (LIVE) {
        const ref = await api.submitGold({ name: g.name, phone: g.phone, grams: g.goldGrams, loanAmount: g.loanAmount, bankId: g.bankId, location: g.location });
        await reload();
        return ref;
      }
      let id = '';
      set((s0) => {
        const [s, c] = ensureCustomer(s0, g.name, g.phone, g.location, 'gold');
        id = `GLD-${4101 + s.goldLeads.length}`;
        let next: DataState = { ...s, goldLeads: [{ ...g, id, customerId: c.id, status: 'new', createdAt: stamp(), employeeId: c.employeeId }, ...s.goldLeads] };
        next = notify(next, { role: 'owner', title: 'New gold loan lead', body: `${id} · ${g.name} · ${g.goldGrams} g`, kind: 'finance', link: '/app/owner/gold' });
        return log(next, 'submitted gold loan enquiry', `${id} (${g.name})`);
      });
      return id;
    },
    updateGoldStatus(id: string, status: GoldLead['status']) {
      if (LIVE) remote(() => api.update('gold_leads', id, { status }), `Gold lead ${id} → ${status}`, [`moved gold lead ${id} to`, status]);
      set((s) => log({ ...s, goldLeads: s.goldLeads.map((g) => (g.id === id ? { ...g, status } : g)) }, `moved gold lead ${id} to`, status));
      toast(`Gold lead ${id} → ${status}`);
    },

    // ---------- reviews ----------
    async addReview(r: Omit<Review, 'id' | 'date' | 'status'>): Promise<void> {
      if (LIVE) {
        await api.submitReview({ name: r.name, location: r.location, rating: r.rating, text: r.text, topic: r.topic });
        toast('Thank you! Your review has been submitted for moderation.');
        await reload();
        return;
      }
      set((s) => {
        let next: DataState = { ...s, reviews: [{ ...r, id: uid('r'), date: stamp(), status: 'pending' }, ...s.reviews] };
        next = notify(next, { role: 'owner', title: 'New customer feedback', body: `${r.name} rated ${r.rating}★ — awaiting moderation.`, kind: 'feedback', link: '/app/owner/reviews' });
        return log(next, `submitted a ${r.rating}★ review`, r.topic);
      });
      toast('Thank you! Your review has been submitted for moderation.');
    },
    setReviewStatus(id: string, status: Review['status']) {
      if (LIVE) remote(() => api.update('reviews', id, { status }), status === 'approved' ? 'Review approved and published' : status === 'hidden' ? 'Review hidden from website' : 'Review moved to pending', [`${status === 'approved' ? 'approved' : status === 'hidden' ? 'hid' : 'reset'} review from`, get().reviews.find((r) => r.id === id)?.name ?? '']);
      set((s) => log({ ...s, reviews: s.reviews.map((r) => (r.id === id ? { ...r, status } : r)) }, `${status === 'approved' ? 'approved' : status === 'hidden' ? 'hid' : 'reset'} review from`, s.reviews.find((r) => r.id === id)?.name ?? id));
      toast(status === 'approved' ? 'Review approved and published' : status === 'hidden' ? 'Review hidden from website' : 'Review moved to pending');
    },
    respondReview(id: string, response: string) {
      if (LIVE) remote(() => api.update('reviews', id, { response }), 'Response saved');
      set((s) => ({ ...s, reviews: s.reviews.map((r) => (r.id === id ? { ...r, response } : r)) }));
      toast('Response saved');
    },

    // ---------- notifications ----------
    markRead(id: string) {
      if (LIVE) { set((s) => ({ ...s, notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) })); return remote(() => api.update('notifications', id, { read: true })); } set((s) => ({ ...s, notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) })); },
    markAllRead(role: Role, userId?: string) {
      if (LIVE) {
        const ids = get().notifications.filter((n) => !n.read).map((n) => n.id);
        set((s) => ({ ...s, notifications: s.notifications.map((n) => ({ ...n, read: true })) }));
        void role; void userId;
        return remote(async () => { for (const nid of ids) await api.update('notifications', nid, { read: true }); });
      }
      set((s) => ({ ...s, notifications: s.notifications.map((n) => (n.role === role && (!n.userId || !userId || n.userId === userId) ? { ...n, read: true } : n)) }));
    },
    sendMessage(role: Role, userId: string, title: string, body: string) {
      if (LIVE) remote(() => api.insert('notifications', { recipient_role: role, recipient_id: userId, title, body, kind: 'message' }), 'Message sent');
      set((s) => notify(s, { role, userId, title, body, kind: 'message' }));
      toast('Message sent');
    },

    // ---------- catalogue & team ----------
    addVehicle(v: Omit<Vehicle, 'id' | 'listedAt'>) {
      if (LIVE) return remote(() => api.insert('vehicles', toVehicleRow(v)), 'Vehicle added to inventory', ['added vehicle', `${v.brand} ${v.model}`]);
      set((s) => log({ ...s, vehicles: [{ ...v, id: `v${String(s.vehicles.length + 1).padStart(3, '0')}`, listedAt: stamp() }, ...s.vehicles] }, 'added vehicle', `${v.brand} ${v.model}`));
      toast('Vehicle added to inventory');
    },
    updateVehicle(id: string, patch: Partial<Vehicle>) {
      if (LIVE) remote(() => api.update('vehicles', id, toVehicleRow(patch)), 'Vehicle updated');
      set((s) => log({ ...s, vehicles: s.vehicles.map((v) => (v.id === id ? { ...v, ...patch } : v)) }, 'updated vehicle', s.vehicles.find((v) => v.id === id)?.model ?? id));
      toast('Vehicle updated');
    },
    removeVehicle(id: string) {
      if (LIVE) return remote(() => api.remove('vehicles', { id }), 'Vehicle removed', ['removed vehicle', get().vehicles.find((v) => v.id === id)?.model ?? id]);
      set((s) => log({ ...s, vehicles: s.vehicles.filter((v) => v.id !== id) }, 'removed vehicle', id));
      toast('Vehicle removed', 'info');
    },
    addEmployee(e: Pick<Employee, 'name' | 'phone' | 'email' | 'managerId' | 'location' | 'designation'>) {
      if (LIVE) return remote(() => api.insert('employees', { name: e.name, phone: e.phone, email: e.email || null, manager_id: e.managerId, location: e.location, designation: e.designation }), 'Employee added', ['added employee', e.name]);
      set((s) => {
        const i = s.employees.length;
        const emp: Employee = { ...e, id: uid('e'), code: `LWE-${101 + i}`, status: 'active', joinedAt: stamp(), hue: (i * 47) % 360, metrics: s.employees[0].metrics.map((m) => ({ ...m, totalCalls: 0, successfulCalls: 0, unansweredCalls: 0, newEnquiries: 0, enquiriesHandled: 0, enquiriesConverted: 0, pendingCases: 0, followUpsCompleted: 0, financeLeads: 0, serviceLeads: 0 })) };
        return log({ ...s, employees: [...s.employees, emp] }, 'added employee', e.name);
      });
      toast('Employee added');
    },
    setEmployeeStatus(id: string, status: Employee['status']) {
      if (LIVE) remote(() => api.update('employees', id, { status }), 'Employee status updated');
      set((s) => log({ ...s, employees: s.employees.map((e) => (e.id === id ? { ...e, status } : e)) }, `set status ${status} for`, s.employees.find((e) => e.id === id)?.name ?? id));
      toast('Employee status updated');
    },
    addManager(m: Pick<Manager, 'name' | 'phone' | 'email' | 'location' | 'designation'>) {
      if (LIVE) return remote(() => api.insert('managers', { name: m.name, phone: m.phone, email: m.email || null, location: m.location, designation: m.designation }), 'Manager added', ['added manager', m.name]);
      set((s) => log({ ...s, managers: [...s.managers, { ...m, id: uid('m'), joinedAt: stamp(), hue: (s.managers.length * 83) % 360 }] }, 'added manager', m.name));
      toast('Manager added');
    },
    updateSettings(patch: Partial<DataState['settings']>) {
      if (LIVE) {
        set((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
        const map: Record<string, string> = { businessName: 'business_name', phone: 'phone', whatsapp: 'whatsapp', email: 'email', address: 'address', autoAssign: 'auto_assign', reviewInvites: 'review_invites', overdueAlerts: 'overdue_alerts' };
        const row = Object.fromEntries(Object.entries(patch).map(([k, v]) => [map[k], v]));
        return remote(() => api.update('settings', 'true', { ...row, updated_at: new Date().toISOString() }), 'Settings saved');
      }
      set((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
      toast('Settings saved');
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
  resetDemo: () => void;
  /** true when reading/writing the Supabase database */
  live: boolean;
  /** live mode: the sign-in state has been resolved */
  authReady: boolean;
  /** live mode: public data (vehicles, banks, reviews) has loaded at least once */
  publicReady: boolean;
  reload: () => Promise<void>;
}
const StoreCtx = createContext<Ctx | null>(null);

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DataState>(load);
  const ref = useRef(state);
  ref.current = state;
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [reviewInvite, setReviewInvite] = useState<ReviewInvite | null>(null);

  const [authReady, setAuthReady] = useState(!isLive);
  const [publicReady, setPublicReady] = useState(!isLive);

  useEffect(() => {
    if (isLive) return; // live data lives in the database, not in the browser
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or disabled */ }
  }, [state]);

  /** Live mode: (re)load everything this visitor may see. */
  const reload = useCallback(async () => {
    if (!isLive) return;
    try {
      const pub = await fetchPublic();
      const st = pub.settings;
      setState((s) => ({
        ...s, vehicles: pub.vehicles, banks: pub.banks, reviews: pub.reviews,
        settings: st ? { businessName: st.business_name, phone: st.phone, whatsapp: st.whatsapp, email: st.email, address: st.address, autoAssign: st.auto_assign, reviewInvites: st.review_invites, overdueAlerts: st.overdue_alerts } : s.settings,
      }));
      setPublicReady(true);
      const profile = await fetchProfile();
      if (!profile) {
        setState((s) => ({ ...s, session: null, customers: [], managers: [], employees: [], enquiries: [], followUps: [], interactions: [], financeApps: [], serviceRequests: [], goldLeads: [], notifications: [], activity: [], dailyActivity: [], business: [] }));
        return;
      }
      const { data } = await supabase.auth.getUser();
      const provider = data.user?.app_metadata?.provider;
      const session = sessionFromProfile(profile, provider === 'google' ? 'google' : provider === 'phone' ? 'otp' : 'email');
      const scoped = await fetchScoped();
      setState((s) => ({ ...s, ...scoped, saved: scoped.saved.length || session.role === 'customer' ? scoped.saved : s.saved, session }));
    } catch (e) {
      setPublicReady(true);
      console.error(e);
    }
  }, []);

  useEffect(() => {
    if (!isLive) return;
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
    // live mode shows a message optimistically and again when the server confirms; show it once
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

  const resetDemo = useCallback(() => {
    localStorage.removeItem(KEY);
    sessionStorage.clear();
    setState({ ...initial(), session: ref.current.session });
    toast('Demo data has been reset', 'info');
  }, [toast]);

  const value = useMemo<Ctx>(() => ({ state, actions, toasts, toast, dismissToast, reviewInvite, inviteReview, closeReviewInvite: () => setReviewInvite(null), resetDemo, live: isLive, authReady, publicReady, reload }), [state, actions, toasts, toast, dismissToast, reviewInvite, inviteReview, resetDemo, authReady, publicReady, reload]);
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('useStore outside provider');
  return c;
}
