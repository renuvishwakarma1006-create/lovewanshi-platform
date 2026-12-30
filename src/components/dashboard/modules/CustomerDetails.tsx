/** Father's name and full address of a customer: one card and one form, used wherever staff open a customer. */
import { useEffect, useState } from 'react';
import { Loader2, MapPinHouse, Pencil } from 'lucide-react';
import type { Customer } from '@/types';
import { useStore } from '@/store/AppStore';
import { Button, Field, Input, Modal, PlaceInput } from '@/components/ui';
import { InfoRow } from './common';
import { CUSTOMER_FIELDS, detailValues, pinProblem, type CustomerField } from '@/lib/customer';
import { placesIn } from '@/data/catalog';
import { api } from '@/services/live';
import { cn } from '@/lib/format';
import { inTeamOf } from '@/lib/team';

/** The boxes themselves; the form around them keeps the values. */
export function DetailFields({ values, onChange, pinError, own }: { values: Record<CustomerField, string>; onChange: (k: CustomerField, v: string) => void; pinError?: string; /** the customer's own profile */ own?: boolean }) {
  return (
    <>
      {CUSTOMER_FIELDS.filter((f) => !own || !f.team).map((f) => (
        <Field key={f.key} label={f.label} hint={f.hint} className={f.wide ? 'sm:col-span-2' : undefined} error={f.key === 'pincode' ? pinError : undefined}>
          <Input value={values[f.key]} maxLength={f.max} autoComplete="off" invalid={f.key === 'pincode' && !!pinError} inputMode={f.key === 'pincode' ? 'numeric' : undefined}
            onChange={(e) => onChange(f.key, f.key === 'pincode' ? e.target.value.replace(/\D/g, '') : e.target.value)} />
        </Field>
      ))}
    </>
  );
}

/** When an enquiry was sent with another father's name or address than the customer record has, the staff see what was written. */
export function WrittenDetails({ enquiryId, customerId, className }: { enquiryId: string; customerId?: string | null; className?: string }) {
  const { state } = useStore();
  const [d, setD] = useState<Record<string, string | null> | null>(null);
  useEffect(() => { let on = true; api.enquiryDetails(enquiryId).then((x) => on && setD(x)).catch(() => undefined); return () => { on = false; }; }, [enquiryId]);
  const c = state.customers.find((x) => x.id === customerId);
  const other = d ? CUSTOMER_FIELDS.filter((f) => d[f.col] && d[f.col]!.toLowerCase() !== (c?.[f.key] ?? '').toLowerCase()) : [];
  if (!other.length) return null;
  return (
    <section className={cn('rounded-xl border border-gold-300 bg-gold-50 p-4', className)}>
      <p className="mb-1 text-sm font-semibold">Written in this enquiry</p>
      {other.map((f) => <InfoRow key={f.key} label={f.label}><span data-no-translate>{d![f.col]}</span></InfoRow>)}
    </section>
  );
}

/** Shown to the owner, managers and employees only. Nothing is drawn when the customer is outside the signed-in person's records. */
export function CustomerDetails({ customerId, className }: { customerId?: string | null; className?: string }) {
  const { state } = useStore();
  const [edit, setEdit] = useState(false);
  const c = state.customers.find((x) => x.id === customerId);
  if (!c || !['owner', 'manager', 'employee'].includes(state.session?.role ?? '')) return null;
  const emp = state.employees.find((e) => e.id === c.employeeId);
  return (
    <section className={cn('rounded-xl border border-line/80 p-4', className)} aria-label="Customer details">
      <div className="mb-1 flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm font-semibold"><MapPinHouse size={15} className="text-gold-600" />Customer details</p>
        <button type="button" onClick={() => setEdit(true)} className="btn btn-sm btn-outline"><Pencil size={13} />Edit details</button>
      </div>
      {CUSTOMER_FIELDS.map((f) => <InfoRow key={f.key} label={f.label}>{c[f.key] ? <span data-no-translate>{c[f.key]}</span> : '—'}</InfoRow>)}
      <InfoRow label="Handled by">{emp ? <span data-no-translate>{`${emp.name} · ${emp.code}`}</span> : 'Nobody yet'}</InfoRow>
      {edit && <EditCustomerModal c={c} onClose={() => setEdit(false)} />}
    </section>
  );
}

export function EditCustomerModal({ c, onClose }: { c: Customer; onClose: () => void }) {
  const { state, actions } = useStore();
  const [name, setName] = useState(c.name);
  const [location, setLocation] = useState(c.location);
  const [v, setV] = useState(detailValues(c));
  const [err, setErr] = useState<{ name?: string; pin?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const e = { name: name.trim().length < 2 ? 'Enter the customer’s name' : undefined, pin: pinProblem(v.pincode) };
    setErr(e);
    if (e.name || e.pin) return;
    setBusy(true);
    try { await actions.updateCustomer(c.id, { name, location, details: v }); onClose(); } catch (x) { setErr({ form: (x as Error).message }); setBusy(false); }
  };
  const places = placesIn(state.customers);
  return (
    <Modal open onClose={onClose} size="lg" title="Edit customer details" subtitle={c.phone}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="gold" disabled={busy} icon={busy ? <Loader2 size={15} className="animate-spin" /> : undefined} onClick={() => void save()}>Save details</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Customer name" error={err.name} required><Input value={name} onChange={(e) => setName(e.target.value)} invalid={!!err.name} maxLength={100} autoComplete="off" /></Field>
        <Field label="Nearest branch or town"><PlaceInput value={location} onChange={(e) => setLocation(e.target.value)} places={places} /></Field>
        <DetailFields values={v} onChange={(k, x) => { setV((s) => ({ ...s, [k]: x })); setErr((e) => ({ ...e, pin: undefined })); }} pinError={err.pin} />
        {err.form && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{err.form}</p>}
      </div>
    </Modal>
  );
}

/** The owner or a manager gives this client, with everything still open, to another employee. */
export function HandledBySelect({ c }: { c: Customer }) {
  const { state, actions, toast } = useStore();
  const [busy, setBusy] = useState(false);
  const role = state.session?.role;
  const mine = inTeamOf(state.managers, state.session?.userId ?? '');
  const team = state.employees.filter((e) => (e.status !== 'inactive' || e.id === c.employeeId) && (role === 'owner' || mine(e.managerId)));
  if (role !== 'owner' && role !== 'manager') return <>{state.employees.find((e) => e.id === c.employeeId)?.name ?? 'Nobody yet'}</>;
  const move = async (to: string) => {
    if (!to || to === c.employeeId) return;
    setBusy(true);
    try { await actions.moveClients(to, { customerId: c.id }); } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  return (
    <select value={c.employeeId} disabled={busy} onChange={(e) => void move(e.target.value)} className="h-9 max-w-[220px] rounded-md border border-line bg-white px-2.5 text-xs font-semibold" aria-label={`Employee for ${c.name}`}>
      <option value="" disabled>Nobody yet</option>
      {team.map((e) => <option key={e.id} value={e.id}>{e.name} · {e.code}</option>)}
    </select>
  );
}
