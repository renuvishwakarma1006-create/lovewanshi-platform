/**
 * Sales: "Record a sale" for the whole team, correcting one (owner and managers), cancelling one and "Monthly figures" (owner).
 * state.sales is the list of single sales. It is null while the database keeps only monthly totals
 * (supabase/proposed/20261228000029_sales_list.sql not applied yet); the form is then the short one.
 */
import { useState, type ReactNode } from 'react';
import { Loader2, Pencil, Phone } from 'lucide-react';
import type { Enquiry, Vehicle } from '@/types';
import { useStore } from '@/store/AppStore';
import { useScope } from '../useScope';
import { InfoRow } from './common';
import { CustomerDetails, DetailFields } from './CustomerDetails';
import { Button, Field, InfoNote, Input, Modal, Select, Textarea } from '@/components/ui';
import { detailValues, pinProblem } from '@/lib/customer';
import { fmtDate, lastMonths, monthLabel, now, toInputDate, yearProblem } from '@/lib/date';
import { cn, inr } from '@/lib/format';
import { rowId } from '@/services/live';
import { PAYMENT_TYPES, paymentLabel, SALE_KINDS, saleKindLabel, SOLD_VIA, soldViaLabel, type PaymentType, type Sale, type SaleInput, type SaleKind, type SoldVia } from '@/services/sales';

const nameOf = (v: Vehicle) => `${v.brand} ${v.model}`;
const spin = <Loader2 size={15} className="animate-spin" />;
const errorOf = (e: unknown) => (e instanceof Error ? e.message : 'Could not save. Please try again.');
const rupeesOnly = (s: string) => s.replace(/\D/g, '').slice(0, 10);

const Part = ({ children, first }: { children: ReactNode; first?: boolean }) => <h3 className={cn('plain text-base font-semibold sm:col-span-2', !first && 'mt-2 border-t border-line/70 pt-4')}>{children}</h3>;

/**
 * Record a sale (with or without a vehicle chosen), also straight from an enquiry, or correct one from the list (sale).
 * An employee records only own sales; a manager chooses someone of the own team.
 */
export function RecordSaleModal({ vehicle, sale, enquiry, onClose }: { vehicle?: Vehicle; sale?: Sale; enquiry?: Enquiry; onClose: () => void }) {
  const { state, actions } = useStore();
  const scope = useScope();
  const mine = scope.role === 'employee';
  const full = state.sales !== null;
  const today = toInputDate(now().toISOString());
  const stock = state.vehicles.filter((v) => v.status !== 'sold');
  const asked = vehicle ?? (enquiry && stock.find((x) => x.id === enquiry.vehicleId));
  const team = state.employees.filter((e) => (e.status !== 'inactive' || e.id === sale?.employeeId) && (scope.role === 'owner' || scope.teamIds.includes(e.id)));
  const first = state.customers.find((c) => c.id === (sale?.customerId ?? enquiry?.customerId));
  const [id] = useState(() => sale?.id ?? crypto.randomUUID()); // one id per form, so a repeated save is recognised
  const [vehicleId, setVehicleId] = useState(asked?.id ?? '');
  const [kind, setKind] = useState<SaleKind>(sale?.kind ?? 'vehicle');
  const [other, setOther] = useState(sale?.title ?? '');
  const [price, setPrice] = useState(sale ? String(sale.price) : asked ? String(asked.price) : '');
  const [received, setReceived] = useState(sale ? String(sale.received) : '');
  const [paymentType, setPaymentType] = useState<PaymentType | ''>(sale?.paymentType ?? '');
  const [via, setVia] = useState<SoldVia | ''>(sale ? sale.via ?? '' : enquiry?.source === 'website' ? 'website' : 'showroom');
  const [date, setDate] = useState(sale?.date ?? today);
  const [customerId, setCustomerId] = useState(first?.id ?? '');
  const [buyer, setBuyer] = useState(sale && !first ? sale.buyer : '');
  const [phone, setPhone] = useState('');
  const [d, setD] = useState(detailValues(first));
  const [employeeId, setEmployeeId] = useState(mine ? scope.uid : sale ? sale.employeeId ?? '' : enquiry?.employeeId || first?.employeeId || '');
  const [notes, setNotes] = useState(sale?.notes ?? '');
  const [counted, setCounted] = useState(false);
  const [closeEnquiries, setCloseEnquiries] = useState(true);
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const v = stock.find((x) => x.id === vehicleId);
  const listed = !!v || !!sale?.vehicleId;
  const open = sale ? 0 : state.enquiries.filter((e) => !['converted', 'lost'].includes(e.status) && (e.id === enquiry?.id || (customerId && vehicleId && e.customerId === customerId && e.vehicleId === vehicleId))).length;
  const balance = Number(price) - Number(received);
  const pick = (cid: string) => {
    const c = state.customers.find((x) => x.id === cid);
    setCustomerId(cid); setD(detailValues(c)); setErr({});
    if (c && !mine && !employeeId && team.some((e) => e.id === c.employeeId)) setEmployeeId(c.employeeId);
  };
  const save = async () => {
    const e: Record<string, string> = {};
    if (!v && other.trim().length < 2) e.other = sale ? 'Write what was sold' : 'Choose the vehicle, or write what was sold';
    if (!(Number(price) > 0)) e.price = 'Enter the sale price';
    if (full && received === '') e.received = 'Enter the amount received, or 0';
    else if (full && balance < 0) e.received = 'This is more than the sale price';
    if (!date || date > today) e.date = 'Choose today or an earlier date';
    else if (yearProblem(date)) e.date = yearProblem(date)!;
    if (scope.role === 'manager' && !employeeId) e.employee = 'Choose who sold it';
    const typed = Object.values(d).some((x) => x.trim());
    if (full && !customerId) {
      if (phone && !/^[6-9]\d{9}$/.test(phone)) e.phone = 'Enter a 10-digit mobile number';
      else if (!phone && typed) e.phone = 'The mobile number is needed to keep these details';
      if ((phone || typed) && buyer.trim().length < 2) e.buyer = 'Enter the buyer’s name';
    }
    if (pinProblem(d.pincode)) e.pin = pinProblem(d.pincode)!;
    setErr(Object.keys(e).length ? { ...e, form: 'Please check the boxes marked in red.' } : e);
    if (Object.keys(e).length) return;
    setBusy(true);
    const title = v ? nameOf(v) : other.trim();
    const input: SaleInput = { date, title: v ? `${title} (${v.year})` : title, price: Number(price), received: Number(received), paymentType, customerId, buyer: buyer.trim(), employeeId, notes: notes.trim(), vehicleId: v?.id, inTotals: !counted,
      kind: listed ? 'vehicle' : kind, via, enquiryId: enquiry && enquiry.customerId === customerId ? enquiry.id : undefined };
    const who = { phone, details: d };
    try {
      if (sale) await actions.updateSale(sale.id, input, who);
      else await actions.recordSale({ vehicleId: v?.id, title, price: Number(price), date, customerId: customerId || undefined, closeEnquiries, list: full ? { ...input, id } : undefined, buyer: who });
      onClose();
    } catch (x) { setErr({ form: errorOf(x) }); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} size={full ? 'lg' : undefined} title={sale ? 'Edit sale' : 'Record a sale'} subtitle={sale ? sale.ref : 'Adds the sale to the month\'s total and marks the vehicle as sold'}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="gold" disabled={busy} icon={busy ? spin : undefined} onClick={() => void save()}>{sale ? 'Save changes' : 'Save sale'}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {full && <Part first>What was sold</Part>}
        {!sale && <Field label="Vehicle" className="sm:col-span-2">
          <Select value={vehicleId} onChange={(e) => { setVehicleId(e.target.value); const x = stock.find((y) => y.id === e.target.value); setPrice(x ? String(x.price) : ''); }}>
            <option value="">Not listed on the website</option>
            {stock.map((x) => <option key={x.id} value={x.id}>{nameOf(x)} · {x.year} · {inr(x.price)}</option>)}
          </Select>
        </Field>}
        {!v && <Field label="What was sold" error={err.other} required className={full && !listed ? undefined : 'sm:col-span-2'}><Input value={other} onChange={(e) => setOther(e.target.value)} invalid={!!err.other} placeholder="e.g. Mahindra 575 DI, 2021" maxLength={120} /></Field>}
        {full && !listed && <Field label="Kind"><Select value={kind} onChange={(e) => setKind(e.target.value as SaleKind)}>{SALE_KINDS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</Select></Field>}
        <Field label="Sale price (₹)" error={err.price} required><Input value={price} onChange={(e) => setPrice(rupeesOnly(e.target.value))} invalid={!!err.price} inputMode="numeric" /></Field>
        <Field label="Sale date" error={err.date} required><Input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} invalid={!!err.date} /></Field>
        {full && <>
          <Field label="Received so far (₹)" error={err.received} hint={price && received !== '' && balance >= 0 ? (balance ? `Balance to pay: ${inr(balance)}` : 'Fully paid') : undefined} required><Input value={received} onChange={(e) => setReceived(rupeesOnly(e.target.value))} invalid={!!err.received} inputMode="numeric" /></Field>
          <Field label="Payment type"><Select value={paymentType} onChange={(e) => setPaymentType(e.target.value as PaymentType)}><option value="">Not recorded</option>{PAYMENT_TYPES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</Select></Field>
          <Field label="Sold through"><Select value={via} onChange={(e) => setVia(e.target.value as SoldVia)}>{(!via || (sale && !sale.via)) && <option value="">Not recorded</option>}{SOLD_VIA.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</Select></Field>
          <Field label="Sold by" error={err.employee} required={scope.role === 'manager'}>{mine ? <Input value={scope.employee ? `${scope.employee.name} · ${scope.employee.code}` : ''} disabled />
            : <Select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}><option value="">{scope.role === 'manager' ? 'Not chosen' : 'Not recorded'}</option>{team.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.code}</option>)}</Select>}</Field>
          <Part>Buyer</Part>
        </>}
        <Field label={full ? 'Buyer' : 'Buyer (optional)'} hint={full ? undefined : 'Only you and staff who look after this customer can see it'} className="sm:col-span-2">
          <Select value={customerId} onChange={(e) => pick(e.target.value)}><option value="">{full ? 'New buyer, not in the customer list' : 'Not recorded'}</option>{state.customers.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.phone}</option>)}</Select>
        </Field>
        {full && <>
          {!customerId && <>
            <Field label="Buyer’s name" error={err.buyer}><Input value={buyer} onChange={(e) => setBuyer(e.target.value)} invalid={!!err.buyer} maxLength={100} autoComplete="off" /></Field>
            <Field label="Mobile number" error={err.phone} hint="With it, the buyer is also saved in your customer list"><Input value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} invalid={!!err.phone} inputMode="numeric" autoComplete="off" leading={<span className="text-xs font-semibold">+91</span>} /></Field>
          </>}
          <DetailFields values={d} onChange={(k, x) => { setD((s) => ({ ...s, [k]: x })); setErr((e) => ({ ...e, pin: '' })); }} pinError={err.pin} />
          <Field label="Notes about the sale (optional)" className="sm:col-span-2"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={1000} /></Field>
          {!sale && <label className="flex min-h-11 items-center gap-2.5 text-sm sm:col-span-2"><input type="checkbox" checked={counted} onChange={(e) => setCounted(e.target.checked)} className="h-5 w-5 accent-[#073B32]" />This is an older sale that is already in the monthly figures</label>}
        </>}
        {open > 0 && <label className="flex min-h-11 items-center gap-2.5 text-sm sm:col-span-2"><input type="checkbox" checked={closeEnquiries} onChange={(e) => setCloseEnquiries(e.target.checked)} className="h-5 w-5 accent-[var(--color-navy,#073B32)]" />{enquiry ? 'Mark this enquiry as converted' : 'Mark this buyer’s enquiry about the vehicle as converted'}</label>}
        <InfoNote className="sm:col-span-2">{!full ? 'To correct a mistake later, use “Edit monthly figures” on the Overview page, and change the vehicle’s status on this page.' : sale ? 'A new price or date also corrects the monthly figures.' : mine ? 'Check it before you save: afterwards only your manager or the owner can correct it.' : 'To correct a mistake or add a payment later, open the Sales page.'}</InfoNote>
        {err.form && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{err.form}</p>}
      </div>
    </Modal>
  );
}

/** One sale with everything about the buyer and the person who sold it. */
export function SaleDetail({ sale, onClose, onEdit }: { sale: Sale; onClose: () => void; onEdit?: () => void }) {
  const { state } = useStore();
  const emp = state.employees.find((e) => e.id === sale.employeeId);
  const mgr = state.managers.find((m) => m.id === emp?.managerId);
  const c = state.customers.find((x) => x.id === sale.customerId);
  const enq = state.enquiries.find((e) => rowId(e.id) === sale.enquiryId);
  return (
    <Modal open onClose={onClose} size="lg" title={sale.title} subtitle={`${sale.ref} · ${fmtDate(sale.date)}`}
      footer={<>{c && <a href={`tel:${c.phone.replace(/\s/g, '')}`} className="btn btn-md btn-outline"><Phone size={15} />Call customer</a>}{onEdit && !sale.cancelled && <Button variant="gold" icon={<Pencil size={15} />} onClick={onEdit}>Edit or add a payment</Button>}</>}>
      <div className="grid gap-6 md:grid-cols-2">
        <div>
          {sale.cancelled && <p className="mb-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{`Cancelled: ${sale.cancelReason}`}</p>}
          <InfoRow label="Sale price">{inr(sale.price)}</InfoRow>
          <InfoRow label="Received">{inr(sale.received)}</InfoRow>
          <InfoRow label="Balance">{sale.cancelled ? '—' : sale.received < sale.price ? inr(sale.price - sale.received) : 'Fully paid'}</InfoRow>
          <InfoRow label="Payment type">{paymentLabel(sale.paymentType) || '—'}</InfoRow>
          <InfoRow label="Kind">{saleKindLabel(sale.kind)}</InfoRow>
          <InfoRow label="Sold through">{soldViaLabel(sale.via) || '—'}</InfoRow>
          {enq && <InfoRow label="From enquiry"><span data-no-translate>{enq.id}</span></InfoRow>}
          <InfoRow label="Sold by">{emp ? <span data-no-translate>{`${emp.name} · ${emp.code}`}</span> : '—'}</InfoRow>
          {emp?.phone && <InfoRow label="Employee’s mobile"><span data-no-translate>{emp.phone}</span></InfoRow>}
          {mgr && <InfoRow label="Manager"><span data-no-translate>{mgr.name}</span></InfoRow>}
          {sale.notes && <div className="mt-4 rounded-xl bg-brand-ivory p-3 text-sm text-ink-soft" data-no-translate>{sale.notes}</div>}
        </div>
        <div>
          <InfoRow label="Buyer">{c?.name ?? sale.buyer ? <span data-no-translate>{c?.name ?? sale.buyer}</span> : '—'}</InfoRow>
          {c && <InfoRow label="Mobile number"><span data-no-translate>{c.phone}</span></InfoRow>}
          {c ? <CustomerDetails customerId={c.id} className="mt-4" /> : <p className="mt-3 text-sm text-ink-faint">Only the name is known. Choose “Edit” and add the mobile number to keep the buyer’s full details.</p>}
        </div>
      </div>
    </Modal>
  );
}

export function CancelSaleModal({ sale, onClose }: { sale: Sale; onClose: () => void }) {
  const { state, actions } = useStore();
  const sold = state.vehicles.some((v) => v.id === sale.vehicleId && v.status === 'sold');
  const [reason, setReason] = useState('');
  const [available, setAvailable] = useState(true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (reason.trim().length < 3) return setErr('Write why the sale is cancelled');
    setBusy(true);
    try { await actions.cancelSale(sale.id, reason.trim(), sold && available); onClose(); } catch (x) { setErr(errorOf(x)); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} size="sm" title="Cancel this sale?" subtitle={`${sale.ref} · ${sale.title}`}
      footer={<><Button variant="outline" onClick={onClose}>Keep it</Button><Button variant="danger" disabled={busy} icon={busy ? spin : undefined} onClick={() => void save()}>Cancel sale</Button></>}>
      <div className="space-y-4">
        <p className="text-sm text-ink-soft">{sale.inTotals ? 'It stays in the list as cancelled and is taken out of the monthly figures. This cannot be undone.' : 'It stays in the list as cancelled. This cannot be undone.'}</p>
        <Field label="Reason" error={err} required><Input value={reason} maxLength={300} onChange={(e) => { setReason(e.target.value); setErr(''); }} invalid={!!err} placeholder="e.g. Buyer returned the vehicle" /></Field>
        {sold && <label className="flex min-h-11 items-center gap-2.5 text-sm"><input type="checkbox" checked={available} onChange={(e) => setAvailable(e.target.checked)} className="h-5 w-5 accent-[#073B32]" />Show the vehicle for sale again</label>}
      </div>
    </Modal>
  );
}

export function MonthlySalesModal({ onClose }: { onClose: () => void }) {
  const { state, actions } = useStore();
  const months = lastMonths(24).reverse();
  const at = (m: string) => state.business.find((b) => b.month === m);
  const [month, setMonth] = useState(months[0]);
  const [revenue, setRevenue] = useState(String(at(months[0])?.revenue ?? ''));
  const [units, setUnits] = useState(String(at(months[0])?.unitsSold ?? ''));
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const e: Record<string, string> = {};
    if (!revenue) e.revenue = 'Enter the total, or 0';
    if (!units) e.units = 'Enter the number, or 0';
    setErr(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try { await actions.setMonthlySales(month, Number(revenue), Number(units)); onClose(); } catch (x) { setErr({ form: errorOf(x) }); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Monthly figures" subtitle="Enter or correct the total sales of one month"
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="gold" disabled={busy} icon={busy ? spin : undefined} onClick={() => void save()}>Save figures</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Month" className="sm:col-span-2"><Select value={month} onChange={(e) => { setMonth(e.target.value); setRevenue(String(at(e.target.value)?.revenue ?? '')); setUnits(String(at(e.target.value)?.unitsSold ?? '')); }}>{months.map((m) => <option key={m} value={m}>{monthLabel(m, true)}</option>)}</Select></Field>
        <Field label="Total sales (₹)" error={err.revenue} required><Input value={revenue} onChange={(e) => setRevenue(e.target.value.replace(/\D/g, '').slice(0, 13))} invalid={!!err.revenue} inputMode="numeric" /></Field>
        <Field label="Vehicles sold" error={err.units} required><Input value={units} onChange={(e) => setUnits(e.target.value.replace(/\D/g, '').slice(0, 5))} invalid={!!err.units} inputMode="numeric" /></Field>
        <InfoNote className="sm:col-span-2">These figures replace the saved total of the month. Sales recorded afterwards are added to them.</InfoNote>
        {err.form && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{err.form}</p>}
      </div>
    </Modal>
  );
}
