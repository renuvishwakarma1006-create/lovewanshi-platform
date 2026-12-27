import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarCheck, CheckCircle2, Copy, FileSearch, ImagePlus, Loader2, X } from 'lucide-react';
import { Button, Field, Input, Select, Textarea } from '@/components/ui';
import { WaIcon } from '@/components/site/WhatsAppButton';
import { useStore } from '@/store/AppStore';
import { BreakdownTable, ErrorBlock, LoadingBlock } from '@/components/service/ServiceUi';
import {
  TIME_SLOTS, brandsFor, errMessage, estimate, packagesFor, servicesFor, submitBooking, uploadBookingPhotos, useCatalog, waText,
} from '@/services/serviceCentre';
import { isValidMobile } from '@/lib/format';

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const plusDays = (n: number) => new Date(Date.now() + n * 864e5 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export default function ServiceBook() {
  const [params] = useSearchParams();
  const { state } = useStore();
  const { data: cat, error, loading, reload } = useCatalog();
  const s = state.session;
  const [f, setF] = useState({
    name: s?.role === 'customer' ? s.name : '', phone: s?.role === 'customer' ? (s.phone ?? '').replace(/\D/g, '').slice(-10) : '', email: s?.role === 'customer' ? s.email ?? '' : '',
    category: params.get('category') ?? '', brand_id: params.get('brand') ?? '', brand_name: '', model_id: params.get('model') ?? '', model_name: '',
    registration_no: '', service_ids: (params.get('services') ?? '').split(',').filter(Boolean), package_id: params.get('package') ?? '', other_service: params.get('service') ?? '',
    preferred_date: plusDays(1), preferred_time: '', problem: '', consent: false,
  });
  const [photos, setPhotos] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [serverErr, setServerErr] = useState('');
  const [done, setDone] = useState<{ ref: string; phone: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => { setF((x) => ({ ...x, [k]: v })); setErrors((e) => ({ ...e, [k]: '' })); };

  // a package link chooses its category; a service name from the home page selects matching services once the category is known
  useEffect(() => {
    if (!cat) return;
    if (f.package_id && !f.category) {
      const p = cat.packages.find((x) => x.id === f.package_id);
      const c = p?.category_id ? cat.categories.find((x) => x.id === p.category_id) : null;
      if (c) set('category', c.slug);
    }
  }, [cat]); // eslint-disable-line react-hooks/exhaustive-deps

  const category = cat?.categories.find((c) => c.slug === f.category);
  const brands = useMemo(() => (cat && category ? brandsFor(cat, category.id).filter((b) => b.published) : []), [cat, category]);
  const models = useMemo(() => (cat && category ? cat.models.filter((m) => m.category_id === category.id && m.published && (!f.brand_id || m.brand_id === f.brand_id)) : []), [cat, category, f.brand_id]);
  const services = useMemo(() => (cat && category ? servicesFor(cat, category.id, f.model_id || null).filter((x) => x.published) : []), [cat, category, f.model_id]);
  const packages = useMemo(() => (cat ? packagesFor(cat, category?.id ?? null).filter((p) => p.published) : []), [cat, category]);

  useEffect(() => {
    if (!f.other_service || !services.length || f.service_ids.length) return;
    const match = services.filter((x) => x.name.toLowerCase() === f.other_service.toLowerCase()).map((x) => x.id);
    if (match.length) setF((x) => ({ ...x, service_ids: match, other_service: '' }));
  }, [services]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <LoadingBlock className="py-32" />;
  if (error || !cat) return <div className="container-x py-24"><ErrorBlock message={error || 'Could not load the booking form.'} onRetry={reload} /></div>;

  const chosenServices = services.filter((x) => f.service_ids.includes(x.id));
  const chosenPackage = packages.find((p) => p.id === f.package_id);
  const breakdown = estimate(cat.settings, { services: chosenServices, packages: chosenPackage ? [chosenPackage] : [] });
  const brandName = brands.find((b) => b.id === f.brand_id)?.name ?? f.brand_name.trim();
  const modelName = models.find((m) => m.id === f.model_id)?.name ?? f.model_name.trim();
  const summary = [chosenPackage?.name, ...chosenServices.map((x) => x.name), f.other_service.trim()].filter(Boolean).join(', ');

  const validate = () => {
    const e: Record<string, string> = {};
    if (f.name.trim().length < 2) e.name = 'Enter your full name';
    if (!isValidMobile(f.phone)) e.phone = 'Enter a valid 10-digit mobile number';
    if (f.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) e.email = 'Enter a valid email, or leave it empty';
    if (!category) e.category = 'Choose your vehicle category';
    if (!brandName) e.brand = 'Choose or type the brand';
    if (!modelName) e.model = 'Choose or type the model';
    if (f.registration_no && !/^[A-Za-z0-9 -]{4,20}$/.test(f.registration_no)) e.registration_no = 'Use letters and numbers only, e.g. MP48 AB 1234';
    if (summary.length < 2) e.service = 'Choose a service or package, or describe what you need';
    if (!f.preferred_date || f.preferred_date < today()) e.preferred_date = 'Choose a date from today onwards';
    else if (f.preferred_date > plusDays(120)) e.preferred_date = 'Choose a date within the next 4 months';
    if (!f.consent) e.consent = 'Please agree so we can contact you about this booking';
    setErrors(e);
    if (Object.keys(e).length) document.getElementById(`bk-${Object.keys(e)[0]}`)?.focus();
    return !Object.keys(e).length;
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!validate()) return;
    setBusy(true); setServerErr('');
    try {
      const paths = photos.length ? await uploadBookingPhotos(photos) : [];
      const phone = f.phone.replace(/\D/g, '').slice(-10);
      const ref = await submitBooking({
        name: f.name.trim(), phone, email: f.email.trim() || undefined, category: category!.slug,
        brand_id: brands.some((b) => b.id === f.brand_id) ? f.brand_id : undefined, brand_name: brandName,
        model_id: models.some((m) => m.id === f.model_id) ? f.model_id : undefined, model_name: modelName,
        registration_no: f.registration_no.trim() || undefined, service_id: chosenServices[0]?.id, package_id: chosenPackage?.id,
        service_summary: summary.slice(0, 300), preferred_date: f.preferred_date, preferred_time: f.preferred_time || undefined,
        problem: f.problem.trim() || undefined, photos: paths,
      });
      setDone({ ref, phone });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (x) { setServerErr(errMessage(x)); } finally { setBusy(false); }
  };

  if (done) {
    const wa = state.settings.whatsapp;
    return (
      <section className="container-x py-16 md:py-24">
        <div className="mx-auto max-w-xl rounded-[28px] border border-line bg-white p-8 text-center shadow-lift">
          <CheckCircle2 className="mx-auto text-navy-600" size={52} />
          <h1 className="mt-4 text-[34px] leading-tight">Booking received</h1>
          <p className="mt-2 text-ink-soft">Thank you, {f.name.split(' ')[0]}. Our team will call you to confirm your slot.</p>
          <div className="mx-auto mt-6 rounded-2xl bg-surface-muted p-5">
            <p className="text-xs text-ink-faint">Your booking ID</p>
            <p className="font-serif text-[36px] tracking-wide text-navy-900" data-no-translate>{done.ref}</p>
            <button type="button" className="mt-1 inline-flex items-center gap-1.5 text-[13px] text-ink-soft hover:text-ink" onClick={() => navigator.clipboard?.writeText(done.ref)}><Copy size={13} />Copy</button>
            <p className="mt-3 text-[12.5px] text-ink-soft">Keep this ID. With your mobile number it lets you track the service, approve quotations and see your invoice.</p>
          </div>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link to={`/service/track?ref=${done.ref}`} className="btn btn-md btn-navy"><FileSearch size={16} />Track this booking</Link>
            {wa && <a href={waText(wa, `Namaste, I booked a service at Lovewanshi. Booking ID: ${done.ref}`)} target="_blank" rel="noreferrer" className="btn btn-md bg-[#25d366] text-[#063b2b]"><WaIcon size={16} />Send on WhatsApp</a>}
          </div>
          <Link to="/service" className="mt-5 inline-block text-sm text-ink-faint underline">Back to the service centre</Link>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-surface-muted pb-20">
      <div className="container-x pt-10">
        <p className="font-caps inline-flex items-center gap-3 text-[12px] text-gold-700"><span className="h-px w-10 bg-gold-500" />Service booking</p>
        <h1 className="mt-2 text-[38px] leading-tight sm:text-[48px]">Book a <span className="font-elegant italic">service</span></h1>
        <p className="mt-2 max-w-xl text-ink-soft">Fill in your details and vehicle. You will receive a booking ID immediately; we confirm the time by phone or WhatsApp.</p>
      </div>
      <form noValidate onSubmit={submit} data-lead-form="service_booking" className="container-x mt-8 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <fieldset className="rounded-[22px] border border-line bg-white p-5 shadow-card sm:p-6">
            <legend className="px-1 font-serif text-[20px]">Your details</legend>
            <div className="mt-2 grid gap-4 sm:grid-cols-2">
              <Field label="Full name" required error={errors.name}><Input id="bk-name" autoComplete="name" value={f.name} onChange={(e) => set('name', e.target.value)} invalid={!!errors.name} /></Field>
              <Field label="Mobile number" required error={errors.phone}><Input id="bk-phone" inputMode="tel" autoComplete="tel" placeholder="98XXX XXXXX" value={f.phone} onChange={(e) => set('phone', e.target.value)} invalid={!!errors.phone} /></Field>
              <Field label="Email (optional)" error={errors.email} className="sm:col-span-2"><Input id="bk-email" type="email" autoComplete="email" value={f.email} onChange={(e) => set('email', e.target.value)} invalid={!!errors.email} /></Field>
            </div>
          </fieldset>

          <fieldset className="rounded-[22px] border border-line bg-white p-5 shadow-card sm:p-6">
            <legend className="px-1 font-serif text-[20px]">Vehicle</legend>
            <div className="mt-2 grid gap-4 sm:grid-cols-2">
              <Field label="Vehicle category" required error={errors.category} className="sm:col-span-2">
                <Select id="bk-category" value={f.category} invalid={!!errors.category} onChange={(e) => { set('category', e.target.value); setF((x) => ({ ...x, brand_id: '', model_id: '', service_ids: [] })); }}>
                  <option value="">Choose…</option>
                  {cat.categories.filter((c) => c.published).map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
                </Select>
              </Field>
              <Field label="Brand" required error={errors.brand}>
                {brands.length ? (
                  <Select id="bk-brand" value={f.brand_id} invalid={!!errors.brand} onChange={(e) => { set('brand_id', e.target.value); setF((x) => ({ ...x, model_id: '' })); setErrors((x) => ({ ...x, brand: '' })); }}>
                    <option value="">Choose…</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}<option value="other">Other brand</option>
                  </Select>
                ) : null}
                {(!brands.length || f.brand_id === 'other') && <Input id={brands.length ? undefined : 'bk-brand'} className={brands.length ? 'mt-2' : ''} placeholder="Type the brand" value={f.brand_name} onChange={(e) => { set('brand_name', e.target.value); setErrors((x) => ({ ...x, brand: '' })); }} invalid={!!errors.brand} />}
              </Field>
              <Field label="Model" required error={errors.model}>
                {models.length && f.brand_id !== 'other' ? (
                  <Select id="bk-model" value={f.model_id} invalid={!!errors.model} onChange={(e) => { set('model_id', e.target.value); setErrors((x) => ({ ...x, model: '' })); }}>
                    <option value="">Choose…</option>{models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}<option value="other">Other model</option>
                  </Select>
                ) : null}
                {(!models.length || f.brand_id === 'other' || f.model_id === 'other') && <Input id={models.length && f.brand_id !== 'other' ? undefined : 'bk-model'} className={models.length && f.brand_id !== 'other' ? 'mt-2' : ''} placeholder="Type the model" value={f.model_name} onChange={(e) => { set('model_name', e.target.value); setErrors((x) => ({ ...x, model: '' })); }} invalid={!!errors.model} />}
              </Field>
              <Field label="Registration number (optional)" error={errors.registration_no} className="sm:col-span-2"><Input id="bk-registration_no" placeholder="e.g. MP48 AB 1234" value={f.registration_no} onChange={(e) => set('registration_no', e.target.value.toUpperCase())} invalid={!!errors.registration_no} /></Field>
            </div>
          </fieldset>

          <fieldset className="rounded-[22px] border border-line bg-white p-5 shadow-card sm:p-6">
            <legend className="px-1 font-serif text-[20px]">Service required</legend>
            {errors.service && <p role="alert" className="mt-1 text-sm text-red-600">{errors.service}</p>}
            {!category ? <p className="mt-2 text-sm text-ink-soft">Choose the vehicle category to see the services.</p> : (
              <div className="mt-2 grid gap-2 sm:grid-cols-2" id="bk-service" tabIndex={-1}>
                {services.map((x) => (
                  <label key={x.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 text-sm transition has-[:checked]:border-gold-500 has-[:checked]:bg-gold-50">
                    <input type="checkbox" className="mt-0.5 accent-[#C5A052]" checked={f.service_ids.includes(x.id)} onChange={() => { set('service_ids', f.service_ids.includes(x.id) ? f.service_ids.filter((y) => y !== x.id) : [...f.service_ids, x.id]); setErrors((e) => ({ ...e, service: '' })); }} />
                    <span>{x.name}<span className="block text-[11.5px] text-ink-faint">{x.labour_charge !== null ? `Labour from ₹${x.labour_charge.toLocaleString('en-IN')}` : 'Price after inspection'}</span></span>
                  </label>
                ))}
              </div>
            )}
            {packages.length > 0 && (
              <Field label="Service package (optional)" className="mt-4">
                <Select value={f.package_id} onChange={(e) => { set('package_id', e.target.value); setErrors((x) => ({ ...x, service: '' })); }}>
                  <option value="">No package</option>{packages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </Field>
            )}
            <Field label="Other service needed (optional)" className="mt-4"><Input value={f.other_service} onChange={(e) => { set('other_service', e.target.value); setErrors((x) => ({ ...x, service: '' })); }} placeholder="e.g. Seat repair" /></Field>
            <Field label="Current vehicle problem" className="mt-4"><Textarea rows={3} maxLength={2000} value={f.problem} onChange={(e) => set('problem', e.target.value)} placeholder="Describe noises, warning lights, leaks or anything you have noticed" /></Field>
            <div className="mt-4">
              <p className="text-sm font-medium">Vehicle photos (optional)</p>
              <p className="text-[12px] text-ink-faint">Up to 6 photos · JPG, PNG or WebP · 5 MB each</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {photos.map((p, i) => (
                  <div key={i} className="relative h-20 w-20 overflow-hidden rounded-xl border border-line">
                    <img src={URL.createObjectURL(p)} alt={`Vehicle photo ${i + 1}`} className="h-full w-full object-cover" />
                    <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => setPhotos(photos.filter((_, j) => j !== i))} className="absolute right-1 top-1 rounded-full bg-black/60 p-0.5 text-white"><X size={12} /></button>
                  </div>
                ))}
                {photos.length < 6 && (
                  <button type="button" onClick={() => fileRef.current?.click()} className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line text-[11px] text-ink-soft hover:border-gold-500"><ImagePlus size={18} />Add</button>
                )}
              </div>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => {
                const list = Array.from(e.target.files ?? []);
                const bad = list.find((x) => !/^image\/(jpeg|png|webp)$/.test(x.type) || x.size > 5 * 1024 * 1024);
                if (bad) setErrors((x) => ({ ...x, photos: `${bad.name}: use JPG/PNG/WebP up to 5 MB` }));
                else setErrors((x) => ({ ...x, photos: '' }));
                setPhotos((p) => [...p, ...list.filter((x) => x !== bad)].slice(0, 6)); e.target.value = '';
              }} />
              {errors.photos && <p className="mt-1 text-sm text-red-600">{errors.photos}</p>}
            </div>
          </fieldset>

          <fieldset className="rounded-[22px] border border-line bg-white p-5 shadow-card sm:p-6">
            <legend className="px-1 font-serif text-[20px]">Appointment</legend>
            <div className="mt-2 grid gap-4 sm:grid-cols-2">
              <Field label="Preferred date" required error={errors.preferred_date}><Input id="bk-preferred_date" type="date" min={today()} max={plusDays(120)} value={f.preferred_date} onChange={(e) => set('preferred_date', e.target.value)} invalid={!!errors.preferred_date} /></Field>
              <Field label="Preferred time">
                <Select value={f.preferred_time} onChange={(e) => set('preferred_time', e.target.value)}><option value="">Any time</option>{TIME_SLOTS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</Select>
              </Field>
            </div>
            <label className="mt-4 flex items-start gap-2.5 text-[13px] text-ink-soft">
              <input id="bk-consent" type="checkbox" className="mt-0.5 accent-[#C5A052]" checked={f.consent} onChange={(e) => set('consent', e.target.checked)} />
              I agree to be contacted by Lovewanshi about this booking by call, SMS or WhatsApp.
            </label>
            {errors.consent && <p className="mt-1 text-sm text-red-600">{errors.consent}</p>}
          </fieldset>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-[22px] border border-line bg-white p-5 shadow-card">
            <h2 className="font-serif text-[21px]">Summary</h2>
            <dl className="mt-3 space-y-1.5 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-ink-faint">Vehicle</dt><dd className="text-right">{[category?.name, brandName, modelName].filter(Boolean).join(' · ') || '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink-faint">Service</dt><dd className="text-right">{summary || '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink-faint">Date</dt><dd>{f.preferred_date || '—'}</dd></div>
            </dl>
            {(chosenServices.length > 0 || chosenPackage) && <div className="mt-4 border-t border-line pt-4"><BreakdownTable b={breakdown} compact /></div>}
            {serverErr && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{serverErr}</p>}
            <Button type="submit" variant="gold" size="lg" className="mt-5 w-full" disabled={busy}>{busy ? <><Loader2 size={16} className="animate-spin" />Sending…</> : <><CalendarCheck size={17} />Confirm booking</>}</Button>
            <p className="mt-2 text-center text-[11.5px] text-ink-faint">No payment is taken online.</p>
          </div>
        </aside>
      </form>
    </section>
  );
}
