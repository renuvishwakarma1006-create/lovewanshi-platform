import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FileSearch, Loader2, Lock } from 'lucide-react';
import { Button, Field, Input } from '@/components/ui';
import { ErrorBlock, TrackedBookingView } from '@/components/service/ServiceUi';
import { errMessage, trackBooking, type TrackedBooking } from '@/services/serviceCentre';
import { isValidMobile } from '@/lib/format';

export default function ServiceTrack() {
  const [params] = useSearchParams();
  const [ref, setRef] = useState(params.get('ref') ?? '');
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState<{ ref?: string; phone?: string }>({});
  const [busy, setBusy] = useState(false);
  const [serverErr, setServerErr] = useState('');
  const [data, setData] = useState<TrackedBooking | null>(null);
  const cleanPhone = phone.replace(/\D/g, '').slice(-10);

  const lookup = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const er: typeof errors = {};
    if (!/^SB-[A-Z0-9]{6}$/i.test(ref.trim())) er.ref = 'Booking IDs look like SB-7K3M9Q';
    if (!isValidMobile(phone)) er.phone = 'Enter the 10-digit mobile number used for the booking';
    setErrors(er); if (Object.keys(er).length) return;
    setBusy(true); setServerErr('');
    try { setData(await trackBooking(ref, cleanPhone)); } catch (x) { setData(null); setServerErr(errMessage(x)); } finally { setBusy(false); }
  };

  return (
    <section className="bg-surface-muted pb-20">
      <div className="container-x max-w-4xl pt-10">
        <p className="font-caps inline-flex items-center gap-3 text-[12px] text-gold-700"><span className="h-px w-10 bg-gold-500" />Service tracking</p>
        <h1 className="mt-2 text-[38px] leading-tight sm:text-[48px]">Track your <span className="font-elegant italic">service</span></h1>
        <p className="mt-2 text-ink-soft">Enter your booking ID and the mobile number used for the booking.</p>

        {!data && (
          <form noValidate onSubmit={lookup} className="mt-8 grid gap-4 rounded-[22px] border border-line bg-white p-5 shadow-card sm:grid-cols-[1fr_1fr_auto] sm:items-start sm:p-6">
            <Field label="Booking ID" required error={errors.ref}><Input value={ref} onChange={(e) => setRef(e.target.value.toUpperCase())} placeholder="SB-XXXXXX" invalid={!!errors.ref} autoCapitalize="characters" data-no-translate /></Field>
            <Field label="Mobile number" required error={errors.phone}><Input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="98XXX XXXXX" invalid={!!errors.phone} /></Field>
            <Button type="submit" variant="gold" className="sm:mt-[26px]" disabled={busy}>{busy ? <Loader2 size={15} className="animate-spin" /> : <FileSearch size={15} />}Track</Button>
            <p className="flex items-center gap-1.5 text-[12px] text-ink-faint sm:col-span-3"><Lock size={12} />Details are shown only when the booking ID and mobile number match. Signed-in customers see all their bookings under <Link to="/app/customer/service" className="underline">My account</Link>.</p>
          </form>
        )}
        {serverErr && <div className="mt-6"><ErrorBlock message={serverErr} /></div>}
        {data && (
          <div className="mt-8">
            <TrackedBookingView data={data} phone={cleanPhone} onChanged={() => void lookup()} />
            <button type="button" className="mt-6 text-sm text-ink-soft underline" onClick={() => { setData(null); setPhone(''); }}>Track another booking</button>
          </div>
        )}
      </div>
    </section>
  );
}
