import { waMessage } from '@/lib/whatsapp';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Loader2, Lock, Send } from 'lucide-react';
import { Button, Field, Input, Select, Textarea } from '@/components/ui';
import { WaIcon } from '@/components/site/WhatsAppButton';
import { useStore } from '@/store/AppStore';
import { isValidMobile } from '@/lib/format';
import type { Vehicle } from '@/types';
import {
  EMPLOYMENT_TYPES, FIN_CATEGORIES, INDIAN_STATES, errMessage, inventoryToFin, loadDirectory, partnersForCategory, submitEnquiry, type DirectoryPartner, type FinCategory,
} from '@/services/financePartners';
import { waText } from '@/services/serviceCentre';
import { AskedFields } from '@/components/shared/AskedFields';
import { usePrefill } from '@/components/shared/usePrefill';
import { ASKED, askedProblem, askedValues, detailRow } from '@/lib/customer';

const inrInput = (v: string) => v.replace(/[^\d]/g, '').slice(0, 10);

/** The common finance enquiry form. Nothing here implies approval; documents are requested later, securely. */
/** `category` / `condition` pre-select the vehicle kind on the finance help pages (/finance/tractor-loan …). */
export function FinanceEnquiryForm({ vehicle, partnerId, onDone, category, condition, callback }: { callback?: boolean; vehicle?: Vehicle; partnerId?: string; onDone?: () => void; category?: FinCategory; condition?: 'new' | 'used' }) {
  const { state } = useStore();
  const s = state.session;
  const me = s?.role === 'customer' ? state.customers.find((c) => c.id === s.userId) : undefined;
  const [partners, setPartners] = useState<DirectoryPartner[]>([]);
  // customers can pick only lenders the owner has confirmed as partners; otherwise LOVEWANSHI recommends one
  useEffect(() => { void loadDirectory().then((all) => setPartners(all.filter((p) => p.official_partner || p.id === partnerId))).catch(() => setPartners([])); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [f, setF] = useState({
    name: s?.role === 'customer' ? s.name : '', phone: s?.role === 'customer' ? (s.phone ?? '').replace(/\D/g, '').slice(-10) : '', email: s?.role === 'customer' ? s.email ?? '' : '',
    ...askedValues(me), state: me?.state || 'Madhya Pradesh', category: (vehicle ? inventoryToFin(vehicle.category) : category ?? 'tractor') as FinCategory, condition: (vehicle ? (vehicle.condition === 'used' ? 'used' : 'new') : condition ?? 'new') as 'new' | 'used',
    vehicle: vehicle ? `${vehicle.brand} ${vehicle.model}` : '', price: vehicle ? String(vehicle.price) : '', loan: '', employment: '', requirements: '',
    partnerIds: partnerId ? [partnerId] : [] as string[], recommend: !partnerId, consent: false,
  });
  usePrefill(s?.role === 'customer' ? { name: s.name, phone: (s.phone ?? '').replace(/\D/g, '').slice(-10), email: s.email ?? '', ...askedValues(me) } : {}, setF);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [serverErr, setServerErr] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => { setF((x) => ({ ...x, [k]: v })); setErrors((e) => ({ ...e, [k]: '' })); };

  const confirmed = useMemo(() => partnersForCategory(partners, f.category), [partners, f.category]);
  const others = useMemo(() => partners.filter((p) => !confirmed.includes(p)), [partners, confirmed]);
  const togglePartner = (id: string) => { set('partnerIds', f.partnerIds.includes(id) ? f.partnerIds.filter((x) => x !== id) : [...f.partnerIds, id]); setErrors((e) => ({ ...e, partners: '' })); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (f.name.trim().length < 2) er.name = 'Enter your full name';
    if (!isValidMobile(f.phone)) er.phone = 'Enter a valid 10-digit mobile number';
    if (f.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) er.email = 'Enter a valid email, or leave it empty';
    for (const k of ASKED) { const p = askedProblem(k, f[k]); if (p) er[k] = p; }
    if (!f.state) er.state = 'Choose your state';
    if (f.vehicle.trim().length < 2) er.vehicle = 'Enter the vehicle brand and model';
    const price = Number(f.price); const loan = Number(f.loan);
    if (!(price > 0)) er.price = 'Enter the estimated vehicle price';
    if (!(loan > 0)) er.loan = 'Enter the finance amount you need';
    else if (price > 0 && loan > price) er.loan = 'Finance amount cannot be more than the vehicle price';
    if (!f.employment) er.employment = 'Choose your employment or business type';
    if (!f.partnerIds.length && !f.recommend) er.partners = 'Choose a finance company, or let LOVEWANSHI recommend one';
    if (!f.consent) er.consent = 'Please agree so we can contact you about this enquiry';
    setErrors(er);
    if (Object.keys(er).length) { document.querySelector<HTMLElement>('[aria-invalid="true"], #fe-partners, #fe-consent')?.focus(); return; }
    setBusy(true); setServerErr('');
    try {
      const ref = await submitEnquiry({
        name: f.name.trim(), phone: f.phone.replace(/\D/g, '').slice(-10), email: f.email.trim() || undefined, city: f.village.trim(), state: f.state, details: detailRow({ ...Object.fromEntries(ASKED.map((k) => [k, f[k]])), state: f.state }, true),
        vehicle_category: f.category, vehicle_condition: f.condition, vehicle_id: vehicle?.id && /^[0-9a-f-]{36}$/.test(vehicle.id) ? vehicle.id : undefined,
        vehicle_description: f.vehicle.trim(), vehicle_price: price, loan_amount: loan, partner_ids: f.partnerIds, recommend_partners: f.recommend,
        employment_type: f.employment, requirements: f.requirements.trim() || undefined, consent: true,
      }, callback);
      setDone(ref); onDone?.();
    } catch (x) { setServerErr(errMessage(x)); } finally { setBusy(false); }
  };

  if (done) {
    const wa = state.settings.whatsapp;
    return (
      <div className="space-y-3 py-2 text-center" role="status">
        <CheckCircle2 className="m-check mx-auto text-navy-600" size={44} />
        <p className="font-display text-2xl">Enquiry received</p>
        <p>Your enquiry number is <b className="figure text-2xl text-navy-900" data-no-translate>{done}</b></p>
        <p className="mx-auto max-w-md text-sm text-ink-soft">Our finance desk will call you to discuss suitable options. This is an enquiry, not a loan approval — the lender decides eligibility, rates and terms.</p>
        <div className="flex flex-col justify-center gap-2 sm:flex-row">
          {wa && <a href={waText(wa, waMessage.financeSent(done))} target="_blank" rel="noreferrer" className="btn btn-md btn-outline"><WaIcon size={16} />Follow up on WhatsApp</a>}
          <Link to="/finance-partners" className="btn btn-md btn-outline">View our finance partners</Link>
        </div>
      </div>
    );
  }

  const partnerBox = (list: DirectoryPartner[]) => list.map((p) => (
    <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm has-[:checked]:border-gold-500 has-[:checked]:bg-gold-50">
      <input type="checkbox" className="accent-[#C5A052]" checked={f.partnerIds.includes(p.id)} onChange={() => togglePartner(p.id)} />{p.display_name}
    </label>
  ));

  return (
    <form onSubmit={submit} noValidate className="grid gap-4" data-lead-form={callback ? 'callback_request' : 'finance_enquiry'}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" required error={errors.name}><Input autoComplete="name" value={f.name} onChange={(e) => set('name', e.target.value)} invalid={!!errors.name} /></Field>
        <Field label="Mobile number" required error={errors.phone}><Input inputMode="tel" autoComplete="tel" maxLength={14} placeholder="98XXX XXXXX" value={f.phone} onChange={(e) => set('phone', e.target.value)} invalid={!!errors.phone} /></Field>
        <Field label="Email (optional)" error={errors.email} className="sm:col-span-2"><Input type="email" autoComplete="email" value={f.email} onChange={(e) => set('email', e.target.value)} invalid={!!errors.email} /></Field>
        <div className="sm:col-span-2"><AskedFields values={f} errors={errors} onChange={(k, v) => set(k, v)} /></div>
        <Field label="State" required error={errors.state}><Select value={f.state} onChange={(e) => set('state', e.target.value)}>{INDIAN_STATES.map((x) => <option key={x}>{x}</option>)}</Select></Field>
        <Field label="Vehicle category" required>
          <Select value={f.category} onChange={(e) => set('category', e.target.value as FinCategory)}>{FIN_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select>
        </Field>
        <Field label="New or used" required>
          <Select value={f.condition} onChange={(e) => set('condition', e.target.value as 'new' | 'used')}><option value="new">New vehicle</option><option value="used">Used vehicle</option></Select>
        </Field>
        <Field label="Vehicle brand and model" required error={errors.vehicle}><Input value={f.vehicle} onChange={(e) => set('vehicle', e.target.value)} invalid={!!errors.vehicle} placeholder="e.g. Swaraj 744 FE" /></Field>
        <Field label="Estimated vehicle price (₹)" required error={errors.price}><Input inputMode="numeric" value={f.price} onChange={(e) => set('price', inrInput(e.target.value))} invalid={!!errors.price} /></Field>
        <Field label="Finance amount needed (₹)" required error={errors.loan}><Input inputMode="numeric" value={f.loan} onChange={(e) => set('loan', inrInput(e.target.value))} invalid={!!errors.loan} /></Field>
        <Field label="Employment / business type" required error={errors.employment} className="sm:col-span-2">
          <Select value={f.employment} onChange={(e) => set('employment', e.target.value)} invalid={!!errors.employment}><option value="">Choose…</option>{EMPLOYMENT_TYPES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</Select>
        </Field>
      </div>

      <fieldset id="fe-partners" tabIndex={-1} className="rounded-2xl border border-line p-4">
        <legend className="px-1 text-sm font-medium">Preferred finance company</legend>
        <label className="mb-3 flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[#C5A052]" checked={f.recommend} onChange={(e) => { set('recommend', e.target.checked); setErrors((x) => ({ ...x, partners: '' })); }} />Let LOVEWANSHI recommend suitable partners</label>
        {confirmed.length > 0 && <><p className="mb-1.5 text-xs text-ink-faint">Confirmed for {FIN_CATEGORIES.find((c) => c.id === f.category)?.label.toLowerCase()}</p><div className="grid gap-2 sm:grid-cols-2">{partnerBox(confirmed)}</div></>}
        {others.length > 0 && (
          <details className="mt-3" open={confirmed.length === 0 && !!partnerId}>
            <summary className="cursor-pointer text-xs text-ink-soft">{confirmed.length ? 'Other partners (availability for this vehicle to be confirmed)' : 'Choose partners (availability for this vehicle is confirmed by our team)'}</summary>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">{partnerBox(others)}</div>
          </details>
        )}
        {errors.partners && <p role="alert" className="mt-2 text-xs text-red-600">{errors.partners}</p>}
      </fieldset>

      <Field label="Additional requirements (optional)"><Textarea rows={2} maxLength={2000} value={f.requirements} onChange={(e) => set('requirements', e.target.value)} placeholder="Down payment, preferred tenure, existing loans…" /></Field>
      <p className="flex items-start gap-2 rounded-xl bg-surface-muted p-3 text-xs text-ink-soft"><Lock size={13} className="mt-0.5 shrink-0" />Please do not share Aadhaar or other identity documents here. If a lender needs documents, we will ask for them later through a secure upload in your account.</p>
      <label className="flex items-start gap-2.5 text-sm text-ink-soft">
        <input id="fe-consent" type="checkbox" className="mt-0.5 accent-[#C5A052]" checked={f.consent} onChange={(e) => set('consent', e.target.checked)} />
        <span>I agree to be contacted by LOVEWANSHI ENTERPRISES AND AUTO DEALER and the finance partners I selected about this enquiry by call, SMS or WhatsApp. See our <Link to="/privacy" className="underline">privacy policy</Link>.</span>
      </label>
      {errors.consent && <p role="alert" className="-mt-2 text-xs text-red-600">{errors.consent}</p>}
      {serverErr && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{serverErr}</p>}
      <Button type="submit" variant="gold" size="lg" disabled={busy}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}Send finance enquiry</Button>
      <p className="text-center text-xs text-ink-faint">Submitting an enquiry is not a loan approval or a lending commitment.</p>
    </form>
  );
}
