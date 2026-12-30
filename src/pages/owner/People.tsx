import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, KeyRound, Mail, MapPin, Phone, Plus, Send, UserMinus, UserPlus } from 'lucide-react';
import type { Employee } from '@/types';
import { useStore } from '@/store/AppStore';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { Avatar, Badge, Button, Card, EmptyState, Modal, Progress, SearchBox, Select, StatCard, StatusBadge, Tabs, Textarea } from '@/components/ui';
import { BarChart } from '@/components/charts';
import { FilterBar, TableWrap, Timeline } from '@/components/dashboard/modules/common';
import { PerformancePanel, sumMetrics, teamSeries } from '@/components/dashboard/modules/Performance';
import { EnquiryDetail } from '@/components/dashboard/modules/Enquiries';
import { CustomersView } from '@/components/dashboard/modules/Ops';
import { RemoveEmployeeModal, clientsOf } from '@/components/dashboard/modules/Team';
import { AddToMyTeam, StaffDialog, TeamPicker } from '@/components/dashboard/modules/StaffDialogs';
import { fmtDate, inRangeDays, monthLabel, relTime } from './peopleUtils';
import { inr, pct } from '@/lib/format';
import { inTeamOf, leadOf, teamManagers } from '@/lib/team';
import type { Enquiry, Manager } from '@/types';

// ======================= MANAGERS =======================
export function ManagersList() {
  const { state } = useStore();
  const nav = useNavigate();
  return (
    <>
      <PageHeader title="Managers" sub="Monitor each manager’s team, cases and monthly performance" actions={<Button variant="gold" icon={<UserPlus size={15} />} onClick={() => nav('/app/owner/staff?add=manager')}>Add manager</Button>} />
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        {state.managers.map((m) => {
          const mine = inTeamOf(state.managers, m.id);
          const team = state.employees.filter((e) => mine(e.managerId));
          const enq = state.enquiries.filter((e) => mine(e.managerId));
          const partners = teamManagers(state.managers, m.id).filter((x) => x.id !== m.id);
          const conv = enq.filter((e) => e.status === 'converted').length;
          const ts = team.length ? teamSeries(team) : [];
          return (
            <Link key={m.id} to={`/app/owner/managers/${m.id}`} className="card group p-5 transition">
              <div className="flex items-center gap-3"><Avatar name={m.name} hue={m.hue} size={48} /><div className="min-w-0"><p className="truncate font-semibold">{m.name}</p><p className="text-xs text-ink-faint">{m.designation}</p><p className="mt-0.5 flex items-center gap-1 text-xs text-ink-soft"><MapPin size={11} />{m.location}</p></div></div>
              <div className="mt-5 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-brand-ivory py-2.5"><p className="font-display text-lg font-semibold">{team.length}</p><p className="text-xs text-ink-faint">Employees</p></div>
                <div className="rounded-xl bg-brand-ivory py-2.5"><p className="font-display text-lg font-semibold">{enq.length}</p><p className="text-xs text-ink-faint">Cases</p></div>
                <div className="rounded-xl bg-brand-ivory py-2.5"><p className="font-display text-lg font-semibold">{conv}</p><p className="text-xs text-ink-faint">Converted</p></div>
              </div>
              <div className="mt-4"><div className="mb-1 flex justify-between text-xs"><span className="text-ink-faint">Conversion rate</span><b>{pct(conv, enq.length)}%</b></div><Progress value={pct(conv, enq.length) * 2.5} /></div>
              {ts.length > 0 && <p className="mt-3 text-xs text-ink-soft">This month: <b>{ts[ts.length - 1].enquiriesConverted}</b> conversions · <b>{ts[ts.length - 1].totalCalls}</b> calls</p>}
              {partners.length > 0 && <p className="mt-3 text-xs text-ink-soft">Same team as <b data-no-translate>{partners.map((x) => x.name).join(', ')}</b></p>}
              <p className="mt-4 text-xs font-semibold text-navy-700 group-hover:underline">Open profile →</p>
            </Link>
          );
        })}
      </div>
    </>
  );
}

const RANGES = [{ id: 30, label: 'Last 30 days' }, { id: 90, label: 'Last 90 days' }, { id: 180, label: 'Last 6 months' }, { id: 9999, label: 'All time' }];

/** Owner: two managers for one team. Both see and handle everything of the team. */
function SharedTeam({ m }: { m: Manager }) {
  const { state, actions } = useStore();
  const partners = teamManagers(state.managers, m.id).filter((x) => x.id !== m.id);
  const others = state.managers.filter((x) => x.id !== m.id);
  const [picking, setPicking] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const mine = inTeamOf(state.managers, m.id);
  const outside = state.employees.filter((e) => e.status !== 'inactive' && !mine(e.managerId));
  const move = async () => { setBusy(true); try { await actions.moveToTeam({ id: m.id }, chosen); setPicking(false); setChosen([]); } catch { /* the message is shown already */ } finally { setBusy(false); } };
  if (m.teamWith === undefined || !others.length) return null;
  return (<>
    {picking && <Modal open onClose={() => setPicking(false)} size="lg" title="Choose employees for this team" subtitle={m.name}
      footer={<><Button variant="outline" onClick={() => setPicking(false)}>Cancel</Button><Button variant="gold" disabled={busy || !chosen.length} onClick={() => void move()}>Move into this team</Button></>}>
      <p className="mb-3 text-sm text-ink-soft">Their customers and open enquiries come with them. Finished work stays in the reports of the earlier manager.</p>
      <TeamPicker people={outside} chosen={chosen} onChange={setChosen} />
    </Modal>}
    <Card className="mb-5" title="Team" subtitle={partners.length ? 'These managers see and handle the same employees, customers and enquiries' : 'This manager has their own team'}
      action={<div className="flex flex-wrap gap-2">{outside.length > 0 && <Button size="sm" variant="outline" icon={<Plus size={13} />} onClick={() => setPicking(true)}>Choose employees</Button>}{partners.length > 0 && <Button size="sm" variant="outline" onClick={() => { if (confirm(`Separate the teams? ${m.name} and ${partners.map((x) => x.name).join(', ')} will each see only the employees assigned to them.`)) actions.shareTeam(m.teamWith ? [m.id] : partners.map((x) => x.id), null); }}>Separate the teams</Button>}</div>}>
      {partners.length ? <p className="text-sm text-ink-soft"><b className="text-ink" data-no-translate>{[m, ...partners].map((x) => `${x.name}${x.code ? ` (${x.code})` : ''}`).join(' · ')}</b></p>
        : <Select value="" onChange={(e) => { const x = others.find((o) => o.id === e.target.value); if (x) actions.shareTeam([m.id], leadOf(x)); }} className="h-11 sm:w-80" aria-label="Manage the same team as">
          <option value="">Manage the same team as…</option>{others.map((x) => <option key={x.id} value={x.id}>{x.name}{x.code ? ` · ${x.code}` : ''}</option>)}</Select>}
    </Card>
  </>);
}

export function ManagerProfileView({ managerId, owner = true }: { managerId: string; owner?: boolean }) {
  const { state, actions } = useStore();
  const m = state.managers.find((x) => x.id === managerId);
  const [range, setRange] = useState(180);
  const [loc, setLoc] = useState('');
  const [tab, setTab] = useState<'cases' | 'team' | 'negotiation' | 'activity'>('cases');
  const [open, setOpen] = useState<Enquiry | null>(null);
  const [msg, setMsg] = useState(false);
  const [text, setText] = useState('');
  if (!m) return <Card><EmptyState figure="query" title="Manager not found" /></Card>;
  const mine = inTeamOf(state.managers, m.id);
  const team = state.employees.filter((e) => mine(e.managerId));
  const all = state.enquiries.filter((e) => mine(e.managerId));
  const enq = all.filter((e) => inRangeDays(e.createdAt, range) && (!loc || e.location === loc));
  const by = (s: string[]) => enq.filter((e) => s.includes(e.status)).length;
  const ts = team.length ? teamSeries(team) : [];
  const locations = Array.from(new Set(all.map((e) => e.location))).sort();
  const negotiations = state.followUps.filter((f) => team.some((t) => t.id === f.employeeId) && f.status !== 'completed');
  const activity = state.activity.filter((a) => a.actor === m.name || team.some((t) => t.name === a.actor));
  return (
    <>
      <Card className="mb-5">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <Avatar name={m.name} hue={m.hue} size={64} />
            <div>
              <h1 className="font-display text-2xl font-semibold">{m.name}</h1>
              <p className="text-sm text-ink-soft">{m.designation} · since {fmtDate(m.joinedAt, { month: 'short', year: 'numeric' })}</p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft"><span className="flex items-center gap-1"><Phone size={12} />{m.phone}</span><span className="flex items-center gap-1"><Mail size={12} />{m.email}</span><span className="flex items-center gap-1"><MapPin size={12} />{m.location}</span></div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Select value={range} onChange={(e) => setRange(Number(e.target.value))} className="h-11 w-40" aria-label="Date range">{RANGES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</Select>
            <Select value={loc} onChange={(e) => setLoc(e.target.value)} className="h-11 w-40" aria-label="Location"><option value="">All locations</option>{locations.map((l) => <option key={l}>{l}</option>)}</Select>
            {owner && <Button variant="navy" icon={<Send size={14} />} onClick={() => setMsg(true)}>Message</Button>}
          </div>
        </div>
      </Card>
      {owner && <SharedTeam m={m} />}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <StatCard label="Enquiries received" value={enq.length} />
        <StatCard label="Assigned to team" value={enq.filter((e) => team.some((t) => t.id === e.employeeId)).length} tone="blue" />
        <StatCard label="Cases handled" value={enq.filter((e) => e.status !== 'new').length} tone="violet" />
        <StatCard label="Completed" value={by(['converted', 'lost'])} tone="green" />
        <StatCard label="Pending" value={by(['new', 'contacted', 'negotiation', 'pending'])} tone="red" />
        <StatCard label="Converted" value={by(['converted'])} tone="gold" hint={`${pct(by(['converted']), enq.length)}% rate`} />
        <StatCard label="Employees" value={team.length} />
      </div>
      {ts.length > 0 && (
        <div className="mt-5 grid gap-5 xl:grid-cols-2">
          <Card title="Monthly team performance" subtitle="Enquiries handled vs converted">
            <BarChart labels={ts.map((x) => monthLabel(x.month))} series={[{ name: 'Handled', values: ts.map((x) => x.enquiriesHandled) }, { name: 'Converted', values: ts.map((x) => x.enquiriesConverted) }]} />
          </Card>
          <Card title="Employee comparison" subtitle={`${monthLabel(ts[ts.length - 1].month, true)} · conversions`}>
            <BarChart labels={team.map((e) => e.name.split(' ')[0])} series={[{ name: 'Calls ÷ 10', values: team.map((e) => Math.round(e.metrics[e.metrics.length - 1].totalCalls / 10)) }, { name: 'Converted', values: team.map((e) => e.metrics[e.metrics.length - 1].enquiriesConverted) }]} />
          </Card>
        </div>
      )}
      <div className="mt-5">
        <Tabs className="mb-4 w-full" value={tab} onChange={setTab} tabs={[{ id: 'cases', label: 'Work history', count: enq.length }, { id: 'team', label: 'Employee allocation', count: team.length }, { id: 'negotiation', label: 'Negotiation progress', count: negotiations.length }, { id: 'activity', label: 'Activity history' }]} />
        {tab === 'cases' && (
          <TableWrap footer={`${enq.length} cases in selected range`}>
            <table className="table-x min-w-[760px]">
              <thead><tr><th>Case</th><th>Customer</th><th>Requirement</th><th>Employee</th><th>Location</th><th>Date</th><th>Status</th></tr></thead>
              <tbody>{enq.slice(0, 40).map((e) => (
                <tr key={e.id} className="cursor-pointer" onClick={() => setOpen(e)}>
                  <td className="font-mono text-xs font-semibold text-navy-700">{e.id}</td><td className="font-medium">{e.customerName}</td><td className="capitalize">{e.type}{e.quotedPrice ? <span className="text-xs text-ink-faint"> · {inr(e.quotedPrice, true)}</span> : null}</td>
                  <td>{state.employees.find((x) => x.id === e.employeeId)?.name}</td><td>{e.location}</td><td className="whitespace-nowrap text-xs">{fmtDate(e.createdAt, { day: 'numeric', month: 'short' })}</td><td><StatusBadge status={e.status} /></td>
                </tr>
              ))}</tbody>
            </table>
          </TableWrap>
        )}
        {tab === 'team' && (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {team.map((e) => {
              const mm = e.metrics[e.metrics.length - 1];
              const assigned = all.filter((x) => x.employeeId === e.id);
              return (
                <Link key={e.id} to={owner ? `/app/owner/employees/${e.id}` : `/app/manager/team/${e.id}`} className="card p-5 transition">
                  <div className="flex items-center gap-3"><Avatar name={e.name} hue={e.hue} size={42} /><div><p className="font-semibold">{e.name}</p><p className="text-xs text-ink-faint">{e.code} · {e.location}</p></div><StatusBadge status={e.status} className="ml-auto" /></div>
                  <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs"><div><p className="font-display text-lg font-semibold">{assigned.length}</p><p className="text-ink-faint">Assigned</p></div><div><p className="font-display text-lg font-semibold">{mm.totalCalls}</p><p className="text-ink-faint">Calls (mo)</p></div><div><p className="font-display text-lg font-semibold">{mm.enquiriesConverted}</p><p className="text-ink-faint">Converted</p></div></div>
                </Link>
              );
            })}
          </div>
        )}
        {tab === 'negotiation' && (
          <TableWrap>
            <table className="table-x min-w-[760px]">
              <thead><tr><th>Customer</th><th>Requirement</th><th>Employee</th><th>Last note</th><th className="text-right">Quoted</th><th>Next step</th></tr></thead>
              <tbody>{negotiations.map((f) => (
                <tr key={f.id}><td className="font-medium">{f.customerName}</td><td className="max-w-[180px] truncate">{f.requirement}</td><td>{state.employees.find((e) => e.id === f.employeeId)?.name}</td><td className="max-w-[260px]"><p className="truncate text-xs text-ink-soft">{f.notes[f.notes.length - 1]?.text ?? '—'}</p></td><td className="text-right tabular-nums">{f.quotedPrice ? inr(f.quotedPrice) : '—'}</td><td className="whitespace-nowrap text-xs">{fmtDate(f.dueAt, { day: 'numeric', month: 'short' })} · {f.nextAction}</td></tr>
              ))}</tbody>
            </table>
          </TableWrap>
        )}
        {tab === 'activity' && <Card><ul className="space-y-3">{activity.slice(0, 20).map((a) => <li key={a.id} className="flex items-start gap-3 text-sm"><Avatar name={a.actor} size={28} /><div><p><b>{a.actor}</b> {a.action} <b>{a.target}</b></p><p className="text-xs text-ink-faint">{relTime(a.at)}</p></div></li>)}{activity.length === 0 && <p className="text-sm text-ink-faint">No activity recorded.</p>}</ul></Card>}
      </div>
      {open && <EnquiryDetail enq={open} onClose={() => setOpen(null)} canAssign />}
      <Modal open={msg} onClose={() => setMsg(false)} size="sm" title={`Message ${m.name}`} footer={<Button variant="gold" icon={<Send size={14} />} disabled={!text.trim()} onClick={() => { actions.sendMessage('manager', m.id, 'Message from owner', text.trim()); setText(''); setMsg(false); }}>Send</Button>}>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} placeholder="Write a message…" />
      </Modal>
    </>
  );
}

export function ManagerProfile() {
  const { id } = useParams();
  return (
    <>
      <Link to="/app/owner/managers" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-ink"><ArrowLeft size={15} />All managers</Link>
      <ManagerProfileView managerId={id!} />
    </>
  );
}

// ======================= EMPLOYEES =======================
export function EmployeesList({ scopeManager }: { scopeManager?: string }) {
  const { state, actions, toast } = useStore();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [mgr, setMgr] = useState(scopeManager ?? '');
  const [loc, setLoc] = useState('');
  const inTeam = inTeamOf(state.managers, scopeManager ?? '');
  const mine = state.employees.filter((e) => !scopeManager || inTeam(e.managerId));
  // people who left (and Staff IDs nobody uses yet) are kept out of the way, but stay one click away
  const [show, setShow] = useState<'on' | 'off' | 'all'>(mine.some((e) => e.status !== 'inactive') ? 'on' : 'all');
  const [leaving, setLeaving] = useState<Employee | null>(null);
  const [pwFor, setPwFor] = useState<Employee | null>(null);
  const base = mine.filter((e) => show === 'all' || (e.status === 'inactive') === (show === 'off'));
  const ofManager = inTeamOf(state.managers, mgr);
  const list = base.filter((e) => (!mgr || ofManager(e.managerId)) && (!loc || e.location === loc) && (!q || `${e.name} ${e.code}`.toLowerCase().includes(q.toLowerCase())));
  const cur = (e: Employee) => e.metrics[e.metrics.length - 1];
  const linkBase = scopeManager ? '/app/manager/team' : '/app/owner/employees';
  const managersWithTeams = state.managers.filter((m) => base.some((e) => e.managerId === m.id));
  const total = sumMetrics(list.map(cur));
  return (
    <>
      <PageHeader title={scopeManager ? 'My team' : 'Employees'} sub="Monthly work, calls and conversions for every team member" actions={scopeManager ? <AddToMyTeam /> : <Button variant="gold" icon={<Plus size={15} />} onClick={() => nav('/app/owner/staff?add=employee')}>Add employee</Button>} />
      <FilterBar>
        <SearchBox value={q} onChange={setQ} placeholder="Search name or employee ID…" className="sm:w-64" />
        {!scopeManager && <Select value={mgr} onChange={(e) => setMgr(e.target.value)} className="h-11 sm:w-52" aria-label="Manager"><option value="">All managers</option>{state.managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select>}
        <Select value={loc} onChange={(e) => setLoc(e.target.value)} className="h-11 sm:w-44" aria-label="Location"><option value="">All locations</option>{Array.from(new Set(base.map((e) => e.location))).map((l) => <option key={l}>{l}</option>)}</Select>
        <Select value={show} onChange={(e) => setShow(e.target.value as 'on')} className="h-11 sm:w-52" aria-label="Show"><option value="on">Working now</option><option value="off">Removed or not set up</option><option value="all">Everyone</option></Select>
      </FilterBar>
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Calls this month" value={total.totalCalls} hint={`${pct(total.successfulCalls, total.totalCalls)}% connected`} />
        <StatCard label="Enquiries handled" value={total.enquiriesHandled} tone="violet" />
        <StatCard label="Converted" value={total.enquiriesConverted} tone="gold" hint={`${pct(total.enquiriesConverted, total.enquiriesHandled)}% conversion`} />
        <StatCard label="Follow-ups done" value={total.followUpsCompleted} tone="green" />
      </div>
      <Card className="mb-5" title="Employee comparison" subtitle="This month — converted enquiries and follow-ups completed">
        <BarChart labels={list.map((e) => e.name.split(' ')[0])} series={[{ name: 'Converted', values: list.map((e) => cur(e).enquiriesConverted) }, { name: 'Follow-ups ÷ 5', values: list.map((e) => Math.round(cur(e).followUpsCompleted / 5)) }]} height={220} />
      </Card>
      {!scopeManager && managersWithTeams.length > 1 && !mgr && (
        <Card className="mb-5" title="Manager-wise employee performance" subtitle="Conversions this month by team">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {managersWithTeams.map((m) => {
              const t = list.filter((e) => e.managerId === m.id);
              const s = sumMetrics(t.map(cur));
              return <div key={m.id} className="rounded-xl border border-line/70 p-4"><div className="flex items-center gap-2"><Avatar name={m.name} hue={m.hue} size={28} /><p className="text-sm font-semibold">{m.name}</p></div><p className="mt-3 font-display text-2xl font-semibold">{s.enquiriesConverted}<span className="text-sm font-normal text-ink-faint"> conversions</span></p><p className="text-xs text-ink-faint">{t.length} employees · {s.totalCalls} calls · {pct(s.enquiriesConverted, s.enquiriesHandled)}% rate</p></div>;
            })}
          </div>
        </Card>
      )}
      <TableWrap>
        <table className="table-x min-w-[1080px]">
          <thead><tr><th>Employee</th>{!scopeManager && <th>Manager</th>}<th className="text-right">Clients</th><th>Location</th><th className="text-right">Calls</th><th className="text-right">Connected</th><th className="text-right">Handled</th><th className="text-right">Converted</th><th className="text-right">Pending</th><th className="text-right">Fin. leads</th><th>Status</th><th className="lg:sticky lg:right-0" /></tr></thead>
          <tbody>
            {list.map((e) => {
              const m = cur(e);
              return (
                <tr key={e.id}>
                  <td><div className="flex items-center gap-2.5"><Avatar name={e.name} hue={e.hue} size={32} /><div><p className="font-medium lg:whitespace-nowrap">{e.name}</p><p className="whitespace-nowrap font-mono text-xs text-ink-faint">{e.code}</p></div></div></td>
                  {!scopeManager && <td className="text-sm">{teamManagers(state.managers, e.managerId).map((x) => x.name).join(', ')}</td>}
                  <td className="text-right font-semibold tabular-nums"><Link to={`${linkBase}/${e.id}?tab=clients`} className="text-navy-700 hover:underline" aria-label={`Clients of ${e.name}`}>{clientsOf(state, e.id).length}</Link></td>
                  <td>{e.location}</td>
                  <td className="text-right tabular-nums">{m.totalCalls}</td>
                  <td className="text-right tabular-nums">{pct(m.successfulCalls, m.totalCalls)}%</td>
                  <td className="text-right tabular-nums">{m.enquiriesHandled}</td>
                  <td className="text-right font-semibold tabular-nums">{m.enquiriesConverted}</td>
                  <td className="text-right tabular-nums">{m.pendingCases}</td>
                  <td className="text-right tabular-nums">{m.financeLeads}</td>
                  <td>{!scopeManager ? <select value={e.status} onChange={(ev) => actions.setEmployeeStatus(e.id, ev.target.value as Employee['status'])} className="h-8 rounded-md border border-line bg-white px-2 text-xs font-semibold" aria-label={`Status for ${e.name}`}><option value="active">Active</option><option value="on-leave">On leave</option><option value="inactive">Inactive</option></select> : <StatusBadge status={e.status} />}</td>
                  <td className="lg:sticky lg:right-0 lg:bg-white"><div className="flex gap-2 whitespace-nowrap"><Link to={`${linkBase}/${e.id}`} className="btn btn-sm btn-outline">Profile</Link>{scopeManager && e.status !== 'inactive' && <Button size="sm" variant="outline" icon={<KeyRound size={13} />} aria-label={`New password for ${e.name}`} onClick={() => setPwFor(e)}>New password</Button>}{e.status !== 'inactive' && <Button size="sm" variant="outline" className="text-red-600" icon={<UserMinus size={13} />} aria-label={`Remove ${e.name}`} onClick={() => setLeaving(e)}>Remove</Button>}</div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableWrap>
      {pwFor && <StaffDialog dialog={{ mode: 'password', row: { code: pwFor.code, kind: 'employee', name: pwFor.name, phone: pwFor.phone, has_account: true } }} onClose={() => setPwFor(null)} onDone={(msg) => { setPwFor(null); toast(msg); }} />}
      {leaving && <RemoveEmployeeModal e={leaving} onClose={() => setLeaving(null)} />}
    </>
  );
}

export function EmployeeProfileView({ employeeId, backTo, backLabel }: { employeeId: string; backTo: string; backLabel: string }) {
  const { state } = useStore();
  const e = state.employees.find((x) => x.id === employeeId);
  const [tab, setTab] = useState<'performance' | 'clients' | 'history' | 'followups' | 'timeline'>(useSearchParams()[0].get('tab') === 'clients' ? 'clients' : 'performance');
  const [leaving, setLeaving] = useState(false);
  const enq = useMemo(() => state.enquiries.filter((x) => x.employeeId === employeeId), [state.enquiries, employeeId]);
  if (!e) return <Card><EmptyState figure="query" title="Employee not found" /></Card>;
  const mgr = state.managers.find((m) => m.id === e.managerId);
  const fus = state.followUps.filter((f) => f.employeeId === e.id);
  const clients = clientsOf(state, e.id);
  const custIds = new Set(clients.map((c) => c.id));
  return (
    <>
      <Link to={backTo} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-ink"><ArrowLeft size={15} />{backLabel}</Link>
      <Card className="mb-5">
        <div className="flex flex-col gap-5 md:flex-row md:items-center">
          <Avatar name={e.name} hue={e.hue} size={68} />
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2"><h1 className="font-display text-2xl font-semibold">{e.name}</h1><StatusBadge status={e.status} /><Badge tone="navy" className="font-mono">{e.code}</Badge></div>
            <p className="text-sm text-ink-soft">{e.designation} · joined {fmtDate(e.joinedAt, { month: 'short', year: 'numeric' })}</p>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft"><span className="flex items-center gap-1"><Phone size={12} />{e.phone}</span><span className="flex items-center gap-1"><Mail size={12} />{e.email}</span><span className="flex items-center gap-1"><MapPin size={12} />{e.location}</span></div>
          </div>
          <div className="rounded-xl bg-brand-ivory px-4 py-3 text-sm"><p className="text-xs text-ink-faint">Assigned manager</p><div className="mt-1 flex items-center gap-2"><Avatar name={mgr?.name ?? ''} hue={mgr?.hue} size={26} /><b>{mgr?.name}</b></div></div>
          {state.session?.role === 'owner' && e.status !== 'inactive' && <Button size="sm" variant="outline" className="text-red-600" icon={<UserMinus size={14} />} onClick={() => setLeaving(true)}>Remove employee</Button>}
        </div>
      </Card>
      <Tabs className="mb-5 w-full" value={tab} onChange={setTab} tabs={[{ id: 'performance', label: 'Monthly performance' }, { id: 'clients', label: 'Clients', count: clients.length }, { id: 'history', label: 'Work history', count: enq.length }, { id: 'followups', label: 'Follow-ups', count: fus.length }, { id: 'timeline', label: 'Customer interactions' }]} />
      {leaving && <RemoveEmployeeModal e={e} onClose={() => setLeaving(false)} />}
      {tab === 'performance' && <PerformancePanel employee={e} />}
      {tab === 'clients' && <CustomersView base={clients} />}
      {tab === 'history' && (
        <TableWrap>
          <table className="table-x min-w-[720px]">
            <thead><tr><th>Enquiry</th><th>Customer</th><th>Type</th><th className="text-right">Quoted</th><th>Date</th><th>Status</th></tr></thead>
            <tbody>{enq.map((x) => <tr key={x.id}><td className="font-mono text-xs font-semibold text-navy-700">{x.id}</td><td className="font-medium">{x.customerName}</td><td className="capitalize">{x.type}</td><td className="text-right tabular-nums">{x.quotedPrice ? inr(x.quotedPrice) : '—'}</td><td className="text-xs">{fmtDate(x.createdAt)}</td><td><StatusBadge status={x.status} /></td></tr>)}</tbody>
          </table>
        </TableWrap>
      )}
      {tab === 'followups' && (
        <TableWrap>
          <table className="table-x min-w-[720px]">
            <thead><tr><th>Customer</th><th>Requirement</th><th>Reminder</th><th>Next action</th><th>Status</th></tr></thead>
            <tbody>{fus.map((f) => <tr key={f.id}><td className="font-medium">{f.customerName}</td><td>{f.requirement}</td><td className="whitespace-nowrap text-xs">{fmtDate(f.dueAt, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</td><td>{f.nextAction}</td><td><StatusBadge status={f.status} /></td></tr>)}</tbody>
          </table>
        </TableWrap>
      )}
      {tab === 'timeline' && <Card><Timeline items={state.interactions.filter((i) => custIds.has(i.customerId)).slice(0, 40)} /></Card>}
    </>
  );
}

export function EmployeeProfile() {
  const { id } = useParams();
  return <EmployeeProfileView employeeId={id!} backTo="/app/owner/employees" backLabel="All employees" />;
}


