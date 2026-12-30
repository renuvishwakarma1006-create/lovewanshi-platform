import { useState, type ReactNode } from 'react';
import type { FinCategory } from '@/services/financePartners';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Gem, IndianRupee, Loader2, Lock, Phone, Send, User } from 'lucide-react';
import { Button, Field, Input, Select, Stars, Textarea, PlaceInput } from '@/components/ui';
import { useForm, required, mobile, positive } from './useForm';
import { useStore } from '@/store/AppStore';
import { useI18n } from '@/i18n/I18nProvider';
import { CATEGORIES, vehicleName } from '@/data/catalog';
import type { Review, Vehicle, VehicleCategory } from '@/types';
import { cn } from '@/lib/format';
import { comingDateProblem, daysAhead, toInputDate } from '@/lib/date';
import { GOLD_CONSENT_TEXT } from '@/lib/privacy';
import { FinanceEnquiryForm } from '@/components/finance/EnquiryForm';
import { AskedFields } from './AskedFields';
import { usePrefill } from './usePrefill';
import { ASKED, askedProblem, askedValues, type AskedField } from '@/lib/customer';

function useDefaults() {
  const { state } = useStore();
  const s = state.session;
  const c = s?.role === 'customer' ? state.customers.find((x) => x.id === s.userId) : undefined;
  return { name: c?.name ?? s?.name ?? '', phone: (c?.phone ?? s?.phone ?? '').replace(/\D/g, '').slice(-10), location: c?.location ?? '', asked: askedValues(c), loggedIn: s?.role === 'customer' };
}

/** Father's name and address inside a form made with useForm: the rules, and the props of the boxes. */
const askedRules = Object.fromEntries(ASKED.map((k) => [k, (v: string) => askedProblem(k, v)])) as Record<AskedField, (v: string) => string | undefined>;
const askedOf = (f: { values: Record<AskedField, string>; errors: Partial<Record<AskedField, string>>; set: (k: AskedField) => (e: { target: { value: string } }) => void }) => ({ values: f.values, errors: f.errors, onChange: (k: AskedField, v: string) => f.set(k)({ target: { value: v } }) });
const detailsOf = (v: Record<AskedField, string>) => Object.fromEntries(ASKED.map((k) => [k, v[k]])) as Record<AskedField, string>;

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
  return (
    <div className="flex flex-col items-center py-6 text-center animate-fadeUp">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 m-check"><CheckCircle2 size={30} /></span>
      <h3 className="mt-4 font-display text-xl font-semibold">{title}</h3>
      <p className="mt-1 text-sm text-ink-soft">Reference ID <b className="font-mono text-ink">{id}</b></p>
      <p className="mt-3 max-w-sm text-sm text-ink-faint">{text}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {d.loggedIn ? <Link to="/app/customer" className="btn btn-md btn-navy">Track in my dashboard</Link> : <Link to="/signup" className="btn btn-md btn-navy">Create account to track</Link>}
        {children}
      </div>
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
    { name: d.name, phone: d.phone, ...d.asked, type: 'purchase', message: vehicle ? `I am interested in the ${vehicleName(vehicle)}. Please share the best price.` : '' },
    { name: required(t('form.required')), phone: mobile(t('form.mobileInvalid')), ...askedRules, message: required(t('form.required')) },
  );
  usePrefill({ name: d.name, phone: d.phone, ...d.asked }, f.setValues);
  const sub = useSubmit();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.validate()) return;
    void sub.run(async () => {
      const id = await actions.addEnquiry({ customerName: f.values.name, phone: f.values.phone, location: f.values.village.trim(), details: detailsOf(f.values), type: f.values.type as 'purchase', message: f.values.message, vehicleId: vehicle?.id, category: vehicle?.category, budget: vehicle?.price });
      setDone(id);
      onDone?.(id);
      inviteReview({ topic: 'purchase', reason: 'Thanks for your enquiry! How was your experience browsing our vehicles?' });
    });
  };
  if (done) return <SuccessPanel title="Enquiry sent successfully" id={done} text="A member of our team will call you back on the number you gave." />;
  return (
    <form onSubmit={submit} className="grid gap-4" noValidate data-lead-form={f.values.type === 'general' && !vehicle ? 'general_enquiry' : 'vehicle_enquiry'}>
      <div className={compact ? 'grid gap-4' : 'grid gap-4 sm:grid-cols-2'}>
        <Field label={t('common.name')} error={f.errors.name} required><Input value={f.values.name} onChange={f.set('name')} invalid={!!f.errors.name} placeholder="e.g. Ramesh Patel" autoComplete="name" /></Field>
        <Field label={t('common.mobile')} error={f.errors.phone} required><Input value={f.values.phone} onChange={f.set('phone')} invalid={!!f.errors.phone} placeholder="98XXX XXXXX" inputMode="numeric" maxLength={10} leading={<span className="text-xs font-semibold">+91</span>} /></Field>
      </div>
      <AskedFields narrow={compact} {...askedOf(f)} />
      <Field label="I want to"><Select value={f.values.type} onChange={f.set('type')}><option value="purchase">{vehicle ? 'Buy this vehicle' : 'Buy a vehicle'}</option><option value="finance">Get finance</option><option value="sell">Exchange my old vehicle</option><option value="general">Book a visit / test drive</option></Select></Field>
      <Field label={t('common.message')} error={f.errors.message} required><Textarea value={f.values.message} onChange={f.set('message')} invalid={!!f.errors.message} rows={3} /></Field>
      <SubmitError text={sub.error} />
      <Button type="submit" variant="gold" size="lg" disabled={sub.busy} icon={spin(sub.busy, <Send size={16} />)}>{t('common.enquire')}</Button>
    </form>
  );
}

// ---------------- Finance ----------------
/** The common finance enquiry: one or more partners, consent, no approval implied. */
export function FinanceForm({ vehicle, onDone, partnerId, category, condition }: { vehicle?: Vehicle; onDone?: () => void; partnerId?: string; category?: FinCategory; condition?: 'new' | 'used' }) {
  return <FinanceEnquiryForm vehicle={vehicle} onDone={onDone} partnerId={partnerId} category={category} condition={condition} />;
}

// ---------------- Service ----------------
export function ServiceForm({ onDone }: { onDone?: () => void }) {
  const { actions } = useStore();
  const { t } = useI18n();
  const d = useDefaults();
  const [done, setDone] = useState<string | null>(null);
  const f = useForm(
    { name: d.name, phone: d.phone, type: 'tractor', brand: '', model: '', requirement: 'Periodic service', date: toInputDate(daysAhead(2)), location: d.location, notes: '' },
    { name: required(t('form.required')), phone: mobile(t('form.mobileInvalid')), brand: required(t('form.required')), model: required(t('form.required')), date: (v) => (!v ? 'Choose a date' : v < toInputDate(daysAhead(0)) ? 'Date cannot be in the past' : comingDateProblem(v)) },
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
    <form onSubmit={submit} className="grid gap-4" noValidate data-lead-form="service_request">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('common.name')} error={f.errors.name} required><Input value={f.values.name} onChange={f.set('name')} invalid={!!f.errors.name} /></Field>
        <Field label="Contact number" error={f.errors.phone} required><Input value={f.values.phone} onChange={f.set('phone')} invalid={!!f.errors.phone} inputMode="numeric" maxLength={10} leading={<span className="text-xs font-semibold">+91</span>} /></Field>
        <Field label="Vehicle type"><Select value={f.values.type} onChange={f.set('type')}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.en}</option>)}</Select></Field>
        <Field label="Vehicle brand" error={f.errors.brand} required><Input value={f.values.brand} onChange={f.set('brand')} invalid={!!f.errors.brand} placeholder="e.g. Mahindra" /></Field>
        <Field label="Vehicle model" error={f.errors.model} required><Input value={f.values.model} onChange={f.set('model')} invalid={!!f.errors.model} placeholder="e.g. 575 DI" /></Field>
        <Field label="Service requirement"><Select value={f.values.requirement} onChange={f.set('requirement')}>{['Periodic service', 'Engine repair', 'Hydraulic / lift repair', 'Clutch & gearbox', 'Brakes', 'Electrical & battery', 'Tyres & alignment', 'AC service', 'Accident repair', 'Other'].map((r) => <option key={r}>{r}</option>)}</Select></Field>
        <Field label="Preferred appointment date" error={f.errors.date} required><Input type="date" value={f.values.date} onChange={f.set('date')} invalid={!!f.errors.date} min={toInputDate(daysAhead(0))} /></Field>
        <Field label={t('common.location')}><PlaceInput value={f.values.location} onChange={f.set('location')} /></Field>
      </div>
      <Field label="Additional notes"><Textarea value={f.values.notes} onChange={f.set('notes')} rows={2} placeholder="Describe the issue…" /></Field>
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
    { name: d.name, phone: d.phone, ...d.asked, grams: '', loan: '', bank: '' },
    { name: required(t('form.required')), phone: mobile(t('form.mobileInvalid')), ...askedRules, grams: positive('Enter approximate grams'), loan: positive() },
  );
  const goldBanks = state.banks.filter((b) => b.official && b.products.includes('Gold loan'));
  // the same contact consent as the vehicle finance enquiry (required before sending)
  const [consent, setConsent] = useState(false);
  const [consentErr, setConsentErr] = useState('');
  const bankId = goldBanks.some((b) => b.id === f.values.bank) ? f.values.bank : '';
  usePrefill({ name: d.name, phone: d.phone, ...d.asked }, f.setValues);
  const sub = useSubmit();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const okConsent = consent; setConsentErr(okConsent ? '' : 'Please agree so we can contact you about this enquiry');
    if (!f.validate() || !okConsent) return;
    void sub.run(async () => {
      const id = await actions.addGoldLead({ name: f.values.name, phone: f.values.phone, goldGrams: Number(f.values.grams), loanAmount: Number(f.values.loan), bankId, location: f.values.village.trim(), details: detailsOf(f.values) });
      setDone(id);
      onDone?.();
    });
  };
  if (done) return <SuccessPanel title="Gold loan enquiry received" id={done} text="Our finance desk will call you to arrange a valuation with the bank or finance company." />;
  return (
    <form onSubmit={submit} className="grid gap-4" noValidate data-lead-form="gold_loan">
      <div className={cn('grid gap-4', hero ? 'grid-cols-1 gap-3' : 'sm:grid-cols-2')}>
        <Field label={t('common.name')} error={f.errors.name} required><Input value={f.values.name} onChange={f.set('name')} invalid={!!f.errors.name} placeholder={hero ? 'Full name' : undefined} leading={hero ? <User size={16} className="text-navy-700" /> : undefined} /></Field>
        <Field label={t('common.mobile')} error={f.errors.phone} required><Input value={f.values.phone} onChange={f.set('phone')} invalid={!!f.errors.phone} inputMode="numeric" maxLength={10} leading={hero ? <span className="flex items-center gap-1.5 text-xs font-semibold"><Phone size={15} className="text-navy-700" />+91</span> : <span className="text-xs font-semibold">+91</span>} /></Field>
        <Field label="Approximate gold quantity (grams)" error={f.errors.grams} required hint="The lender values the gold and decides the loan amount."><Input value={f.values.grams} onChange={f.set('grams')} invalid={!!f.errors.grams} inputMode="decimal" placeholder="e.g. 40" leading={hero ? <Gem size={16} className="text-gold-600" /> : undefined} /></Field>
        <Field label="Required loan amount (₹)" error={f.errors.loan} required><Input value={f.values.loan} onChange={f.set('loan')} invalid={!!f.errors.loan} inputMode="numeric" placeholder="e.g. 150000" leading={hero ? <IndianRupee size={16} className="text-navy-700" /> : undefined} /></Field>
        <Field label="Preferred bank / NBFC"><Select value={bankId} onChange={f.set('bank')}><option value="">Let LOVEWANSHI recommend</option>{goldBanks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
        <AskedFields narrow={hero} {...askedOf(f)} />
      </div>
      <label className="flex items-start gap-2.5 text-xs leading-relaxed text-ink-soft">
        <input id="gold-consent" type="checkbox" className="mt-0.5 accent-[#C5A052]" checked={consent} onChange={(e) => { setConsent(e.target.checked); setConsentErr(''); }} aria-invalid={!!consentErr} />
        <span>{`${GOLD_CONSENT_TEXT} See our `}<Link to="/privacy" className="underline">privacy policy</Link>.</span>
      </label>
      {consentErr && <p role="alert" className="-mt-2 text-xs text-red-600">{consentErr}</p>}
      <SubmitError text={sub.error} />
      {hero ? (
        <>
          <Button type="submit" variant="navy" size="lg" disabled={sub.busy} icon={spin(sub.busy, <Send size={16} />)}>Submit Application</Button>
          <p className="-mt-1 flex items-center justify-center gap-1.5 text-xs text-ink-soft"><Lock size={12} />Your information is safe with us</p>
        </>
      ) : (
        <Button type="submit" variant="gold" size="lg" disabled={sub.busy} icon={spin(sub.busy, <Send size={16} />)}>{t('common.submit')}</Button>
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
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gold-50 text-gold-600 m-check"><CheckCircle2 size={30} /></span>
      <h3 className="mt-4 font-display text-xl font-semibold">Thank you for your feedback!</h3>
      <p className="mt-1 max-w-sm text-sm text-ink-faint">Your review will appear on the website once our team approves it.</p>
    </div>
  );
  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <Field label="Your rating" error={ratingErr} required><Stars value={rating} onChange={(v) => { setRating(v); setRatingErr(''); }} size={28} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" error={f.errors.name} required><Input value={f.values.name} onChange={f.set('name')} invalid={!!f.errors.name} /></Field>
        <Field label="Location"><PlaceInput value={f.values.location} onChange={f.set('location')} /></Field>
      </div>
      <Field label="Feedback about"><Select value={f.values.topic} onChange={f.set('topic')}><option value="purchase">Vehicle purchase</option><option value="service">Service centre</option><option value="finance">Finance assistance</option><option value="gold">Gold loan assistance</option><option value="general">General experience</option></Select></Field>
      <Field label="Your review" error={f.errors.text} required><Textarea value={f.values.text} onChange={f.set('text')} invalid={!!f.errors.text} rows={4} placeholder="Tell others about your experience…" /></Field>
      <SubmitError text={sub.error} />
      <Button type="submit" variant="gold" size="lg" disabled={sub.busy} icon={sub.busy ? <Loader2 size={16} className="animate-spin" /> : undefined}>Submit review</Button>
    </form>
  );
}
