import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarClock, CheckCircle2, ClipboardList, Hourglass, ListChecks, PhoneCall, Phone, Circle } from 'lucide-react';
import { useStore } from '@/store/AppStore';
import { useScope } from '@/components/dashboard/useScope';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { Avatar, Badge, Card, DemoNote, SearchBox, Select, StatCard, StatusBadge } from '@/components/ui';
import { BarChart } from '@/components/charts';
import { EnquiriesView } from '@/components/dashboard/modules/Enquiries';
import { FollowUpWorkspace, TodayCallout, isOverdue } from '@/components/dashboard/modules/FollowUps';
import { FinanceDetailPage, FinanceTable } from '@/components/dashboard/modules/Finance';
import { CustomersView, NotificationsView, ServiceTable } from '@/components/dashboard/modules/Ops';
import { PerformancePanel } from '@/components/dashboard/modules/Performance';
import { ProfilePage } from '@/pages/shared/Profile';
import { DAILY_ACTIVITY } from '@/data/seed';
import { fmtDate, fmtDateTime, fmtTime, isToday, monthLabel, now } from '@/lib/date';
import { cn, inr, pct } from '@/lib/format';

export function EmployeeOverview() {
  const { actions } = useStore();
  const scope = useScope();
  const nav = useNavigate();
  const e = scope.employee!;
  const m = e.metrics[e.metrics.length - 1];
  const todayFU = scope.followUps.filter((f) => f.status !== 'completed' && isToday(f.dueAt)).sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const upcoming = scope.followUps.filter((f) => f.status !== 'completed' && new Date(f.dueAt) > now()).sort((a, b) => a.dueAt.localeCompare(b.dueAt)).slice(0, 5);
  const newEnq = scope.enquiries.filter((x) => x.status === 'new');
  const today = DAILY_ACTIVITY.find((d) => d.employeeId === e.id && isToday(d.date));
  const tasks = [
    ...todayFU.map((f) => ({ id: f.id, text: `Call ${f.customerName} at ${fmtTime(f.dueAt)}`, sub: f.nextAction, done: false, kind: 'call' as const, overdue: isOverdue(f) })),
    ...newEnq.slice(0, 3).map((x) => ({ id: x.id, text: `First contact: ${x.customerName}`, sub: `${x.id} · ${x.type}`, done: false, kind: 'enquiry' as const, overdue: false })),
    ...scope.financeApps.filter((f) => f.status === 'documents-required').slice(0, 2).map((f) => ({ id: f.id, text: `Collect documents — ${f.customerName}`, sub: `${f.id} · bank requested`, done: false, kind: 'finance' as const, overdue: false })),
  ];
  const [done, setDone] = useState<string[]>([]);
  return (
    <>
      <PageHeader title={`Good morning, ${e.name.split(' ')[0]}`} sub={`${e.code} · ${e.designation} · ${e.location}`} actions={<Link to="/app/employee/follow-ups" className="btn btn-md btn-navy">Open follow-ups</Link>} />
      <TodayCallout followUps={scope.followUps} onOpen={() => nav('/app/employee/follow-ups')} />
      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Today’s tasks" value={tasks.length - done.length} icon={<ListChecks size={17} />} tone="gold" />
        <StatCard label="New enquiries" value={newEnq.length} icon={<ClipboardList size={17} />} tone="blue" onClick={() => nav('/app/employee/enquiries')} />
        <StatCard label="Pending enquiries" value={scope.enquiries.filter((x) => ['contacted', 'negotiation', 'pending'].includes(x.status)).length} icon={<Hourglass size={17} />} tone="red" />
        <StatCard label="Completed" value={scope.enquiries.filter((x) => x.status === 'converted' || x.status === 'lost').length} icon={<CheckCircle2 size={17} />} tone="green" />
        <StatCard label="Upcoming callbacks" value={upcoming.length + todayFU.length} icon={<CalendarClock size={17} />} tone="violet" onClick={() => nav('/app/employee/follow-ups')} />
        <StatCard label="Today’s calls" value={today?.calls ?? 0} icon={<PhoneCall size={17} />} hint={`${today?.connected ?? 0} connected · demo`} />
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card title="Today’s tasks" subtitle="Tick off as you go" className="xl:col-span-2" bodyClass="p-0">
          <ul>
            {tasks.map((t) => {
              const d = done.includes(t.id);
              return (
                <li key={t.id} className="flex items-center gap-3 border-b border-[#f0f2f5] px-5 py-3 last:border-0">
                  <button onClick={() => { setDone((x) => (d ? x.filter((y) => y !== t.id) : [...x, t.id])); if (!d && t.kind === 'call') actions.completeFollowUp(t.id); }} aria-label={d ? 'Mark not done' : 'Mark done'} className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition', d ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 hover:border-gold-500')}>{d ? <CheckCircle2 size={14} /> : <Circle size={6} className="opacity-0" />}</button>
                  <div className="min-w-0 flex-1"><p className={cn('text-sm font-medium', d && 'text-ink-faint line-through')}>{t.text}</p><p className="truncate text-xs capitalize text-ink-faint">{t.sub}</p></div>
                  {t.overdue && <Badge tone="red">Overdue</Badge>}
                  <Badge tone={t.kind === 'call' ? 'gold' : t.kind === 'finance' ? 'violet' : 'blue'} className="capitalize">{t.kind}</Badge>
                </li>
              );
            })}
            {tasks.length === 0 && <li className="px-5 py-8 text-center text-sm text-ink-faint">All done for today 🎉</li>}
          </ul>
        </Card>
        <Card title="Upcoming callbacks" action={<Link to="/app/employee/follow-ups" className="text-xs font-semibold text-navy-700">All →</Link>} bodyClass="p-0">
          <ul>{upcoming.map((f) => <li key={f.id} className="flex items-center gap-3 border-b border-[#f0f2f5] px-5 py-3 last:border-0"><Avatar name={f.customerName} size={30} /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{f.customerName}</p><p className="truncate text-xs text-ink-faint">{f.requirement}</p></div><span className="text-right text-xs font-semibold">{fmtDate(f.dueAt, { weekday: 'short', day: 'numeric' })}<br /><span className="font-normal text-ink-faint">{fmtTime(f.dueAt)}</span></span></li>)}</ul>
        </Card>
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2" title="Monthly performance" subtitle="Enquiries handled vs converted" action={<Link to="/app/employee/performance" className="text-xs font-semibold text-navy-700">Details →</Link>}>
          <BarChart labels={e.metrics.map((x) => monthLabel(x.month))} series={[{ name: 'Handled', values: e.metrics.map((x) => x.enquiriesHandled) }, { name: 'Converted', values: e.metrics.map((x) => x.enquiriesConverted) }]} height={220} />
        </Card>
        <Card title={`This month · ${monthLabel(m.month, true)}`}>
          <ul className="space-y-3 text-sm">
            {[['Calls made', m.totalCalls], ['Connect rate', `${pct(m.successfulCalls, m.totalCalls)}%`], ['Enquiries converted', m.enquiriesConverted], ['Follow-ups completed', m.followUpsCompleted], ['Finance leads', m.financeLeads], ['Service leads', m.serviceLeads]].map(([l, v]) => <li key={l as string} className="flex justify-between"><span className="text-ink-soft">{l as string}</span><b>{v as string}</b></li>)}
          </ul>
          <DemoNote className="mt-4">Call counts are demo records — real call tracking arrives in a later phase.</DemoNote>
        </Card>
      </div>
      <Card className="mt-5" title="New enquiries assigned to you" bodyClass="p-0">
        <ul>{newEnq.slice(0, 5).map((x) => <li key={x.id} className="flex items-center gap-3 border-b border-[#f0f2f5] px-5 py-3 last:border-0"><Avatar name={x.customerName} size={30} /><div className="min-w-0 flex-1"><p className="text-sm font-medium">{x.customerName} <span className="font-mono text-[11px] text-ink-faint">{x.id}</span></p><p className="truncate text-xs text-ink-faint">{x.message}</p></div><a href={`tel:${x.phone.replace(/\s/g, '')}`} className="btn btn-sm btn-outline"><Phone size={13} />Call</a></li>)}
          {newEnq.length === 0 && <li className="px-5 py-8 text-center text-sm text-ink-faint">No new enquiries right now.</li>}</ul>
      </Card>
      <p className="mt-6 text-center text-xs text-ink-faint">You only see customers, enquiries and leads assigned to you.</p>
    </>
  );
}

export const EmployeeEnquiries = () => (<><PageHeader title="My enquiries" sub="Enquiries assigned to you" /><EnquiriesView showTeam={false} /></>);
export const EmployeeCustomers = () => (<><PageHeader title="My customers" sub="Customers you are responsible for" /><CustomersView showOwner={false} /></>);
export const EmployeeFollowUps = () => (<><PageHeader title="Follow-up reminders" sub="Review previous negotiations before every call" /><FollowUpWorkspace /></>);
export const EmployeeFinanceLeads = () => (<><PageHeader title="Finance leads" sub="Applications from your customers" /><FinanceTable linkBase="/app/employee/finance-leads" /></>);
export const EmployeeFinanceDetail = () => <FinanceDetailPage backTo="/app/employee/finance-leads" canUpdate={false} />;
export const EmployeeServiceLeads = () => (<><PageHeader title="Service leads" sub="Service requests from your customers" /><ServiceTable showStaff={false} /></>);
export function EmployeePerformance() { const { employee } = useScope(); return (<><PageHeader title="My performance" sub="Monthly metrics, targets and daily work log" /><PerformancePanel employee={employee!} /></>); }
export const EmployeeNotifications = () => (<><PageHeader title="Notifications" /><NotificationsView /></>);
export function EmployeeProfile() {
  const { employee } = useScope();
  const { state } = useStore();
  return <ProfilePage details={[['Employee ID', employee?.code], ['Designation', employee?.designation], ['Manager', state.managers.find((m) => m.id === employee?.managerId)?.name], ['Work location', employee?.location], ['Status', <StatusBadge key="s" status={employee?.status ?? 'active'} />]]} />;
}

export function EmployeeNegotiations() {
  const { state } = useStore();
  const scope = useScope();
  const [q, setQ] = useState('');
  const [cust, setCust] = useState('');
  const notes = useMemo(() => scope.followUps.flatMap((f) => f.notes.map((n) => ({ ...n, f }))).filter((n) => (!cust || n.f.customerId === cust) && (!q || `${n.text} ${n.f.customerName}`.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => b.at.localeCompare(a.at)), [scope.followUps, q, cust]);
  const customers = Array.from(new Map(scope.followUps.map((f) => [f.customerId, f.customerName])).entries());
  return (
    <>
      <PageHeader title="Negotiation history" sub="Every price discussion and note you have recorded" />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <SearchBox value={q} onChange={setQ} placeholder="Search notes…" className="sm:w-72" />
        <Select value={cust} onChange={(e) => setCust(e.target.value)} className="h-10 sm:w-56" aria-label="Customer"><option value="">All customers</option>{customers.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</Select>
      </div>
      <div className="space-y-3">
        {notes.map((n) => (
          <Card key={n.id + n.f.id}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <Avatar name={n.f.customerName} size={38} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{n.f.customerName}</p><span className="text-xs text-ink-faint">{n.f.requirement}</span>{n.amount && <Badge tone="gold">Quoted {inr(n.amount)}</Badge>}</div>
                <p className="mt-1.5 text-sm text-ink-soft">{n.text}</p>
                <p className="mt-1.5 text-xs text-ink-faint">{fmtDateTime(n.at)} · {state.employees.find((e) => e.id === n.by)?.name}</p>
              </div>
              <Link to="/app/employee/follow-ups" className="btn btn-sm btn-outline shrink-0">Open follow-up</Link>
            </div>
          </Card>
        ))}
        {notes.length === 0 && <Card><p className="py-6 text-center text-sm text-ink-faint">No notes found.</p></Card>}
      </div>
    </>
  );
}
