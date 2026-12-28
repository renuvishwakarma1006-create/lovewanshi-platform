/** "Add customer enquiry": staff save a person who visited the showroom, phoned, or came through someone they know. */
import { useState } from 'react';
import { Loader2, UserPlus } from 'lucide-react';
import type { EnquiryType, LeadSource, VehicleCategory } from '@/types';
import { useStore } from '@/store/AppStore';
import { useScope } from '../useScope';
import { Button, Field, Input, Modal, Select, Textarea } from '@/components/ui';
import { mobile, required, useForm } from '@/components/shared/useForm';
import { CATEGORIES, LOCATIONS } from '@/data/catalog';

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

function WalkInModal({ onClose }: { onClose: () => void }) {
  const { state, actions } = useStore();
  const scope = useScope();
  const mine = scope.role === 'employee';
  const team = state.employees.filter((e) => e.status !== 'inactive' && (scope.role === 'owner' || scope.teamIds.includes(e.id)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const f = useForm(
    { name: '', phone: '', location: LOCATIONS[0] as string, source: 'walk-in', type: 'purchase', category: 'tractor', vehicleId: '', budget: '', employeeId: '', message: '' },
    { name: (v) => (v.trim().length < 2 ? 'Enter the customer’s name' : undefined), phone: mobile(), message: required('Write what the customer needs'),
      // a manager sees only customers of the own team, so the customer must belong to someone in it
      ...(scope.role === 'manager' ? { employeeId: required('Choose who will look after this customer') } : {}) },
  );
  const v = f.values;
  const save = async () => {
    if (!f.validate()) return;
    setBusy(true); setError('');
    try {
      await actions.addWalkIn({ name: v.name, phone: v.phone, location: v.location, source: v.source as LeadSource, type: v.type as EnquiryType, category: v.category as VehicleCategory, message: v.message.slice(0, 2000),
        vehicleId: v.vehicleId || undefined, budget: v.budget ? Number(v.budget) : undefined, employeeId: mine ? scope.uid : v.employeeId || undefined });
      onClose();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save. Please try again.'); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} size="lg" title="Add customer enquiry" subtitle="For customers who visited, phoned or wrote to you"
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="gold" disabled={busy} icon={busy ? <Loader2 size={15} className="animate-spin" /> : undefined} onClick={() => void save()}>Save enquiry</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Customer name" error={f.errors.name} required><Input value={v.name} onChange={f.set('name')} invalid={!!f.errors.name} maxLength={100} autoComplete="off" /></Field>
        <Field label="Mobile number" error={f.errors.phone} required hint="An existing customer with this number is found automatically"><Input value={v.phone} onChange={f.set('phone')} invalid={!!f.errors.phone} inputMode="numeric" maxLength={10} autoComplete="off" leading={<span className="text-xs font-semibold">+91</span>} /></Field>
        <Field label="How did they contact you?"><Select value={v.source} onChange={f.set('source')}>{SOURCES.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</Select></Field>
        <Field label="Location"><Select value={v.location} onChange={f.set('location')}>{LOCATIONS.map((l) => <option key={l}>{l}</option>)}</Select></Field>
        <Field label="What do they need?"><Select value={v.type} onChange={f.set('type')}>{TYPES.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</Select></Field>
        <Field label="Vehicle type"><Select value={v.category} onChange={f.set('category')}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.en}</option>)}</Select></Field>
        <Field label="Vehicle from our stock (optional)"><Select value={v.vehicleId} onChange={f.set('vehicleId')}><option value="">None</option>{state.vehicles.filter((x) => x.status !== 'sold').map((x) => <option key={x.id} value={x.id}>{x.brand} {x.model} · {x.year}</option>)}</Select></Field>
        <Field label="Budget (₹, optional)"><Input value={v.budget} onChange={(e) => f.set('budget')({ target: { value: e.target.value.replace(/\D/g, '').slice(0, 9) } })} inputMode="numeric" /></Field>
        {!mine && <Field label="Employee responsible" error={f.errors.employeeId} required={scope.role === 'manager'} className="sm:col-span-2" hint={scope.role === 'owner' ? 'Left empty: an existing customer stays with their employee; a new one waits for you to assign them' : undefined}>
          <Select value={v.employeeId} onChange={f.set('employeeId')}><option value="">Not chosen</option>{team.map((e) => <option key={e.id} value={e.id}>{e.name} · {e.code}</option>)}</Select></Field>}
        <Field label="What did they ask for?" error={f.errors.message} required className="sm:col-span-2"><Textarea value={v.message} onChange={f.set('message')} invalid={!!f.errors.message} rows={3} placeholder="e.g. Looking for a used 45–50 HP tractor, will visit again on Saturday" /></Field>
        {error && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{error}</p>}
      </div>
    </Modal>
  );
}
