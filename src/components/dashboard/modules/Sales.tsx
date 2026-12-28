/**
 * Sales, for the owner: "Record a sale", correcting or cancelling one, and "Monthly figures".
 * state.sales is the list of single sales. It is null while the database keeps only monthly totals
 * (supabase/proposed/20261228000029_sales_list.sql not applied yet); the form is then the short one.
 */
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { Vehicle } from '@/types';
import { useStore } from '@/store/AppStore';
import { Button, Field, InfoNote, Input, Modal, Select, Textarea } from '@/components/ui';
import { lastMonths, monthLabel, now, toInputDate } from '@/lib/date';
import { inr } from '@/lib/format';
import { PAYMENT_TYPES, type PaymentType, type Sale, type SaleInput } from '@/services/sales';

const nameOf = (v: Vehicle) => `${v.brand} ${v.model}`;
const spin = <Loader2 size={15} className="animate-spin" />;
const errorOf = (e: unknown) => (e instanceof Error ? e.message : 'Could not save. Please try again.');
const rupeesOnly = (s: string) => s.replace(/\D/g, '').slice(0, 10);

/** Record a sale (with or without a vehicle chosen), or correct one from the list (sale). */
export function RecordSaleModal({ vehicle, sale, onClose }: { vehicle?: Vehicle; sale?: Sale; onClose: () => void }) {
  const { state, actions } = useStore();
  const full = state.sales !== null;
  const today = toInputDate(now().toISOString());
  const stock = state.vehicles.filter((v) => v.status !== 'sold');
  const [id] = useState(() => sale?.id ?? crypto.randomUUID()); // one id per form, so a repeated save is recognised
  const [vehicleId, setVehicleId] = useState(vehicle?.id ?? '');
  const [other, setOther] = useState(sale?.title ?? '');
  const [price, setPrice] = useState(sale ? String(sale.price) : vehicle ? String(vehicle.price) : '');
  const [received, setReceived] = useState(sale ? String(sale.received) : '');
  const [paymentType, setPaymentType] = useState<PaymentType | ''>(sale?.paymentType ?? '');
  const [date, setDate] = useState(sale?.date ?? today);
  const [customerId, setCustomerId] = useState(sale?.customerId ?? '');
  const [buyer, setBuyer] = useState(sale && !sale.customerId ? sale.buyer : '');
  const [employeeId, setEmployeeId] = useState(sale?.employeeId ?? '');
  const [notes, setNotes] = useState(sale?.notes ?? '');
  const [counted, setCounted] = useState(false);
  const [closeEnquiries, setCloseEnquiries] = useState(true);
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const v = stock.find((x) => x.id === vehicleId);
  const open = sale ? 0 : state.enquiries.filter((e) => customerId && vehicleId && e.customerId === customerId && e.vehicleId === vehicleId && !['converted', 'lost'].includes(e.status)).length;
  const balance = Number(price) - Number(received);
  const save = async () => {
    const e: Record<string, string> = {};
    if (!v && other.trim().length < 2) e.other = sale ? 'Write what was sold' : 'Choose the vehicle, or write what was sold';
    if (!(Number(price) > 0)) e.price = 'Enter the sale price';
    if (full && received === '') e.received = 'Enter the amount received, or 0';
    else if (full && balance < 0) e.received = 'This is more than the sale price';
    if (!date || date > today) e.date = 'Choose today or an earlier date';
    setErr(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    const title = v ? nameOf(v) : other.trim();
    const input: SaleInput = { date, title: v ? `${title} (${v.year})` : title, price: Number(price), received: Number(received), paymentType, customerId, buyer: buyer.trim(), employeeId, notes: notes.trim(), vehicleId: v?.id, inTotals: !counted };
    try {
      if (sale) await actions.updateSale(sale.id, input);
      else await actions.recordSale({ vehicleId: v?.id, title, price: Number(price), date, customerId: customerId || undefined, closeEnquiries, list: full ? { ...input, id } : undefined });
      onClose();
    } catch (x) { setErr({ form: errorOf(x) }); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={sale ? 'Edit sale' : 'Record a sale'} subtitle={sale ? sale.ref : 'Adds the sale to the month\'s total and marks the vehicle as sold'}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="gold" disabled={busy} icon={busy ? spin : undefined} onClick={() => void save()}>{sale ? 'Save changes' : 'Save sale'}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {!sale && <Field label="Vehicle" className="sm:col-span-2">
          <Select value={vehicleId} onChange={(e) => { setVehicleId(e.target.value); const x = stock.find((y) => y.id === e.target.value); setPrice(x ? String(x.price) : ''); }}>
            <option value="">Not listed on the website</option>
            {stock.map((x) => <option key={x.id} value={x.id}>{nameOf(x)} · {x.year} · {inr(x.price)}</option>)}
          </Select>
        </Field>}
        {!v && <Field label="What was sold" error={err.other} required className="sm:col-span-2"><Input value={other} onChange={(e) => setOther(e.target.value)} invalid={!!err.other} placeholder="e.g. Mahindra 575 DI, 2021" maxLength={120} /></Field>}
        <Field label="Sale price (₹)" error={err.price} required><Input value={price} onChange={(e) => setPrice(rupeesOnly(e.target.value))} invalid={!!err.price} inputMode="numeric" /></Field>
        <Field label="Sale date" error={err.date} required><Input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} invalid={!!err.date} /></Field>
        {full && <>
          <Field label="Received so far (₹)" error={err.received} hint={price && received !== '' && balance >= 0 ? (balance ? `Balance to pay: ${inr(balance)}` : 'Fully paid') : undefined} required><Input value={received} onChange={(e) => setReceived(rupeesOnly(e.target.value))} invalid={!!err.received} inputMode="numeric" /></Field>
          <Field label="Payment type"><Select value={paymentType} onChange={(e) => setPaymentType(e.target.value as PaymentType)}><option value="">Not recorded</option>{PAYMENT_TYPES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</Select></Field>
        </>}
        <Field label="Buyer (optional)" hint="Only you and staff who look after this customer can see it" className="sm:col-span-2">
          <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}><option value="">{full ? 'Not in the customer list' : 'Not recorded'}</option>{state.customers.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.phone}</option>)}</Select>
        </Field>
        {full && <>
          {!customerId && <Field label="Buyer’s name (optional)"><Input value={buyer} onChange={(e) => setBuyer(e.target.value)} maxLength={120} /></Field>}
          <Field label="Sold by"><Select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}><option value="">Not recorded</option>{state.employees.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.code}</option>)}</Select></Field>
          <Field label="Notes (optional)" className="sm:col-span-2"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={1000} /></Field>
          {!sale && <label className="flex min-h-11 items-center gap-2.5 text-sm sm:col-span-2"><input type="checkbox" checked={counted} onChange={(e) => setCounted(e.target.checked)} className="h-5 w-5 accent-[#073B32]" />This is an older sale that is already in the monthly figures</label>}
        </>}
        {open > 0 && <label className="flex min-h-11 items-center gap-2.5 text-sm sm:col-span-2"><input type="checkbox" checked={closeEnquiries} onChange={(e) => setCloseEnquiries(e.target.checked)} className="h-5 w-5 accent-[var(--color-navy,#073B32)]" />Mark this buyer’s enquiry about the vehicle as converted</label>}
        <InfoNote className="sm:col-span-2">{!full ? 'To correct a mistake later, use “Edit monthly figures” on the Overview page, and change the vehicle’s status on this page.' : sale ? 'A new price or date also corrects the monthly figures.' : 'To correct a mistake or add a payment later, open the Sales page.'}</InfoNote>
        {err.form && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{err.form}</p>}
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
