import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CalendarClock, CheckCircle2, ClipboardList, Eye, EyeOff, ImagePlus, IndianRupee, Loader2, MessageCircle, Minus, Pencil, Plus, Star, Trash2, X } from 'lucide-react';
import { Badge, Button, Card, Field, Input, Modal, SearchBox, Select, StatCard, Stars, Tabs, Textarea, Toggle } from '@/components/ui';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { TableWrap } from '@/components/dashboard/modules/common';
import { askDelete } from '@/components/ui/AskDelete';
import { useStore } from '@/store/AppStore';
import { BookingsBoard } from '@/components/service/BookingAdmin';
import { EmptyBlock, ErrorBlock, LoadingBlock, StatusPill } from '@/components/service/ServiceUi';
import { fmtDate, relTime, yearProblem } from '@/lib/date';
import { cn, fmtPhone } from '@/lib/format';
import {
  GROUP_LABEL, OPEN_STATUSES, STOCK_LABEL, answerEnquiry, deleteRow, errMessage, fetchAllItems, fetchBookings, fetchEnquiries, fetchFeedback, fetchPaidInvoices, fetchParts,
  invalidateCatalog, loadCatalog, moderateFeedback, rupees, saveRow, savePricingSettings, uploadCatalogImage, useAsync, waText,
  type Catalog, type CatalogService, type PartCompatibility, type PartEnquiry, type ServiceGroup, type ServicePackage, type SparePart,
} from '@/services/serviceCentre';

type Tab = 'overview' | 'bookings' | 'services' | 'packages' | 'parts' | 'vehicles' | 'enquiries' | 'feedback' | 'pricing';
const numOrNull = (v: string) => (v.trim() === '' ? null : Number(v));
const bad = (v: string) => v.trim() !== '' && !(Number(v) >= 0);

export default function ServiceCentreAdmin() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'overview';
  const cat = useAsync(() => loadCatalog(true), []);
  const reloadCat = async () => { invalidateCatalog(); await cat.reload(); };
  return (
    <>
      <PageHeader title="Service Centre" sub="Bookings, prices, packages, spare parts, stock and feedback" />
      <Tabs className="mb-5 overflow-x-auto" value={tab} onChange={(t) => setParams(t === 'overview' ? {} : { tab: t }, { replace: true })} tabs={[
        { id: 'overview', label: 'Overview' }, { id: 'bookings', label: 'Bookings' }, { id: 'services', label: 'Services & prices' }, { id: 'packages', label: 'Packages' },
        { id: 'parts', label: 'Spare parts & stock' }, { id: 'vehicles', label: 'Vehicles' }, { id: 'enquiries', label: 'Part requests' }, { id: 'feedback', label: 'Feedback' }, { id: 'pricing', label: 'GST & settings' },
      ]} />
      {tab === 'bookings' ? <BookingsBoard role="owner" detailBase="/app/owner/service/bookings" bare /> : cat.loading && !cat.data ? <LoadingBlock /> : cat.error ? <ErrorBlock message={cat.error} onRetry={cat.reload} /> : cat.data && (
        <>
          {tab === 'overview' && <Overview c={cat.data} />}
          {tab === 'services' && <ServicesTab c={cat.data} reload={reloadCat} />}
          {tab === 'packages' && <PackagesTab c={cat.data} reload={reloadCat} />}
          {tab === 'parts' && <PartsTab c={cat.data} />}
          {tab === 'vehicles' && <VehiclesTab c={cat.data} reload={reloadCat} />}
          {tab === 'enquiries' && <EnquiriesTab c={cat.data} />}
          {tab === 'feedback' && <FeedbackTab />}
          {tab === 'pricing' && <PricingTab c={cat.data} reload={reloadCat} />}
        </>
      )}
    </>
  );
}

function PublishedBadge({ on }: { on: boolean }) {
  return on ? <Badge tone="green" dot>Published</Badge> : <Badge tone="gray" dot>Not published</Badge>;
}
function Bars({ rows, money }: { rows: { label: string; value: number }[]; money?: boolean }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="text-sm text-ink-faint">No data yet.</p>;
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label} className="text-sm">
          <div className="flex justify-between gap-3"><span className="truncate">{r.label}</span><span className="shrink-0 text-ink-soft">{money ? rupees(r.value) : r.value}</span></div>
          <div className="mt-1 h-2 rounded-full bg-surface-muted"><div className="h-2 rounded-full bg-navy-600" style={{ width: `${(r.value / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------- overview
function Overview({ c }: { c: Catalog }) {
  const data = useAsync(async () => {
    const [bk, paid, items, enq, parts, fb] = await Promise.all([fetchBookings(), fetchPaidInvoices(), fetchAllItems(), fetchEnquiries(), fetchParts(), fetchFeedback()]);
    return { bk, paid, items, enq, parts, fb };
  }, []);
  if (data.loading) return <LoadingBlock />;
  if (data.error || !data.data) return <ErrorBlock message={data.error} onRetry={data.reload} />;
  const { bk, paid, items, enq, parts, fb } = data.data;
  const bookings = bk.bookings;
  const monthKey = (d: string) => d.slice(0, 7);
  const thisMonth = new Date().toISOString().slice(0, 7);
  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (5 - i)); return d.toISOString().slice(0, 7); });
  const revenue = months.map((m) => ({ label: new Date(`${m}-01`).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }), value: paid.filter((q) => q.paid_at && monthKey(q.paid_at) === m).reduce((a, q) => a + (q.amount_paid ?? 0), 0) }));
  const count = (arr: string[]) => [...arr.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>()).entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 6);
  const svcName = (id: string | null) => c.services.find((s) => s.id === id)?.name;
  const popular = count(bookings.flatMap((b) => (b.service_id ? [svcName(b.service_id) ?? b.service_summary] : b.service_summary.split(', ')).filter(Boolean) as string[]));
  const requestedParts = count([...enq.map((e) => e.part_name), ...items.filter((i) => i.kind === 'part').map((i) => i.description.replace(/\s*\(.*\)$/, ''))]);
  const lowStock = parts.parts.filter((p) => p.stock_status !== 'in-stock').sort((a, b) => a.stock_qty - b.stock_qty);
  const perf = bk.employees.map((e) => {
    const mine = bookings.filter((b) => b.employee_id === e.id);
    const done = mine.filter((b) => b.status === 'completed');
    const ratings = fb.filter((f) => mine.some((b) => b.id === f.booking_id)).map((f) => f.rating);
    return { e, total: mine.length, done: done.length, open: mine.filter((b) => OPEN_STATUSES.includes(b.status)).length, rating: ratings.length ? ratings.reduce((a, r) => a + r, 0) / ratings.length : null };
  }).filter((r) => r.total > 0).sort((a, b) => b.done - a.done);

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total service bookings" value={bookings.length} icon={<ClipboardList size={18} />} />
        <StatCard label="Pending bookings" value={bookings.filter((b) => OPEN_STATUSES.includes(b.status)).length} icon={<CalendarClock size={18} />} hint={`${bookings.filter((b) => b.status === 'new').length} new`} />
        <StatCard label="Completed services" value={bookings.filter((b) => b.status === 'completed').length} icon={<CheckCircle2 size={18} />} />
        <StatCard label="Revenue this month" value={rupees(paid.filter((q) => q.paid_at && monthKey(q.paid_at) === thisMonth).reduce((a, q) => a + (q.amount_paid ?? 0), 0))} icon={<IndianRupee size={18} />} hint="Recorded payments only" />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Monthly service revenue" subtitle="From payments recorded against invoices"><Bars rows={revenue} money /></Card>
        <Card title="Popular services"><Bars rows={popular} /></Card>
        <Card title="Most requested parts" subtitle="Part requests and parts used on job cards"><Bars rows={requestedParts} /></Card>
        <Card title={<span className="flex items-center gap-2"><AlertTriangle size={16} className="text-gold-600" />Low-stock alerts</span>} action={<Link to="?tab=parts" className="text-sm text-navy-700 hover:underline">Manage stock</Link>}>
          {lowStock.length ? <ul className="divide-y divide-line/60 text-sm">{lowStock.slice(0, 8).map((p) => <li key={p.id} className="flex justify-between gap-3 py-2"><span>{p.name} <span className="text-ink-faint" data-no-translate>({p.sku})</span></span><Badge tone={p.stock_status === 'out-of-stock' ? 'red' : 'gold'}>{p.stock_qty} left</Badge></li>)}</ul> : <p className="text-sm text-ink-faint">No parts are low on stock.</p>}
        </Card>
      </div>
      <Card title="Employee performance — service">
        {perf.length ? (
          <div className="overflow-x-auto"><table className="table-x min-w-[520px]">
            <thead className="text-left text-xs text-ink-faint"><tr><th className="py-2 font-normal">Employee</th><th className="py-2 text-right font-normal">Assigned</th><th className="py-2 text-right font-normal">Open</th><th className="py-2 text-right font-normal">Completed</th><th className="py-2 text-right font-normal">Avg rating</th></tr></thead>
            <tbody>{perf.map((r) => <tr key={r.e.id} className="border-t border-line/60"><td className="py-2">{r.e.name}</td><td className="py-2 text-right">{r.total}</td><td className="py-2 text-right">{r.open}</td><td className="py-2 text-right">{r.done}</td><td className="py-2 text-right">{r.rating ? r.rating.toFixed(1) + ' ★' : '—'}</td></tr>)}</tbody>
          </table></div>
        ) : <p className="text-sm text-ink-faint">Assign bookings to employees to see their performance.</p>}
      </Card>
      <Card title="Latest bookings" action={<Link to="?tab=bookings" className="text-sm text-navy-700 hover:underline">All bookings</Link>}>
        {bookings.length ? <ul className="divide-y divide-line/60 text-sm">{bookings.slice(0, 6).map((b) => (
          <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5"><Link to={`/app/owner/service/bookings/${b.id}`} className="font-medium text-navy-700 hover:underline">{b.ref} · {b.name}</Link><span className="text-ink-soft">{b.brand_name} {b.model_name}</span><StatusPill status={b.status} /></li>
        ))}</ul> : <p className="text-sm text-ink-faint">No bookings yet.</p>}
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------- services
type SvcForm = { id?: string; category_id: string; name: string; service_group: ServiceGroup; description: string; labour_charge: string; inspection_charge: string; parts_estimate: string; requires_inspection: boolean; duration_hours: string; featured: boolean; sort: string; published: boolean; models: string[] };
function ServicesTab({ c, reload }: { c: Catalog; reload: () => Promise<void> }) {
  const { toast } = useStore();
  const [filter, setFilter] = useState('');
  const [q, setQ] = useState('');
  const [form, setForm] = useState<SvcForm | null>(null);
  const [busy, setBusy] = useState(false);
  const list = c.services.filter((s) => (!filter || (filter === 'all-cats' ? !s.category_id : s.category_id === filter)) && (!q || s.name.toLowerCase().includes(q.toLowerCase())));
  const open = (s?: CatalogService) => setForm(s ? {
    id: s.id, category_id: s.category_id ?? '', name: s.name, service_group: s.service_group, description: s.description ?? '', labour_charge: s.labour_charge?.toString() ?? '', inspection_charge: s.inspection_charge?.toString() ?? '',
    parts_estimate: s.parts_estimate?.toString() ?? '', requires_inspection: s.requires_inspection, duration_hours: s.duration_hours?.toString() ?? '', featured: s.featured, sort: String(s.sort), published: s.published,
    models: c.serviceModels.filter((m) => m.service_id === s.id).map((m) => m.model_id),
  } : { category_id: filter && filter !== 'all-cats' ? filter : '', name: '', service_group: 'other', description: '', labour_charge: '', inspection_charge: '', parts_estimate: '', requires_inspection: true, duration_hours: '', featured: false, sort: '0', published: false, models: [] });
  const save = async () => {
    if (!form) return;
    if (form.name.trim().length < 2) { toast('Enter the service name', 'error'); return; }
    if ([form.labour_charge, form.inspection_charge, form.parts_estimate].some(bad) || (form.duration_hours && !(Number(form.duration_hours) > 0))) { toast('Prices and time must be positive numbers', 'error'); return; }
    setBusy(true);
    try {
      const row = await saveRow<{ id?: string }>('service_catalog', {
        id: form.id, category_id: form.category_id || null, name: form.name.trim(), service_group: form.service_group, description: form.description.trim() || null,
        labour_charge: numOrNull(form.labour_charge), inspection_charge: numOrNull(form.inspection_charge), parts_estimate: numOrNull(form.parts_estimate),
        requires_inspection: form.requires_inspection, duration_hours: numOrNull(form.duration_hours), featured: form.featured, sort: Number(form.sort) || 0, published: form.published,
      } as never);
      const sid = (row as { id: string }).id;
      const before = c.serviceModels.filter((m) => m.service_id === sid).map((m) => m.model_id);
      const { supabase } = await import('@/lib/supabase');
      const removed = before.filter((m) => !form.models.includes(m));
      const added = form.models.filter((m) => !before.includes(m));
      if (removed.length) { const r = await supabase.from('service_catalog_models').delete().eq('service_id', sid).in('model_id', removed); if (r.error) throw r.error; }
      if (added.length) { const r = await supabase.from('service_catalog_models').insert(added.map((model_id) => ({ service_id: sid, model_id }))); if (r.error) throw r.error; }
      toast('Service saved'); setForm(null); await reload();
    } catch (e) { toast(errMessage(e), 'error'); } finally { setBusy(false); }
  };
  const quickToggle = async (s: CatalogService) => { try { await saveRow('service_catalog', { id: s.id, published: !s.published } as never); toast(s.published ? 'Hidden from the website' : 'Published'); await reload(); } catch (e) { toast(errMessage(e), 'error'); } };
  const remove = async (s: CatalogService) => { if (!(await askDelete({ what: 'Delete this service?', name: s.name, text: 'Past bookings keep their text.' }))) return; try { await deleteRow('service_catalog', s.id); toast('Service deleted'); await reload(); } catch (e) { toast(errMessage(e), 'error'); } };
  const catModels = form?.category_id ? c.models.filter((m) => m.category_id === form.category_id) : [];

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Select aria-label="Category" value={filter} onChange={(e) => setFilter(e.target.value)} className="h-11 w-auto"><option value="">All categories</option><option value="all-cats">Applies to every category</option>{c.categories.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
        <SearchBox value={q} onChange={setQ} placeholder="Search services" className="min-w-[200px] flex-1" />
        <Button variant="gold" icon={<Plus size={15} />} onClick={() => open()}>Add service</Button>
      </div>
      <p className="mb-3 text-xs text-ink-soft">Leave a price empty to show “Final price after inspection” on the website. Labour, inspection and package charges get GST when GST is switched on in “GST & settings”.</p>
      <TableWrap>
        <table className="table-x min-w-[820px]">
          <thead className="bg-surface-muted text-left text-xs text-ink-faint"><tr><th className="px-4 py-3 font-normal">Service</th><th className="px-3 py-3 font-normal">Category</th><th className="px-3 py-3 text-right font-normal">Labour</th><th className="px-3 py-3 text-right font-normal">Inspection</th><th className="px-3 py-3 text-right font-normal">Parts est.</th><th className="px-3 py-3 font-normal">Website</th><th className="px-4 py-3" /></tr></thead>
          <tbody>{list.map((s) => (
            <tr key={s.id} className="border-t border-line/60">
              <td className="px-4 py-2.5">{s.name}<p className="text-xs text-ink-faint">{GROUP_LABEL[s.service_group]}{s.requires_inspection ? ' · inspection needed' : ''}</p></td>
              <td className="px-3 py-2.5">{c.categories.find((x) => x.id === s.category_id)?.name ?? 'All'}</td>
              <td className="px-3 py-2.5 text-right">{rupees(s.labour_charge, '—')}</td><td className="px-3 py-2.5 text-right">{rupees(s.inspection_charge, '—')}</td><td className="px-3 py-2.5 text-right">{rupees(s.parts_estimate, '—')}</td>
              <td className="px-3 py-2.5"><button type="button" onClick={() => quickToggle(s)} title="Publish / hide"><PublishedBadge on={s.published} /></button></td>
              <td className="whitespace-nowrap px-4 py-2.5 text-right"><button type="button" aria-label={`Edit ${s.name}`} className="p-1 text-ink-soft hover:text-navy-700" onClick={() => open(s)}><Pencil size={15} /></button><button type="button" aria-label={`Delete ${s.name}`} className="p-1 text-ink-soft hover:text-red-600" onClick={() => remove(s)}><Trash2 size={15} /></button></td>
            </tr>
          ))}</tbody>
        </table>
      </TableWrap>
      <Modal open={!!form} onClose={() => setForm(null)} size="lg" title={form?.id ? 'Edit service' : 'Add service'} footer={<><Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button><Button variant="gold" disabled={busy} onClick={save}>{busy && <Loader2 size={14} className="animate-spin" />}Save</Button></>}>
        {form && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Service name" required className="sm:col-span-2"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Vehicle category"><Select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value, models: [] })}><option value="">Every category</option>{c.categories.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
          <Field label="Type"><Select value={form.service_group} onChange={(e) => setForm({ ...form, service_group: e.target.value as ServiceGroup })}>{Object.entries(GROUP_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          <Field label="Description" className="sm:col-span-2"><Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <Field label="Labour charge (₹)" hint="Empty = after inspection"><Input type="number" min={0} value={form.labour_charge} onChange={(e) => setForm({ ...form, labour_charge: e.target.value })} /></Field>
          <Field label="Inspection charge (₹)"><Input type="number" min={0} value={form.inspection_charge} onChange={(e) => setForm({ ...form, inspection_charge: e.target.value })} /></Field>
          <Field label="Usual parts estimate (₹)"><Input type="number" min={0} value={form.parts_estimate} onChange={(e) => setForm({ ...form, parts_estimate: e.target.value })} /></Field>
          <Field label="Typical time (hours)"><Input type="number" min={0.5} step={0.5} value={form.duration_hours} onChange={(e) => setForm({ ...form, duration_hours: e.target.value })} /></Field>
          <Field label="Display order"><Input type="number" value={form.sort} onChange={(e) => setForm({ ...form, sort: e.target.value })} /></Field>
          <div className="space-y-3 pt-6">
            <label className="flex items-center gap-2 text-sm"><Toggle checked={form.requires_inspection} onChange={(v) => setForm({ ...form, requires_inspection: v })} label="Needs inspection" />Final price after inspection</label>
            <label className="flex items-center gap-2 text-sm"><Toggle checked={form.featured} onChange={(v) => setForm({ ...form, featured: v })} label="Featured" />Feature on the service home page</label>
            <label className="flex items-center gap-2 text-sm"><Toggle checked={form.published} onChange={(v) => setForm({ ...form, published: v })} label="Published" />Show on the website</label>
          </div>
          {catModels.length > 0 && (
            <Field label="Only for these models (optional)" hint="Leave all unticked if it applies to every model in the category" className="sm:col-span-2">
              <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto rounded-xl border border-line p-2">
                {catModels.map((m) => <label key={m.id} className="flex items-center gap-1.5 rounded-lg bg-surface-muted px-2 py-1 text-sm"><input type="checkbox" className="accent-[#C5A052]" checked={form.models.includes(m.id)} onChange={() => setForm({ ...form, models: form.models.includes(m.id) ? form.models.filter((x) => x !== m.id) : [...form.models, m.id] })} />{c.brands.find((b) => b.id === m.brand_id)?.name} {m.name}</label>)}
              </div>
            </Field>
          )}
        </div>}
      </Modal>
    </>
  );
}

// ---------------------------------------------------------------- packages
type PkgForm = { id?: string; name: string; category_id: string; description: string; inclusions: string; price: string; duration_hours: string; offer_text: string; offer_price: string; offer_valid_until: string; sort: string; published: boolean };
function PackagesTab({ c, reload }: { c: Catalog; reload: () => Promise<void> }) {
  const { toast } = useStore();
  const [form, setForm] = useState<PkgForm | null>(null);
  const [busy, setBusy] = useState(false);
  const open = (p?: ServicePackage) => setForm(p ? { id: p.id, name: p.name, category_id: p.category_id ?? '', description: p.description ?? '', inclusions: p.inclusions.join('\n'), price: p.price?.toString() ?? '', duration_hours: p.duration_hours?.toString() ?? '', offer_text: p.offer_text ?? '', offer_price: p.offer_price?.toString() ?? '', offer_valid_until: p.offer_valid_until ?? '', sort: String(p.sort), published: p.published }
    : { name: '', category_id: '', description: '', inclusions: '', price: '', duration_hours: '', offer_text: '', offer_price: '', offer_valid_until: '', sort: String(c.packages.length + 1), published: false });
  const save = async () => {
    if (!form) return;
    if (form.name.trim().length < 2) { toast('Enter the package name', 'error'); return; }
    if ([form.price, form.offer_price].some(bad)) { toast('Prices must be positive numbers', 'error'); return; }
    if (form.offer_price && form.price && Number(form.offer_price) > Number(form.price)) { toast('Offer price cannot be more than the package price', 'error'); return; }
    if (form.offer_price && !form.offer_text.trim()) { toast('Add an offer label, e.g. “Monsoon offer”', 'error'); return; }
    if (yearProblem(form.offer_valid_until)) { toast(yearProblem(form.offer_valid_until)!, 'error'); return; }
    if (form.published && !form.inclusions.trim()) { toast('List what the package includes before publishing it', 'error'); return; }
    setBusy(true);
    try {
      await saveRow('service_packages', { id: form.id, name: form.name.trim(), category_id: form.category_id || null, description: form.description.trim() || null, inclusions: form.inclusions.split('\n').map((x) => x.trim()).filter(Boolean),
        price: numOrNull(form.price), duration_hours: numOrNull(form.duration_hours), offer_text: form.offer_text.trim() || null, offer_price: numOrNull(form.offer_price), offer_valid_until: form.offer_valid_until || null, sort: Number(form.sort) || 0, published: form.published } as never);
      toast('Package saved'); setForm(null); await reload();
    } catch (e) { toast(errMessage(e), 'error'); } finally { setBusy(false); }
  };
  const toggle = async (p: ServicePackage) => {
    if (!p.published && !p.inclusions.length) { toast('Add what the package includes first (Edit)', 'error'); return; }
    try { await saveRow('service_packages', { id: p.id, published: !p.published } as never); toast(p.published ? 'Package deactivated' : 'Package activated'); await reload(); } catch (e) { toast(errMessage(e), 'error'); }
  };
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-ink-soft">Packages stay hidden until you add what they include and activate them. Only add offers and guarantees the business actually provides.</p>
        <Button variant="gold" icon={<Plus size={15} />} onClick={() => open()}>New package</Button>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {c.packages.map((p) => (
          <Card key={p.id} title={p.name} subtitle={c.categories.find((x) => x.id === p.category_id)?.name ?? 'All vehicles'} action={<PublishedBadge on={p.published} />}>
            <p className="text-sm">{p.price !== null ? rupees(p.price) : <span className="text-ink-faint">No price set</span>}{p.offer_price !== null && <span className="ml-2 text-gold-700">Offer {rupees(p.offer_price)}</span>}</p>
            <p className="mt-1 text-xs text-ink-soft">{p.inclusions.length ? `${p.inclusions.length} items included` : 'Inclusions not added yet'}</p>
            <div className="mt-4 flex gap-2">
              <Button size="sm" variant="outline" icon={<Pencil size={13} />} onClick={() => open(p)}>Edit</Button>
              <Button size="sm" variant={p.published ? 'ghost' : 'gold'} icon={p.published ? <EyeOff size={13} /> : <Eye size={13} />} onClick={() => toggle(p)}>{p.published ? 'Deactivate' : 'Activate'}</Button>
              <Button size="sm" variant="ghost" aria-label={`Delete ${p.name}`} onClick={async () => { if (!(await askDelete({ what: 'Delete this package?', name: p.name }))) return; try { await deleteRow('service_packages', p.id); toast('Package deleted'); await reload(); } catch (e) { toast(errMessage(e), 'error'); } }}><Trash2 size={14} /></Button>
            </div>
          </Card>
        ))}
      </div>
      <Modal open={!!form} onClose={() => setForm(null)} size="lg" title={form?.id ? 'Edit package' : 'New package'} footer={<><Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button><Button variant="gold" disabled={busy} onClick={save}>Save</Button></>}>
        {form && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Package name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Vehicle category"><Select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}><option value="">All vehicles</option>{c.categories.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
          <Field label="Description" className="sm:col-span-2"><Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <Field label="What is included (one per line)" className="sm:col-span-2"><Textarea rows={5} value={form.inclusions} onChange={(e) => setForm({ ...form, inclusions: e.target.value })} placeholder={'Engine oil change\nOil filter\nGeneral inspection'} /></Field>
          <Field label="Package price (₹)" hint="Empty = price on request"><Input type="number" min={0} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></Field>
          <Field label="Typical time (hours)"><Input type="number" min={0.5} step={0.5} value={form.duration_hours} onChange={(e) => setForm({ ...form, duration_hours: e.target.value })} /></Field>
          <Field label="Offer label (optional)"><Input value={form.offer_text} onChange={(e) => setForm({ ...form, offer_text: e.target.value })} placeholder="e.g. Kharif season offer" /></Field>
          <Field label="Offer price (₹)"><Input type="number" min={0} value={form.offer_price} onChange={(e) => setForm({ ...form, offer_price: e.target.value })} /></Field>
          <Field label="Offer valid until"><Input type="date" value={form.offer_valid_until} onChange={(e) => setForm({ ...form, offer_valid_until: e.target.value })} /></Field>
          <Field label="Display order"><Input type="number" value={form.sort} onChange={(e) => setForm({ ...form, sort: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><Toggle checked={form.published} onChange={(v) => setForm({ ...form, published: v })} label="Active" />Active — show on the website</label>
        </div>}
      </Modal>
    </>
  );
}

// ---------------------------------------------------------------- parts & stock
type PartForm = { id?: string; sku: string; name: string; category_id: string; brand: string; description: string; images: string[]; mrp: string; selling_price: string; stock_qty: string; low_stock_at: string; warranty: string; classification: '' | 'genuine' | 'aftermarket'; unit: string; featured: boolean; published: boolean; compat: (Partial<PartCompatibility> & { _new?: boolean; _del?: boolean })[] };
function PartsTab({ c }: { c: Catalog }) {
  const { toast } = useStore();
  const data = useAsync(fetchParts, []);
  const [q, setQ] = useState('');
  const [stock, setStock] = useState('');
  const [form, setForm] = useState<PartForm | null>(null);
  const [busy, setBusy] = useState('');
  const list = (data.data?.parts ?? []).filter((p) => (!q || [p.name, p.sku, p.brand].join(' ').toLowerCase().includes(q.toLowerCase())) && (!stock || p.stock_status === stock));
  const open = (p?: SparePart) => setForm(p ? {
    id: p.id, sku: p.sku, name: p.name, category_id: p.category_id, brand: p.brand ?? '', description: p.description ?? '', images: p.images, mrp: p.mrp?.toString() ?? '', selling_price: p.selling_price?.toString() ?? '',
    stock_qty: String(p.stock_qty), low_stock_at: String(p.low_stock_at), warranty: p.warranty ?? '', classification: p.classification ?? '', unit: p.unit, featured: p.featured, published: p.published,
    compat: (data.data?.compat ?? []).filter((r) => r.part_id === p.id),
  } : { sku: '', name: '', category_id: c.partCategories[0]?.id ?? '', brand: '', description: '', images: [], mrp: '', selling_price: '', stock_qty: '0', low_stock_at: '2', warranty: '', classification: '', unit: 'piece', featured: false, published: false, compat: [] });

  const adjust = async (p: SparePart, delta: number) => {
    setBusy(p.id);
    try { await saveRow('spare_parts', { id: p.id, stock_qty: Math.max(0, p.stock_qty + delta) } as never); await data.reload(); } catch (e) { toast(errMessage(e), 'error'); } finally { setBusy(''); }
  };
  const save = async () => {
    if (!form) return;
    if (!form.sku.trim()) { toast('Enter the part number / SKU', 'error'); return; }
    if (form.name.trim().length < 2) { toast('Enter the part name', 'error'); return; }
    if ([form.mrp, form.selling_price].some(bad)) { toast('Prices must be positive numbers', 'error'); return; }
    if (form.mrp && form.selling_price && Number(form.selling_price) > Number(form.mrp)) { toast('Selling price cannot be more than the MRP', 'error'); return; }
    if (!Number.isInteger(Number(form.stock_qty)) || Number(form.stock_qty) < 0) { toast('Stock must be a whole number, 0 or more', 'error'); return; }
    if (form.compat.some((r) => !r._del && !r.category_id)) { toast('Choose a vehicle category on every compatibility row', 'error'); return; }
    setBusy('save');
    try {
      const saved = await saveRow<{ id?: string }>('spare_parts', {
        id: form.id, sku: form.sku.trim().toUpperCase(), name: form.name.trim(), category_id: form.category_id, brand: form.brand.trim() || null, description: form.description.trim() || null, images: form.images,
        mrp: numOrNull(form.mrp), selling_price: numOrNull(form.selling_price), stock_qty: Number(form.stock_qty), low_stock_at: Number(form.low_stock_at) || 0, warranty: form.warranty.trim() || null,
        classification: form.classification || null, unit: form.unit.trim() || 'piece', featured: form.featured, published: form.published,
      } as never);
      const pid = (saved as { id: string }).id;
      for (const r of form.compat) {
        if (r._del && r.id) await deleteRow('spare_part_compatibility', r.id);
        else if (!r._del && r._new) await saveRow('spare_part_compatibility', { part_id: pid, category_id: r.category_id, brand_id: r.brand_id || null, model_id: r.model_id || null, notes: r.notes?.trim() || null } as never);
      }
      toast('Part saved'); setForm(null); await data.reload();
    } catch (e) { toast(errMessage(e), 'error'); } finally { setBusy(''); }
  };
  const upload = async (files: FileList | null) => {
    if (!files || !form) return;
    setBusy('img');
    try { const urls: string[] = []; for (const f of Array.from(files).slice(0, 6 - form.images.length)) urls.push(await uploadCatalogImage(f, 'parts')); setForm({ ...form, images: [...form.images, ...urls] }); }
    catch (e) { toast(errMessage(e), 'error'); } finally { setBusy(''); }
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Search name, part number, brand" className="min-w-[220px] flex-1" />
        <Select aria-label="Stock" value={stock} onChange={(e) => setStock(e.target.value)} className="h-11 w-auto"><option value="">All stock levels</option>{Object.entries(STOCK_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Button variant="gold" icon={<Plus size={15} />} onClick={() => open()}>Add part</Button>
      </div>
      {data.loading ? <LoadingBlock /> : data.error ? <ErrorBlock message={data.error} onRetry={data.reload} /> : list.length === 0 ? (
        <EmptyBlock figure={data.data?.parts.length ? 'loupe' : 'basket'} title={data.data?.parts.length ? 'No parts match' : 'No spare parts yet'} text="Add parts with their real part numbers, prices, stock and compatibility. They appear on the website once published." action={<Button variant="gold" size="sm" onClick={() => open()}>Add your first part</Button>} />
      ) : (
        <TableWrap>
          <table className="table-x min-w-[900px]">
            <thead className="bg-surface-muted text-left text-xs text-ink-faint"><tr><th className="px-4 py-3 font-normal">Part</th><th className="px-3 py-3 font-normal">Category</th><th className="px-3 py-3 text-right font-normal">MRP</th><th className="px-3 py-3 text-right font-normal">Selling</th><th className="px-3 py-3 text-center font-normal">Stock</th><th className="px-3 py-3 font-normal">Website</th><th className="px-4 py-3" /></tr></thead>
            <tbody>{list.map((p) => (
              <tr key={p.id} className="border-t border-line/60">
                <td className="px-4 py-2.5"><div className="flex items-center gap-3"><span className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-surface-muted">{p.images[0] && <img src={p.images[0]} alt="" className="h-full w-full object-cover" />}</span><span>{p.name}<span className="block text-xs text-ink-faint" data-no-translate>{p.sku}{p.brand ? ` · ${p.brand}` : ''}</span></span></div></td>
                <td className="px-3 py-2.5">{c.partCategories.find((x) => x.id === p.category_id)?.name}</td>
                <td className="px-3 py-2.5 text-right">{rupees(p.mrp, '—')}</td><td className="px-3 py-2.5 text-right">{rupees(p.selling_price, '—')}{p.discount_pct > 0 && <span className="block text-xs text-gold-700">{p.discount_pct}% off</span>}</td>
                <td className="px-3 py-2.5"><div className="flex items-center justify-center gap-1.5">
                  <button type="button" aria-label={`Reduce stock of ${p.name}`} disabled={busy === p.id || p.stock_qty === 0} className="rounded-md border border-line p-1 disabled:opacity-40" onClick={() => adjust(p, -1)}><Minus size={12} /></button>
                  <span className={cn('min-w-[2.5rem] text-center font-medium', p.stock_status === 'out-of-stock' ? 'text-red-600' : p.stock_status === 'low-stock' ? 'text-gold-700' : '')}>{p.stock_qty}</span>
                  <button type="button" aria-label={`Add stock of ${p.name}`} disabled={busy === p.id} className="rounded-md border border-line p-1" onClick={() => adjust(p, 1)}><Plus size={12} /></button>
                </div></td>
                <td className="px-3 py-2.5"><PublishedBadge on={p.published} /></td>
                <td className="whitespace-nowrap px-4 py-2.5 text-right"><button type="button" aria-label={`Edit ${p.name}`} className="p-1 text-ink-soft hover:text-navy-700" onClick={() => open(p)}><Pencil size={15} /></button><button type="button" aria-label={`Delete ${p.name}`} className="p-1 text-ink-soft hover:text-red-600" onClick={async () => { if (!(await askDelete({ what: 'Delete this spare part?', name: p.name }))) return; try { await deleteRow('spare_parts', p.id); toast('Part deleted'); await data.reload(); } catch (e) { toast(errMessage(e), 'error'); } }}><Trash2 size={15} /></button></td>
              </tr>
            ))}</tbody>
          </table>
        </TableWrap>
      )}
      <Modal open={!!form} onClose={() => setForm(null)} size="lg" title={form?.id ? 'Edit spare part' : 'Add spare part'} footer={<><Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button><Button variant="gold" disabled={!!busy} onClick={save}>{busy === 'save' && <Loader2 size={14} className="animate-spin" />}Save part</Button></>}>
        {form && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Part name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Part number / SKU" required><Input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} /></Field>
          <Field label="Part category" required><Select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>{c.partCategories.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
          <Field label="Part brand / manufacturer"><Input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} /></Field>
          <Field label="Description" className="sm:col-span-2"><Textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-sm font-medium">Photos</p>
            <div className="flex flex-wrap gap-2">
              {form.images.map((src, i) => <div key={src} className="relative h-20 w-20 overflow-hidden rounded-xl border border-line"><img src={src} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" /><button type="button" aria-label="Remove photo" onClick={() => setForm({ ...form, images: form.images.filter((x) => x !== src) })} className="absolute right-1 top-1 rounded-full bg-black/60 p-0.5 text-white"><X size={12} /></button></div>)}
              {form.images.length < 6 && <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line text-xs text-ink-soft hover:border-gold-500">{busy === 'img' ? <Loader2 size={16} className="animate-spin" /> : <ImagePlus size={18} />}Upload<input type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => { void upload(e.target.files); e.target.value = ''; }} /></label>}
            </div>
          </div>
          <Field label="MRP (₹)" hint="Inclusive of taxes"><Input type="number" min={0} value={form.mrp} onChange={(e) => setForm({ ...form, mrp: e.target.value })} /></Field>
          <Field label="Selling price (₹)" hint={form.mrp && form.selling_price && Number(form.selling_price) < Number(form.mrp) ? `Discount ${Math.round((1 - Number(form.selling_price) / Number(form.mrp)) * 1000) / 10}%` : 'Empty = MRP'}><Input type="number" min={0} value={form.selling_price} onChange={(e) => setForm({ ...form, selling_price: e.target.value })} /></Field>
          <Field label="Stock quantity"><Input type="number" min={0} step={1} value={form.stock_qty} onChange={(e) => setForm({ ...form, stock_qty: e.target.value })} /></Field>
          <Field label="Low-stock alert at"><Input type="number" min={0} step={1} value={form.low_stock_at} onChange={(e) => setForm({ ...form, low_stock_at: e.target.value })} /></Field>
          <Field label="Warranty" hint="Only what the manufacturer or shop actually offers"><Input value={form.warranty} onChange={(e) => setForm({ ...form, warranty: e.target.value })} placeholder="e.g. 6 months manufacturer warranty" /></Field>
          <Field label="Genuine / aftermarket"><Select value={form.classification} onChange={(e) => setForm({ ...form, classification: e.target.value as PartForm['classification'] })}><option value="">Not specified</option><option value="genuine">Genuine</option><option value="aftermarket">Aftermarket</option></Select></Field>
          <Field label="Unit"><Input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="piece, litre, set…" /></Field>
          <div className="space-y-3 pt-6">
            <label className="flex items-center gap-2 text-sm"><Toggle checked={form.featured} onChange={(v) => setForm({ ...form, featured: v })} label="Featured" />Featured part</label>
            <label className="flex items-center gap-2 text-sm"><Toggle checked={form.published} onChange={(v) => setForm({ ...form, published: v })} label="Published" />Show on the website</label>
          </div>
          <div className="sm:col-span-2">
            <div className="mb-1.5 flex items-center justify-between"><p className="text-sm font-medium">Compatible vehicles</p><Button size="sm" variant="outline" icon={<Plus size={13} />} onClick={() => setForm({ ...form, compat: [...form.compat, { _new: true, category_id: '', brand_id: null, model_id: null, notes: '' }] })}>Add vehicle</Button></div>
            <p className="mb-2 text-xs text-ink-faint">Add only vehicles you have confirmed this part fits. Leave brand/model empty to mean every brand/model in the category.</p>
            <div className="space-y-2">{form.compat.map((r, i) => r._del ? null : (
              <div key={r.id ?? `n${i}`} className="grid gap-2 rounded-xl bg-surface-muted p-2 sm:grid-cols-[1fr_1fr_1fr_1fr_auto]">
                <Select aria-label="Category" value={r.category_id ?? ''} disabled={!r._new} onChange={(e) => { const n = [...form.compat]; n[i] = { ...r, category_id: e.target.value, brand_id: null, model_id: null }; setForm({ ...form, compat: n }); }}><option value="">Category…</option>{c.categories.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
                <Select aria-label="Brand" value={r.brand_id ?? ''} disabled={!r._new} onChange={(e) => { const n = [...form.compat]; n[i] = { ...r, brand_id: e.target.value || null, model_id: null }; setForm({ ...form, compat: n }); }}><option value="">Any brand</option>{c.brands.filter((b) => !r.category_id || c.models.some((m) => m.brand_id === b.id && m.category_id === r.category_id)).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>
                <Select aria-label="Model" value={r.model_id ?? ''} disabled={!r._new} onChange={(e) => { const n = [...form.compat]; n[i] = { ...r, model_id: e.target.value || null }; setForm({ ...form, compat: n }); }}><option value="">Any model</option>{c.models.filter((m) => (!r.category_id || m.category_id === r.category_id) && (!r.brand_id || m.brand_id === r.brand_id)).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select>
                <Input aria-label="Notes" placeholder="Notes" value={r.notes ?? ''} disabled={!r._new} onChange={(e) => { const n = [...form.compat]; n[i] = { ...r, notes: e.target.value }; setForm({ ...form, compat: n }); }} />
                <button type="button" aria-label="Remove vehicle" className="px-2 text-ink-faint hover:text-red-600" onClick={() => { const n = [...form.compat]; if (r._new) n.splice(i, 1); else n[i] = { ...r, _del: true }; setForm({ ...form, compat: n }); }}><Trash2 size={15} /></button>
              </div>
            ))}</div>
          </div>
        </div>}
      </Modal>
    </>
  );
}

// ---------------------------------------------------------------- vehicles
function VehiclesTab({ c, reload }: { c: Catalog; reload: () => Promise<void> }) {
  const { toast } = useStore();
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState({ brand_id: '', category_id: c.categories[0]?.id ?? '', name: '', year_from: '', year_to: '' });
  const [editCat, setEditCat] = useState<null | { id: string; name: string; tagline: string; description: string; image_url: string; published: boolean; sort: string }>(null);
  const [busy, setBusy] = useState('');
  const act = async (key: string, fn: () => Promise<unknown>, msg: string) => { setBusy(key); try { await fn(); toast(msg); await reload(); return true; } catch (e) { toast(errMessage(e), 'error'); return false; } finally { setBusy(''); } };
  return (
    <div className="space-y-5">
      <Card title="Vehicle categories" subtitle="Shown on the service centre pages">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {c.categories.map((x) => (
            <div key={x.id} className="flex items-center gap-3 rounded-xl border border-line p-3">
              <span className="h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-surface-muted">{x.image_url && <img src={x.image_url} alt="" className="h-full w-full object-cover" />}</span>
              <div className="min-w-0 flex-1"><p className="truncate font-medium">{x.name}</p><PublishedBadge on={x.published} /></div>
              <button type="button" aria-label={`Edit ${x.name}`} className="p-1 text-ink-soft hover:text-navy-700" onClick={() => setEditCat({ id: x.id, name: x.name, tagline: x.tagline ?? '', description: x.description ?? '', image_url: x.image_url ?? '', published: x.published, sort: String(x.sort) })}><Pencil size={15} /></button>
            </div>
          ))}
        </div>
      </Card>
      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <Card title="Brands">
          <div className="mb-3 flex gap-2"><Input placeholder="New brand name" value={brand} onChange={(e) => setBrand(e.target.value)} /><Button variant="gold" disabled={!brand.trim() || busy === 'brand'} onClick={() => void act('brand', () => saveRow('vehicle_brands', { name: brand.trim() } as never), 'Brand added').then((ok) => ok && setBrand(''))}>Add</Button></div>
          {c.brands.length ? <ul className="divide-y divide-line/60 text-sm">{c.brands.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-2 py-2"><span>{b.name} <span className="text-xs text-ink-faint">· {c.models.filter((m) => m.brand_id === b.id).length} models</span></span>
              <button type="button" aria-label={`Delete ${b.name}`} className="text-ink-faint hover:text-red-600" onClick={() => void askDelete({ what: 'Delete this brand?', name: b.name, text: 'All its models are deleted too.' }).then((y) => y && act('db', () => deleteRow('vehicle_brands', b.id), 'Brand deleted'))}><Trash2 size={14} /></button></li>
          ))}</ul> : <p className="text-sm text-ink-faint">Add the brands you service, e.g. the tractor and vehicle makes you work on.</p>}
        </Card>
        <Card title="Models" subtitle="Customers pick these when booking and filtering parts">
          <div className="mb-3 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_90px_90px_auto]">
            <Select aria-label="Brand" value={model.brand_id} onChange={(e) => setModel({ ...model, brand_id: e.target.value })}><option value="">Brand…</option>{c.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>
            <Select aria-label="Category" value={model.category_id} onChange={(e) => setModel({ ...model, category_id: e.target.value })}>{c.categories.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
            <Input aria-label="Model name" placeholder="Model name" value={model.name} onChange={(e) => setModel({ ...model, name: e.target.value })} />
            <Input aria-label="From year" placeholder="From" inputMode="numeric" value={model.year_from} onChange={(e) => setModel({ ...model, year_from: e.target.value.replace(/\D/g, '').slice(0, 4) })} />
            <Input aria-label="To year" placeholder="To" inputMode="numeric" value={model.year_to} onChange={(e) => setModel({ ...model, year_to: e.target.value.replace(/\D/g, '').slice(0, 4) })} />
            <Button variant="gold" disabled={busy === 'model'} onClick={() => {
              if (!model.brand_id || !model.name.trim()) { toast('Choose a brand and type the model name', 'error'); return; }
              const yf = model.year_from ? Number(model.year_from) : null; const yt = model.year_to ? Number(model.year_to) : null;
              if ((yf && (yf < 1950 || yf > 2100)) || (yt && (yt < 1950 || yt > 2100)) || (yf && yt && yt < yf)) { toast('Check the years', 'error'); return; }
              void act('model', () => saveRow('vehicle_models', { brand_id: model.brand_id, category_id: model.category_id, name: model.name.trim(), year_from: yf, year_to: yt } as never), 'Model added').then((ok) => ok && setModel({ ...model, name: '', year_from: '', year_to: '' }));
            }}>Add</Button>
          </div>
          {c.models.length ? (
            <div className="max-h-[420px] overflow-y-auto"><table className="w-full text-sm"><tbody>{c.models.map((m) => (
              <tr key={m.id} className="border-t border-line/60"><td className="py-2">{c.brands.find((b) => b.id === m.brand_id)?.name} {m.name}</td><td className="py-2 text-ink-soft">{c.categories.find((x) => x.id === m.category_id)?.name}</td><td className="py-2 text-ink-faint">{m.year_from ? `${m.year_from}–${m.year_to ?? ''}` : ''}</td>
                <td className="py-2 text-right"><button type="button" aria-label={`Delete ${m.name}`} className="text-ink-faint hover:text-red-600" onClick={() => void askDelete({ what: 'Delete this model?', name: m.name }).then((y) => y && act('dm', () => deleteRow('vehicle_models', m.id), 'Model deleted'))}><Trash2 size={14} /></button></td></tr>
            ))}</tbody></table></div>
          ) : <p className="text-sm text-ink-faint">No models yet. Customers can still type their model when booking.</p>}
        </Card>
      </div>
      <Modal open={!!editCat} onClose={() => setEditCat(null)} title="Edit category" footer={<><Button variant="ghost" onClick={() => setEditCat(null)}>Cancel</Button><Button variant="gold" disabled={busy === 'cat'} onClick={() => { if (!editCat) return; if (editCat.name.trim().length < 2) { toast('Enter a name', 'error'); return; } void act('cat', () => saveRow('service_categories', { id: editCat.id, name: editCat.name.trim(), tagline: editCat.tagline.trim() || null, description: editCat.description.trim() || null, image_url: editCat.image_url || null, published: editCat.published, sort: Number(editCat.sort) || 0 } as never), 'Category saved').then((ok) => ok && setEditCat(null)); }}>Save</Button></>}>
        {editCat && <div className="grid gap-4">
          <Field label="Name" required><Input value={editCat.name} onChange={(e) => setEditCat({ ...editCat, name: e.target.value })} /></Field>
          <Field label="Short line"><Input value={editCat.tagline} onChange={(e) => setEditCat({ ...editCat, tagline: e.target.value })} /></Field>
          <Field label="Description"><Textarea rows={3} value={editCat.description} onChange={(e) => setEditCat({ ...editCat, description: e.target.value })} /></Field>
          <div className="flex items-center gap-3">
            <span className="h-16 w-24 overflow-hidden rounded-lg bg-surface-muted">{editCat.image_url && <img src={editCat.image_url} alt="" className="h-full w-full object-cover" />}</span>
            <label className="btn btn-sm btn-outline cursor-pointer">{busy === 'catimg' ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}Upload photo<input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setBusy('catimg'); try { const url = await uploadCatalogImage(f, 'categories'); setEditCat((x) => x && { ...x, image_url: url }); } catch (er) { toast(errMessage(er), 'error'); } finally { setBusy(''); } }} /></label>
          </div>
          <Field label="Display order"><Input type="number" value={editCat.sort} onChange={(e) => setEditCat({ ...editCat, sort: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-sm"><Toggle checked={editCat.published} onChange={(v) => setEditCat({ ...editCat, published: v })} label="Published" />Show on the website</label>
        </div>}
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------- part requests
function EnquiriesTab({ c }: { c: Catalog }) {
  const { toast, state } = useStore();
  const data = useAsync(fetchEnquiries, []);
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const [edit, setEdit] = useState<(PartEnquiry & { qp: string }) | null>(null);
  const list = (data.data ?? []).filter((e) => filter === 'all' || ['new', 'available', 'quoted'].includes(e.status));
  const toneOf = (s: PartEnquiry['status']) => (s === 'new' ? 'blue' : s === 'quoted' ? 'gold' : s === 'available' ? 'green' : s === 'unavailable' ? 'red' : 'gray');
  const save = async () => {
    if (!edit) return;
    if (edit.qp && !(Number(edit.qp) >= 0)) { toast('Quoted price must be a positive number', 'error'); return; }
    try {
      await answerEnquiry(edit.id, { status: edit.status, availability: edit.availability?.trim() || null, quoted_price: edit.qp ? Number(edit.qp) : null, response: edit.response?.trim() || null, responded_by: state.session?.name ?? 'Owner', responded_at: new Date().toISOString() });
      toast('Response saved'); setEdit(null); await data.reload();
    } catch (e) { toast(errMessage(e), 'error'); }
  };
  return (
    <>
      <div className="mb-4 flex gap-1.5">{(['open', 'all'] as const).map((f) => <button key={f} type="button" onClick={() => setFilter(f)} className={cn('rounded-md px-3 py-1.5 text-sm', filter === f ? 'bg-navy-900 text-white' : 'bg-white shadow-card')}>{f === 'open' ? 'Needs reply' : 'All'}</button>)}</div>
      {data.loading ? <LoadingBlock /> : data.error ? <ErrorBlock message={data.error} onRetry={data.reload} /> : list.length === 0 ? <EmptyBlock title="No part requests" text="Requests from “Request this part” appear here." /> : (
        <TableWrap>
          <table className="table-x min-w-[860px]">
            <thead className="bg-surface-muted text-left text-xs text-ink-faint"><tr><th className="px-4 py-3 font-normal">Request</th><th className="px-3 py-3 font-normal">Part</th><th className="px-3 py-3 font-normal">Vehicle</th><th className="px-3 py-3 text-right font-normal">Qty</th><th className="px-3 py-3 font-normal">Customer</th><th className="px-3 py-3 font-normal">Status</th><th className="px-4 py-3" /></tr></thead>
            <tbody>{list.map((e) => (
              <tr key={e.id} className="border-t border-line/60">
                <td className="px-4 py-2.5" data-no-translate>{e.ref}<p className="text-xs text-ink-faint">{relTime(e.created_at)}</p></td>
                <td className="px-3 py-2.5">{e.part_name}{e.part_number && <p className="text-xs text-ink-faint" data-no-translate>{e.part_number}</p>}</td>
                <td className="px-3 py-2.5">{[c.categories.find((x) => x.id === e.category_id)?.name, e.brand_name, e.model_name].filter(Boolean).join(' · ') || '—'}</td>
                <td className="px-3 py-2.5 text-right">{e.quantity}</td>
                <td className="px-3 py-2.5">{e.name}<p className="text-xs text-ink-faint" data-no-translate>{fmtPhone(e.phone)}</p></td>
                <td className="px-3 py-2.5"><Badge tone={toneOf(e.status)}>{e.status}</Badge>{e.quoted_price !== null && <p className="text-xs text-ink-faint">{rupees(e.quoted_price)}</p>}</td>
                <td className="whitespace-nowrap px-4 py-2.5 text-right">
                  <a className="mr-1 inline-flex p-1 text-[#1da851]" aria-label="WhatsApp" target="_blank" rel="noreferrer" href={waText(`91${e.phone}`, `Namaste ${e.name.split(' ')[0]}, about your spare part request ${e.ref} (${e.part_name})${e.quoted_price !== null ? `: available at ${rupees(e.quoted_price)}` : ''}.`)}><MessageCircle size={16} /></a>
                  <Button size="sm" variant="outline" onClick={() => setEdit({ ...e, qp: e.quoted_price?.toString() ?? '' })}>Respond</Button>
                </td>
              </tr>
            ))}</tbody>
          </table>
        </TableWrap>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={`Respond to ${edit?.ref ?? ''}`} subtitle={edit ? `${edit.part_name} × ${edit.quantity} · ${edit.name}` : ''} footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button variant="gold" onClick={save}>Save response</Button></>}>
        {edit && <div className="grid gap-4 sm:grid-cols-2">
          {edit.message && <p className="rounded-xl bg-surface-muted p-3 text-sm sm:col-span-2">“{edit.message}”</p>}
          <Field label="Status"><Select value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value as PartEnquiry['status'] })}>{['new', 'available', 'quoted', 'unavailable', 'closed'].map((s) => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}</Select></Field>
          <Field label="Quoted price (₹, total)"><Input type="number" min={0} value={edit.qp} onChange={(e) => setEdit({ ...edit, qp: e.target.value })} /></Field>
          <Field label="Availability" className="sm:col-span-2"><Input value={edit.availability ?? ''} onChange={(e) => setEdit({ ...edit, availability: e.target.value })} placeholder="e.g. In stock / arrives in 3 days" /></Field>
          <Field label="Reply / notes" className="sm:col-span-2"><Textarea rows={3} value={edit.response ?? ''} onChange={(e) => setEdit({ ...edit, response: e.target.value })} /></Field>
          <p className="text-xs text-ink-faint sm:col-span-2">Signed-in customers see this reply in their account. Use the WhatsApp button to send it to them directly.</p>
        </div>}
      </Modal>
    </>
  );
}

// ---------------------------------------------------------------- feedback
function FeedbackTab() {
  const { toast } = useStore();
  const data = useAsync(async () => { const [f, b] = await Promise.all([fetchFeedback(), fetchBookings()]); return { f, b: b.bookings }; }, []);
  const [reply, setReply] = useState<{ id: string; text: string } | null>(null);
  if (data.loading) return <LoadingBlock />;
  if (data.error || !data.data) return <ErrorBlock message={data.error} onRetry={data.reload} />;
  const { f, b } = data.data;
  const act = async (id: string, patch: Parameters<typeof moderateFeedback>[1], msg: string) => { try { await moderateFeedback(id, patch); toast(msg); await data.reload(); } catch (e) { toast(errMessage(e), 'error'); } };
  if (!f.length) return <EmptyBlock icon={<Star />} title="No service feedback yet" text="Customers can rate a service once it is completed." />;
  const avg = f.reduce((a, x) => a + x.rating, 0) / f.length;
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-soft">Average rating <b>{avg.toFixed(1)} ★</b> from {f.length} reviews. Published feedback appears as testimonials on the service centre page (first name and initial only).</p>
      {f.map((x) => {
        const bk = b.find((y) => y.id === x.booking_id);
        return (
          <Card key={x.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><Stars value={x.rating} /><p className="mt-1 text-sm">{x.comment ?? <span className="text-ink-faint">No comment</span>}</p>
                <p className="mt-1 text-xs text-ink-faint">{bk ? <Link to={`/app/owner/service/bookings/${bk.id}`} className="hover:underline">{bk.ref} · {bk.name} · {bk.brand_name} {bk.model_name}</Link> : ''} · {fmtDate(x.created_at)}</p>
                {x.reply && <p className="mt-2 rounded-xl bg-surface-muted p-2.5 text-sm"><b className="font-medium">Reply: </b>{x.reply}</p>}
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant={x.published ? 'ghost' : 'gold'} disabled={!x.comment} onClick={() => act(x.id, { published: !x.published }, x.published ? 'Hidden from the website' : 'Published as a testimonial')}>{x.published ? 'Unpublish' : 'Publish'}</Button>
                <Button size="sm" variant="outline" onClick={() => setReply({ id: x.id, text: x.reply ?? '' })}>Reply</Button>
              </div>
            </div>
          </Card>
        );
      })}
      <Modal open={!!reply} onClose={() => setReply(null)} title="Reply to feedback" footer={<><Button variant="ghost" onClick={() => setReply(null)}>Cancel</Button><Button variant="gold" onClick={() => reply && void act(reply.id, { reply: reply.text.trim() || null }, 'Reply saved').then(() => setReply(null))}>Save</Button></>}>
        {reply && <Textarea rows={4} value={reply.text} onChange={(e) => setReply({ ...reply, text: e.target.value })} />}
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------- GST & settings
function PricingTab({ c, reload }: { c: Catalog; reload: () => Promise<void> }) {
  const { toast } = useStore();
  const [f, setF] = useState({ gst_registered: c.settings.gst_registered, gstin: c.settings.gstin ?? '', rate: String(c.settings.service_gst_rate), hours: c.settings.service_hours ?? '' });
  const [busy, setBusy] = useState(false);
  const unpublished = useMemo(() => ({
    noPrice: c.services.filter((s) => s.published && s.labour_charge === null).length,
    hiddenPackages: c.packages.filter((p) => !p.published).length,
  }), [c]);
  const save = async () => {
    const rate = Number(f.rate);
    if (!(rate >= 0 && rate <= 28)) { toast('GST rate must be between 0 and 28%', 'error'); return; }
    if (f.gst_registered && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(f.gstin.trim().toUpperCase())) { toast('Enter a valid 15-character GSTIN', 'error'); return; }
    setBusy(true);
    try { await savePricingSettings({ gst_registered: f.gst_registered, gstin: f.gstin.trim().toUpperCase() || null, service_gst_rate: rate, service_hours: f.hours.trim() || null }); toast('Pricing settings saved'); await reload(); }
    catch (e) { toast(errMessage(e), 'error'); } finally { setBusy(false); }
  };
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="GST on service charges">
        <div className="space-y-4">
          <label className="flex items-center gap-2 text-sm"><Toggle checked={f.gst_registered} onChange={(v) => setF({ ...f, gst_registered: v })} label="GST registered" />The business is GST-registered — add GST to labour, inspection, package and additional charges</label>
          <Field label="GSTIN"><Input value={f.gstin} onChange={(e) => setF({ ...f, gstin: e.target.value.toUpperCase() })} placeholder="23ABCDE1234F1Z5" disabled={!f.gst_registered} /></Field>
          <Field label="GST rate on service charges (%)" hint="Confirm the correct rate with your accountant"><Input type="number" min={0} max={28} value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} disabled={!f.gst_registered} /></Field>
          <p className="text-xs text-ink-soft">Spare-part prices are entered as MRP, which already includes taxes, so no GST is added to parts. Each job-card line can still use its own GST rate.</p>
        </div>
      </Card>
      <Card title="Service centre details">
        <div className="space-y-4">
          <Field label="Workshop hours" hint="Shown on the service centre page"><Input value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })} placeholder="e.g. Mon–Sat, 9 am – 7 pm" /></Field>
          <p className="text-xs text-ink-soft">Phone and WhatsApp numbers come from Settings → Business profile.</p>
        </div>
      </Card>
      <Card title="Information still to publish" className="lg:col-span-2">
        <ul className="space-y-1.5 text-sm">
          <li>• {unpublished.noPrice} published services show “Final price after inspection” because no labour charge is set. <Link to="?tab=services" className="text-navy-700 underline">Set prices</Link></li>
          <li>• {unpublished.hiddenPackages} service packages are not active yet. <Link to="?tab=packages" className="text-navy-700 underline">Review packages</Link></li>
          <li>• Brands, models and spare parts appear on the website only after you add them.</li>
        </ul>
      </Card>
      <div className="lg:col-span-2"><Button variant="gold" disabled={busy} onClick={save}>{busy && <Loader2 size={14} className="animate-spin" />}Save settings</Button></div>
    </div>
  );
}
