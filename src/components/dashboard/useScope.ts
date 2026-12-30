import { useMemo } from 'react';
import { useStore } from '@/store/AppStore';
import { now } from '@/lib/date';
import { inTeamOf } from '@/lib/team';

/**
 * Role-scoped data access. Every dashboard reads through here so a role can only
 * ever see its authorised slice (Phase 2: mirrors row-level security policies).
 */
export function useScope() {
  const { state } = useStore();
  const s = state.session;
  return useMemo(() => {
    const role = s?.role;
    const uid = s?.userId ?? '';
    const mine = inTeamOf(state.managers, uid);
    const teamIds = role === 'manager' ? state.employees.filter((e) => mine(e.managerId)).map((e) => e.id) : [];
    const enquiries = role === 'owner' ? state.enquiries : role === 'manager' ? state.enquiries.filter((e) => (e.managerId ? mine(e.managerId) : teamIds.includes(e.employeeId))) : role === 'employee' ? state.enquiries.filter((e) => e.employeeId === uid) : role === 'customer' ? state.enquiries.filter((e) => e.customerId === uid) : [];
    const followUps = role === 'owner' ? state.followUps : role === 'manager' ? state.followUps.filter((f) => teamIds.includes(f.employeeId)) : role === 'employee' ? state.followUps.filter((f) => f.employeeId === uid) : [];
    const customers = role === 'owner' ? state.customers : role === 'manager' ? state.customers.filter((c) => teamIds.includes(c.employeeId)) : role === 'employee' ? state.customers.filter((c) => c.employeeId === uid) : [];
    const financeApps = role === 'owner' ? state.financeApps : role === 'bank' ? state.financeApps.filter((f) => f.bankId === uid) : role === 'employee' ? state.financeApps.filter((f) => f.employeeId === uid) : role === 'manager' ? state.financeApps.filter((f) => teamIds.includes(f.employeeId)) : role === 'customer' ? state.financeApps.filter((f) => f.customerId === uid) : [];
    const financeLeads = role === 'employee' ? state.financeLeads.filter((f) => f.employeeId === uid) : role === 'manager' ? state.financeLeads.filter((f) => teamIds.includes(f.employeeId)) : role === 'customer' ? state.financeLeads.filter((f) => f.customerId === uid) : role ? state.financeLeads : [];
    const serviceRequests = role === 'owner' ? state.serviceRequests : role === 'employee' ? state.serviceRequests.filter((r) => r.employeeId === uid) : role === 'manager' ? state.serviceRequests.filter((r) => teamIds.includes(r.employeeId)) : role === 'customer' ? state.serviceRequests.filter((r) => r.customerId === uid) : [];
    const notifications = state.notifications.filter((n) => n.role === role && (!n.userId || n.userId === uid));
    const overdue = followUps.filter((f) => f.status !== 'completed' && new Date(f.dueAt) < now());
    return {
      role, uid, session: s, teamIds, enquiries, followUps, customers, financeApps, financeLeads, serviceRequests, notifications, overdue,
      employee: state.employees.find((e) => e.id === uid), manager: state.managers.find((m) => m.id === uid), bank: state.banks.find((b) => b.id === uid),
      customer: state.customers.find((c) => c.id === uid),
    };
  }, [state, s]);
}
