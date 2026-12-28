/**
 * Sales, for the owner: "Record a sale" and "Monthly figures". The website keeps monthly totals (month, sales value, units),
 * which the "Monthly business performance" chart shows; there is no separate list of single sales.
 */
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { Vehicle } from '@/types';
import { useStore } from '@/store/AppStore';
import { Button, Field, InfoNote, Input, Modal, Select } from '@/components/ui';
import { lastMonths, monthLabel, now, toInputDate } from '@/lib/date';
import { inr } from '@/lib/format';

const nameOf = (v: Vehicle) => `${v.brand} ${v.model}`;
const spin = <Loader2 size={15} className="animate-spin" />;
const errorOf = (e: unknown) => (e instanceof Error ? e.message : 'Could not save. Please try again.');

export function RecordSaleModal({ vehicle, onClose }: { vehicle?: Vehicle; onClose: () => void }) {
  const { state, actions } = useStore();
  const today = toInputDate(now().toISOString());
  const stock = state.vehicles.filter((v) => v.status !== 'sold');
  const [vehicleId, setVehicleId] = useState(vehicle?.id ?? '');
  const [other, setOther] = useState('');
  const [price, setPrice] = useState(vehicle ? String(vehicle.price) : '');
  const [date, setDate] = useState(today);
  const [customerId, setCustomerId] = useState('');
  const [closeEnquiries, setCloseEnquiries] = useState(true);
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const v = stock.find((x) => x.id === vehicleId);
  const open = state.enquiries.filter((e) => customerId && vehicleId && e.customerId === customerId && e.vehicleId === vehicleId && !['converted', 'lost'].includes(e.status)).length;
  const save = async () => {
    const e: Record<string, string> = {};
    if (!v && !other.trim()) e.other = 'Choose the vehicle, or write what was sold';
    if (!(Number(price) > 0)) e.price = 'Enter the sale price';
    if (!date || date > today) e.date = 'Choose today or an earlier date';
    setErr(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await actions.recordSale({ vehicleId: v?.id, title: v ? nameOf(v) : other.trim(), price: Number(price), date, customerId: customerId || undefined, closeEnquiries });
      onClose();
    } catch (x) { setErr({ form: errorOf(x) }); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Record a sale" subtitle="Adds the sale to the month's total and marks the vehicle as sold"
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="gold" disabled={busy} icon={busy ? spin : undefined} onClick={() => void save()}>Save sale</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Vehicle" className="sm:col-span-2">
          <Select value={vehicleId} onChange={(e) => { setVehicleId(e.target.value); const x = stock.find((y) => y.id === e.target.value); setPrice(x ? String(x.price) : ''); }}>
            <option value="">Not listed on the website</option>
            {stock.map((x) => <option key={x.id} value={x.id}>{nameOf(x)} · {x.year} · {inr(x.price)}</option>)}
          </Select>
        </Field>
        {!v && <Field label="What was sold" error={err.other} required className="sm:col-span-2"><Input value={other} onChange={(e) => setOther(e.target.value)} invalid={!!err.other} placeholder="e.g. Mahindra 575 DI, 2021" maxLength={120} /></Field>}
        <Field label="Sale price (₹)" error={err.price} required><Input value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, '').slice(0, 10))} invalid={!!err.price} inputMode="numeric" /></Field>
        <Field label="Sale date" error={err.date} required><Input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} invalid={!!err.date} /></Field>
        <Field label="Buyer (optional)" hint="Only you and staff who look after this customer can see it" className="sm:col-span-2">
          <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}><option value="">Not recorded</option>{state.customers.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.phone}</option>)}</Select>
        </Field>
        {open > 0 && <label className="flex min-h-11 items-center gap-2.5 text-sm sm:col-span-2"><input type="checkbox" checked={closeEnquiries} onChange={(e) => setCloseEnquiries(e.target.checked)} className="h-5 w-5 accent-[var(--color-navy,#073B32)]" />Mark this buyer’s enquiry about the vehicle as converted</label>}
        <InfoNote className="sm:col-span-2">To correct a mistake later, use “Edit monthly figures” on the Overview page, and change the vehicle’s status on this page.</InfoNote>
        {err.form && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{err.form}</p>}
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
