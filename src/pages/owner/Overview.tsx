import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, ClipboardList, Hourglass, Inbox, Pencil } from 'lucide-react';
import { useStore } from '@/store/AppStore';
import { useI18n } from '@/i18n/I18nProvider';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { Avatar, Button, Card, EmptyState, StatCard, StatStrip, StatusBadge } from '@/components/ui';
import { BarChart, DonutChart, HBarChart, LineChart, SERIES } from '@/components/charts';
import { teamSeries } from '@/components/dashboard/modules/Performance';
import { TwoStepReminder } from '@/components/dashboard/modules/TwoStep';
import { TodayCallout, isOverdue } from '@/components/dashboard/modules/FollowUps';
import { MonthlySalesModal } from '@/components/dashboard/modules/Sales';
import { CAT_LABEL, SOURCE_LABEL, countBy, enquiriesByMonth } from '@/lib/analytics';
import { fmtTime, monthLabel, now, relTime, fmtDate } from '@/lib/date';
import { inr, pct } from '@/lib/format';
import type { LeadSource, VehicleCategory } from '@/types';

export default function OwnerOverview() {
  const { state } = useStore();
  const nav = useNavigate();
  const { t } = useI18n();
  const [editSales, setEditSales] = useState(false);
  const E = state.enquiries;
  const byMonth = enquiriesByMonth(E);
  const cur = byMonth[byMonth.length - 1], prev = byMonth[byMonth.length - 2];
  const sources = countBy(E, (e) => e.source);
  const cats = countBy(E.filter((e) => e.category !== 'other'), (e) => e.category as VehicleCategory);
  const activeEmps = state.employees.filter((e) => e.status === 'active');
  const team = teamSeries(state.employees);
  const lastMonth = team[team.length - 1] ?? { month: byMonth[byMonth.length - 1].month };
  const topEmps = [...state.employees].sort((a, b) => b.metrics[b.metrics.length - 1].enquiriesConverted - a.metrics[a.metrics.length - 1].enquiriesConverted).slice(0, 8);
  const upcoming = state.followUps.filter((f) => f.status !== 'completed').sort((a, b) => a.dueAt.localeCompare(b.dueAt)).slice(0, 6);
  const rev = state.business.slice(-12);
  const revLast = rev[rev.length - 1];
  const revPrev = rev[rev.length - 2];
  const revDelta = revLast && revPrev && revPrev.revenue ? Math.round(((revLast.revenue - revPrev.revenue) / revPrev.revenue) * 100) : 0;
  return (
    <>
      <PageHeader title={t('dash.overview')} sub={`Business overview for ${now().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })} — all branches`}
        actions={<><Link to="/app/owner/reports" className="btn btn-md btn-outline">Full reports</Link><Link to="/app/owner/enquiries" className="btn btn-md btn-navy">View enquiries</Link></>} />

      <TwoStepReminder />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Total enquiries" value={E.length} icon={<ClipboardList size={17} />} delta={pct(cur.total - prev.total, prev.total)} hint="all time" onClick={() => nav('/app/owner/enquiries')} />
        <StatCard label="New enquiries" value={E.filter((e) => e.status === 'new').length} icon={<Inbox size={17} />} tone="blue" hint="awaiting first contact" onClick={() => nav('/app/owner/enquiries')} />
        <StatCard label="Pending enquiries" value={E.filter((e) => ['pending', 'negotiation', 'contacted'].includes(e.status)).length} icon={<Hourglass size={17} />} tone="red" hint="contacted · negotiation · pending" />
        <StatCard label="Converted" value={E.filter((e) => e.status === 'converted').length} icon={<CheckCircle2 size={17} />} tone="green" hint={`${pct(E.filter((e) => e.status === 'converted').length, E.length)}% conversion rate`} />
      </div>
      <div className="mt-4">
        <StatStrip items={[
          { label: 'Total customers', value: state.customers.length, onClick: () => nav('/app/owner/customers') },
          { label: 'Vehicles in stock', value: state.vehicles.filter((v) => v.status !== 'sold').length, onClick: () => nav('/app/owner/vehicles') },
          { label: 'Active managers', value: state.managers.length, onClick: () => nav('/app/owner/managers') },
          { label: 'Active employees', value: `${activeEmps.length}/${state.employees.length}`, onClick: () => nav('/app/owner/employees') },
          { label: 'Finance applications', value: state.financeLeads.length, hint: `${state.financeLeads.filter((f) => f.status === 'approved' || f.status === 'disbursed').length} approved / completed`, onClick: () => nav('/app/owner/finance') },
          { label: 'Service requests', value: state.serviceRequests.length, hint: `${state.serviceRequests.filter((s) => s.status === 'requested' || s.status === 'scheduled').length} open`, onClick: () => nav('/app/owner/service') },
        ]} />
      </div>

      <div className="mt-5"><TodayCallout followUps={state.followUps} onOpen={() => nav('/app/owner/follow-ups')} /></div>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2" title="Monthly business performance" subtitle="Sales value (₹) from monthly figures" action={revLast && <div className="text-right"><p className="font-display text-xl font-semibold">{inr(revLast.revenue, true)}</p><p className={`text-xs ${revDelta >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>{revPrev ? <>{revDelta >= 0 ? '▲' : '▼'} {Math.abs(revDelta)}% vs {monthLabel(revPrev.month)} · </> : null}{revLast.unitsSold} units</p></div>}>
          {rev.length ? <BarChart labels={rev.map((r) => monthLabel(r.month))} series={[{ name: 'Sales value', values: rev.map((r) => r.revenue) }]} format={(v) => inr(v, true)} height={250} />
            : <EmptyState figure="plot" title="No sales figures yet" text="Record a sale on the Vehicles page, or enter a month's total here." />}
          <div className="mt-3 flex flex-wrap justify-end gap-2"><Link to="/app/owner/vehicles?sale=1" className="btn btn-sm btn-outline">Record a sale</Link><Button size="sm" variant="outline" icon={<Pencil size={13} />} onClick={() => setEditSales(true)}>Edit monthly figures</Button></div>
        </Card>
        <Card title="Lead sources" subtitle="Where enquiries come from">
          <DonutChart data={(Object.keys(sources) as LeadSource[]).sort((a, b) => sources[b] - sources[a]).map((k) => ({ name: SOURCE_LABEL[k], value: sources[k] }))} center={<><span className="font-display text-2xl font-semibold">{E.length}</span><span className="text-xs text-ink-faint">enquiries</span></>} />
        </Card>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2" title="Enquiry growth" subtitle="Monthly enquiries vs conversions">
          <LineChart labels={byMonth.map((m) => monthLabel(m.month))} series={[{ name: 'Enquiries', values: byMonth.map((m) => m.total) }, { name: 'Converted', values: byMonth.map((m) => m.converted) }]} />
        </Card>
        <Card title="Vehicle category demand" subtitle="Share of enquiries">
          <HBarChart items={(Object.keys(cats) as VehicleCategory[]).sort((a, b) => cats[b] - cats[a]).map((k) => ({ label: CAT_LABEL[k], value: cats[k], sub: `${pct(cats[k], E.length)}%` }))} color={SERIES[0]} />
        </Card>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2" title="Employee performance" subtitle={`${monthLabel(lastMonth.month, true)} · enquiries handled vs converted`} action={<Link to="/app/owner/employees" className="text-xs font-semibold text-navy-700 hover:underline">All employees →</Link>}>
          <BarChart labels={topEmps.map((e) => e.name.split(' ')[0])} series={[{ name: 'Handled', values: topEmps.map((e) => e.metrics[e.metrics.length - 1].enquiriesHandled) }, { name: 'Converted', values: topEmps.map((e) => e.metrics[e.metrics.length - 1].enquiriesConverted) }]} />
        </Card>
        <Card title="Due & upcoming follow-ups" action={<Link to="/app/owner/follow-ups" className="text-xs font-semibold text-navy-700 hover:underline">All →</Link>} bodyClass="p-0">
          {upcoming.length === 0 && <div className="flex h-full min-h-[220px] items-center justify-center"><EmptyState compact title="No follow-ups waiting" text="Reminders your team sets for customers appear here." /></div>}
          <ul>
            {upcoming.map((f) => (
              <li key={f.id} className="flex items-center gap-3 border-b border-line/60 px-5 py-3 last:border-0">
                <Avatar name={f.customerName} size={32} />
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{f.customerName}</p><p className="truncate text-xs text-ink-faint">{state.employees.find((e) => e.id === f.employeeId)?.name} · {f.requirement}</p></div>
                <span className={`shrink-0 text-right text-xs font-semibold ${isOverdue(f) ? 'text-red-600' : 'text-ink'}`}>{fmtDate(f.dueAt, { day: 'numeric', month: 'short' })}<br /><span className="font-normal text-ink-faint">{fmtTime(f.dueAt)}</span></span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2" title="Recent enquiries" action={<Link to="/app/owner/enquiries" className="text-xs font-semibold text-navy-700 hover:underline">View all →</Link>} bodyClass="p-0">
          <div className="scrollbar-thin overflow-x-auto">
            <table className="table-x min-w-[640px]">
              <thead><tr><th>Customer</th><th>Requirement</th><th>Executive</th><th>Received</th><th>Status</th></tr></thead>
              <tbody>
                {E.slice(0, 7).map((e) => {
                  const v = state.vehicles.find((x) => x.id === e.vehicleId);
                  return (
                    <tr key={e.id}>
                      <td><p className="font-medium">{e.customerName}</p><p className="text-xs text-ink-faint">{e.location}</p></td>
                      <td className="max-w-[220px]"><p className="truncate">{v ? `${v.brand} ${v.model}` : <span className="capitalize">{e.type}</span>}</p></td>
                      <td className="text-sm">{state.employees.find((x) => x.id === e.employeeId)?.name}</td>
                      <td className="whitespace-nowrap text-xs text-ink-soft">{relTime(e.createdAt)}</td>
                      <td><StatusBadge status={e.status} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
        <Card title="Recent activity" action={<Link to="/app/owner/activity" className="text-xs font-semibold text-navy-700 hover:underline">Log →</Link>}>
          <ul className="space-y-4">
            {state.activity.slice(0, 7).map((a) => (
              <li key={a.id} className="flex gap-3">
                <Avatar name={a.actor} size={30} />
                <div className="min-w-0"><p className="text-sm leading-snug"><b>{a.actor}</b> {a.action} <b>{a.target}</b></p><p className="text-xs text-ink-faint">{relTime(a.at)}</p></div>
              </li>
            ))}
          </ul>
          <Link to="/app/owner/activity" className="mt-4 flex items-center gap-1 text-xs font-semibold text-navy-700">Open activity log <ArrowUpRight size={13} /></Link>
        </Card>
      </div>
      {editSales && <MonthlySalesModal onClose={() => setEditSales(false)} />}
    </>
  );
}
