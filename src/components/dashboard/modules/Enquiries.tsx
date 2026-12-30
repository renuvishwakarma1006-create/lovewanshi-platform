import { useEffect, useMemo, useState } from 'react';
import { vehiclePath } from '@/lib/vehicle-url.js';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarPlus, Eye, IndianRupee, Phone, Trash2, Undo2 } from 'lucide-react';
import type { Enquiry, EnquiryStatus } from '@/types';
import { askDelete } from '@/components/ui/AskDelete';
import { useStore } from '@/store/AppStore';
import { useScope } from '../useScope';
import { Avatar, Badge, Button, Card, DateBox, EmptyState, Field, Input, Modal, SearchBox, Select, StatusBadge, Tabs } from '@/components/ui';
import { FilterBar, InfoRow, TableWrap, Timeline } from './common';
import { NewReminderModal } from './FollowUps';
import { LogCallButton } from './LogCall';
import { WalkInButton } from './WalkIn';
import { CustomerDetails, WrittenDetails } from './CustomerDetails';
import { ExcelButton } from './ExcelButton';
import { RecordSaleModal } from './Sales';
import { api, rowId, type DeletedEnquiry } from '@/services/live';
import { publicError } from '@/lib/errors';
import { fullAddress } from '@/lib/customer';
import { fmtDate, now, relTime, toInputDate } from '@/lib/date';
import { inr, title } from '@/lib/format';

export const ENQ_STATUSES: EnquiryStatus[] = ['new', 'contacted', 'negotiation', 'pending', 'converted', 'lost'];

function PromisedDate({ enq }: { enq: Enquiry }) {
  const { actions } = useStore();
  return <DateBox value={enq.promisedOn ?? ''} onSave={(d) => actions.setPromisedDate(enq.id, d)} from={2020} className="h-9 rounded-md border border-line bg-white px-2.5 text-xs font-semibold" aria-label="Date the customer promised" />;
}

export function EnquiryDetail({ enq, onClose, canAssign }: { enq: Enquiry; onClose: () => void; canAssign?: boolean }) {
  const { state, actions } = useStore();
  const [remind, setRemind] = useState(false);
  const [sell, setSell] = useState(false);
  const [del, setDel] = useState(false);
  const v = enq.vehicleId ? state.vehicles.find((x) => x.id === enq.vehicleId) : undefined;
  const emp = state.employees.find((e) => e.id === enq.employeeId);
  const mgr = state.managers.find((m) => m.id === enq.managerId);
  const live = state.enquiries.find((e) => e.id === enq.id) ?? enq;
  const sale = state.sales?.find((s) => !s.cancelled && s.enquiryId === rowId(live.id));
  return (
    <Modal open onClose={onClose} size="lg" title={`${live.id} · ${live.customerName}`} subtitle={`${title(live.type)} enquiry · received ${relTime(live.createdAt)}`}
      footer={<>
        {!sale && <Button variant="outline" className="text-red-600 sm:mr-auto" icon={<Trash2 size={15} />} onClick={() => setDel(true)}>Delete</Button>}
        <a href={`tel:${live.phone.replace(/\s/g, '')}`} className="btn btn-md btn-outline"><Phone size={15} />Call customer</a>
        <LogCallButton customerId={live.customerId} customerName={live.customerName} enquiryId={live.id} size="md" />
        <Button variant="outline" icon={<CalendarPlus size={15} />} onClick={() => setRemind(true)}>Create reminder</Button>
        {state.sales && !sale && live.status !== 'lost' && <Button variant="gold" icon={<IndianRupee size={15} />} onClick={() => setSell(true)}>Mark as sold</Button>}
      </>}>
      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <InfoRow label="Customer">{live.customerName}</InfoRow>
          <InfoRow label="Phone">{live.phone}</InfoRow>
          <InfoRow label="Location">{live.location}</InfoRow>
          <InfoRow label="Source"><span className="capitalize">{live.source}</span></InfoRow>
          <InfoRow label="Vehicle">{v ? <Link className="text-navy-700 underline" to={vehiclePath(v)}>{v.brand} {v.model}</Link> : '—'}</InfoRow>
          <InfoRow label="Budget">{live.budget ? inr(live.budget) : '—'}</InfoRow>
          <InfoRow label="Quoted price">{live.quotedPrice ? inr(live.quotedPrice) : '—'}</InfoRow>
          <InfoRow label="Manager">{mgr?.name}</InfoRow>
          {sale && <InfoRow label="Sold"><span data-no-translate>{`${sale.ref} · ${fmtDate(sale.date)} · ${inr(sale.price)}`}</span></InfoRow>}
          <InfoRow label="Promised date"><PromisedDate key={live.promisedOn ?? ''} enq={live} /></InfoRow>
          <div className="mt-4 rounded-xl bg-brand-ivory p-3 text-sm text-ink-soft">“{live.message}”</div>
          <CustomerDetails customerId={live.customerId} className="mt-4" />
          <WrittenDetails enquiryId={live.id} customerId={live.customerId} className="mt-3" />
        </div>
        <div className="space-y-4">
          <div>
            <p className="label">Status</p>
            <Select value={live.status} onChange={(e) => actions.updateEnquiryStatus(live.id, e.target.value as EnquiryStatus)}>{ENQ_STATUSES.map((s) => <option key={s} value={s}>{title(s)}</option>)}</Select>
          </div>
          <div>
            <p className="label">Assigned employee</p>
            {canAssign ? (
              <Select value={live.employeeId} onChange={(e) => actions.assignEnquiry(live.id, e.target.value)}>{state.employees.filter((e) => e.status !== 'inactive').map((e) => <option key={e.id} value={e.id}>{e.name} · {e.location}</option>)}</Select>
            ) : <p className="text-sm font-medium">{emp?.name}</p>}
          </div>
          <div>
            <p className="label">Customer timeline</p>
            <div className="scrollbar-thin max-h-64 overflow-y-auto pr-1"><Timeline items={state.interactions.filter((i) => i.customerId === live.customerId)} /></div>
          </div>
        </div>
      </div>
      {sell && <RecordSaleModal enquiry={live} onClose={() => setSell(false)} />}
      {del && <DeleteModal enq={live} onClose={() => setDel(false)} onDone={onClose} />}
      {remind && <NewReminderModal onClose={() => setRemind(false)} preset={{ customerId: live.customerId, enquiryId: live.id, requirement: v ? `${title(live.type)} — ${v.brand} ${v.model}` : title(live.type), quotedPrice: live.quotedPrice, employeeId: live.employeeId }} />}
    </Modal>
  );
}

const REASONS = ['Duplicate', 'Wrong number', 'Test entry', 'Not a real enquiry', 'Other'];
function DeleteModal({ enq, onClose, onDone }: { enq: Enquiry; onClose: () => void; onDone: () => void }) {
  const { actions } = useStore();
  const [reason, setReason] = useState('');
  const [other, setOther] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    const why = reason === 'Other' ? other.trim() : reason;
    if (why.length < 2) return setErr(reason === 'Other' ? 'Write the reason' : 'Choose why it is deleted');
    if (!(await askDelete({ what: 'Delete this enquiry?', name: `${enq.id} · ${enq.customerName}`, kept: true, onlyLast: true }))) return;
    setBusy(true); setErr('');
    try { await actions.deleteEnquiry(enq.id, why); onDone(); } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} size="sm" title="Delete this enquiry?" subtitle={`${enq.id} · ${enq.customerName}`}
      footer={<><Button variant="outline" onClick={onClose}>Keep it</Button><Button variant="danger" disabled={busy} onClick={() => void go()}>Delete</Button></>}>
      <div className="space-y-4">
        <p className="text-sm text-ink-soft">It goes out of the list together with its reminders. The customer stays. The owner or the manager can bring it back.</p>
        <Field label="Why?" required error={reason === 'Other' ? undefined : err}><Select value={reason} onChange={(e) => { setReason(e.target.value); setErr(''); }}><option value="">Choose…</option>{REASONS.map((r) => <option key={r} value={r}>{r}</option>)}</Select></Field>
        {reason === 'Other' && <Field label="Reason" required error={err}><Input value={other} maxLength={300} onChange={(e) => { setOther(e.target.value); setErr(''); }} autoFocus /></Field>}
      </div>
    </Modal>
  );
}

/** Owner and managers: what was deleted, by whom and why, with the way back. */
function DeletedModal({ onClose }: { onClose: () => void }) {
  const { actions } = useStore();
  const [rows, setRows] = useState<DeletedEnquiry[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  useEffect(() => { let on = true; api.deletedEnquiries().then((r) => on && setRows(r)).catch((e) => on && setErr(publicError(e))); return () => { on = false; }; }, []);
  const back = async (id: string) => { setBusy(id); setErr(''); try { await actions.restoreEnquiry(id); setRows((r) => r!.filter((x) => x.id !== id)); } catch (e) { setErr((e as Error).message); } finally { setBusy(''); } };
  return (
    <Modal open onClose={onClose} size="lg" title="Deleted enquiries" subtitle="They can be brought back with their reminders">
      {err && <p role="alert" className="mb-3 text-sm text-red-600">{err}</p>}
      {!rows ? !err && <p className="py-6 text-center text-sm text-ink-faint">Loading…</p> : rows.length === 0 ? <p className="py-6 text-center text-sm text-ink-faint">Nothing was deleted.</p> : (
        <ul className="divide-y divide-line">{rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="text-sm font-semibold"><span data-no-translate>{r.customers?.name ?? ''} · {r.ref}</span></p>
            <p className="text-xs text-ink-soft"><span>{r.reason}</span> · <span data-no-translate>{r.deleted_by_name}</span> · {fmtDate(r.deleted_at)}</p></div>
            <Button size="sm" variant="outline" disabled={busy === r.id} icon={<Undo2 size={13} />} onClick={() => void back(r.id)}>Bring back</Button></li>
        ))}</ul>
      )}
    </Modal>
  );
}

export function EnquiriesView({ canAssign, showTeam = true }: { canAssign?: boolean; showTeam?: boolean }) {
  const { state } = useStore();
  const { enquiries, role } = useScope();
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [status, setStatus] = useState<'all' | EnquiryStatus>('all');
  const [type, setType] = useState('');
  const [emp, setEmp] = useState('');
  const [due, setDue] = useState<'' | 'today' | 'week' | 'missed' | 'any'>('');
  const [open, setOpen] = useState<Enquiry | null>(null);
  const [deleted, setDeleted] = useState(false);
  const [limit, setLimit] = useState(25);
  const employees = role === 'owner' ? state.employees : state.employees.filter((e) => enquiries.some((x) => x.employeeId === e.id));
  const people = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const today = toInputDate(now().toISOString()), week = toInputDate(new Date(now().getTime() + 7 * 86400000).toISOString());
    const promised = (e: Enquiry) => !due || (!!e.promisedOn && !['converted', 'lost'].includes(e.status) && (due === 'any' || (due === 'missed' ? e.promisedOn < today : due === 'today' ? e.promisedOn === today : e.promisedOn >= today && e.promisedOn <= week)));
    const found = enquiries.filter((e) => (status === 'all' || e.status === status) && (!type || e.type === type) && (!emp || e.employeeId === emp) && promised(e) &&
      (!s || `${e.id} ${e.customerName} ${e.phone} ${e.phone.replace(/\D/g, '')} ${e.location} ${people.get(e.customerId)?.fatherName ?? ''} ${fullAddress(people.get(e.customerId))}`.toLowerCase().includes(s)));
    return due ? found.sort((a, b) => a.promisedOn!.localeCompare(b.promisedOn!)) : found;
  }, [enquiries, people, q, status, type, emp, due]);
  const counts = Object.fromEntries(ENQ_STATUSES.map((s) => [s, enquiries.filter((e) => e.status === s).length]));
  return (
    <>
      <Tabs className="mb-4 w-full" value={status} onChange={setStatus} tabs={[{ id: 'all', label: 'All', count: enquiries.length }, ...ENQ_STATUSES.map((s) => ({ id: s, label: title(s), count: counts[s] }))]} />
      <FilterBar main={<WalkInButton />} foot={<>
        <span className="text-sm text-ink-faint sm:mr-auto">{list.length} results</span>
        <ExcelButton list="enquiries" ids={list.map((e) => rowId(e.id))} />
        {role !== 'employee' && <Button variant="outline" icon={<Trash2 size={15} />} onClick={() => setDeleted(true)}>Deleted</Button>}
      </>}>
        <SearchBox value={q} onChange={setQ} placeholder="Search name, phone, ID, location…" className="sm:w-72" />
        <Select value={type} onChange={(e) => setType(e.target.value)} className="h-11 sm:w-44" aria-label="Type"><option value="">All types</option>{['purchase', 'finance', 'sell', 'service', 'gold', 'general'].map((t) => <option key={t} value={t}>{title(t)}</option>)}</Select>
        {showTeam && employees.length > 1 && <Select value={emp} onChange={(e) => setEmp(e.target.value)} className="h-11 sm:w-52" aria-label="Employee"><option value="">All employees</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</Select>}
        <Select value={due} onChange={(e) => setDue(e.target.value as 'today')} className="h-11 sm:w-64" aria-label="Promised date"><option value="">Any promised date</option><option value="today">Promised for today</option><option value="week">Promised in the next 7 days</option><option value="missed">Promised date has passed</option><option value="any">All with a promised date</option></Select>
      </FilterBar>
      {list.length === 0 ? <Card><EmptyState figure={enquiries.length ? 'loupe' : 'drawer'} title="No enquiries found" text="Try a different filter or search term." /></Card> : (
        <TableWrap footer={list.length > limit ? <button className="font-semibold text-navy-700" onClick={() => setLimit((l) => l + 25)}>Show more ({list.length - limit} remaining)</button> : `Showing all ${list.length}`}>
          <table className="table-x stack-enq min-w-[920px]">
            <thead><tr><th>Enquiry</th><th>Customer</th><th>Requirement</th><th>Source</th>{showTeam && <th>Assigned to</th>}<th>Received</th><th>Status</th><th /></tr></thead>
            <tbody>
              {list.slice(0, limit).map((e) => {
                const v = e.vehicleId ? state.vehicles.find((x) => x.id === e.vehicleId) : undefined;
                const em = state.employees.find((x) => x.id === e.employeeId);
                return (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap font-mono text-xs font-semibold text-navy-700">{e.id}</td>
                    <td><div className="flex items-center gap-2.5"><Avatar name={e.customerName} size={30} /><div><p className="font-medium">{e.customerName}</p>{people.get(e.customerId)?.fatherName && <p className="text-xs text-ink-soft">{`Father: ${people.get(e.customerId)!.fatherName}`}</p>}<p className="whitespace-nowrap text-xs text-ink-faint">{e.phone}</p><p className="max-w-[220px] text-xs text-ink-faint" data-no-translate>{fullAddress(people.get(e.customerId)) || e.location}</p></div></div></td>
                    <td><p className="font-medium capitalize">{e.type}</p><p className="max-w-[200px] truncate text-xs text-ink-faint">{v ? `${v.brand} ${v.model}` : e.message}</p></td>
                    <td><Badge tone="gray" className="capitalize">{e.source}</Badge></td>
                    {showTeam && <td className="text-sm">{em?.name}</td>}
                    <td className="whitespace-nowrap text-xs text-ink-soft">{fmtDate(e.createdAt, { day: 'numeric', month: 'short' })}<br /><span className="text-ink-faint">{relTime(e.createdAt)}</span>{e.promisedOn && !['converted', 'lost'].includes(e.status) && <span className="block font-semibold text-gold-800">{`Promised ${fmtDate(e.promisedOn, { day: 'numeric', month: 'short' })}`}</span>}</td>
                    <td>
                      <StatusBadge status={e.status} />
                    </td>
                    <td><button onClick={() => setOpen(e)} className="btn btn-sm btn-outline"><Eye size={13} />Open</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      )}
      {open && <EnquiryDetail enq={open} onClose={() => setOpen(null)} canAssign={canAssign} />}
      {deleted && <DeletedModal onClose={() => setDeleted(false)} />}
    </>
  );
}
