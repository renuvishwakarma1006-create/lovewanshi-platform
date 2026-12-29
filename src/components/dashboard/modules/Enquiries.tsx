import { useMemo, useState } from 'react';
import { vehiclePath } from '@/lib/vehicle-url.js';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarPlus, Eye, IndianRupee, Phone } from 'lucide-react';
import type { Enquiry, EnquiryStatus } from '@/types';
import { useStore } from '@/store/AppStore';
import { useScope } from '../useScope';
import { Avatar, Badge, Button, Card, EmptyState, Modal, SearchBox, Select, StatusBadge, Tabs } from '@/components/ui';
import { FilterBar, InfoRow, TableWrap, Timeline } from './common';
import { NewReminderModal } from './FollowUps';
import { LogCallButton } from './LogCall';
import { WalkInButton } from './WalkIn';
import { CustomerDetails } from './CustomerDetails';
import { ExcelButton } from './ExcelButton';
import { RecordSaleModal } from './Sales';
import { rowId } from '@/services/live';
import { fullAddress } from '@/lib/customer';
import { fmtDate, now, relTime, toInputDate } from '@/lib/date';
import { inr, title } from '@/lib/format';

export const ENQ_STATUSES: EnquiryStatus[] = ['new', 'contacted', 'negotiation', 'pending', 'converted', 'lost'];

/** Saved when the box is left, so a year can be typed digit by digit. */
function PromisedDate({ enq }: { enq: Enquiry }) {
  const { actions } = useStore();
  const [d, setD] = useState(enq.promisedOn ?? '');
  const save = () => { if (d !== (enq.promisedOn ?? '') && (!d || (d >= '2020' && d < '2100'))) actions.setPromisedDate(enq.id, d); };
  return <input type="date" value={d} onChange={(e) => setD(e.target.value)} onBlur={save} className="h-9 rounded-md border border-line bg-white px-2.5 text-xs font-semibold" aria-label="Date the customer promised" />;
}

export function EnquiryDetail({ enq, onClose, canAssign }: { enq: Enquiry; onClose: () => void; canAssign?: boolean }) {
  const { state, actions } = useStore();
  const [remind, setRemind] = useState(false);
  const [sell, setSell] = useState(false);
  const v = enq.vehicleId ? state.vehicles.find((x) => x.id === enq.vehicleId) : undefined;
  const emp = state.employees.find((e) => e.id === enq.employeeId);
  const mgr = state.managers.find((m) => m.id === enq.managerId);
  const live = state.enquiries.find((e) => e.id === enq.id) ?? enq;
  const sale = state.sales?.find((s) => !s.cancelled && s.enquiryId === rowId(live.id));
  return (
    <Modal open onClose={onClose} size="lg" title={`${live.id} · ${live.customerName}`} subtitle={`${title(live.type)} enquiry · received ${relTime(live.createdAt)}`}
      footer={<>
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
      {remind && <NewReminderModal onClose={() => setRemind(false)} preset={{ customerId: live.customerId, enquiryId: live.id, requirement: v ? `${title(live.type)} — ${v.brand} ${v.model}` : title(live.type), quotedPrice: live.quotedPrice, employeeId: live.employeeId }} />}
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
      <Tabs className="mb-4 w-full sm:w-fit" value={status} onChange={setStatus} tabs={[{ id: 'all', label: 'All', count: enquiries.length }, ...ENQ_STATUSES.map((s) => ({ id: s, label: title(s), count: counts[s] }))]} />
      <FilterBar>
        <SearchBox value={q} onChange={setQ} placeholder="Search name, phone, ID, location…" className="sm:w-72" />
        <Select value={type} onChange={(e) => setType(e.target.value)} className="h-10 sm:w-44" aria-label="Type"><option value="">All types</option>{['purchase', 'finance', 'sell', 'service', 'gold', 'general'].map((t) => <option key={t} value={t}>{title(t)}</option>)}</Select>
        {showTeam && employees.length > 1 && <Select value={emp} onChange={(e) => setEmp(e.target.value)} className="h-10 sm:w-52" aria-label="Employee"><option value="">All employees</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</Select>}
        <Select value={due} onChange={(e) => setDue(e.target.value as 'today')} className="h-10 sm:w-64" aria-label="Promised date"><option value="">Any promised date</option><option value="today">Promised for today</option><option value="week">Promised in the next 7 days</option><option value="missed">Promised date has passed</option><option value="any">All with a promised date</option></Select>
        <span className="text-xs text-ink-faint sm:ml-auto">{list.length} results</span>
        <ExcelButton list="enquiries" ids={list.map((e) => rowId(e.id))} />
        <WalkInButton />
      </FilterBar>
      {list.length === 0 ? <Card><EmptyState title="No enquiries found" text="Try a different filter or search term." /></Card> : (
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
    </>
  );
}
