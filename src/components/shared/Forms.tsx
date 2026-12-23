import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Gem, IndianRupee, Loader2, Lock, Phone, Send, User } from 'lucide-react';
import { Button, Field, Input, Select, Stars, Textarea } from '@/components/ui';
import { useForm, required, mobile, positive } from './useForm';
import { useStore } from '@/store/AppStore';
import { useI18n } from '@/i18n/I18nProvider';
import { CATEGORIES, LOCATIONS, vehicleName } from '@/data/catalog';
import type { Review, Vehicle, VehicleCategory } from '@/types';
import { cn, inr } from '@/lib/format';
import { daysAhead, toInputDate } from '@/lib/date';
import { isLive } from '@/lib/mode';
import { FinanceEnquiryForm } from '@/components/finance/EnquiryForm';

function useDefaults() {
  const { state } = useStore();
  const s = state.session;
  const c = s?.role === 'customer' ? state.customers.find((x) => x.id === s.userId) : undefined;
  return { name: c?.name ?? s?.name ?? '', phone: (c?.phone ?? s?.phone ?? '').replace(/\D/g, '').slice(-10), location: c?.location ?? 'Bawdikheda', loggedIn: s?.role === 'customer' };
}

/** Shared submit state for forms whose action may hit the server (live mode). */
function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : 'Could not submit. Please try again.'); } finally { setBusy(false); }
  };
  return { busy, error, run };
}
function SubmitError({ text }: { text: string }) {
  if (!text) return null;
  return <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700"><AlertCircle size={16} className="mt-0.5 shrink-0" />{text}</p>;
}
const spin = (busy: boolean, icon: React.ReactNode) => (busy ? <Loader2 size={16} className="animate-spin" /> : icon);

export function SuccessPanel({ title, id, text, children }: { title: string; id: string; text: string; children?: ReactNode }) {
  const d = useDefaults();
  const { live } = useStore();
  return (
    <div className="flex flex-col items-center py-6 text-center animate-fadeUp">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"><CheckCircle2 size={30} /></span>
      <h3 className="mt-4 font-display text-xl font-semibold">{title}</h3>
      <p className="mt-1 text-sm text-ink-soft">Reference ID <b className="font-mono text-ink">{id}</b></p>
      <p className="mt-3 max-w-sm text-sm text-ink-faint">{text}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {d.loggedIn ? <Link to="/app/customer" className="btn btn-md btn-navy">Track in my dashboard</Link> : <Link to="/signup" className="btn btn-md btn-navy">Create account to track</Link>}
        {children}
      </div>
      {!live && <p className="mt-4 text-[11px] text-ink-faint">Demo mode — no SMS or bank request is actually sent.</p>}
    </div>
  );
}

// ---------------- Vehicle enquiry ----------------
export function EnquiryForm({ vehicle, compact, onDone }: { vehicle?: Vehicle; compact?: boolean; onDone?: (id: string) => void }) {
  const { actions, inviteReview } = useStore();
  const { t } = useI18n();
  const d = useDefaults();
  const [done, setDone] = useState<string | null>(null);
  const f = useForm(
    { name: d.name, phone: d.phone, location: d.location, type: 'purchase', message: vehicle ? `I am interested in the ${vehicleName(vehicle)}. Please share the best price.` : '' },
    { name: required(t('form.required')), phone: mobile(t('form.mobileInvalid')), message: required(t('form.required')) },
  );
  const sub = useSubmit();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.validate()) return;
    void sub.run(async () => {
      const id = await actions.addEnquiry({ customerName: f.values.name, phone: f.values.phone, location: f.values.location, type: f.values.type as 'purchase', message: f.values.message, vehicleId: vehicle?.id, category: vehicle?.category, budget: vehicle?.price });
      setDone(id);
      onDone?.(id);
      inviteReview({ topic: 'purchase', reason: 'Thanks for your enquiry! How was your experience browsing our vehicles?' });
    });
  };
  if (done) return <SuccessPanel title="Enquiry sent successfully" id={done} text="Our sales executive will call you within 30 minutes during business hours." />;
  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className={compact ? 'grid gap-4' : 'grid gap-4 sm:grid-cols-2'}>
        <Field label={t('common.name')} error={f.errors.name} required><Input value={f.values.name} onChange={f.set('name')} invalid={!!f.errors.name} placeholder="e.g. Ramesh Patel" autoComplete="name" /></Field>
        <Field label={t('common.mobile')} error={f.errors.phone} required><Input value={f.values.phone} onChange={f.set('phone')} invalid={!!f.errors.phone} placeholder="98XXX XXXXX" inputMode="numeric" maxLength={10} leading={<span className="text-xs font-semibold">+91</span>} /></Field>
      </div>
      <div className={compact ? 'grid gap-4' : 'grid gap-4 sm:grid-cols-2'}>
        <Field label="I want to"><Select value={f.values.type} onChange={f.set('type')}><option value="purchase">Buy this vehicle</option><option value="finance">Get finance</option><option value="sell">Exchange my old vehicle</option><option value="general">Book a visit / test drive</option></Select></Field>
        <Field label={t('common.location')}><Select value={f.values.location} onChange={f.set('location')}>{LOCATIONS.map((l) => <option key={l}>{l}</option>)}</Select></Field>
      </div>
      <Field label={t('common.message')} error={f.errors.message} required><Textarea value={f.values.message} onChange={f.set('message')} invalid={!!f.errors.message} rows={3} /></Field>
      <SubmitError text={sub.error} />
      <Button type="submit" variant="gold" size="lg" disabled={sub.busy} icon={spin(sub.busy, <Send size={16} />)}>{t('common.enquire')}</Button>
    </form>
  );
}

// ---------------- Finance ----------------
/** Live: the common finance enquiry (multiple partners, consent, no approval implied). Demo: the original sample form. */
export function FinanceForm({ vehicle, onDone, partnerId }: { vehicle?: Vehicle; onDone?: () => void; partnerId?: string }) {
  return isLive ? <FinanceEnquiryForm vehicle={vehicle} onDone={onDone} partnerId={partnerId} /> : <DemoFinanceForm vehicle={vehicle} onDone={onDone} />;
}
function DemoFinanceForm({ vehicle, onDone }: { vehicle?: Vehicle; onDone?: () => void }) {
  const { actions, inviteReview, state } = useStore();
  const { t } = useI18n();
  const d = useDefaults();
  const [done, setDone] = useState<string | null>(null);
  const f = useForm(
    {
      name: d.name, phone: d.phone, category: (vehicle?.category ?? 'tractor') as string, model: vehicle ? vehicleName(vehicle) : '', price: vehicle ? String(vehicle.price) : '',
      loan: vehicle ? String(Math.round((vehicle.price * 0.8) / 10000) * 10000) : '', bank: 'b1', employment: '', location: d.location, info: '',
    },
    {
      name: required(t('form.required')), phone: mobile(t('form.mobileInvalid')), model: required(t('form.required')), price: positive(),
      loan: (v, all) => (!(Number(v) > 0) ? 'Enter a valid amount' : Number(v) > Number(all.price) ? 'Loan cannot exceed vehicle price' : undefined),
      employment: required(t('form.required')),
    },
  );
  const models = state.vehicles.filter((v) => v.category === f.values.category);
  const banks = state.banks.filter((b) => b.products.some((p) => p !== 'Gold loan'));
  const bankId = banks.some((b) => b.id === f.values.bank) ? f.values.bank : banks[0]?.id ?? '';
  const sub = useSubmit();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.validate()) return;
    void sub.run(async () => {
      const id = await actions.addFinanceApp({
        customerName: f.values.name, phone: f.values.phone, location: f.values.location, vehicleCategory: f.values.category as VehicleCategory, vehicleName: f.values.model,
        vehiclePrice: Number(f.values.price), loanAmount: Number(f.values.loan), bankId, employment: f.values.employment, info: f.values.info,
      });
      setDone(id);
      onDone?.();
      inviteReview({ topic: 'finance', reason: 'Your finance application is submitted. Tell us how easy the process was.' });
    });
  };
  if (done) return <SuccessPanel title="Finance application submitted" id={done} text={`Your application has been shared with ${state.banks.find((b) => b.id === bankId)?.name ?? 'our partner bank'}. Track every step — review, documents, approval — from your dashboard.`} />;
  const ltv = Number(f.values.price) ? Math.round((Number(f.values.loan) / Number(f.values.price)) * 100) : 0;
  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('common.name')} error={f.errors.name} required><Input value={f.values.name} onChange={f.set('name')} invalid={!!f.errors.name} placeholder="As per Aadhaar" /></Field>
        <Field label={t('common.mobile')} error={f.errors.phone} required><Input value={f.values.phone} onChange={f.set('phone')} invalid={!!f.errors.phone} inputMode="numeric" maxLength={10} leading={<span className="text-xs font-semibold">+91</span>} placeholder="98XXX XXXXX" /></Field>
        <Field label="Vehicle category"><Select value={f.values.category} onChange={(e) => { f.set('category')(e); f.setValues((s) => ({ ...s, category: e.target.value, model: '', price: '' })); }}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.en}</option>)}</Select></Field>
        <Field label="Vehicle model" error={f.errors.model} required>
          <Select value={f.values.model} invalid={!!f.errors.model} onChange={(e) => { const v = models.find((m) => vehicleName(m) === e.target.value); f.setValues((s) => ({ ...s, model: e.target.value, price: v ? String(v.price) : s.price, loan: v ? String(Math.round((v.price * 0.8) / 10000) * 10000) : s.loan })); }}>
            <option value="">Select model</option>
            {models.map((m) => <option key={m.id} value={vehicleName(m)}>{vehicleName(m)} ({m.condition === 'new' ? 'New' : `Used ${m.year}`})</option>)}
            <option value="Other (not listed)">Other (not listed)</option>
          </Select>
        </Field>
        <Field label="Vehicle price (₹)" error={f.errors.price} required><Input value={f.values.price} onChange={f.set('price')} invalid={!!f.errors.price} inputMode="numeric" placeholder="e.g. 735000" /></Field>
        <Field label="Required loan amount (₹)" error={f.errors.loan} required hint={ltv ? `${ltv}% of vehicle value · approx. EMI ${inr(Math.round(Number(f.values.loan) * 0.0207))}/mo for 5 yrs` : undefined}><Input value={f.values.loan} onChange={f.set('loan')} invalid={!!f.errors.loan} inputMode="numeric" /></Field>
        <Field label="Preferred bank" hint={banks.length ? undefined : 'Bank partners are being added — please call us.'}><Select value={bankId} onChange={f.set('bank')} disabled={!banks.length}>{banks.map((b) => <option key={b.id} value={b.id}>{b.name} · {b.rate}</option>)}</Select></Field>
        <Field label={t('common.location')}><Select value={f.values.location} onChange={f.set('location')}>{LOCATIONS.map((l) => <option key={l}>{l}</option>)}</Select></Field>
      </div>
      <Field label="Employment / business details" error={f.errors.employment} required><Input value={f.values.employment} onChange={f.set('employment')} invalid={!!f.errors.employment} placeholder="e.g. Farmer — 10 acres, or Transport business" /></Field>
      <Field label="Additional information"><Textarea value={f.values.info} onChange={f.set('info')} rows={2} placeholder="Existing loans, preferred tenure, down payment…" /></Field>
      <SubmitError text={sub.error} />
      <Button type="submit" variant="gold" size="lg" disabled={sub.busy || !bankId} icon={spin(sub.busy, <Send size={16} />)}>{t('common.applyNow')}</Button>
    </form>
  );
}

// ---------------- Service ----------------
export function ServiceForm({ onDone }: { onDone?: () => void }) {
  const { actions } = useStore();
  const { t } = useI18n();
  const d = useDefaults();
  const [done, setDone] = useState<string | null>(null);
  const f = useForm(
    { name: d.name, phone: d.phone, type: 'tractor', brand: '', model: '', requirement: 'Periodic service', date: toInputDate(daysAhead(2)), location: d.location, notes: '' },
    { name: required(t('form.required')), phone: mobile(t('form.mobileInvalid')), brand: required(t('form.required')), model: required(t('form.required')), date: (v) => (!v ? 'Choose a date' : v < toInputDate(daysAhead(0)) ? 'Date cannot be in the past' : undefined) },
  );
  const sub = useSubmit();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.validate()) return;
    void sub.run(async () => {
      const id = await actions.addServiceRequest({ customerName: f.values.name, phone: f.values.phone, vehicleType: f.values.type as VehicleCategory, brand: f.values.brand, model: f.values.model, requirement: f.values.requirement, preferredDate: f.values.date, location: f.values.location, notes: f.values.notes });
      setDone(id);
      onDone?.();
    });
  };
  if (done) return <SuccessPanel title="Service appointment requested" id={done} text={`We will confirm your slot for ${new Date(f.values.date).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })} by phone.`} />;
  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('common.name')} error={f.errors.name} required><Input value={f.values.name} onChange={f.set('name')} invalid={!!f.errors.name} /></Field>
        <Field label="Contact number" error={f.errors.phone} required><Input value={f.values.phone} onChange={f.set('phone')} invalid={!!f.errors.phone} inputMode="numeric" maxLength={10} leading={<span className="text-xs font-semibold">+91</span>} /></Field>
        <Field label="Vehicle type"><Select value={f.values.type} onChange={f.set('type')}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.en}</option>)}</Select></Field>
        <Field label="Vehicle brand" error={f.errors.brand} required><Input value={f.values.brand} onChange={f.set('brand')} invalid={!!f.errors.brand} placeholder="e.g. Mahindra" /></Field>
        <Field label="Vehicle model" error={f.errors.model} required><Input value={f.values.model} onChange={f.set('model')} invalid={!!f.errors.model} placeholder="e.g. 575 DI" /></Field>
        <Field label="Service requirement"><Select value={f.values.requirement} onChange={f.set('requirement')}>{['Periodic service', 'Engine repair', 'Hydraulic / lift repair', 'Clutch & gearbox', 'Brakes', 'Electrical & battery', 'Tyres & alignment', 'AC service', 'Accident repair', 'Other'].map((r) => <option key={r}>{r}</option>)}</Select></Field>
        <Field label="Preferred appointment date" error={f.errors.date} required><Input type="date" value={f.values.date} onChange={f.set('date')} invalid={!!f.errors.date} min={toInputDate(daysAhead(0))} /></Field>
        <Field label={t('common.location')}><Select value={f.values.location} onChange={f.set('location')}>{LOCATIONS.map((l) => <option key={l}>{l}</option>)}</Select></Field>
      </div>
      <Field label="Additional notes"><Textarea value={f.values.notes} onChange={f.set('notes')} rows={2} placeholder="Describe the issue, or request village pickup…" /></Field>
      <SubmitError text={sub.error} />
      <Button type="submit" variant="gold" size="lg" disabled={sub.busy} icon={spin(sub.busy, <Send size={16} />)}>{t('common.bookService')}</Button>
    </form>
  );
}

// ---------------- Gold loan ----------------
export function GoldForm({ onDone, hero }: { onDone?: () => void; hero?: boolean }) {
  const { actions, state } = useStore();
  const { t } = useI18n();
  const d = useDefaults();
  const [done, setDone] = useState<string | null>(null);
  const f = useForm(
    { name: d.name, phone: d.phone, grams: '', loan: '', bank: 'b6', location: d.location },
    { name: required(t('form.required')), phone: mobile(t('form.mobileInvalid')), grams: positive('Enter approximate grams'), loan: positive() },
  );
  const est = Number(f.values.grams) > 0 ? Math.round(Number(f.values.grams) * 5400) : 0;
  const goldBanks = state.banks.filter((b) => b.products.includes('Gold loan'));
  const bankId = goldBanks.some((b) => b.id === f.values.bank) ? f.values.bank : isLive ? '' : goldBanks[0]?.id ?? '';
  const sub = useSubmit();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.validate()) return;
    void sub.run(async () => {
      const id = await actions.addGoldLead({ name: f.values.name, phone: f.values.phone, goldGrams: Number(f.values.grams), loanAmount: Number(f.values.loan), bankId, location: f.values.location });
      setDone(id);
      onDone?.();
    });
  };
  if (done) return <SuccessPanel title="Gold loan enquiry received" id={done} text="Our finance desk will call you to schedule a valuation with the selected partner." />;
  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className={cn('grid gap-4', hero ? 'grid-cols-1 gap-3' : 'sm:grid-cols-2')}>
        <Field label={t('common.name')} error={f.errors.name} required><Input value={f.values.name} onChange={f.set('name')} invalid={!!f.errors.name} placeholder={hero ? 'Full name' : undefined} leading={hero ? <User size={16} className="text-navy-700" /> : undefined} /></Field>
        <Field label={t('common.mobile')} error={f.errors.phone} required><Input value={f.values.phone} onChange={f.set('phone')} invalid={!!f.errors.phone} inputMode="numeric" maxLength={10} leading={hero ? <span className="flex items-center gap-1.5 text-xs font-semibold"><Phone size={15} className="text-navy-700" />+91</span> : <span className="text-xs font-semibold">+91</span>} /></Field>
        <Field label="Approximate gold quantity (grams)" error={f.errors.grams} required hint={est && !isLive ? `Indicative eligibility up to ${inr(est)} (demo rate ₹5,400/g, 75% LTV)` : isLive ? 'The lender values the gold and decides the loan amount.' : undefined}><Input value={f.values.grams} onChange={f.set('grams')} invalid={!!f.errors.grams} inputMode="decimal" placeholder="e.g. 40" leading={hero ? <Gem size={16} className="text-gold-600" /> : undefined} /></Field>
        <Field label="Required loan amount (₹)" error={f.errors.loan} required><Input value={f.values.loan} onChange={f.set('loan')} invalid={!!f.errors.loan} inputMode="numeric" placeholder="e.g. 150000" leading={hero ? <IndianRupee size={16} className="text-navy-700" /> : undefined} /></Field>
        <div className={cn('grid gap-3', hero ? 'grid-cols-2' : 'contents')}>
          <Field label="Preferred bank / NBFC"><Select value={bankId} onChange={f.set('bank')} disabled={!isLive && !goldBanks.length}>{isLive && <option value="">Let LOVEWANSHI recommend</option>}{goldBanks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
          <Field label={t('common.location')}><Select value={f.values.location} onChange={f.set('location')}>{LOCATIONS.map((l) => <option key={l}>{l}</option>)}</Select></Field>
        </div>
      </div>
      <SubmitError text={sub.error} />
      {hero ? (
        <>
          <Button type="submit" variant="navy" size="lg" disabled={sub.busy || (!bankId && !isLive)} icon={spin(sub.busy, <Send size={16} />)}>Submit Application</Button>
          <p className="-mt-1 flex items-center justify-center gap-1.5 text-[12px] text-ink-soft"><Lock size={12} />Your information is safe with us</p>
        </>
      ) : (
        <Button type="submit" variant="gold" size="lg" disabled={sub.busy || (!bankId && !isLive)} icon={spin(sub.busy, <Send size={16} />)}>{t('common.submit')}</Button>
      )}
    </form>
  );
}

// ---------------- Review ----------------
export function ReviewForm({ topic = 'general', onDone }: { topic?: Review['topic']; onDone?: () => void }) {
  const { actions, state } = useStore();
  const d = useDefaults();
  const [rating, setRating] = useState(0);
  const [ratingErr, setRatingErr] = useState('');
  const [done, setDone] = useState(false);
  const sub = useSubmit();
  const f = useForm({ name: d.name, location: d.location, topic, text: '' } as Record<string, string>, { name: required(), text: (v) => (v.trim().length < 15 ? 'Please write at least 15 characters' : undefined) });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = f.validate();
    if (!rating) setRatingErr('Please select a rating');
    if (!ok || !rating) return;
    void sub.run(async () => {
      await actions.addReview({ name: f.values.name, location: f.values.location, rating, text: f.values.text, topic: f.values.topic as Review['topic'], customerId: state.session?.role === 'customer' ? state.session.userId : undefined });
      setDone(true);
      onDone?.();
    });
  };
  if (done) return (
    <div className="flex flex-col items-center py-6 text-center animate-fadeUp">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gold-50 text-gold-600"><CheckCircle2 size={30} /></span>
      <h3 className="mt-4 font-display text-xl font-semibold">Thank you for your feedback!</h3>
      <p className="mt-1 max-w-sm text-sm text-ink-faint">Your review will appear on the website once our team approves it.</p>
    </div>
  );
  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <Field label="Your rating" error={ratingErr} required><Stars value={rating} onChange={(v) => { setRating(v); setRatingErr(''); }} size={28} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" error={f.errors.name} required><Input value={f.values.name} onChange={f.set('name')} invalid={!!f.errors.name} /></Field>
        <Field label="Location"><Select value={f.values.location} onChange={f.set('location')}>{LOCATIONS.map((l) => <option key={l}>{l}</option>)}</Select></Field>
      </div>
      <Field label="Feedback about"><Select value={f.values.topic} onChange={f.set('topic')}><option value="purchase">Vehicle purchase</option><option value="service">Service centre</option><option value="finance">Finance assistance</option><option value="gold">Gold loan assistance</option><option value="general">General experience</option></Select></Field>
      <Field label="Your review" error={f.errors.text} required><Textarea value={f.values.text} onChange={f.set('text')} invalid={!!f.errors.text} rows={4} placeholder="Tell others about your experience…" /></Field>
      <SubmitError text={sub.error} />
      <Button type="submit" variant="gold" size="lg" disabled={sub.busy} icon={sub.busy ? <Loader2 size={16} className="animate-spin" /> : undefined}>Submit review</Button>
    </form>
  );
}
