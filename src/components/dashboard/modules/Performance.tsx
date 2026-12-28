import { useState } from 'react';
import type { Employee, MonthlyMetrics } from '@/types';
import { BarChart, LineChart } from '@/components/charts';
import { Card, InfoNote, Progress, Select, StatCard } from '@/components/ui';
import { TableWrap } from './common';
import { monthLabel, fmtDate } from '@/lib/date';
import { pct } from '@/lib/format';
import { useStore } from '@/store/AppStore';
import { PhoneCall, PhoneIncoming, PhoneMissed, ClipboardList, CheckCircle2, Hourglass, CalendarCheck, FileText, Wrench, Target } from 'lucide-react';

export const sumMetrics = (list: MonthlyMetrics[]): MonthlyMetrics => list.reduce((a, m) => ({
  month: m.month, totalCalls: a.totalCalls + m.totalCalls, successfulCalls: a.successfulCalls + m.successfulCalls, unansweredCalls: a.unansweredCalls + m.unansweredCalls,
  newEnquiries: a.newEnquiries + m.newEnquiries, enquiriesHandled: a.enquiriesHandled + m.enquiriesHandled, enquiriesConverted: a.enquiriesConverted + m.enquiriesConverted,
  pendingCases: a.pendingCases + m.pendingCases, followUpsCompleted: a.followUpsCompleted + m.followUpsCompleted, financeLeads: a.financeLeads + m.financeLeads, serviceLeads: a.serviceLeads + m.serviceLeads,
}), { month: '', totalCalls: 0, successfulCalls: 0, unansweredCalls: 0, newEnquiries: 0, enquiriesHandled: 0, enquiriesConverted: 0, pendingCases: 0, followUpsCompleted: 0, financeLeads: 0, serviceLeads: 0 });

/** Aggregate monthly metrics for a set of employees, month by month. */
export function teamSeries(emps: Employee[]) {
  const months = emps[0]?.metrics.map((m) => m.month) ?? [];
  return months.map((_, i) => sumMetrics(emps.map((e) => e.metrics[i]).filter(Boolean)));
}

export function MetricGrid({ m, prev }: { m: MonthlyMetrics; prev?: MonthlyMetrics }) {
  const d = (k: keyof MonthlyMetrics) => (prev && typeof m[k] === 'number' && (prev[k] as number) > 0 ? Math.round((((m[k] as number) - (prev[k] as number)) / (prev[k] as number)) * 100) : undefined);
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
      <StatCard label="Total calls" value={m.totalCalls} icon={<PhoneCall size={17} />} delta={d('totalCalls')} />
      <StatCard label="Successful calls" value={m.successfulCalls} icon={<PhoneIncoming size={17} />} tone="green" hint={`${pct(m.successfulCalls, m.totalCalls)}% connect rate`} />
      <StatCard label="Unanswered calls" value={m.unansweredCalls} icon={<PhoneMissed size={17} />} tone="red" />
      <StatCard label="New enquiries" value={m.newEnquiries} icon={<ClipboardList size={17} />} tone="blue" delta={d('newEnquiries')} />
      <StatCard label="Enquiries handled" value={m.enquiriesHandled} icon={<Target size={17} />} tone="violet" />
      <StatCard label="Converted" value={m.enquiriesConverted} icon={<CheckCircle2 size={17} />} tone="gold" delta={d('enquiriesConverted')} hint={`${pct(m.enquiriesConverted, m.enquiriesHandled)}% conversion`} />
      <StatCard label="Pending cases" value={m.pendingCases} icon={<Hourglass size={17} />} tone="red" />
      <StatCard label="Follow-ups completed" value={m.followUpsCompleted} icon={<CalendarCheck size={17} />} tone="green" />
      <StatCard label="Finance leads" value={m.financeLeads} icon={<FileText size={17} />} tone="blue" />
      <StatCard label="Service leads" value={m.serviceLeads} icon={<Wrench size={17} />} tone="violet" />
    </div>
  );
}

export function PerformancePanel({ employee }: { employee: Employee }) {
  const months = employee.metrics;
  const [mi, setMi] = useState(months.length - 1);
  const m = months[mi];
  const { state } = useStore();
  const rows = state.dailyActivity.filter((d) => d.employeeId === employee.id).slice(0, 14);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <InfoNote className="min-w-full flex-1 sm:min-w-0">Calls are counted when employees record them with <b>Log call</b> (on an enquiry, a follow-up or a customer). Enquiry, follow-up, finance and service figures are counted automatically from the records assigned to the employee, by the month each was received.</InfoNote>
        <Select value={mi} onChange={(e) => setMi(Number(e.target.value))} className="h-10 w-48" aria-label="Month">{months.map((x, i) => <option key={x.month} value={i}>{monthLabel(x.month, true)}</option>)}</Select>
      </div>
      <MetricGrid m={m} prev={months[mi - 1]} />
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Calls per month" subtitle="Total vs successful">
          <LineChart labels={months.map((x) => monthLabel(x.month))} series={[{ name: 'Total calls', values: months.map((x) => x.totalCalls) }, { name: 'Successful', values: months.map((x) => x.successfulCalls) }]} />
        </Card>
        <Card title="Enquiry outcomes" subtitle="Handled vs converted">
          <BarChart labels={months.map((x) => monthLabel(x.month))} series={[{ name: 'Handled', values: months.map((x) => x.enquiriesHandled) }, { name: 'Converted', values: months.map((x) => x.enquiriesConverted) }]} />
        </Card>
      </div>
      <Card title="Monthly targets" subtitle={monthLabel(m.month, true)}>
        <div className="grid gap-5 sm:grid-cols-3">
          {[['Calls', m.totalCalls, 220], ['Conversions', m.enquiriesConverted, 8], ['Follow-ups', m.followUpsCompleted, 55]].map(([l, v, t]) => (
            <div key={l as string}><div className="mb-1.5 flex justify-between text-sm"><span className="text-ink-soft">{l as string}</span><b>{v as number} / {t as number}</b></div><Progress value={pct(v as number, t as number)} tone={(v as number) >= (t as number) ? 'green' : 'gold'} /></div>
          ))}
        </div>
      </Card>
      <Card title="Daily activity — last 14 days" subtitle="Work log" bodyClass="p-0">
        <TableWrap>
          <table className="table-x min-w-[620px]">
            <thead><tr><th>Date</th><th className="text-right">Calls</th><th className="text-right">Connected</th><th className="text-right">Connect %</th><th className="text-right">New enquiries</th><th className="text-right">Follow-ups</th><th className="text-right">Visits</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.date}><td className="whitespace-nowrap">{fmtDate(r.date, { weekday: 'short', day: 'numeric', month: 'short' })}</td><td className="text-right tabular-nums">{r.calls}</td><td className="text-right tabular-nums">{r.connected}</td><td className="text-right tabular-nums">{pct(r.connected, r.calls)}%</td><td className="text-right tabular-nums">{r.enquiries}</td><td className="text-right tabular-nums">{r.followUps}</td><td className="text-right tabular-nums">{r.visits}</td></tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </Card>
    </div>
  );
}

