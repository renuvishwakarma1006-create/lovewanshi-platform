import { useMemo, useState } from 'react';
import { vehicleSlug } from '@/lib/vehicle-url.js';
import { Link, useSearchParams } from 'react-router-dom';
import { Download, Eye, EyeOff, IndianRupee, MessageSquareReply, Pencil, Plus, Star, Trash2, Check, Plug } from 'lucide-react';
import type { Role, Vehicle, VehicleCategory } from '@/types';
import { askDelete } from '@/components/ui/AskDelete';
import { useStore } from '@/store/AppStore';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { Avatar, Badge, Button, Card, Field, Input, Modal, SearchBox, Select, StatCard, StatusBadge, Stars, Tabs, Textarea, Toggle, PlaceInput } from '@/components/ui';
import { BarChart, DonutChart, HBarChart, LineChart, SERIES } from '@/components/charts';
import { EnquiriesView } from '@/components/dashboard/modules/Enquiries';
import { FollowUpWorkspace } from '@/components/dashboard/modules/FollowUps';
import { RecordSaleModal } from '@/components/dashboard/modules/Sales';
import { ENQUIRY_STATUSES } from '@/services/financePartners';
import { OWNER_CHOICES } from '@/lib/owners';
import { CustomersView, GoldTable, NotificationsView } from '@/components/dashboard/modules/Ops';
import { FilterBar, TableWrap } from '@/components/dashboard/modules/common';
import { teamSeries } from '@/components/dashboard/modules/Performance';
import { TwoStepCard } from '@/components/dashboard/modules/TwoStep';
import { WhatsAppSettings } from '@/components/dashboard/modules/WhatsAppSettings';
import { VehicleArt } from '@/components/site/VehicleArt';
import { CATEGORIES, fuelsFor, placesIn } from '@/data/catalog';
import { VehiclePhotos } from '@/components/owner/VehiclePhotos';
import { CAT_LABEL, SOURCE_LABEL, countBy, downloadCsv, enquiriesByDay, enquiriesByMonth, enquiriesByWeek, inRange } from '@/lib/analytics';
import { fmtDate, fmtDateTime, monthLabel, relTime } from '@/lib/date';
import { inr, pct, title } from '@/lib/format';
import { teams } from '@/lib/team';

export const OwnerEnquiries = () => (<><PageHeader title="Enquiries" sub="Every enquiry across branches — open a record to assign, update status or set a reminder" /><EnquiriesView canAssign /></>);
export const OwnerCustomers = () => (<><PageHeader title="Customers" sub="Customer directory with interaction history" /><CustomersView /></>);
export const OwnerFollowUps = () => (<><PageHeader title="Follow-up reminders" sub="All scheduled callbacks across the team" /><FollowUpWorkspace /></>);
export const OwnerNotifications = () => (<><PageHeader title="Notifications" /><NotificationsView /></>);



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
/** The text a listing gets when none was written. */
const autoDescription = (v: { condition: string; brand: string; model: string; year: string | number; location: string }) => `${v.condition === 'new' ? 'New' : 'Used'} ${v.brand} ${v.model}${String(v.model).includes(String(v.year)) ? '' : ` (${v.year})`} available at ${v.location}.`;
const emptyVehicle = { brand: '', model: '', category: 'tractor' as VehicleCategory, condition: 'new' as const, year: String(new Date().getFullYear()), price: '', location: 'Bawdikheda', fuel: 'Diesel', power: '', transmission: '', usage: '', owners: '', color: '#c8262c', photos: [] as string[] };
export function OwnerVehicles() {
  const { state, actions } = useStore();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [st, setSt] = useState('');
  const [form, setForm] = useState<typeof emptyVehicle | null>(null);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [err, setErr] = useState<Record<string, string>>({});
  const [params, setParams] = useSearchParams();
  const [uploading, setUploading] = useState(false);
  const [sale, setSale] = useState<Vehicle | 'other' | null>(params.get('sale') ? 'other' : null);
  const closeSale = () => { setSale(null); if (params.get('sale')) setParams({}, { replace: true }); };
  const list = state.vehicles.filter((v) => (!cat || v.category === cat) && (!st || v.status === st) && (!q || `${v.brand} ${v.model}`.toLowerCase().includes(q.toLowerCase())));
  const save = () => {
    if (!form) return;
    const e: Record<string, string> = {};
    if (!form.brand.trim()) e.brand = 'Required';
    if (!form.model.trim()) e.model = 'Required';
    // the most common mix-up: the year typed into Model, or the whole name typed into Brand
    else if (/^\s*(19|20)\d{2}\s*$/.test(form.model)) e.model = 'This looks like a year. Put the model name here (e.g. 605 Novo) and the year in the Year box.';
    const yr = Number(form.year);
    if (!(yr >= 1950 && yr <= new Date().getFullYear() + 1)) e.year = 'Enter the model year, e.g. 2021';
    if (!(Number(form.price) > 0)) e.price = 'Enter a price';
    setErr(e);
    if (Object.keys(e).length) return;
    // owners: shown on the website only when chosen here (specs.Owners); never filled in automatically
    const ownersText = (form.condition as string) === 'used' ? form.owners : '';
    const { Owners: _old, ...specsBefore } = editing?.specs ?? {}; void _old;
    const payload = { ...form, year: Number(form.year), price: Number(form.price), owners: form.condition === 'new' ? 0 : Number(ownersText.charAt(0)) || 1,
      specs: { ...specsBefore, Fuel: form.fuel, Power: form.power, Transmission: form.transmission, Usage: form.usage, ...(ownersText ? { Owners: ownersText } : {}) } };
    if (editing) {
      // an edit keeps what the form does not ask for: status, featured, finance, and a description someone wrote
      const written = editing.description && editing.description !== autoDescription(editing) && !/^Certified pre-owned\b/i.test(editing.description);
      actions.updateVehicle(editing.id, { ...payload, description: written ? editing.description : autoDescription(form) });
    } else actions.addVehicle({ ...payload, description: autoDescription(form), featured: false, financeAvailable: true, status: 'available' });
    setForm(null); setEditing(null);
  };
  return (
    <>
      <PageHeader title="Vehicles" sub={`${state.vehicles.length} vehicles · ${inr(state.vehicles.reduce((s, v) => s + v.price, 0), true)} stock value`} actions={<><Button variant="outline" icon={<IndianRupee size={15} />} onClick={() => setSale('other')}>Record a sale</Button><Button variant="gold" icon={<Plus size={15} />} onClick={() => { setEditing(null); setErr({}); setForm(emptyVehicle); }}>Add vehicle</Button></>} />
      <FilterBar>
        <SearchBox value={q} onChange={setQ} placeholder="Search brand or model…" className="sm:w-64" />
        <Select value={cat} onChange={(e) => setCat(e.target.value)} className="h-11 sm:w-44" aria-label="Category"><option value="">All categories</option>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.en}</option>)}</Select>
        <Select value={st} onChange={(e) => setSt(e.target.value)} className="h-11 sm:w-40" aria-label="Status"><option value="">All statuses</option><option value="available">Available</option><option value="reserved">Reserved</option><option value="sold">Sold</option></Select>
      </FilterBar>
      <TableWrap>
        <table className="table-x min-w-[920px]">
          <thead><tr><th>Vehicle</th><th>Category</th><th>Condition</th><th>Year</th><th className="text-right">Price</th><th>Location</th><th>Enquiries</th><th>Featured</th><th>Status</th><th /></tr></thead>
          <tbody>
            {list.map((v) => (
              <tr key={v.id}>
                <td><div className="flex items-center gap-3"><div className="h-10 w-16 shrink-0 overflow-hidden rounded-lg"><VehicleArt category={v.category} color={v.color} src={v.photos?.[0]} /></div><div><Link to={`/vehicle/${v.id}`} className="font-medium hover:underline">{v.brand} {v.model}</Link><p className="font-mono text-xs text-ink-faint">{v.id.slice(0, 8).toUpperCase()}</p></div></div></td>
                <td>{CAT_LABEL[v.category]}</td>
                <td><Badge tone={v.condition === 'new' ? 'gold' : 'navy'}>{title(v.condition)}</Badge></td>
                <td>{v.year}</td>
                <td className="text-right font-semibold tabular-nums">{inr(v.price)}</td>
                <td>{v.location}</td>
                <td className="tabular-nums">{state.enquiries.filter((e) => e.vehicleId === v.id).length}</td>
                <td><Toggle checked={v.featured} onChange={(x) => actions.updateVehicle(v.id, { featured: x })} label="Featured" /></td>
                <td><select value={v.status} onChange={(e) => actions.updateVehicle(v.id, { status: e.target.value as Vehicle['status'] })} className="h-8 rounded-md border border-line bg-white px-2.5 text-xs font-semibold" aria-label="Status"><option value="available">Available</option><option value="reserved">Reserved</option><option value="sold">Sold</option></select></td>
                <td><div className="flex items-center gap-1">
                  {v.status !== 'sold' && <button className="rounded-lg p-2 text-ink-faint hover:bg-brand-cream/70 hover:text-ink" aria-label="Record sale" title="Record sale" onClick={() => setSale(v)}><IndianRupee size={15} /></button>}
                  <button className="rounded-lg p-2 text-ink-faint hover:bg-brand-cream/70 hover:text-ink" aria-label="Edit" onClick={() => { setEditing(v); setErr({}); setForm({ brand: v.brand, model: v.model, category: v.category, condition: v.condition as 'new', year: String(v.year), price: String(v.price), location: v.location, fuel: v.fuel, power: v.power, transmission: v.transmission, usage: v.usage, owners: v.condition === 'used' ? v.specs.Owners ?? '' : '', color: v.color, photos: v.photos ?? [] }); }}><Pencil size={15} /></button>
                  <button className="rounded-lg p-2 text-ink-faint hover:bg-red-50 hover:text-red-600" aria-label={`Delete ${v.brand} ${v.model}`} title="Delete" onClick={() => void askDelete({ what: 'Delete this vehicle?', name: `${v.brand} ${v.model}`, text: 'It goes out of the inventory and off the website. This cannot be undone.' }).then((y) => { if (y) actions.removeVehicle(v.id); })}><Trash2 size={15} /></button>
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
      <Modal open={!!form} onClose={() => { setForm(null); setEditing(null); }} size="lg" title={editing ? 'Edit vehicle' : 'Add vehicle'} footer={<><Button variant="outline" onClick={() => setForm(null)}>Cancel</Button><Button variant="gold" disabled={uploading} onClick={save}>{uploading ? 'Photos are uploading…' : editing ? 'Save changes' : 'Add to inventory'}</Button></>}>
        {form && (
          <div className="grid gap-5 md:grid-cols-[1fr_300px]">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Brand" hint="Manufacturer only, e.g. Mahindra" error={err.brand}><Input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} invalid={!!err.brand} placeholder="e.g. Mahindra" /></Field>
              <Field label="Model" hint="Model name, e.g. 605 Novo (the year has its own box)" error={err.model}><Input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} invalid={!!err.model} placeholder="e.g. 605 Novo" /></Field>
              <Field label="Category"><Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as VehicleCategory })}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.en}</option>)}</Select></Field>
              <Field label="Condition"><Select value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value as 'new' })}><option value="new">New</option><option value="used">Used</option></Select></Field>
              <Field label="Year" hint="Model year (manufacture year)" error={err.year}><Input value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value.replace(/\D/g, '').slice(0, 4) })} invalid={!!err.year} inputMode="numeric" placeholder="e.g. 2021" /></Field>
              <Field label="Price (₹)" error={err.price}><Input value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value.replace(/\D/g, '') })} invalid={!!err.price} inputMode="numeric" /></Field>
              <Field label="Location"><PlaceInput value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} places={placesIn(state.vehicles)} /></Field>
              <Field label="Fuel"><Select value={form.fuel} onChange={(e) => setForm({ ...form, fuel: e.target.value })}>{[...new Set([...fuelsFor(form.category), ...(form.fuel ? [form.fuel] : [])])].map((f) => <option key={f} value={f}>{f}</option>)}</Select></Field>
              <Field label="Power"><Input value={form.power} onChange={(e) => setForm({ ...form, power: e.target.value })} placeholder="e.g. 47 HP" /></Field>
              <Field label="Transmission"><Input value={form.transmission} onChange={(e) => setForm({ ...form, transmission: e.target.value })} /></Field>
              <Field label="Usage" hint="Hours for tractors, JCB and harvesters; km for cars and loading vehicles"><Input value={form.usage} onChange={(e) => setForm({ ...form, usage: e.target.value })} placeholder={['tractor', 'jcb', 'harvester'].includes(form.category) ? 'e.g. 800 hours' : 'e.g. 45,000 km'} /></Field>
              {(form.condition as string) === 'used' && <Field label="Number of owners" hint="Shown to customers only when you choose it here"><Select value={form.owners} onChange={(e) => setForm({ ...form, owners: e.target.value })}><option value="">Not stated</option>{OWNER_CHOICES.map((o) => <option key={o} value={o}>{o}</option>)}</Select></Field>}
              {/* what customers and Google will see, so mistakes are noticed before saving */}
              <div className="rounded-xl border border-line bg-surface-muted p-3 text-xs text-ink-soft sm:col-span-2">
                <p className="font-semibold text-ink">Your listing will show as</p>
                <p className="mt-1 font-display text-base text-ink">{form.brand || 'Brand'} {form.model || 'Model'}</p>
                <p>{form.condition === 'new' ? 'New' : 'Used'} {CATEGORIES.find((c) => c.id === form.category)?.en.toLowerCase()} · {form.year || 'year'} · {form.fuel} · {form.location}</p>
                <p className="mt-1 break-all text-ink-faint">Web address: /vehicle/{vehicleSlug({ id: '', brand: form.brand, model: form.model, year: form.year, condition: form.condition, category: form.category })}-…</p>
                {/\d/.test(form.brand) && form.brand.trim().split(/\s+/).length > 1 && <p className="mt-1 text-amber-700">Check Brand: it should be the manufacturer only (e.g. Mahindra), with the model name in Model.</p>}
              </div>
            </div>
            <div>
              <p className="label">Photos</p>
              <VehiclePhotos photos={form.photos} onBusy={setUploading} nameHint={`${form.condition === 'new' ? 'new' : 'used'} ${form.brand} ${form.model} ${form.category}`} onChange={(photos) => setForm((f) => (f ? { ...f, photos } : f))} />
              {!form.photos.length && <>
                <p className="label mt-4">Illustration colour <span className="font-normal text-ink-faint">(shown until photos are added)</span></p>
                <div className="aspect-[16/10] overflow-hidden rounded-xl"><VehicleArt category={form.category} color={form.color} /></div>
                <input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} className="mt-3 h-10 w-full cursor-pointer rounded-lg" aria-label="Paint colour" />
              </>}
            </div>
          </div>
        )}
      </Modal>
      {sale && <RecordSaleModal vehicle={sale === 'other' ? undefined : sale} onClose={closeSale} />}
    </>
  );
}

// ---------------- Banks ----------------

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
            <Select value={rating} onChange={(e) => setRating(Number(e.target.value))} className="h-11 w-40" aria-label="Rating"><option value={0}>All ratings</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} stars</option>)}</Select>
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
                    {r.response && replying !== r.id && <div className="mt-3 rounded-xl bg-brand-ivory p-3 text-sm"><p className="mb-1 text-xs font-semibold text-navy-700">Your response</p>{r.response}</div>}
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
  const fin = state.financeLeads.filter((f) => inRange(f.createdAt, range));
  const okd = (f: { status: string }) => ['approved', 'disbursed'].includes(f.status);
  const managerPerf = teams(state.managers).map((t) => { const x = E.filter((e) => t.some((m) => m.id === e.managerId)); return { name: t.map((m) => m.name.split(' ')[0]).join(' + '), total: x.length, conv: x.filter((e) => e.status === 'converted').length }; });
  const empPerf = state.employees.map((e) => { const x = E.filter((q) => q.employeeId === e.id); return { e, total: x.length, conv: x.filter((q) => q.status === 'converted').length }; }).sort((a, b) => b.conv - a.conv);
  const custActive = new Set(state.interactions.filter((i) => inRange(i.at, range)).map((i) => i.customerId)).size;
  const exportCsv = () => downloadCsv(`lovewanshi-enquiries-${range}d.csv`, [['ID', 'Customer', 'Phone', 'Type', 'Category', 'Source', 'Location', 'Employee', 'Status', 'Created'], ...E.map((e) => [e.id, e.customerName, e.phone, e.type, e.category, e.source, e.location, state.employees.find((x) => x.id === e.employeeId)?.name ?? '', e.status, fmtDateTime(e.createdAt)])]);
  return (
    <>
      <PageHeader title="Reports & analytics" sub="Business intelligence across enquiries, teams, finance and locations" actions={<>
        <Select value={range} onChange={(e) => setRange(Number(e.target.value))} className="h-11 w-40" aria-label="Date range">{RANGE_OPTS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</Select>
        <Select value={loc} onChange={(e) => setLoc(e.target.value)} className="h-11 w-40" aria-label="Location"><option value="">All locations</option>{placesIn(state.enquiries, []).sort().map((l) => <option key={l}>{l}</option>)}</Select>
        <Button variant="outline" icon={<Download size={15} />} onClick={exportCsv}>Export CSV</Button>
      </>} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Enquiries" value={E.length} />
        <StatCard label="Converted" value={conv} tone="green" />
        <StatCard label="Conversion rate" value={`${pct(conv, E.length)}%`} tone="gold" />
        <StatCard label="Finance applications" value={fin.length} tone="blue" hint={`${pct(fin.filter(okd).length, fin.length)}% approved`} />
        <StatCard label="Service requests" value={state.serviceRequests.filter((s) => inRange(s.createdAt, range)).length} tone="violet" />
        <StatCard label="Active customers" value={custActive} hint="with an interaction" />
      </div>
      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Card title="Daily enquiries" subtitle={`Last ${Math.min(range, 30)} days`}><BarChart labels={daily.map((d) => d.date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }))} series={[{ name: 'Enquiries', values: daily.map((d) => d.count) }]} height={220} /></Card>
        <Card title="Weekly enquiries" subtitle="Last 12 weeks"><LineChart labels={weekly.map((w) => w.label)} series={[{ name: 'Enquiries', values: weekly.map((w) => w.count) }, { name: 'Converted', values: weekly.map((w) => w.converted) }]} height={220} /></Card>
        <Card title="Monthly enquiries & conversion" subtitle="Last 6 months"><BarChart labels={monthly.map((m) => monthLabel(m.month))} series={[{ name: 'Enquiries', values: monthly.map((m) => m.total) }, { name: 'Converted', values: monthly.map((m) => m.converted) }]} height={220} /></Card>
        <Card title="Lead conversion rate by source"><HBarChart items={(Object.keys(srcs) as (keyof typeof SOURCE_LABEL)[]).map((k) => ({ label: SOURCE_LABEL[k], value: pct(E.filter((e) => e.source === k && e.status === 'converted').length, srcs[k]), sub: `${srcs[k]} leads` })).sort((a, b) => b.value - a.value)} format={(v) => `${v}%`} max={100} color={SERIES[2]} /></Card>
        <Card title="Vehicle category demand"><DonutChart data={(Object.keys(cats) as VehicleCategory[]).sort((a, b) => cats[b] - cats[a]).map((k) => ({ name: CAT_LABEL[k], value: cats[k] }))} center={<><span className="font-display text-xl font-semibold">{E.length}</span><span className="text-xs text-ink-faint">leads</span></>} /></Card>
        <Card title="Location-wise enquiries"><HBarChart items={Object.entries(locs).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: k, value: v }))} color={SERIES[0]} /></Card>
        <Card title="Manager performance" subtitle="Cases vs converted in range"><BarChart labels={managerPerf.map((x) => x.name)} series={[{ name: 'Cases', values: managerPerf.map((x) => x.total) }, { name: 'Converted', values: managerPerf.map((x) => x.conv) }]} height={220} /></Card>
        <Card title="Employee performance" subtitle="Top converters in range"><HBarChart items={empPerf.slice(0, 8).map((x) => ({ label: x.e.name, value: x.conv, sub: `of ${x.total}` }))} color={SERIES[1]} /></Card>
        <Card title="Finance application statistics"><HBarChart items={ENQUIRY_STATUSES.map((s) => ({ label: s.label, value: fin.filter((f) => f.status === s.id).length }))} color={SERIES[0]} /></Card>
        <Card title="Bank partner performance" subtitle="Finance enquiries assigned to each bank or finance company in range" bodyClass="p-0 overflow-x-auto">
          <table className="table-x"><thead><tr><th>Bank</th><th className="text-right">Leads</th><th className="text-right">Approved</th><th className="text-right">Rejected</th><th className="text-right">Value</th></tr></thead>
            <tbody>{state.banks.map((b) => { const x = fin.filter((f) => f.partnerIds.includes(b.id)); return <tr key={b.id}><td className="font-medium">{b.short}</td><td className="text-right tabular-nums">{x.length}</td><td className="text-right tabular-nums">{x.filter(okd).length}</td><td className="text-right tabular-nums">{x.filter((f) => f.status === 'rejected').length}</td><td className="text-right tabular-nums">{inr(x.reduce((s, f) => s + f.loanAmount, 0), true)}</td></tr>; })}</tbody>
          </table>
        </Card>
      </div>
      <Card className="mt-5" title="Team performance trend" subtitle="All employees — monthly calls">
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
      <FilterBar all>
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
  const { state, actions } = useStore();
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
          <TwoStepCard />
          <Card title="Automation">
            {([['autoAssign', 'Auto-assign new enquiries', 'Round-robin to active employees by location'], ['overdueAlerts', 'Overdue follow-up alerts', 'Notify managers when callbacks are missed'], ['reviewInvites', 'Review invitations', 'Ask for a review after completed activities']] as const).map(([k, l, d]) => (
              <div key={k} className="flex items-center justify-between gap-4 border-b border-line/60 py-3 last:border-0">
                <div><p className="text-sm font-medium">{l}</p><p className="text-xs text-ink-faint">{d}</p></div>
                <Toggle checked={state.settings[k]} onChange={(v) => actions.updateSettings({ [k]: v })} label={l} />
              </div>
            ))}
          </Card>
          <Card title="Integrations">
            <ul className="space-y-2.5">
              {([['Supabase database & sign-in', 'on'], ['WhatsApp Cloud API', 'below'], ['Customer emails (SMTP)', 'dash'], ['Bank partner APIs', 'off'], ['Call tracking', 'off']] as const).map(([x, st]) => (
                <li key={x} className="flex items-center justify-between text-sm"><span className="flex items-center gap-2"><Plug size={14} className="text-ink-faint" />{x}</span>
                  {st === 'on' ? <Badge tone="green">Connected</Badge> : st === 'below' ? <Badge tone="gold">Set up below</Badge> : st === 'dash' ? <Badge tone="gray">Supabase dashboard</Badge> : <Badge tone="gray">Not connected</Badge>}
                </li>))}
            </ul>
          </Card>
        </div>
      </div>
      <div id="whatsapp" className="mt-5 scroll-mt-24">
        <WhatsAppSettings />
      </div>
    </>
  );
}
