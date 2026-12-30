/** "Add customer enquiry": staff save a person who came to the office, phoned, or came through someone they know, for any need. */
import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/format';
import { Loader2, UserPlus } from 'lucide-react';
import type { EnquiryType, LeadSource, VehicleCategory } from '@/types';
import { useStore } from '@/store/AppStore';
import { useScope } from '../useScope';
import { Button, Field, Input, Modal, Select, Textarea, Toggle, PlaceInput } from '@/components/ui';
import { mobile, required, useForm } from '@/components/shared/useForm';
import { DetailFields } from './CustomerDetails';
import { CATEGORIES, LOCATIONS, placesIn } from '@/data/catalog';
import { detailValues, pinProblem } from '@/lib/customer';
import { comingDateProblem, fromInputs, now, toInputDate } from '@/lib/date';

const SOURCES: [LeadSource, string][] = [['walk-in', 'Visited the showroom'], ['phone', 'Phone call'], ['whatsapp', 'WhatsApp'], ['referral', 'Referred by someone'], ['facebook', 'Facebook']];
const TYPES: [EnquiryType, string][] = [['purchase', 'Buy a vehicle'], ['sell', 'Sell or exchange a vehicle'], ['finance', 'Vehicle finance'], ['service', 'Service or repair'], ['gold', 'Gold loan'], ['general', 'Something else']];

export function WalkInButton() {
  const { state } = useStore();
  const [open, setOpen] = useState(false);
  if (!state.session || !['owner', 'manager', 'employee'].includes(state.session.role)) return null;
  return (
    <>
      <Button size="md" variant="gold" icon={<UserPlus size={15} />} onClick={() => setOpen(true)}>Add customer enquiry</Button>
      {open && <WalkInModal onClose={() => setOpen(false)} />}
    </>
  );
}

const Part = ({ children, first }: { children: ReactNode; first?: boolean }) => <h3 className={cn('plain text-base font-semibold sm:col-span-2', !first && 'mt-2 border-t border-line/70 pt-4')}>{children}</h3>;

function WalkInModal({ onClose }: { onClose: () => void }) {
  const { state, actions } = useStore();
  const scope = useScope();
  const mine = scope.role === 'employee';
  const team = state.employees.filter((e) => e.status !== 'inactive' && (scope.role === 'owner' || scope.teamIds.includes(e.id)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [d, setD] = useState(detailValues());
  const [promisedOn, setPromisedOn] = useState('');
  const [remind, setRemind] = useState({ on: false, date: '', time: '11:00', action: 'Call customer' });
  const [more, setMore] = useState<{ pin?: string; promised?: string; date?: string; action?: string; employee?: string }>({});
  const today = toInputDate(now().toISOString());
  const f = useForm(
    { name: '', phone: '', location: LOCATIONS[0] as string, source: 'walk-in', type: 'purchase', category: 'tractor', vehicleId: '', budget: '', employeeId: '', message: '' },
    { name: (v) => (v.trim().length < 2 ? 'Enter the customer’s name' : undefined), phone: mobile(), message: required('Write what the customer needs'),
      // a manager sees only customers of the own team, so the customer must belong to someone in it
      ...(scope.role === 'manager' ? { employeeId: required('Choose who will look after this customer') } : {}) },
  );
  const v = f.values;
  const save = async () => {
    const dueAt = remind.on && remind.date ? fromInputs(remind.date, remind.time) : '';
    const m = { pin: pinProblem(d.pincode), promised: comingDateProblem(promisedOn), date: remind.on && !dueAt ? 'Pick a date' : dueAt && comingDateProblem(remind.date) ? comingDateProblem(remind.date) : dueAt && new Date(dueAt) < now() ? 'Choose a time that is still to come' : undefined,
      action: remind.on && !remind.action.trim() ? 'What should happen next?' : undefined, employee: remind.on && !mine && !v.employeeId ? 'Choose who will be reminded' : undefined };
    setMore(m);
    if (!f.validate() || m.pin || m.promised || m.date || m.action || m.employee) { setError('Please check the boxes marked in red.'); return; }
    setBusy(true); setError('');
    try {
      await actions.addWalkIn({ name: v.name, phone: v.phone, location: v.location, source: v.source as LeadSource, type: v.type as EnquiryType, category: v.category as VehicleCategory, message: v.message.slice(0, 2000),
        vehicleId: v.vehicleId || undefined, budget: v.budget ? Number(v.budget) : undefined, employeeId: mine ? scope.uid : v.employeeId || undefined,
        details: d, promisedOn: promisedOn || undefined, reminder: dueAt ? { dueAt, nextAction: remind.action.trim() } : undefined });
      onClose();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save. Please try again.'); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} size="lg" title="Add customer enquiry" subtitle="For customers at the office, on the phone or on WhatsApp, for any vehicle, finance, service or gold loan"
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="gold" disabled={busy} icon={busy ? <Loader2 size={15} className="animate-spin" /> : undefined} onClick={() => void save()}>Save enquiry</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Part first>Customer</Part>
        <Field label="Customer name" error={f.errors.name} required><Input value={v.name} onChange={f.set('name')} invalid={!!f.errors.name} maxLength={100} autoComplete="off" /></Field>
        <Field label="Mobile number" error={f.errors.phone} required hint="An existing customer with this number is found automatically"><Input value={v.phone} onChange={f.set('phone')} invalid={!!f.errors.phone} inputMode="numeric" maxLength={10} autoComplete="off" leading={<span className="text-xs font-semibold">+91</span>} /></Field>
        <Field label="How did they contact you?"><Select value={v.source} onChange={f.set('source')}>{SOURCES.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</Select></Field>
        <Field label="Location"><PlaceInput value={v.location} onChange={f.set('location')} places={placesIn(state.customers)} /></Field>
        <Part>Father’s name and address</Part>
        <DetailFields values={d} onChange={(k, x) => { setD((s) => ({ ...s, [k]: x })); setMore((s) => ({ ...s, pin: undefined })); }} pinError={more.pin} />
        <Part>What they need</Part>
        <Field label="What do they need?"><Select value={v.type} onChange={f.set('type')}>{TYPES.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</Select></Field>
        <Field label="Vehicle type"><Select value={v.category} onChange={f.set('category')}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.en}</option>)}</Select></Field>
        <Field label="Vehicle from our stock (optional)"><Select value={v.vehicleId} onChange={f.set('vehicleId')}><option value="">None</option>{state.vehicles.filter((x) => x.status !== 'sold').map((x) => <option key={x.id} value={x.id}>{x.brand} {x.model} · {x.year}</option>)}</Select></Field>
        <Field label="Budget (₹, optional)"><Input value={v.budget} onChange={(e) => f.set('budget')({ target: { value: e.target.value.replace(/\D/g, '').slice(0, 9) } })} inputMode="numeric" /></Field>
        {!mine && <Field label="Employee responsible" error={f.errors.employeeId ?? more.employee} required={scope.role === 'manager' || remind.on} className="sm:col-span-2" hint={scope.role === 'owner' ? 'Left empty: an existing customer stays with their employee; a new one waits for you to assign them' : undefined}>
          <Select value={v.employeeId} onChange={(e) => { f.set('employeeId')(e); setMore((s) => ({ ...s, employee: undefined })); }}><option value="">Not chosen</option>{team.map((e) => <option key={e.id} value={e.id}>{e.name} · {e.code}</option>)}</Select></Field>}
        <Field label="What did they ask for?" error={f.errors.message} required className="sm:col-span-2"><Textarea value={v.message} onChange={f.set('message')} invalid={!!f.errors.message} rows={3} placeholder="e.g. Looking for a used 45–50 HP tractor, will visit again on Saturday" /></Field>
        <Part>What they promised</Part>
        <Field label="Date they said they will come, decide or pay (optional)" className="sm:col-span-2" error={more.promised} hint={promisedOn ? undefined : 'Choosing a date also switches on a reminder for that day'}>
          <Input type="date" value={promisedOn} min={today} invalid={!!more.promised} onChange={(e) => { const x = e.target.value; setPromisedOn(x); setMore((s) => ({ ...s, promised: undefined, date: undefined })); if (x) setRemind((r) => ({ ...r, on: true, date: x })); }} /></Field>
        <div className="flex items-center gap-3 sm:col-span-2"><Toggle checked={remind.on} onChange={(on) => setRemind((r) => ({ ...r, on, date: r.date || promisedOn }))} label="Set a reminder" /><span className="text-sm font-medium">Set a reminder</span></div>
        {remind.on && <>
          <Field label="Reminder date" error={more.date} required><Input type="date" value={remind.date} min={today} invalid={!!more.date} onChange={(e) => { setRemind({ ...remind, date: e.target.value }); setMore((s) => ({ ...s, date: undefined })); }} /></Field>
          <Field label="Reminder time"><Input type="time" value={remind.time} onChange={(e) => setRemind({ ...remind, time: e.target.value })} /></Field>
          <Field label="What to do" error={more.action} required className="sm:col-span-2" hint={mine ? 'You will see it under Follow-ups' : 'The employee you chose sees it under Follow-ups'}><Input value={remind.action} maxLength={200} invalid={!!more.action} onChange={(e) => { setRemind({ ...remind, action: e.target.value }); setMore((s) => ({ ...s, action: undefined })); }} /></Field>
        </>}
        {error && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{error}</p>}
      </div>
    </Modal>
  );
}
