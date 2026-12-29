/** "My profile" of a customer: father's name and full address, kept with their customer record. */
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useStore } from '@/store/AppStore';
import { useScope } from '@/components/dashboard/useScope';
import { Button, Card, Field, Input } from '@/components/ui';
import { DetailFields } from '@/components/dashboard/modules/CustomerDetails';
import { detailValues, pinProblem } from '@/lib/customer';

export function MyDetails() {
  const { state, actions } = useStore();
  const { customer } = useScope();
  const [name, setName] = useState(customer?.name ?? state.session?.name ?? '');
  const [v, setV] = useState(detailValues(customer));
  const [err, setErr] = useState<{ name?: string; pin?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const e = { name: name.trim().length < 2 ? 'Please enter your full name' : undefined, pin: pinProblem(v.pincode) };
    setErr(e);
    if (e.name || e.pin) return;
    setBusy(true);
    try { await actions.saveMyDetails(name, v); } catch (x) { setErr({ form: (x as Error).message }); } finally { setBusy(false); }
  };
  return (
    <Card title="Address and family details" subtitle="Used for your vehicle, finance and service papers. Only you and our team can see them.">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name for your papers" error={err.name} className="sm:col-span-2"><Input value={name} onChange={(e) => setName(e.target.value)} invalid={!!err.name} maxLength={100} autoComplete="name" /></Field>
        <DetailFields values={v} onChange={(k, x) => { setV((s) => ({ ...s, [k]: x })); setErr((e) => ({ ...e, pin: undefined })); }} pinError={err.pin} own />
        {err.form && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{err.form}</p>}
      </div>
      <div className="mt-5 flex justify-end"><Button variant="gold" disabled={busy} icon={busy ? <Loader2 size={15} className="animate-spin" /> : undefined} onClick={() => void save()}>Save address</Button></div>
    </Card>
  );
}
