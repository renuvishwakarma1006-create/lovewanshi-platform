import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Camera, ClipboardList, ExternalLink, FileText, Loader2, Phone, Plus, Receipt, Send, ShieldCheck, Star, Trash2, UserCheck } from 'lucide-react';
import { Badge, Button, Card, DateBox, Field, Input, Modal, SearchBox, Select, Stars, Textarea, Toggle } from '@/components/ui';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { TableWrap } from '@/components/dashboard/modules/common';
import { CustomerDetails } from '@/components/dashboard/modules/CustomerDetails';
import { DeletedButton } from '@/components/dashboard/modules/Deleted';
import { askDelete } from '@/components/ui/AskDelete';
import { useStore } from '@/store/AppStore';
import { fmtDate, fmtDateTime, relTime, yearProblem } from '@/lib/date';
import { cn, fmtPhone } from '@/lib/format';
import { EmptyBlock, ErrorBlock, LoadingBlock, QuotationView, StatusPill } from './ServiceUi';
import {
  BOOKING_STATUSES, ITEM_KINDS, OPEN_STATUSES, TIME_SLOTS, addItem, addNote, addReport, bookingPhotoUrls, createQuotation, errMessage, fetchBookingBundle, fetchBookings,
  fetchParts, lineTotals, loadCatalog, partPrice, quotationAction, removeItem, removeReport, rupees, statusLabel, updateBooking, useAsync,
  type BookingStatus, type ItemKind,
} from '@/services/serviceCentre';

type StaffRole = 'owner' | 'manager' | 'employee';

/** Asks twice, then takes the booking out of the list. True when it is gone. */
async function deleteBooking(actions: ReturnType<typeof useStore>['actions'], toast: ReturnType<typeof useStore>['toast'], id: string, name: string) {
  if (!(await askDelete({ what: 'Delete this service booking?', name, text: 'Its work list, quotations, bills and reports go with it. The customer stays.', kept: true }))) return false;
  try { await actions.deleteItem('service_booking', id); return true; } catch (e) { toast((e as Error).message, 'error'); return false; }
}

// ---------------------------------------------------------------- list
export function BookingsBoard({ role, detailBase, title = 'Service bookings', sub, bare }: { role: StaffRole; detailBase: string; title?: string; sub?: string; bare?: boolean }) {
  const { data, error, loading, reload } = useAsync(fetchBookings, [], 'bookings');
  const { actions, toast } = useStore();
  const remove = async (id: string, name: string) => { if (await deleteBooking(actions, toast, id, name)) void reload(); };
  const cat = useAsync(() => loadCatalog(), []);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'open' | 'all' | BookingStatus>('open');
  const [category, setCategory] = useState('');
  const [emp, setEmp] = useState('');
  const list = useMemo(() => {
    if (!data) return [];
    const term = q.trim().toLowerCase();
    return data.bookings.filter((b) => (status === 'all' || (status === 'open' ? OPEN_STATUSES.includes(b.status) : b.status === status))
      && (!category || b.category_id === category) && (!emp || (emp === 'none' ? !b.employee_id : b.employee_id === emp))
      && (!term || [b.ref, b.name, b.phone, b.brand_name, b.model_name, b.registration_no, b.service_summary].filter(Boolean).join(' ').toLowerCase().includes(term)));
  }, [data, q, status, category, emp]);
  const empName = (id: string | null) => data?.employees.find((e) => e.id === id)?.name ?? '—';
  const catName = (id: string) => cat.data?.categories.find((c) => c.id === id)?.name ?? '';
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    data?.bookings.forEach((b) => { m[b.status] = (m[b.status] ?? 0) + 1; });
    return m;
  }, [data]);

  return (
    <>
      {!bare && <PageHeader title={title} sub={sub ?? (role === 'employee' ? 'Bookings assigned to you' : role === 'manager' ? 'Your team’s bookings and unassigned requests' : 'Every service booking')}
        actions={<div className="flex flex-wrap gap-2">{role !== 'employee' && <DeletedButton kind="service_booking" onChanged={() => void reload()} />}<Link to="/service/book" target="_blank" className="btn btn-md btn-outline"><Plus size={15} />New booking</Link></div>} />}
      {bare && role !== 'employee' && <div className="mb-3 flex justify-end"><DeletedButton kind="service_booking" onChanged={() => void reload()} /></div>}
      <div className="mb-4 flex flex-wrap gap-1.5">
        {(['open', 'all'] as const).map((s) => <button key={s} type="button" onClick={() => setStatus(s)} className={cn('rounded-md px-3 py-1.5 text-sm', status === s ? 'bg-navy-900 text-white' : 'bg-white shadow-card')}>{s === 'open' ? 'Open' : 'All'}</button>)}
        {BOOKING_STATUSES.map((s) => <button key={s.id} type="button" onClick={() => setStatus(s.id)} className={cn('rounded-md px-3 py-1.5 text-sm', status === s.id ? 'bg-navy-900 text-white' : 'bg-white shadow-card')}>{s.label}{counts[s.id] ? ` · ${counts[s.id]}` : ''}</button>)}
      </div>
      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_200px_200px]">
        <SearchBox value={q} onChange={setQ} placeholder="Search booking ID, name, phone, vehicle…" />
        <Select aria-label="Vehicle category" className="h-11" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All categories</option>{cat.data?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
        {role !== 'employee' ? <Select aria-label="Employee" className="h-11" value={emp} onChange={(e) => setEmp(e.target.value)}><option value="">All employees</option><option value="none">Unassigned</option>{data?.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</Select> : <span />}
      </div>
      {loading && <LoadingBlock />}
      {error && <ErrorBlock message={error} onRetry={reload} />}
      {data && (list.length === 0 ? <EmptyBlock figure={data.bookings.length ? 'loupe' : 'drawer'} icon={<ClipboardList />} title="No bookings here" text={data.bookings.length ? 'Try another filter.' : 'New website bookings will appear here.'} /> : (
        <TableWrap>
          <table className="table-x min-w-[860px]">
            <thead className="bg-surface-muted text-left text-xs text-ink-faint">
              <tr><th className="px-4 py-3 font-normal">Booking</th><th className="px-3 py-3 font-normal">Customer</th><th className="px-3 py-3 font-normal">Vehicle</th><th className="px-3 py-3 font-normal">Service</th><th className="px-3 py-3 font-normal">Preferred</th>{role !== 'employee' && <th className="px-3 py-3 font-normal">Employee</th>}<th className="px-4 py-3 font-normal">Status</th>{role !== 'employee' && <th />}</tr>
            </thead>
            <tbody>
              {list.map((b) => (
                <tr key={b.id} className="border-t border-line/60 hover:bg-gold-50/40">
                  <td className="px-4 py-3"><Link to={`${detailBase}/${b.id}`} className="font-medium text-navy-700 hover:underline" data-no-translate>{b.ref}</Link><p className="text-xs text-ink-faint">{relTime(b.created_at)}</p></td>
                  <td className="px-3 py-3">{b.name}<p className="text-xs text-ink-faint" data-no-translate>{fmtPhone(b.phone)}</p></td>
                  <td className="px-3 py-3">{b.brand_name} {b.model_name}<p className="text-xs text-ink-faint">{catName(b.category_id)}{b.registration_no ? ` · ${b.registration_no}` : ''}</p></td>
                  <td className="max-w-[220px] truncate px-3 py-3" title={b.service_summary}>{b.service_summary}</td>
                  <td className="px-3 py-3">{fmtDate(b.preferred_date)}<p className="text-xs text-ink-faint">{TIME_SLOTS.find((t) => t.id === b.preferred_time)?.label.split(' (')[0] ?? 'Any time'}</p></td>
                  {role !== 'employee' && <td className="px-3 py-3">{b.employee_id ? empName(b.employee_id) : <Badge tone="amber">Unassigned</Badge>}</td>}
                  <td className="px-4 py-3"><StatusPill status={b.status} /></td>
                  {role !== 'employee' && <td className="px-3 py-3 text-right"><Button size="sm" variant="outline" className="text-red-600" icon={<Trash2 size={13} />} onClick={() => void remove(b.id, `${b.ref} · ${b.name}`)}>Delete</Button></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      ))}
    </>
  );
}

// ---------------------------------------------------------------- detail
export function BookingDetail({ role, backTo }: { role: StaffRole; backTo: string }) {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const { toast, state } = useStore();
  const bundle = useAsync(() => fetchBookingBundle(id), [id]);
  const cat = useAsync(() => loadCatalog(), []);
  const parts = useAsync(fetchParts, [], 'parts');
  const staff = useAsync(fetchBookings, [], 'bookings');
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [busy, setBusy] = useState('');
  const [cancel, setCancel] = useState<{ open: boolean; reason: string }>({ open: false, reason: '' });
  const [item, setItem] = useState({ kind: 'labour' as ItemKind, ref: '', description: '', quantity: '1', unit_price: '', gst_rate: '' });
  const [report, setReport] = useState({ findings: '', recommendations: '', odometer: '', visible: true });
  const [quote, setQuote] = useState({ open: false, kind: 'quotation' as 'quotation' | 'invoice', notes: '', valid_until: '', send: true });
  const [pay, setPay] = useState<{ id: string; amount: string; method: string } | null>(null);
  const [note, setNote] = useState({ text: '', visible: false });

  const b = bundle.data?.booking;
  useEffect(() => { if (b?.photos.length) void bookingPhotoUrls(b.photos).then(setPhotoUrls); }, [b?.photos]);

  if (bundle.loading && !bundle.data) return <LoadingBlock />;
  if (bundle.error) return <ErrorBlock message={bundle.error} onRetry={bundle.reload} />;
  if (!b || !bundle.data) return null;
  const { items, events, reports, quotations, feedback } = bundle.data;
  const settings = cat.data?.settings;
  const totals = lineTotals(items);
  const employees = (staff.data?.employees ?? []).filter((e) => e.status === 'active');
  const actor = state.session?.name ?? 'Staff';
  const canAssign = role !== 'employee';
  const closed = b.status === 'completed' || b.status === 'cancelled';
  const category = cat.data?.categories.find((c) => c.id === b.category_id);

  const run = async (key: string, fn: () => Promise<unknown>, okMsg?: string) => {
    setBusy(key);
    try { await fn(); if (okMsg) toast(okMsg); await bundle.reload(); return true; } catch (e) { toast(errMessage(e), 'error'); return false; } finally { setBusy(''); }
  };
  const setStatus = (s: BookingStatus) => {
    if (s === 'cancelled') { setCancel({ open: true, reason: '' }); return; }
    void run('status', () => updateBooking(b.id, { status: s }), `Status changed to ${statusLabel(s)}`);
  };
  const defaultGst = (k: ItemKind) => (settings?.gst_registered && k !== 'part' ? String(settings.service_gst_rate) : '0');
  const pickRef = (kind: ItemKind, ref: string) => {
    if (kind === 'part') {
      const p = parts.data?.parts.find((x) => x.id === ref);
      setItem((x) => ({ ...x, ref, description: p ? `${p.name} (${p.sku})` : x.description, unit_price: p && partPrice(p) !== null ? String(partPrice(p)) : x.unit_price, gst_rate: '0' }));
    } else if (kind === 'labour' || kind === 'inspection') {
      const s = cat.data?.services.find((x) => x.id === ref);
      const price = kind === 'labour' ? s?.labour_charge : s?.inspection_charge;
      setItem((x) => ({ ...x, ref, description: s ? `${s.name} — ${kind}` : x.description, unit_price: price !== null && price !== undefined ? String(price) : x.unit_price }));
    } else if (kind === 'package') {
      const p = cat.data?.packages.find((x) => x.id === ref);
      const price = p ? p.offer_price ?? p.price : null;
      setItem((x) => ({ ...x, ref, description: p ? `${p.name} package` : x.description, unit_price: price !== null ? String(price) : x.unit_price }));
    }
  };
  const submitItem = () => {
    const qty = Number(item.quantity); const price = Number(item.unit_price); const gst = Number(item.gst_rate || defaultGst(item.kind));
    if (item.description.trim().length < 1) { toast('Enter a description', 'error'); return; }
    if (!(qty > 0)) { toast('Quantity must be more than 0', 'error'); return; }
    if (!(price >= 0) || item.unit_price === '') { toast('Enter the rate (0 or more)', 'error'); return; }
    if (!(gst >= 0 && gst <= 28)) { toast('GST must be between 0 and 28%', 'error'); return; }
    if (item.kind === 'part' && item.ref) {
      const p = parts.data?.parts.find((x) => x.id === item.ref);
      if (p && p.stock_qty < qty) toast(`Only ${p.stock_qty} in stock — the job card will still record ${qty}.`, 'info');
    }
    void run('item', () => addItem({
      booking_id: b.id, kind: item.kind, description: item.description.trim(), quantity: qty, unit_price: price, gst_rate: gst,
      part_id: item.kind === 'part' && item.ref ? item.ref : null, service_id: (item.kind === 'labour' || item.kind === 'inspection') && item.ref ? item.ref : null,
      package_id: item.kind === 'package' && item.ref ? item.ref : null, created_by: actor,
    }), 'Added to job card').then((ok) => ok && setItem({ kind: item.kind, ref: '', description: '', quantity: '1', unit_price: '', gst_rate: '' }));
  };

  return (
    <>
      <button type="button" onClick={() => nav(backTo)} className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink"><ArrowLeft size={14} />All bookings</button>
      <PageHeader title={<span className="flex flex-wrap items-center gap-3"><span data-no-translate>{b.ref}</span><StatusPill status={b.status} /></span>}
        sub={`${b.name} · ${b.brand_name} ${b.model_name} · booked ${fmtDateTime(b.created_at)}`}
        actions={<a href={`tel:${b.phone}`} className="btn btn-md btn-outline"><Phone size={15} />Call</a>} />

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-5">
          {/* status & assignment */}
          <Card title="Workflow">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Repair status">
                <Select value={b.status} disabled={busy === 'status'} onChange={(e) => setStatus(e.target.value as BookingStatus)}>
                  {BOOKING_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </Select>
              </Field>
              <Field label="Assigned employee">
                <Select value={b.employee_id ?? ''} disabled={!canAssign || busy === 'assign'} onChange={(e) => void run('assign', () => updateBooking(b.id, { employee_id: e.target.value || null }), 'Booking assigned')}>
                  <option value="">Unassigned</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.code})</option>)}
                </Select>
              </Field>
              <Field label="Estimated completion">
                <DateBox key={b.estimated_completion ?? ''} value={b.estimated_completion ?? ''} onSave={(d) => void run('eta', () => updateBooking(b.id, { estimated_completion: d || null }), 'Estimated completion saved')} />
              </Field>
            </div>
            {b.status === 'completed' && <p className="mt-3 text-xs text-ink-soft">Parts on the job card were taken out of stock when the booking was completed.</p>}
          </Card>

          {/* job card */}
          <Card title="Job card — parts & charges" subtitle="Everything here feeds quotations and the final invoice">
            {items.length === 0 ? <p className="text-sm text-ink-soft">No parts or charges yet.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead className="text-left text-xs text-ink-faint"><tr><th className="py-2 font-normal">Item</th><th className="py-2 font-normal">Type</th><th className="py-2 text-right font-normal">Qty</th><th className="py-2 text-right font-normal">Rate</th><th className="py-2 text-right font-normal">GST</th><th className="py-2 text-right font-normal">Amount</th><th /></tr></thead>
                  <tbody>{items.map((i) => (
                    <tr key={i.id} className="border-t border-line/60">
                      <td className="py-2 pr-2">{i.description}{i.stock_deducted && <span className="ml-1 text-xs text-ink-faint">(stock updated)</span>}</td>
                      <td className="py-2 text-ink-soft">{ITEM_KINDS.find((k) => k.id === i.kind)?.label}</td>
                      <td className="py-2 text-right">{i.quantity}</td><td className="py-2 text-right">{rupees(i.unit_price)}</td><td className="py-2 text-right">{i.gst_rate}%</td><td className="py-2 text-right">{rupees(i.amount)}</td>
                      <td className="py-2 pl-2 text-right">{!i.stock_deducted && <button type="button" aria-label={`Remove ${i.description}`} className="text-ink-faint hover:text-red-600" onClick={() => void askDelete({ what: 'Delete this line?', name: i.description }).then((y) => y && run('rm' + i.id, () => removeItem(i.id), 'Removed'))}><Trash2 size={15} /></button>}</td>
                    </tr>
                  ))}</tbody>
                </table>
                <dl className="mt-3 grid gap-1 border-t border-line pt-3 text-sm sm:ml-auto sm:max-w-xs">
                  {([['Spare parts', totals.parts], ['Labour', totals.labour], ['Inspection', totals.inspection], ['Packages', totals.packages], ['Additional', totals.additional], ['GST', totals.gst]] as const).map(([l, v]) => <div key={l} className="flex justify-between"><dt className="text-ink-soft">{l}</dt><dd>{rupees(v)}</dd></div>)}
                  <div className="flex justify-between border-t border-line pt-1.5 font-medium"><dt>Total</dt><dd>{rupees(totals.total)}</dd></div>
                </dl>
              </div>
            )}
            {!closed || b.status === 'completed' ? (
              <div className="mt-5 grid gap-3 rounded-2xl bg-surface-muted p-4 sm:grid-cols-6">
                <Field label="Type" className="sm:col-span-2"><Select value={item.kind} onChange={(e) => setItem({ kind: e.target.value as ItemKind, ref: '', description: '', quantity: '1', unit_price: '', gst_rate: '' })}>{ITEM_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</Select></Field>
                {item.kind !== 'additional' && (
                  <Field label={item.kind === 'part' ? 'From catalogue' : item.kind === 'package' ? 'Package' : 'Service'} className="sm:col-span-4">
                    <Select value={item.ref} onChange={(e) => pickRef(item.kind, e.target.value)}>
                      <option value="">— Type it below —</option>
                      {item.kind === 'part' && parts.data?.parts.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.sku} · stock {p.stock_qty}</option>)}
                      {(item.kind === 'labour' || item.kind === 'inspection') && cat.data?.services.filter((s) => !s.category_id || s.category_id === b.category_id).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                      {item.kind === 'package' && cat.data?.packages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </Select>
                  </Field>
                )}
                <Field label="Description" className={item.kind === 'additional' ? 'sm:col-span-4' : 'sm:col-span-6'}><Input value={item.description} onChange={(e) => setItem({ ...item, description: e.target.value })} maxLength={200} /></Field>
                <Field label="Qty"><Input type="number" min={0.01} step="any" value={item.quantity} onChange={(e) => setItem({ ...item, quantity: e.target.value })} /></Field>
                <Field label="Rate (₹)" className="sm:col-span-2"><Input type="number" min={0} step="any" value={item.unit_price} onChange={(e) => setItem({ ...item, unit_price: e.target.value })} /></Field>
                <Field label="GST %" hint={item.kind === 'part' ? 'MRP already includes tax' : undefined}><Input type="number" min={0} max={28} placeholder={defaultGst(item.kind)} value={item.gst_rate} onChange={(e) => setItem({ ...item, gst_rate: e.target.value })} /></Field>
                <div className="flex items-end sm:col-span-2"><Button className="w-full" variant="gold" icon={busy === 'item' ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} disabled={busy === 'item'} onClick={submitItem}>Add</Button></div>
              </div>
            ) : null}
          </Card>

          {/* quotations */}
          <Card title="Quotations & invoice" action={<div className="flex gap-2">
            <Button size="sm" variant="outline" icon={<FileText size={14} />} disabled={!items.length} onClick={() => setQuote({ open: true, kind: 'quotation', notes: '', valid_until: '', send: true })}>New quotation</Button>
            <Button size="sm" variant="gold" icon={<Receipt size={14} />} disabled={!items.length} onClick={() => setQuote({ open: true, kind: 'invoice', notes: '', valid_until: '', send: true })}>Final invoice</Button>
          </div>}>
            {quotations.length === 0 ? <p className="text-sm text-ink-soft">{items.length ? 'Create a quotation from the job card for the customer to approve.' : 'Add parts and charges to the job card first.'}</p> : (
              <div className="space-y-4">{quotations.slice().reverse().map((q) => (
                <QuotationView key={q.id} q={q} action={<>
                  {q.status === 'draft' && <Button size="sm" icon={<Send size={14} />} onClick={() => void run('q' + q.id, () => quotationAction(q.id, 'send'), 'Quotation sent to the customer')}>Send to customer</Button>}
                  {q.kind === 'invoice' && q.status === 'issued' && role !== 'employee' && <Button size="sm" variant="gold" onClick={() => setPay({ id: q.id, amount: String(q.grand_total), method: 'Cash' })}>Record payment</Button>}
                  {q.status !== 'paid' && q.status !== 'void' && <Button size="sm" variant="ghost" onClick={() => { if (confirm('Void this document? It stays in the history.')) void run('v' + q.id, () => quotationAction(q.id, 'void'), 'Document voided'); }}>Void</Button>}
                </>} />
              ))}</div>
            )}
          </Card>

          {/* inspection */}
          <Card title={<span className="flex items-center gap-2"><ShieldCheck size={16} className="text-gold-600" />Inspection reports</span>}>
            <div className="space-y-3">
              {reports.map((r) => (
                <div key={r.id} className="rounded-xl bg-surface-muted p-3.5 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs text-ink-faint">{fmtDateTime(r.created_at)}{r.inspector_name ? ` · ${r.inspector_name}` : ''}{r.odometer ? ` · ${r.odometer}` : ''} · {r.visible_to_customer ? 'Visible to customer' : 'Internal'}</p>
                    <button type="button" aria-label="Delete report" className="text-ink-faint hover:text-red-600" onClick={() => void askDelete({ what: 'Delete this inspection report?' }).then((y) => y && run('rr', () => removeReport(r.id), 'Report deleted'))}><Trash2 size={14} /></button>
                  </div>
                  <p className="mt-1 whitespace-pre-line">{r.findings}</p>
                  {r.recommendations && <p className="mt-1.5 whitespace-pre-line text-ink-soft"><b className="font-medium text-ink">Recommended: </b>{r.recommendations}</p>}
                </div>
              ))}
              <div className="grid gap-3 rounded-2xl border border-dashed border-line p-4 sm:grid-cols-2">
                <Field label="Findings" required className="sm:col-span-2"><Textarea rows={3} value={report.findings} onChange={(e) => setReport({ ...report, findings: e.target.value })} maxLength={4000} /></Field>
                <Field label="Recommendations" className="sm:col-span-2"><Textarea rows={2} value={report.recommendations} onChange={(e) => setReport({ ...report, recommendations: e.target.value })} /></Field>
                <Field label="Odometer / engine hours"><Input value={report.odometer} onChange={(e) => setReport({ ...report, odometer: e.target.value })} /></Field>
                <div className="flex items-end justify-between gap-3">
                  <label className="flex items-center gap-2 text-sm"><Toggle checked={report.visible} onChange={(v) => setReport({ ...report, visible: v })} label="Visible to customer" />Show customer</label>
                  <Button variant="gold" disabled={busy === 'report'} onClick={() => {
                    if (report.findings.trim().length < 2) { toast('Write the findings first', 'error'); return; }
                    void run('report', () => addReport({ booking_id: b.id, findings: report.findings.trim(), recommendations: report.recommendations.trim() || undefined, odometer: report.odometer.trim() || undefined, visible_to_customer: report.visible, inspector_name: actor }), 'Inspection report added')
                      .then((ok) => ok && setReport({ findings: '', recommendations: '', odometer: '', visible: true }));
                  }}>Add report</Button>
                </div>
              </div>
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Customer & vehicle">
            <dl className="space-y-2 text-sm">
              {([['Customer', b.name], ['Mobile', fmtPhone(b.phone)], ['Email', b.email ?? '—'], ['Category', category?.name ?? '—'], ['Vehicle', `${b.brand_name} ${b.model_name}`],
                ['Registration', b.registration_no ?? '—'], ['Service', b.service_summary], ['Preferred', `${fmtDate(b.preferred_date)} · ${TIME_SLOTS.find((t) => t.id === b.preferred_time)?.label ?? 'Any time'}`],
                ['Location', b.location ?? '—'], ['Source', b.source]] as const).map(([l, v]) => <div key={l} className="flex justify-between gap-4"><dt className="text-ink-faint">{l}</dt><dd className="text-right">{v}</dd></div>)}
            </dl>
            {b.problem && <p className="mt-3 rounded-xl bg-surface-muted p-3 text-sm"><span className="text-ink-faint">Problem: </span>{b.problem}</p>}
            {b.cancelled_reason && <p className="mt-3 text-sm text-red-600">Cancelled: {b.cancelled_reason}</p>}
            {b.photos.length > 0 && (
              <div className="mt-3">
                <p className="mb-1.5 flex items-center gap-1.5 text-xs text-ink-faint"><Camera size={13} />Customer photos</p>
                <div className="flex flex-wrap gap-2">{photoUrls.map((u, i) => <a key={u} href={u} target="_blank" rel="noreferrer" className="h-20 w-20 overflow-hidden rounded-xl border border-line"><img src={u} alt={`Customer photo ${i + 1}`} className="h-full w-full object-cover" /></a>)}</div>
              </div>
            )}
            <Link to={`/service/track?ref=${b.ref}`} target="_blank" className="mt-4 inline-flex items-center gap-1.5 text-sm text-navy-700 hover:underline"><ExternalLink size={13} />Customer’s tracking page</Link>
            <CustomerDetails customerId={b.customer_id} className="mt-4" />
          </Card>

          {feedback && (
            <Card title={<span className="flex items-center gap-2"><Star size={16} className="text-gold-500" />Customer feedback</span>}>
              <Stars value={feedback.rating} />{feedback.comment && <p className="mt-2 text-sm">{feedback.comment}</p>}
            </Card>
          )}

          <Card title="Timeline & notes">
            <div className="mb-4 space-y-2">
              <Textarea rows={2} placeholder="Add a note…" value={note.text} onChange={(e) => setNote({ ...note, text: e.target.value })} />
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-sm"><Toggle checked={note.visible} onChange={(v) => setNote({ ...note, visible: v })} label="Visible to customer" />Customer can see</label>
                <Button size="sm" disabled={!note.text.trim() || busy === 'note'} onClick={() => void run('note', () => addNote(b.id, note.text.trim(), note.visible, actor), 'Note added').then((ok) => ok && setNote({ text: '', visible: false }))}>Add note</Button>
              </div>
            </div>
            <ol className="space-y-3 border-l border-line pl-5">
              {events.slice().reverse().map((e) => (
                <li key={e.id} className="relative text-sm">
                  <span className={cn('absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-white', e.status ? 'bg-gold-500' : 'bg-navy-400')} aria-hidden />
                  <p>{e.status ? statusLabel(e.status) : e.note}{e.status && e.note ? ` — ${e.note}` : ''}</p>
                  <p className="text-xs text-ink-faint">{fmtDateTime(e.created_at)}{e.actor ? ` · ${e.actor}` : ''}{!e.visible_to_customer ? ' · internal' : ''}</p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>

      <Modal open={cancel.open} onClose={() => setCancel({ open: false, reason: '' })} title="Cancel booking" footer={<>
        <Button variant="ghost" onClick={() => setCancel({ open: false, reason: '' })}>Keep booking</Button>
        <Button variant="danger" onClick={() => { void run('status', () => updateBooking(b.id, { status: 'cancelled', cancelled_reason: cancel.reason.trim() || null }), 'Booking cancelled'); setCancel({ open: false, reason: '' }); }}>Cancel booking</Button>
      </>}>
        <Field label="Reason (shown to the customer)"><Textarea rows={3} value={cancel.reason} onChange={(e) => setCancel({ ...cancel, reason: e.target.value })} /></Field>
      </Modal>

      <Modal open={quote.open} onClose={() => setQuote({ ...quote, open: false })} title={quote.kind === 'invoice' ? 'Create final invoice' : 'Create quotation'}
        subtitle={`Total from the job card: ${rupees(totals.total)}`} footer={<>
          <Button variant="ghost" onClick={() => setQuote({ ...quote, open: false })}>Cancel</Button>
          <Button variant="gold" disabled={busy === 'quote'} onClick={() => yearProblem(quote.valid_until) ? toast(yearProblem(quote.valid_until)!, 'error') : void run('quote', () => createQuotation(b.id, quote.kind, quote.notes, quote.valid_until || null, quote.send), quote.kind === 'invoice' ? 'Invoice issued' : quote.send ? 'Quotation sent to the customer' : 'Draft saved').then((ok) => ok && setQuote({ ...quote, open: false }))}>
            {quote.kind === 'invoice' ? 'Issue invoice' : quote.send ? 'Create & send' : 'Save draft'}</Button>
        </>}>
        <div className="space-y-4">
          <Field label="Notes for the customer"><Textarea rows={3} value={quote.notes} onChange={(e) => setQuote({ ...quote, notes: e.target.value })} /></Field>
          {quote.kind === 'quotation' && <>
            <Field label="Valid until (optional)"><Input type="date" value={quote.valid_until} onChange={(e) => setQuote({ ...quote, valid_until: e.target.value })} /></Field>
            <label className="flex items-center gap-2 text-sm"><Toggle checked={quote.send} onChange={(v) => setQuote({ ...quote, send: v })} label="Send now" />Send to the customer now</label>
          </>}
          <p className="text-xs text-ink-soft">The document is a snapshot of the job card right now. Later job-card changes need a new {quote.kind}.</p>
        </div>
      </Modal>

      <Modal open={!!pay} onClose={() => setPay(null)} title="Record payment" footer={<>
        <Button variant="ghost" onClick={() => setPay(null)}>Cancel</Button>
        <Button variant="gold" disabled={busy === 'pay'} onClick={() => { if (!pay) return; const amt = Number(pay.amount); if (!(amt > 0)) { toast('Enter the amount received', 'error'); return; } void run('pay', () => quotationAction(pay.id, 'paid', amt, pay.method), 'Payment recorded').then((ok) => ok && setPay(null)); }}>Save payment</Button>
      </>}>
        {pay && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount received (₹)"><Input type="number" min={1} value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></Field>
          <Field label="Method"><Select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>{['Cash', 'UPI', 'Card', 'Bank transfer', 'Cheque', 'Finance'].map((m) => <option key={m}>{m}</option>)}</Select></Field>
          <p className="text-xs text-ink-soft sm:col-span-2">Monthly service revenue on the dashboard counts only payments recorded here.</p>
        </div>}
      </Modal>
      {!canAssign && <p className="mt-4 flex items-center gap-1.5 text-xs text-ink-faint"><UserCheck size={12} />Assignments are changed by the owner or your manager.</p>}
    </>
  );
}
