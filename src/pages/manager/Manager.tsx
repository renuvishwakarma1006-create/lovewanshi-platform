import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, ClipboardList, Hourglass, PhoneCall, AlarmClock } from 'lucide-react';
import { useStore } from '@/store/AppStore';
import { useScope } from '@/components/dashboard/useScope';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { Avatar, Card, StatCard, StatusBadge } from '@/components/ui';
import { BarChart, LineChart } from '@/components/charts';
import { EnquiriesView } from '@/components/dashboard/modules/Enquiries';
import { FollowUpWorkspace, isOverdue } from '@/components/dashboard/modules/FollowUps';
import { CustomersView, NotificationsView } from '@/components/dashboard/modules/Ops';
import { teamSeries } from '@/components/dashboard/modules/Performance';
import { EmployeesList, EmployeeProfileView, ManagerProfileView } from '@/pages/owner/People';
import { ProfilePage } from '@/pages/shared/Profile';
import { fmtTime, isToday, monthLabel, relTime } from '@/lib/date';
import { cn, pct } from '@/lib/format';

export function ManagerOverview() {
  const { state } = useStore();
  const scope = useScope();
  const nav = useNavigate();
  const m = scope.manager!;
  const team = state.employees.filter((e) => scope.teamIds.includes(e.id));
  const working = team.filter((e) => e.status !== 'inactive');
  const E = scope.enquiries;
  const ts = teamSeries(team);
  const cur = ts[ts.length - 1] ?? { totalCalls: 0 };
  const todays = scope.followUps.filter((f) => f.status !== 'completed' && isToday(f.dueAt)).sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const stale = E.filter((e) => ['contacted', 'pending', 'negotiation'].includes(e.status) && Date.now() - new Date(e.createdAt).getTime() > 5 * 864e5);
  return (
    <>
      <PageHeader title={`Namaste, ${m.name.split(' ')[0]}`} sub={`${m.designation} · ${m.location} · team of ${working.length}`} actions={<Link to="/app/manager/cases" className="btn btn-md btn-navy">Team cases</Link>} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Team cases" value={E.length} icon={<ClipboardList size={17} />} onClick={() => nav('/app/manager/cases')} />
        <StatCard label="New cases" value={E.filter((e) => e.status === 'new').length} icon={<ClipboardList size={17} />} tone="blue" />
        <StatCard label="Pending" value={E.filter((e) => ['contacted', 'negotiation', 'pending'].includes(e.status)).length} icon={<Hourglass size={17} />} tone="red" />
        <StatCard label="Converted" value={E.filter((e) => e.status === 'converted').length} icon={<CheckCircle2 size={17} />} tone="green" hint={`${pct(E.filter((e) => e.status === 'converted').length, E.length)}% rate`} />
        <StatCard label="Team calls (month)" value={cur.totalCalls} icon={<PhoneCall size={17} />} tone="violet" hint="logged by your team" />
        <StatCard label="Overdue follow-ups" value={scope.overdue.length} icon={<AlarmClock size={17} />} tone="gold" onClick={() => nav('/app/manager/follow-ups')} />
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2" title="Team performance" subtitle="Monthly enquiries handled vs converted"><BarChart labels={ts.map((x) => monthLabel(x.month))} series={[{ name: 'Handled', values: ts.map((x) => x.enquiriesHandled) }, { name: 'Converted', values: ts.map((x) => x.enquiriesConverted) }]} /></Card>
        <Card title="Today’s team callbacks" subtitle={`${todays.length} scheduled`} bodyClass="p-0">
          <ul>{todays.map((f) => <li key={f.id} className="flex items-center gap-3 border-b border-line/60 px-5 py-3 last:border-0"><Avatar name={f.customerName} size={30} /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{f.customerName}</p><p className="truncate text-xs text-ink-faint">{state.employees.find((e) => e.id === f.employeeId)?.name}</p></div><span className={`text-xs font-semibold ${isOverdue(f) ? 'text-red-600' : ''}`}>{fmtTime(f.dueAt)}</span></li>)}
            {todays.length === 0 && <li className="px-5 py-8 text-center text-sm text-ink-faint">No callbacks today.</li>}</ul>
        </Card>
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card title="Team members" action={<Link to="/app/manager/team" className="text-xs font-semibold text-navy-700">View team →</Link>} bodyClass="p-0">
          <ul>{working.map((e) => { const mm = e.metrics[e.metrics.length - 1]; return <li key={e.id}><Link to={`/app/manager/team/${e.id}`} className="flex items-center gap-3 border-b border-line/60 px-5 py-3 last:border-0 hover:bg-brand-ivory"><Avatar name={e.name} hue={e.hue} size={34} /><div className="flex-1"><p className="text-sm font-medium">{e.name}</p><p className="text-xs text-ink-faint">{mm.totalCalls} calls · {mm.enquiriesConverted} converted</p></div><StatusBadge status={e.status} /></Link></li>; })}</ul>
        </Card>
        <Card className="xl:col-span-2" title="Cases needing attention" subtitle="No update for 5+ days" bodyClass="p-0">
          <div className={cn('scrollbar-thin overflow-x-auto', !stale.length && 'hidden')}><table className="table-x min-w-[560px]"><thead><tr><th>Case</th><th>Customer</th><th>Employee</th><th>Age</th><th>Status</th></tr></thead>
            <tbody>{stale.slice(0, 6).map((e) => <tr key={e.id}><td className="font-mono text-xs font-semibold text-navy-700">{e.id}</td><td className="font-medium">{e.customerName}</td><td>{state.employees.find((x) => x.id === e.employeeId)?.name}</td><td className="text-xs">{relTime(e.createdAt)}</td><td><StatusBadge status={e.status} /></td></tr>)}</tbody></table></div>
          {stale.length === 0 && <p className="px-5 py-8 text-center text-sm text-ink-faint">No case has waited 5 days or more.</p>}
        </Card>
      </div>
      <Card className="mt-5" title="Team call activity" subtitle="Total vs successful calls per month"><LineChart labels={ts.map((x) => monthLabel(x.month))} series={[{ name: 'Total calls', values: ts.map((x) => x.totalCalls) }, { name: 'Successful', values: ts.map((x) => x.successfulCalls) }]} /></Card>
    </>
  );
}

export const ManagerCases = () => (<><PageHeader title="Team cases" sub="Enquiries assigned to your team — reassign or update status" /><EnquiriesView canAssign /></>);
export const ManagerCustomers = () => (<><PageHeader title="Customers" sub="Your team’s customers and who looks after them" /><CustomersView /></>);
export function ManagerTeam() { const { uid } = useScope(); return <EmployeesList scopeManager={uid} />; }
export function ManagerTeamMember() { const { id } = useParams(); return <EmployeeProfileView employeeId={id!} backTo="/app/manager/team" backLabel="My team" />; }
export const ManagerFollowUps = () => (<><PageHeader title="Team follow-ups" sub="Callbacks scheduled by your team" /><FollowUpWorkspace /></>);
export function ManagerPerformance() { const { uid } = useScope(); return (<><PageHeader title="Performance" sub="Your branch performance, filterable by date and location" /><ManagerProfileView managerId={uid} owner={false} /></>); }
export const ManagerNotifications = () => (<><PageHeader title="Notifications" /><NotificationsView /></>);
export function ManagerProfile() { const { manager } = useScope(); return <ProfilePage details={[['Designation', manager?.designation], ['Location', manager?.location], ['Email', manager?.email]]} />; }
