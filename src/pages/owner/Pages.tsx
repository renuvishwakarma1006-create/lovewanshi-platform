import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Eye, EyeOff, MessageSquareReply, Pencil, Plus, RotateCcw, Star, Trash2, Check, Plug } from 'lucide-react';
import type { Role, Vehicle, VehicleCategory } from '@/types';
import { useStore } from '@/store/AppStore';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { Avatar, Badge, Button, Card, DemoNote, Field, Input, Modal, Progress, SearchBox, Select, StatCard, StatusBadge, Stars, Tabs, Textarea, Toggle } from '@/components/ui';
import { BarChart, DonutChart, HBarChart, LineChart, SERIES } from '@/components/charts';
import { EnquiriesView } from '@/components/dashboard/modules/Enquiries';
import { FollowUpWorkspace } from '@/components/dashboard/modules/FollowUps';
import { FinanceDetailPage, FinanceTable, FIN_STATUSES } from '@/components/dashboard/modules/Finance';
import { CustomersView, GoldTable, NotificationsView, ServiceTable } from '@/components/dashboard/modules/Ops';
import { FilterBar, TableWrap } from '@/components/dashboard/modules/common';
import { teamSeries } from '@/components/dashboard/modules/Performance';
import { WhatsAppSettings } from '@/components/dashboard/modules/WhatsAppSettings';
import { VehicleArt } from '@/components/site/VehicleArt';
import { CATEGORIES, LOCATIONS } from '@/data/catalog';
import { CAT_LABEL, SOURCE_LABEL, countBy, downloadCsv, enquiriesByDay, enquiriesByMonth, enquiriesByWeek, inRange } from '@/lib/analytics';
import { fmtDate, fmtDateTime, monthLabel, relTime } from '@/lib/date';
import { cn, inr, pct, title } from '@/lib/format';

export const OwnerEnquiries = () => (<><PageHeader title="Enquiries" sub="Every enquiry across branches — open a record to assign, update status or set a reminder" /><EnquiriesView canAssign /></>);
export const OwnerCustomers = () => (<><PageHeader title="Customers" sub="Customer directory with interaction history" /><CustomersView /></>);
export const OwnerFollowUps = () => (<><PageHeader title="Follow-up reminders" sub="All scheduled callbacks across the team" /><FollowUpWorkspace /></>);
export const OwnerNotifications = () => (<><PageHeader title="Notifications" /><NotificationsView /></>);
export const OwnerFinanceDetail = () => <FinanceDetailPage backTo="/app/owner/finance" canUpdate />;

export function OwnerFinance() {
  const { state } = useStore();
  const a = state.financeApps;
  return (
    <>
      <PageHeader title="Finance applications" sub="Master view of every application sent to bank partners" />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {FIN_STATUSES.map((s) => <StatCard key={s} label={title(s)} value={a.filter((x) => x.status === s).length} tone={s === 'approved' || s === 'completed' ? 'green' : s === 'rejected' ? 'red' : s === 'documents-required' ? 'gold' : 'navy'} />)}
      </div>
      <FinanceTable linkBase="/app/owner/finance" />
    </>
  );
}

export function OwnerService() {
  const { state } = useStore();
  const r = state.serviceRequests;
  return (
    <>
      <PageHeader title="Service centre" sub="Manage service requests and appointments" actions={<Link to="/service" className="btn btn-md btn-outline">Public booking page</Link>} />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Open requests" value={r.filter((x) => x.status === 'requested').length} tone="blue" />
        <StatCard label="Scheduled" value={r.filter((x) => x.status === 'scheduled').length} tone="violet" />
        <StatCard label="In workshop" value={r.filter((x) => x.status === 'in-progress').length} tone="gold" />
        <StatCard label="Completed" value={r.filter((x) => x.status === 'completed').length} tone="green" hint={`${inr(r.filter((x) => x.status === 'completed').reduce((s, x) => s + (x.estimate ?? 0), 0), true)} billed (demo)`} />
      </div>
      <ServiceTable />
    </>
  );
}

export function OwnerGold() {
  const { state } = useStore();
  const g = state.goldLeads;
  return (
    <>
      <PageHeader title="Gold loan leads" sub="Leads referred to gold-loan partners" />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Total leads" value={g.length} />
        <StatCard label="New" value={g.filter((x) => x.status === 'new').length} tone="blue" />
        <StatCard label="Disbursed" value={g.filter((x) => x.status === 'disbursed').length} tone="green" />
        <StatCard label="Gold pledged (g)" value={g.reduce((s, x) => s + x.goldGrams, 0)} tone="gold" hint={`${inr(g.reduce((s, x) => s + x.loanAmount, 0), true)} requested`} />
      </div>
      <GoldTable />
    </>
  );
}

// ---------------- Vehicles ----------------
const emptyVehicle = { brand: '', model: '', category: 'tractor' as VehicleCategory, condition: 'new' as const, year: String(new Date().getFullYear()), price: '', location: 'Bawdikheda', fuel: 'Diesel', power: '', transmission: '', usage: '0 hrs', color: '#c8262c' };
export function OwnerVehicles() {
  const { state, actions } = useStore();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [st, setSt] = useState('');
  const [form, setForm] = useState<typeof emptyVehicle | null>(null);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [err, setErr] = useState<Record<string, string>>({});
  const list = state.vehicles.filter((v) => (!cat || v.category === cat) && (!st || v.status === st) && (!q || `${v.brand} ${v.model}`.toLowerCase().includes(q.toLowerCase())));
  const save = () => {
    if (!form) return;
    const e: Record<string, string> = {};
    if (!form.brand.trim()) e.brand = 'Required';
    if (!form.model.trim()) e.model = 'Required';
    if (!(Number(form.price) > 0)) e.price = 'Enter a price';
    setErr(e);
    if (Object.keys(e).length) return;
    const payload = { ...form, year: Number(form.year), price: Number(form.price), owners: form.condition === 'new' ? 0 : 1, specs: { Fuel: form.fuel, Power: form.power, Transmission: form.transmission, Usage: form.usage }, description: `${form.condition === 'new' ? 'Brand-new' : 'Certified pre-owned'} ${form.brand} ${form.model} available at ${form.location}.`, featured: false, financeAvailable: true, status: 'available' as const };
    if (editing) actions.updateVehicle(editing.id, payload); else actions.addVehicle(payload);
    setForm(null); setEditing(null);
  };
  return (
    <>
      <PageHeader title="Vehicles" sub={`${state.vehicles.length} vehicles · ${inr(state.vehicles.reduce((s, v) => s + v.price, 0), true)} stock value`} actions={<Button variant="gold" icon={<Plus size={15} />} onClick={() => { setEditing(null); setForm(emptyVehicle); }}>Add vehicle</Button>} />
      <FilterBar>
        <SearchBox value={q} onChange={setQ} placeholder="Search brand or model…" className="sm:w-64" />
        <Select value={cat} onChange={(e) => setCat(e.target.value)} className="h-10 sm:w-44" aria-label="Category"><option value="">All categories</option>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.en}</option>)}</Select>
        <Select value={st} onChange={(e) => setSt(e.target.value)} className="h-10 sm:w-40" aria-label="Status"><option value="">All statuses</option><option value="available">Available</option><option value="reserved">Reserved</option><option value="sold">Sold</option></Select>
      </FilterBar>
      <TableWrap>
        <table className="table-x min-w-[920px]">
          <thead><tr><th>Vehicle</th><th>Category</th><th>Condition</th><th>Year</th><th className="text-right">Price</th><th>Location</th><th>Enquiries</th><th>Featured</th><th>Status</th><th /></tr></thead>
          <tbody>
            {list.map((v) => (
              <tr key={v.id}>
                <td><div className="flex items-center gap-3"><div className="h-10 w-16 shrink-0 overflow-hidden rounded-lg"><VehicleArt category={v.category} color={v.color} /></div><div><Link to={`/vehicle/${v.id}`} className="font-medium hover:underline">{v.brand} {v.model}</Link><p className="font-mono text-[11px] text-ink-faint">{v.id.toUpperCase()}</p></div></div></td>
                <td className="capitalize">{v.category}</td>
                <td><Badge tone={v.condition === 'new' ? 'gold' : 'navy'}>{title(v.condition)}</Badge></td>
                <td>{v.year}</td>
                <td className="text-right font-semibold tabular-nums">{inr(v.price)}</td>
                <td>{v.location}</td>
                <td className="tabular-nums">{state.enquiries.filter((e) => e.vehicleId === v.id).length}</td>
                <td><Toggle checked={v.featured} onChange={(x) => actions.updateVehicle(v.id, { featured: x })} label="Featured" /></td>
                <td><select value={v.status} onChange={(e) => actions.updateVehicle(v.id, { status: e.target.value as Vehicle['status'] })} className="h-8 rounded-full border border-[#e4e7ee] bg-white px-2.5 text-xs font-semibold" aria-label="Status"><option value="available">Available</option><option value="reserved">Reserved</option><option value="sold">Sold</option></select></td>
                <td><div className="flex gap-1">
                  <button className="rounded-lg p-2 text-ink-faint hover:bg-[#f1f3f6] hover:text-ink" aria-label="Edit" onClick={() => { setEditing(v); setForm({ brand: v.brand, model: v.model, category: v.category, condition: v.condition as 'new', year: String(v.year), price: String(v.price), location: v.location, fuel: v.fuel, power: v.power, transmission: v.transmission, usage: v.usage, color: v.color }); }}><Pencil size={15} /></button>
                  <button className="rounded-lg p-2 text-ink-faint hover:bg-red-50 hover:text-red-600" aria-label="Remove" onClick={() => { if (confirm(`Remove ${v.brand} ${v.model} from inventory?`)) actions.removeVehicle(v.id); }}><Trash2 size={15} /></button>
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
      <Modal open={!!form} onClose={() => { setForm(null); setEditing(null); }} size="lg" title={editing ? 'Edit vehicle' : 'Add vehicle'} footer={<><Button variant="outline" onClick={() => setForm(null)}>Cancel</Button><Button variant="gold" onClick={save}>{editing ? 'Save changes' : 'Add to inventory'}</Button></>}>
        {form && (
          <div className="grid gap-5 md:grid-cols-[1fr_220px]">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Brand" error={err.brand}><Input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} invalid={!!err.brand} /></Field>
              <Field label="Model" error={err.model}><Input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} invalid={!!err.model} /></Field>
              <Field label="Category"><Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as VehicleCategory })}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.en}</option>)}</Select></Field>
              <Field label="Condition"><Select value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value as 'new' })}><option value="new">New</option><option value="used">Used</option></Select></Field>
              <Field label="Year"><Input value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} inputMode="numeric" /></Field>
              <Field label="Price (₹)" error={err.price}><Input value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value.replace(/\D/g, '') })} invalid={!!err.price} inputMode="numeric" /></Field>
              <Field label="Location"><Select value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })}>{LOCATIONS.map((l) => <option key={l}>{l}</option>)}</Select></Field>
              <Field label="Power"><Input value={form.power} onChange={(e) => setForm({ ...form, power: e.target.value })} placeholder="e.g. 47 HP" /></Field>
              <Field label="Transmission"><Input value={form.transmission} onChange={(e) => setForm({ ...form, transmission: e.target.value })} /></Field>
              <Field label="Usage"><Input value={form.usage} onChange={(e) => setForm({ ...form, usage: e.target.value })} /></Field>
            </div>
            <div>
              <p className="label">Preview & colour</p>
              <div className="aspect-[16/10] overflow-hidden rounded-xl"><VehicleArt category={form.category} color={form.color} /></div>
              <input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} className="mt-3 h-10 w-full cursor-pointer rounded-lg" aria-label="Paint colour" />
              <DemoNote className="mt-3">Photo upload will be enabled in Phase 2 (cloud storage).</DemoNote>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

// ---------------- Banks ----------------
export function OwnerBanks() {
  const { state } = useStore();
  const [bank, setBank] = useState<string>('');
  const apps = state.financeApps;
  return (
    <>
      <PageHeader title="Bank partners" sub="Master view of all bank partners and the leads shared with each" />
      <div className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {state.banks.map((b) => {
          const mine = apps.filter((a) => a.bankId === b.id);
          const appr = mine.filter((a) => a.status === 'approved' || a.status === 'completed').length;
          const decided = mine.filter((a) => ['approved', 'completed', 'rejected'].includes(a.status)).length;
          const gold = state.goldLeads.filter((g) => g.bankId === b.id).length;
          return (
            <button key={b.id} onClick={() => setBank(bank === b.id ? '' : b.id)} className={cn('card p-5 text-left transition hover:shadow-lift', bank === b.id && 'ring-2 ring-gold-400')}>
              <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl text-[11px] font-bold text-white" style={{ background: b.color }}>{b.short.slice(0, 4)}</span><div><p className="font-semibold">{b.name}</p><p className="text-xs text-ink-faint">{b.branch} · {b.contactPerson}</p></div></div>
              <div className="mt-4 grid grid-cols-4 gap-2 text-center text-xs">
                {[['Leads', mine.length], ['Pending', mine.filter((a) => ['submitted', 'under-review', 'documents-required'].includes(a.status)).length], ['Approved', appr], ['Gold', gold]].map(([l, v]) => <div key={l as string} className="rounded-lg bg-[#f5f6f8] py-2"><p className="font-display text-base font-semibold">{v as number}</p><p className="text-ink-faint">{l as string}</p></div>)}
              </div>
              <div className="mt-3"><div className="mb-1 flex justify-between text-xs"><span className="text-ink-faint">Approval rate</span><b>{pct(appr, decided)}%</b></div><Progress value={pct(appr, decided)} tone="green" /></div>
              <p className="mt-3 text-xs text-ink-soft">{inr(mine.reduce((s, a) => s + a.loanAmount, 0), true)} requested · {b.rate}</p>
            </button>
          );
        })}
      </div>
      <Card title={bank ? `Leads shared with ${state.banks.find((b) => b.id === bank)?.name}` : 'All bank leads'} subtitle="Click a bank card to filter" bodyClass="pt-4">
        <FinanceTable base={bank ? apps.filter((a) => a.bankId === bank) : apps} showBank={!bank} linkBase="/app/owner/finance" />
      </Card>
    </>
  );
}

// ---------------- Reviews ----------------
export function OwnerReviews() {
  const { state, actions } = useStore();
  const [status, setStatus] = useState<'all' | 'pending' | 'approved' | 'hidden'>('pending');
  const [rating, setRating] = useState(0);
  const [replying, setReplying] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const all = state.reviews;
  const list = all.filter((r) => (status === 'all' || r.status === status) && (!rating || r.rating === rating));
  const approved = all.filter((r) => r.status === 'approved');
  const avg = approved.reduce((s, r) => s + r.rating, 0) / (approved.length || 1);
  return (
    <>
      <PageHeader title="Reviews & feedback" sub="Moderate reviews before they appear on the website" />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Average rating" value={<span className="flex items-center gap-2">{avg.toFixed(1)}<Star size={20} className="fill-gold-400 text-gold-400" /></span>} hint={`${approved.length} published`} />
        <StatCard label="Pending moderation" value={all.filter((r) => r.status === 'pending').length} tone="gold" />
        <StatCard label="Hidden" value={all.filter((r) => r.status === 'hidden').length} tone="red" />
        <StatCard label="Responded" value={all.filter((r) => r.response).length} tone="green" hint={`${pct(all.filter((r) => r.response).length, all.length)}% response rate`} />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <div>
          <div className="mb-4 flex flex-wrap gap-3">
            <Tabs value={status} onChange={setStatus} tabs={(['pending', 'approved', 'hidden', 'all'] as const).map((s) => ({ id: s, label: title(s), count: s === 'all' ? all.length : all.filter((r) => r.status === s).length }))} />
            <Select value={rating} onChange={(e) => setRating(Number(e.target.value))} className="h-10 w-40" aria-label="Rating"><option value={0}>All ratings</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} stars</option>)}</Select>
          </div>
          <div className="space-y-3">
            {list.map((r) => (
              <Card key={r.id}>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                  <Avatar name={r.name} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{r.name}</p><span className="text-xs text-ink-faint">{r.location} · {fmtDate(r.date)}</span><StatusBadge status={r.status} /><Badge className="capitalize">{r.topic}</Badge></div>
                    <Stars value={r.rating} size={13} />
                    <p className="mt-2 text-sm text-ink-soft">{r.text}</p>
                    {r.response && replying !== r.id && <div className="mt-3 rounded-xl bg-[#f5f6f8] p-3 text-sm"><p className="mb-1 text-xs font-semibold text-navy-700">Your response</p>{r.response}</div>}
                    {replying === r.id && (
                      <div className="mt-3 flex flex-col gap-2">
                        <Textarea rows={2} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a public response…" autoFocus />
                        <div className="flex gap-2"><Button size="sm" variant="gold" disabled={!reply.trim()} onClick={() => { actions.respondReview(r.id, reply.trim()); setReplying(null); }}>Save response</Button><Button size="sm" variant="outline" onClick={() => setReplying(null)}>Cancel</Button></div>
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-1.5 sm:flex-col">
                    {r.status !== 'approved' && <Button size="sm" variant="navy" icon={<Check size={13} />} onClick={() => actions.setReviewStatus(r.id, 'approved')}>Approve</Button>}
                    {r.status !== 'hidden' && <Button size="sm" variant="outline" icon={<EyeOff size={13} />} onClick={() => actions.setReviewStatus(r.id, 'hidden')}>Hide</Button>}
                    {r.status === 'hidden' && <Button size="sm" variant="outline" icon={<Eye size={13} />} onClick={() => actions.setReviewStatus(r.id, 'pending')}>Restore</Button>}
                    <Button size="sm" variant="ghost" icon={<MessageSquareReply size={13} />} onClick={() => { setReplying(r.id); setReply(r.response ?? ''); }}>Respond</Button>
                  </div>
                </div>
              </Card>
            ))}
            {list.length === 0 && <Card><p className="py-6 text-center text-sm text-ink-faint">No reviews in this view.</p></Card>}
          </div>
        </div>
        <div className="space-y-5">
          <Card title="Rating distribution">
            <HBarChart items={[5, 4, 3, 2, 1].map((n) => ({ label: `${n} ★`, value: all.filter((r) => r.rating === n).length }))} color={SERIES[1]} />
          </Card>
          <Card title="By topic">
            <DonutChart size={140} thickness={18} data={Object.entries(countBy(all, (r) => r.topic)).map(([k, v]) => ({ name: title(k), value: v }))} />
          </Card>
        </div>
      </div>
    </>
  );
}

// ---------------- Reports ----------------
const RANGE_OPTS = [{ id: 7, label: 'Last 7 days' }, { id: 30, label: 'Last 30 days' }, { id: 90, label: 'Last 90 days' }, { id: 180, label: 'Last 6 months' }];
export function OwnerReports() {
  const { state } = useStore();
  const [range, setRange] = useState(30);
  const [loc, setLoc] = useState('');
  const E = useMemo(() => state.enquiries.filter((e) => inRange(e.createdAt, range) && (!loc || e.location === loc)), [state.enquiries, range, loc]);
  const daily = enquiriesByDay(state.enquiries.filter((e) => !loc || e.location === loc), Math.min(range, 30));
  const weekly = enquiriesByWeek(state.enquiries.filter((e) => !loc || e.location === loc), 12);
  const monthly = enquiriesByMonth(state.enquiries.filter((e) => !loc || e.location === loc));
  const conv = E.filter((e) => e.status === 'converted').length;
  const cats = countBy(E.filter((e) => e.category !== 'other'), (e) => e.category as VehicleCategory);
  const locs = countBy(E, (e) => e.location);
  const srcs = countBy(E, (e) => e.source);
  const fin = state.financeApps.filter((f) => inRange(f.appliedAt, range));
  const managerPerf = state.managers.map((m) => { const x = E.filter((e) => e.managerId === m.id); return { m, total: x.length, conv: x.filter((e) => e.status === 'converted').length }; });
  const empPerf = state.employees.map((e) => { const x = E.filter((q) => q.employeeId === e.id); return { e, total: x.length, conv: x.filter((q) => q.status === 'converted').length }; }).sort((a, b) => b.conv - a.conv);
  const custActive = new Set(state.interactions.filter((i) => inRange(i.at, range)).map((i) => i.customerId)).size;
  const exportCsv = () => downloadCsv(`lovewanshi-enquiries-${range}d.csv`, [['ID', 'Customer', 'Phone', 'Type', 'Category', 'Source', 'Location', 'Employee', 'Status', 'Created'], ...E.map((e) => [e.id, e.customerName, e.phone, e.type, e.category, e.source, e.location, state.employees.find((x) => x.id === e.employeeId)?.name ?? '', e.status, fmtDateTime(e.createdAt)])]);
  return (
    <>
      <PageHeader title="Reports & analytics" sub="Business intelligence across enquiries, teams, finance and locations" actions={<>
        <Select value={range} onChange={(e) => setRange(Number(e.target.value))} className="h-10 w-40" aria-label="Date range">{RANGE_OPTS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</Select>
        <Select value={loc} onChange={(e) => setLoc(e.target.value)} className="h-10 w-40" aria-label="Location"><option value="">All locations</option>{LOCATIONS.map((l) => <option key={l}>{l}</option>)}</Select>
        <Button variant="outline" icon={<Download size={15} />} onClick={exportCsv}>Export CSV</Button>
      </>} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Enquiries" value={E.length} />
        <StatCard label="Converted" value={conv} tone="green" />
        <StatCard label="Conversion rate" value={`${pct(conv, E.length)}%`} tone="gold" />
        <StatCard label="Finance applications" value={fin.length} tone="blue" hint={`${pct(fin.filter((f) => ['approved', 'completed'].includes(f.status)).length, fin.length)}% approved`} />
        <StatCard label="Service requests" value={state.serviceRequests.filter((s) => inRange(s.createdAt, range)).length} tone="violet" />
        <StatCard label="Active customers" value={custActive} hint="with an interaction" />
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card title="Daily enquiries" subtitle={`Last ${Math.min(range, 30)} days`}><BarChart labels={daily.map((d) => d.date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }))} series={[{ name: 'Enquiries', values: daily.map((d) => d.count) }]} height={220} /></Card>
        <Card title="Weekly enquiries" subtitle="Last 12 weeks"><LineChart labels={weekly.map((w) => w.label)} series={[{ name: 'Enquiries', values: weekly.map((w) => w.count) }, { name: 'Converted', values: weekly.map((w) => w.converted) }]} height={220} /></Card>
        <Card title="Monthly enquiries & conversion" subtitle="Last 6 months"><BarChart labels={monthly.map((m) => monthLabel(m.month))} series={[{ name: 'Enquiries', values: monthly.map((m) => m.total) }, { name: 'Converted', values: monthly.map((m) => m.converted) }]} height={220} /></Card>
        <Card title="Lead conversion rate by source"><HBarChart items={(Object.keys(srcs) as (keyof typeof SOURCE_LABEL)[]).map((k) => ({ label: SOURCE_LABEL[k], value: pct(E.filter((e) => e.source === k && e.status === 'converted').length, srcs[k]), sub: `${srcs[k]} leads` })).sort((a, b) => b.value - a.value)} format={(v) => `${v}%`} max={100} color={SERIES[2]} /></Card>
        <Card title="Vehicle category demand"><DonutChart data={(Object.keys(cats) as VehicleCategory[]).sort((a, b) => cats[b] - cats[a]).map((k) => ({ name: CAT_LABEL[k], value: cats[k] }))} center={<><span className="font-display text-xl font-semibold">{E.length}</span><span className="text-[11px] text-ink-faint">leads</span></>} /></Card>
        <Card title="Location-wise enquiries"><HBarChart items={Object.entries(locs).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: k, value: v }))} color={SERIES[0]} /></Card>
        <Card title="Manager performance" subtitle="Cases vs converted in range"><BarChart labels={managerPerf.map((x) => x.m.name.split(' ')[0])} series={[{ name: 'Cases', values: managerPerf.map((x) => x.total) }, { name: 'Converted', values: managerPerf.map((x) => x.conv) }]} height={220} /></Card>
        <Card title="Employee performance" subtitle="Top converters in range"><HBarChart items={empPerf.slice(0, 8).map((x) => ({ label: x.e.name, value: x.conv, sub: `of ${x.total}` }))} color={SERIES[1]} /></Card>
        <Card title="Finance application statistics"><BarChart labels={FIN_STATUSES.map((s) => title(s).replace('Documents ', 'Docs '))} series={[{ name: 'Applications', values: FIN_STATUSES.map((s) => fin.filter((f) => f.status === s).length) }]} height={220} /></Card>
        <Card title="Bank partner performance" bodyClass="p-0">
          <table className="table-x"><thead><tr><th>Bank</th><th className="text-right">Leads</th><th className="text-right">Approved</th><th className="text-right">Rejected</th><th className="text-right">Value</th></tr></thead>
            <tbody>{state.banks.map((b) => { const x = state.financeApps.filter((f) => f.bankId === b.id); return <tr key={b.id}><td className="font-medium">{b.short}</td><td className="text-right tabular-nums">{x.length}</td><td className="text-right tabular-nums">{x.filter((f) => ['approved', 'completed'].includes(f.status)).length}</td><td className="text-right tabular-nums">{x.filter((f) => f.status === 'rejected').length}</td><td className="text-right tabular-nums">{inr(x.reduce((s, f) => s + f.loanAmount, 0), true)}</td></tr>; })}</tbody>
          </table>
        </Card>
      </div>
      <Card className="mt-5" title="Team performance trend" subtitle="All employees — monthly calls (demo records)">
        <LineChart labels={teamSeries(state.employees).map((m) => monthLabel(m.month))} series={[{ name: 'Total calls', values: teamSeries(state.employees).map((m) => m.totalCalls) }, { name: 'Successful calls', values: teamSeries(state.employees).map((m) => m.successfulCalls) }]} />
      </Card>
    </>
  );
}

// ---------------- Activity ----------------
export function OwnerActivity() {
  const { state } = useStore();
  const [role, setRole] = useState<'all' | Role | 'system'>('all');
  const [q, setQ] = useState('');
  const list = state.activity.filter((a) => (role === 'all' || a.role === role) && (!q || `${a.actor} ${a.action} ${a.target}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      <PageHeader title="Activity logs" sub="Audit trail of actions taken across the platform" />
      <FilterBar>
        <Tabs value={role} onChange={setRole} tabs={(['all', 'owner', 'manager', 'employee', 'bank', 'customer', 'system'] as const).map((r) => ({ id: r, label: title(r) }))} />
        <SearchBox value={q} onChange={setQ} placeholder="Search activity…" className="sm:ml-auto sm:w-64" />
      </FilterBar>
      <TableWrap>
        <table className="table-x min-w-[700px]">
          <thead><tr><th>When</th><th>Actor</th><th>Role</th><th>Action</th></tr></thead>
          <tbody>{list.map((a) => <tr key={a.id}><td className="whitespace-nowrap text-xs text-ink-soft">{fmtDateTime(a.at)}<br /><span className="text-ink-faint">{relTime(a.at)}</span></td><td><div className="flex items-center gap-2"><Avatar name={a.actor} size={28} /><span className="font-medium">{a.actor}</span></div></td><td><Badge className="capitalize">{a.role}</Badge></td><td>{a.action} <b>{a.target}</b></td></tr>)}</tbody>
        </table>
      </TableWrap>
    </>
  );
}

// ---------------- Settings ----------------
export function OwnerSettings() {
  const { state, actions, resetDemo, live } = useStore();
  const [f, setF] = useState(state.settings);
  return (
    <>
      <PageHeader title="Settings" sub="Business profile, automation preferences and integrations" />
      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Card title="Business profile">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Business name" className="sm:col-span-2"><Input value={f.businessName} onChange={(e) => setF({ ...f, businessName: e.target.value })} /></Field>
            <Field label="Phone"><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
            <Field label="WhatsApp number (with country code)"><Input value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: e.target.value.replace(/\D/g, '') })} /></Field>
            <Field label="Email"><Input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
            <Field label="Address"><Input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
          </div>
          <div className="mt-5 flex justify-end"><Button variant="gold" onClick={() => actions.updateSettings(f)}>Save changes</Button></div>
        </Card>
        <div className="space-y-5">
          <Card title="Automation">
            {([['autoAssign', 'Auto-assign new enquiries', 'Round-robin to active employees by location'], ['overdueAlerts', 'Overdue follow-up alerts', 'Notify managers when callbacks are missed'], ['reviewInvites', 'Review invitations', 'Ask for a review after completed activities']] as const).map(([k, l, d]) => (
              <div key={k} className="flex items-center justify-between gap-4 border-b border-[#f0f2f5] py-3 last:border-0">
                <div><p className="text-sm font-medium">{l}</p><p className="text-xs text-ink-faint">{d}</p></div>
                <Toggle checked={state.settings[k]} onChange={(v) => actions.updateSettings({ [k]: v })} label={l} />
              </div>
            ))}
          </Card>
          <Card title="Integrations">
            <ul className="space-y-2.5">
              {([['Supabase database & auth', live ? 'on' : 'off'], ['WhatsApp Cloud API', live ? 'below' : 'off'], ['SMS OTP provider', 'dash'], ['Google sign-in (OAuth)', 'dash'], ['Bank partner APIs', 'off'], ['Call tracking', 'off']] as const).map(([x, st]) => (
                <li key={x} className="flex items-center justify-between text-sm"><span className="flex items-center gap-2"><Plug size={14} className="text-ink-faint" />{x}</span>
                  {st === 'on' ? <Badge tone="green">Connected</Badge> : st === 'below' ? <Badge tone="gold">Set up below</Badge> : st === 'dash' && live ? <Badge tone="gray">Supabase dashboard</Badge> : <Badge tone="gray">Not connected</Badge>}
                </li>))}
            </ul>
          </Card>
          {!live && <Card title="Demo data">
            <p className="mb-3 text-sm text-ink-soft">All changes are stored in this browser only. Reset to restore the original sample dataset.</p>
            <Button variant="outline" icon={<RotateCcw size={15} />} onClick={resetDemo}>Reset demo data</Button>
          </Card>}
        </div>
      </div>
      <div id="whatsapp" className="mt-5 scroll-mt-24">
        {live ? <WhatsAppSettings /> : <Card title="WhatsApp Cloud API" subtitle="Live site only"><p className="text-sm text-ink-soft">On the live site the owner connects the WhatsApp Business number here (phone number ID + access token), sends a test message and switches automatic customer updates on.</p></Card>}
      </div>
    </>
  );
}
