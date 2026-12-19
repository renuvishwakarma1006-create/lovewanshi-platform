import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, FileText, Hourglass, Inbox, XCircle, BadgeCheck, Lock } from 'lucide-react';
import { useScope } from '@/components/dashboard/useScope';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { Avatar, Card, DemoNote, StatCard, StatusBadge } from '@/components/ui';
import { BarChart, DonutChart } from '@/components/charts';
import { FinanceDetailPage, FinanceTable, FIN_STATUSES } from '@/components/dashboard/modules/Finance';
import { NotificationsView } from '@/components/dashboard/modules/Ops';
import { ProfilePage } from '@/pages/shared/Profile';
import { lastMonths, monthKey, monthLabel, relTime } from '@/lib/date';
import { inr, pct, title } from '@/lib/format';
import { CAT_LABEL, countBy } from '@/lib/analytics';

export function BankOverview() {
  const { bank, financeApps: A } = useScope();
  const nav = useNavigate();
  const by = (s: string[]) => A.filter((a) => s.includes(a.status)).length;
  const months = lastMonths(6);
  const cats = countBy(A, (a) => a.vehicleCategory);
  return (
    <>
      <PageHeader title={`${bank!.name} — partner portal`} sub={`${bank!.branch} · ${bank!.contactPerson}`} actions={<Link to="/app/bank/applications" className="btn btn-md btn-navy">All applications</Link>} />
      <DemoNote className="mb-5"><Lock size={12} className="mr-1 inline" />You only see applications assigned to {bank!.short}. Other banks’ leads and dealership business data are not visible in this portal.</DemoNote>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Assigned enquiries" value={A.length} icon={<FileText size={17} />} onClick={() => nav('/app/bank/applications')} />
        <StatCard label="New applications" value={by(['submitted'])} icon={<Inbox size={17} />} tone="blue" />
        <StatCard label="Pending" value={by(['under-review', 'documents-required'])} icon={<Hourglass size={17} />} tone="gold" />
        <StatCard label="Approved" value={by(['approved'])} icon={<CheckCircle2 size={17} />} tone="green" />
        <StatCard label="Rejected" value={by(['rejected'])} icon={<XCircle size={17} />} tone="red" />
        <StatCard label="Completed" value={by(['completed'])} icon={<BadgeCheck size={17} />} tone="violet" hint={inr(A.filter((a) => a.status === 'completed').reduce((s, a) => s + a.loanAmount, 0), true) + ' disbursed'} />
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2" title="Applications received" subtitle="Last 6 months"><BarChart labels={months.map((m) => monthLabel(m))} series={[{ name: 'Applications', values: months.map((m) => A.filter((a) => monthKey(new Date(a.appliedAt)) === m).length) }]} height={230} /></Card>
        <Card title="Pipeline by status"><DonutChart size={150} thickness={20} data={FIN_STATUSES.map((s) => ({ name: title(s), value: A.filter((a) => a.status === s).length })).filter((d) => d.value)} center={<><span className="font-display text-xl font-semibold">{A.length}</span><span className="text-[11px] text-ink-faint">total</span></>} /></Card>
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2" title="Latest applications" bodyClass="p-0">
          <ul>{[...A].sort((a, b) => b.appliedAt.localeCompare(a.appliedAt)).slice(0, 6).map((a) => <li key={a.id}><Link to={`/app/bank/applications/${a.id}`} className="flex items-center gap-3 border-b border-[#f0f2f5] px-5 py-3 last:border-0 hover:bg-[#fafbfc]"><Avatar name={a.customerName} size={32} /><div className="min-w-0 flex-1"><p className="text-sm font-medium">{a.customerName} <span className="font-mono text-[11px] text-ink-faint">{a.id}</span></p><p className="truncate text-xs text-ink-faint">{a.vehicleName} · {inr(a.loanAmount)} · {relTime(a.appliedAt)}</p></div><StatusBadge status={a.status} /></Link></li>)}</ul>
        </Card>
        <Card title="Portfolio summary">
          <ul className="space-y-3 text-sm">
            {[['Total requested', inr(A.reduce((s, a) => s + a.loanAmount, 0), true)], ['Average ticket', inr(Math.round(A.reduce((s, a) => s + a.loanAmount, 0) / (A.length || 1)), true)], ['Approval rate', `${pct(by(['approved', 'completed']), by(['approved', 'completed', 'rejected']))}%`], ['Top category', Object.entries(cats).sort((a, b) => b[1] - a[1])[0] ? CAT_LABEL[Object.entries(cats).sort((a, b) => b[1] - a[1])[0][0] as keyof typeof CAT_LABEL] : '—']].map(([l, v]) => <li key={l} className="flex justify-between"><span className="text-ink-soft">{l}</span><b>{v}</b></li>)}
          </ul>
        </Card>
      </div>
    </>
  );
}

export const BankApplications = () => (<><PageHeader title="Finance applications" sub="Leads assigned to your bank by Lovewanshi" /><FinanceTable showBank={false} linkBase="/app/bank/applications" /></>);
export const BankApplicationDetail = () => <FinanceDetailPage backTo="/app/bank/applications" canUpdate />;
export const BankNotifications = () => (<><PageHeader title="Notifications" /><NotificationsView /></>);
export function BankProfile() { const { bank } = useScope(); return <ProfilePage details={[['Institution', bank?.name], ['Branch', bank?.branch], ['Relationship manager', bank?.contactPerson], ['Phone', bank?.phone], ['Rate card', bank?.rate]]} />; }
