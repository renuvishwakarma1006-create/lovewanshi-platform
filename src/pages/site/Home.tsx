import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, BadgeCheck, Banknote, ChevronDown, ChevronLeft, ChevronRight, Clock, Coins, MapPin, Navigation, Phone, Quote, Repeat, Search, ShieldCheck, Wrench } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import { useStore } from '@/store/AppStore';
import { CATEGORIES, LOCATIONS } from '@/data/catalog';
import { HeroScene, VehicleArt } from '@/components/site/VehicleArt';
import { VehicleCard } from '@/components/site/VehicleCard';
import { SectionHeader } from '@/components/site/SectionHeader';
import { Modal, Stars, Tabs, Avatar } from '@/components/ui';
import { FinanceForm } from '@/components/shared/Forms';
import { cn } from '@/lib/format';
import { fmtDate } from '@/lib/date';
import type { Vehicle, VehicleCategory } from '@/types';

const BUDGETS = [
  { id: '', en: 'Any budget' }, { id: '0-500000', en: 'Under ₹5 Lakh' }, { id: '500000-1000000', en: '₹5 – 10 Lakh' },
  { id: '1000000-2000000', en: '₹10 – 20 Lakh' }, { id: '2000000-99999999', en: 'Above ₹20 Lakh' },
];

function BlurWords({ text, delay = 0 }: { text: string; delay?: number }) {
  return (
    <>
      {text.split(' ').map((w, i) => (
        <span key={i} className="inline-block animate-blurIn" style={{ animationDelay: `${delay + i * 0.09}s` }}>{w}&nbsp;</span>
      ))}
    </>
  );
}

function HeroSearch() {
  const { t } = useI18n();
  const nav = useNavigate();
  const [mode, setMode] = useState<'buy' | 'sell' | 'finance'>('buy');
  const [cat, setCat] = useState('');
  const [budget, setBudget] = useState('');
  const [loc, setLoc] = useState('');
  const go = () => {
    if (mode === 'finance') return nav('/finance');
    if (mode === 'sell') return nav('/contact?topic=sell');
    const p = new URLSearchParams();
    if (cat) p.set('category', cat);
    if (budget) p.set('price', budget);
    if (loc) p.set('location', loc);
    nav(`/inventory?${p.toString()}`);
  };
  return (
    <div className="relative z-10 mx-auto -mt-2 w-full max-w-[880px] sm:absolute sm:bottom-0 sm:left-1/2 sm:mt-0 sm:-translate-x-1/2 sm:translate-y-[62%] sm:px-6">
      <div className="inline-flex gap-1 rounded-t-2xl bg-white p-1.5 pb-0 shadow-card">
        {(['buy', 'sell', 'finance'] as const).map((m) => (
          <button key={m} onClick={() => setMode(m)} className={cn('rounded-xl px-5 py-2.5 text-sm font-semibold transition', mode === m ? 'bg-navy-900 text-white' : 'text-ink-soft hover:text-ink')}>{t(`search.${m}`)}</button>
        ))}
      </div>
      <div className="grid gap-3 rounded-b-2xl rounded-tr-2xl bg-white p-3 shadow-lift sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end sm:p-4">
        <label className="block">
          <span className="mb-1 block px-1 text-xs font-semibold text-ink">{t('search.category')}</span>
          <select value={cat} onChange={(e) => setCat(e.target.value)} className="input h-11 bg-[#f5f6f8]"><option value="">{t('search.all')}</option>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.en}</option>)}</select>
        </label>
        <label className="block">
          <span className="mb-1 block px-1 text-xs font-semibold text-ink">{t('search.budget')}</span>
          <select value={budget} onChange={(e) => setBudget(e.target.value)} className="input h-11 bg-[#f5f6f8]">{BUDGETS.map((b) => <option key={b.id} value={b.id}>{b.en}</option>)}</select>
        </label>
        <label className="block">
          <span className="mb-1 block px-1 text-xs font-semibold text-ink">{t('search.location')}</span>
          <select value={loc} onChange={(e) => setLoc(e.target.value)} className="input h-11 bg-[#f5f6f8]"><option value="">{t('search.any')}</option>{LOCATIONS.map((l) => <option key={l}>{l}</option>)}</select>
        </label>
        <button onClick={go} className="btn btn-lg btn-gold h-11 rounded-xl"><Search size={16} />{t('search.go')}</button>
      </div>
    </div>
  );
}

const FAQS = [
  ['Do you sell both new and used vehicles?', 'Yes. We are a multi-brand dealer for new tractors, cars, pickups, JCB and harvesters, and every pre-owned vehicle goes through a 120-point inspection with document verification.'],
  ['How quickly can I get vehicle finance?', 'Most applications get an in-principle decision from our partner banks within 24–72 hours once documents are complete. Our team collects documents at your village if required.'],
  ['Can I exchange my old tractor or car?', 'Absolutely. Our evaluators give a transparent valuation on the spot, which is adjusted directly against your new purchase.'],
  ['Do you service vehicles not bought from you?', 'Yes, the Lovewanshi Service Centre services all major tractor, car and commercial vehicle brands, with village pickup available.'],
  ['How does gold loan assistance work?', 'We connect you with trusted banks and NBFCs for gold loans, help with paperwork and schedule valuation. The loan is sanctioned and disbursed by the partner institution.'],
];

export default function Home() {
  const { t, lang } = useI18n();
  const { state, publicReady } = useStore();
  const [financeFor, setFinanceFor] = useState<Vehicle | null>(null);
  const [nuTab, setNuTab] = useState<'new' | 'used'>('new');
  const [faq, setFaq] = useState(0);
  const [ti, setTi] = useState(0);
  const featured = (state.vehicles.some((v) => v.featured) ? state.vehicles.filter((v) => v.featured) : state.vehicles).filter((v) => v.status !== 'sold').slice(0, 6);
  const nu = state.vehicles.filter((v) => v.condition === nuTab).slice(0, 4);
  const approved = state.reviews.filter((r) => r.status === 'approved');
  const testimonials = approved.filter((r) => r.rating >= 4).slice(0, 5);
  const counts = useMemo(() => Object.fromEntries(CATEGORIES.map((c) => [c.id, state.vehicles.filter((v) => v.category === c.id).length])) as Record<VehicleCategory, number>, [state.vehicles]);
  const avg = approved.length ? approved.reduce((a, r) => a + r.rating, 0) / approved.length : 0;
  const tm = testimonials[ti % Math.max(1, testimonials.length)];

  return (
    <>
      {/* HERO */}
      <section className="bg-white pb-12 pt-10 sm:pb-16 md:pt-14">
        <div className="container-x">
          <div className="grid items-end gap-6 lg:grid-cols-[1fr_auto]">
            <div>
              <p className="eyebrow animate-fadeUp"><span className="h-px w-6 bg-current" />{t('hero.eyebrow')}</p>
              <h1 className="mt-4 font-display text-[40px] font-bold uppercase leading-[1.02] tracking-tight text-navy-900 sm:text-6xl lg:text-[76px]">
                <span className="block"><BlurWords text={t('hero.title1')} /></span>
                <span className="block"><BlurWords text={t('hero.title2')} delay={0.3} /></span>
              </h1>
            </div>
            <div className="flex flex-wrap gap-3 pb-2 animate-fadeUp [animation-delay:.6s]">
              <Link to="/inventory" className="btn btn-lg btn-navy group">{t('hero.cta')}<span className="-mr-3 ml-1 flex h-8 w-8 items-center justify-center rounded-full bg-white text-navy-900 transition group-hover:rotate-45"><ArrowUpRight size={16} /></span></Link>
              <Link to="/finance" className="btn btn-lg btn-outline">{t('hero.cta2')}</Link>
            </div>
          </div>
          <p className="mt-5 max-w-2xl text-[15.5px] leading-relaxed text-ink-soft animate-fadeUp [animation-delay:.5s]">{t('hero.sub')}</p>

          <div className="relative mt-8 sm:mt-10">
            <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-navy-900 sm:aspect-[21/9]">
              <div className="absolute inset-0"><HeroScene /></div>
              {state.vehicles.some((v) => v.status === 'available') && (
                <div className="absolute left-4 top-4 flex items-center gap-2 rounded-full bg-white/90 px-3 py-1.5 text-xs font-semibold text-navy-900 backdrop-blur sm:left-6 sm:top-6">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />{state.vehicles.filter((v) => v.status === 'available').length} vehicles in stock today
                </div>
              )}
            </div>
            <HeroSearch />
          </div>

          <div className="mt-10 grid grid-cols-2 divide-[#e4e7ee] sm:mt-32 md:grid-cols-4 md:divide-x">
            {[['3,200+', t('stats.sold')], ['9,500+', t('stats.customers')], [String(Math.max(state.banks.length, 1)) + '+', t('stats.banks')], ['18+', t('stats.years')]].map(([n, l]) => (
              <div key={l} className="py-4 text-center">
                <p className="font-display text-4xl font-semibold tracking-tight text-navy-900 sm:text-5xl">{n}</p>
                <p className="mt-1 text-sm text-ink-soft">{l}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CATEGORIES */}
      <section className="bg-surface-muted py-16 md:py-24">
        <div className="container-x">
          <SectionHeader eyebrow="Inventory" title={t('sec.categories')} sub={t('sec.categories.sub')} action={<Link to="/inventory" className="flex items-center gap-1.5 text-sm font-semibold text-navy-900 hover:text-gold-600">{t('sec.viewAll')} <ArrowUpRight size={16} /></Link>} />
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
            {CATEGORIES.map((c, i) => (
              <Link key={c.id} to={`/inventory?category=${c.id}`} className="group overflow-hidden rounded-2xl bg-navy-900 shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-lift">
                <div className="relative aspect-[16/10] overflow-hidden">
                  <VehicleArt category={c.id} scene={(['studio', 'dusk', 'field', 'day', 'field', 'dusk'] as const)[i]} color={['#c8262c', '#7a1f1f', '#f0f0ee', '#f3f3f1', '#f2b31b', '#c62a2a'][i]} className="transition duration-700 group-hover:scale-105" label={c.en} />
                  <span className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white text-navy-900 transition group-hover:rotate-45 group-hover:bg-gold-400 sm:h-10 sm:w-10"><ArrowUpRight size={16} /></span>
                </div>
                <div className="flex items-center gap-3 p-3 sm:p-4">
                  <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 font-display text-sm font-semibold text-gold-400 sm:flex">{counts[c.id]}</span>
                  <div className="min-w-0">
                    <h3 className="truncate font-display text-[15px] font-semibold text-white sm:text-lg">{lang === 'hi' ? c.hi : c.en}</h3>
                    <p className="truncate text-xs text-white/55"><span className="sm:hidden">{counts[c.id]} {t('common.vehicles')} · </span>{c.blurb}</p>
                  </div>
                  <span className="ml-auto hidden shrink-0 text-xs font-semibold text-gold-400 lg:inline">View inventory →</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* FEATURED */}
      <section className="bg-white py-16 md:py-24">
        <div className="container-x">
          <SectionHeader eyebrow="Featured" title={t('sec.featured')} sub={t('sec.featured.sub')} action={<Link to="/inventory" className="btn btn-md btn-outline">{t('sec.viewAll')} <ArrowRight size={15} /></Link>} />
          {featured.length ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {featured.map((v) => <VehicleCard key={v.id} v={v} onFinance={setFinanceFor} />)}
            </div>
          ) : <NoStock loading={!publicReady} />}
        </div>
      </section>

      {/* BANK MARQUEE */}
      <section className="border-y border-[#eef0f4] bg-white py-8">
        <p className="mb-5 text-center text-xs font-semibold uppercase tracking-[.2em] text-ink-faint">{t('sec.banks')}</p>
        <div className="relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_10%,#000_90%,transparent)]">
          <div className="flex w-max animate-marquee gap-14">
            {[...state.banks, ...state.banks, ...state.banks, ...state.banks].map((b, i) => (
              <span key={i} className="flex items-center gap-2.5 text-lg font-semibold text-slate-400 grayscale transition hover:text-slate-700 hover:grayscale-0">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg text-[10px] font-bold text-white" style={{ background: b.color }}>{b.short.slice(0, 3)}</span>{b.name}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* NEW & USED */}
      <section className="bg-surface-muted py-16 md:py-24">
        <div className="container-x">
          <SectionHeader eyebrow="Inventory" title={t('sec.newUsed')} action={<Tabs value={nuTab} onChange={setNuTab} tabs={[{ id: 'new', label: t('sec.new'), count: state.vehicles.filter((v) => v.condition === 'new').length }, { id: 'used', label: t('sec.used'), count: state.vehicles.filter((v) => v.condition === 'used').length }]} />} />
          {nu.length ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {nu.map((v) => <VehicleCard key={v.id} v={v} />)}
            </div>
          ) : <NoStock loading={!publicReady} />}
          <div className="mt-8 text-center"><Link to={`/inventory?condition=${nuTab}`} className="btn btn-md btn-navy">{nuTab === 'new' ? t('sec.new') : t('sec.used')} — {t('sec.viewAll')} <ArrowRight size={15} /></Link></div>
        </div>
      </section>

      {/* WHY */}
      <section className="relative overflow-hidden bg-navy-900 py-16 text-white md:py-24">
        <div className="absolute -left-40 top-10 h-[420px] w-[420px] rounded-full bg-gold-400/10 blur-3xl" />
        <div className="container-x relative grid gap-12 lg:grid-cols-[1fr_1.2fr] lg:items-center">
          <div>
            <SectionHeader dark eyebrow="Our promise" title={t('sec.why')} sub={t('sec.why.sub')} />
            <div className="-mt-4 flex items-center gap-4 rounded-2xl border border-white/10 bg-white/5 p-5">
              <div className="font-display text-5xl font-semibold text-gold-400">{avg.toFixed(1)}</div>
              <div>
                <Stars value={Math.round(avg)} size={16} />
                <p className="mt-1 text-sm text-white/65">Average rating from {approved.length} verified customer reviews</p>
              </div>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {[[ShieldCheck, 'why.1'], [Banknote, 'why.2'], [Wrench, 'why.3'], [Repeat, 'why.4']].map(([I, k], i) => {
              const Icon = I as typeof ShieldCheck;
              return (
                <div key={i} className="rounded-2xl border border-white/10 bg-white/[.04] p-6 transition hover:border-gold-400/40 hover:bg-white/[.07]">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold-400 text-navy-900"><Icon size={20} /></span>
                  <h3 className="mt-5 text-lg font-semibold">{t(`${k}.t` as 'why.1.t')}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-white/60">{t(`${k}.d` as 'why.1.d')}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* SERVICES: finance / service / gold — dark caption cards like the reference blog row */}
      <section className="bg-white py-16 md:py-24">
        <div className="container-x">
          <SectionHeader eyebrow="Beyond the sale" title="Finance, service & gold loan — under one roof" />
          <div className="grid gap-5 md:grid-cols-3">
            {[
              { to: '/finance', icon: Banknote, title: t('sec.finance'), sub: t('sec.finance.sub'), art: <VehicleArt category="pickup" color="#f0f0ee" scene="day" />, cta: t('common.applyNow') },
              { to: '/service', icon: Wrench, title: t('sec.service'), sub: t('sec.service.sub'), art: <VehicleArt category="tractor" color="#1f5fb5" scene="studio" flip />, cta: t('common.bookService') },
              { to: '/gold-loan', icon: Coins, title: t('sec.gold'), sub: t('sec.gold.sub'), art: <GoldArt />, cta: t('common.learnMore') },
            ].map((c) => (
              <Link key={c.to} to={c.to} className="group overflow-hidden rounded-2xl bg-navy-900 shadow-card transition hover:-translate-y-1 hover:shadow-lift">
                <div className="relative aspect-[4/3] overflow-hidden">
                  <div className="h-full w-full transition duration-700 group-hover:scale-105">{c.art}</div>
                  <span className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white text-navy-900 transition group-hover:rotate-45 group-hover:bg-gold-400"><ArrowUpRight size={17} /></span>
                </div>
                <div className="flex gap-3 p-5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-gold-400"><c.icon size={18} /></span>
                  <div>
                    <h3 className="font-semibold text-white">{c.title}</h3>
                    <p className="mt-1 line-clamp-2 text-sm text-white/60">{c.sub}</p>
                    <p className="mt-3 text-sm font-semibold text-gold-400">{c.cta} →</p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* FINANCE PROCESS + BANK PARTNERS */}
      <section className="bg-surface-muted py-16 md:py-24">
        <div className="container-x grid gap-10 lg:grid-cols-2 lg:items-center">
          <div>
            <SectionHeader eyebrow="Vehicle finance" title={t('sec.finance')} sub={t('sec.finance.sub')} />
            <ol className="-mt-2 space-y-4">
              {[['Share your requirement', 'Choose the vehicle and loan amount online or at the showroom.'], ['We compare offers', 'Your application goes to the bank that fits you best.'], ['Doorstep documentation', 'Aadhaar, PAN, land records or income proof — we collect it.'], ['Approval & delivery', 'Track status live and drive home once the loan is sanctioned.']].map(([h, d], i) => (
                <li key={h} className="flex gap-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy-900 font-display text-sm font-semibold text-gold-400">{i + 1}</span>
                  <div><p className="font-semibold text-ink">{h}</p><p className="text-sm text-ink-soft">{d}</p></div>
                </li>
              ))}
            </ol>
            <div className="mt-8 flex flex-wrap gap-3"><Link to="/finance" className="btn btn-lg btn-gold">{t('common.applyNow')}</Link><Link to="/finance#emi" className="btn btn-lg btn-outline">EMI calculator</Link></div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {state.banks.map((b) => (
              <div key={b.id} className="card flex flex-col items-start gap-3 p-4">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl text-xs font-bold text-white" style={{ background: b.color }}>{b.short.slice(0, 4)}</span>
                <div><p className="text-sm font-semibold leading-tight">{b.name}</p><p className="mt-1 text-xs text-ink-faint">{b.rate}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section className="bg-white py-16 md:py-24">
        <div className="container-x">
          <SectionHeader center eyebrow="Testimonials" title={t('sec.testimonials')} />
          {tm && (
            <div className="mx-auto max-w-3xl text-center">
              <Quote size={40} className="mx-auto text-gold-400" />
              <p key={tm.id} className="mt-6 font-display text-xl leading-relaxed text-ink animate-fadeUp sm:text-2xl">“{tm.text}”</p>
              <div className="mt-6 flex items-center justify-center gap-3">
                <Avatar name={tm.name} size={44} />
                <div className="text-left"><p className="font-semibold">{tm.name}</p><p className="text-xs text-ink-faint">{tm.location} · {tm.topic === 'purchase' ? 'Vehicle purchase' : tm.topic === 'service' ? 'Service centre' : tm.topic === 'finance' ? 'Finance' : 'Gold loan'}</p></div>
              </div>
              <div className="mt-8 flex items-center justify-center gap-3">
                <button onClick={() => setTi((i) => (i - 1 + testimonials.length) % testimonials.length)} className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e4e7ee] hover:bg-navy-50" aria-label="Previous testimonial"><ChevronLeft size={18} /></button>
                <div className="flex gap-1.5">{testimonials.map((_, i) => <button key={i} onClick={() => setTi(i)} className={cn('h-2 rounded-full transition-all', i === ti % testimonials.length ? 'w-6 bg-navy-900' : 'w-2 bg-slate-300')} aria-label={`Testimonial ${i + 1}`} />)}</div>
                <button onClick={() => setTi((i) => (i + 1) % testimonials.length)} className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e4e7ee] hover:bg-navy-50" aria-label="Next testimonial"><ChevronRight size={18} /></button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* REVIEWS GRID */}
      <section className="bg-surface-muted py-16 md:py-24">
        <div className="container-x">
          <SectionHeader eyebrow="Reviews" title={t('sec.reviews')} sub={approved.length ? `${avg.toFixed(1)} out of 5 from ${approved.length} reviews` : 'Be the first to share your experience.'} action={<Link to="/reviews" className="btn btn-md btn-navy">Read all & write a review</Link>} />
          <div className="grid gap-4 md:grid-cols-3">
            {approved.slice(0, 6).map((r) => (
              <article key={r.id} className="card flex flex-col p-5">
                <div className="flex items-center justify-between"><Stars value={r.rating} /><span className="text-xs text-ink-faint">{fmtDate(r.date)}</span></div>
                <p className="mt-3 line-clamp-4 flex-1 text-sm leading-relaxed text-ink-soft">{r.text}</p>
                <div className="mt-4 flex items-center gap-2.5 border-t border-[#eef0f4] pt-4"><Avatar name={r.name} size={32} /><div><p className="text-sm font-semibold">{r.name}</p><p className="text-xs text-ink-faint">{r.location}</p></div><BadgeCheck size={16} className="ml-auto text-emerald-600" aria-label="Verified" /></div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="bg-white py-16 md:py-24">
        <div className="container-x grid gap-10 lg:grid-cols-[1fr_1.6fr]">
          <div><SectionHeader eyebrow="FAQ" title={t('sec.faq')} sub="Still have questions? Call or WhatsApp our team any time during business hours." /></div>
          <div className="space-y-3">
            {FAQS.map(([q, a], i) => (
              <div key={q} className={cn('rounded-2xl border transition', faq === i ? 'border-navy-100 bg-[#f7f8fb]' : 'border-[#eef0f4] bg-white')}>
                <button onClick={() => setFaq(faq === i ? -1 : i)} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-semibold text-ink" aria-expanded={faq === i}>
                  <span>{i + 1}. {q}</span><ChevronDown size={18} className={cn('shrink-0 transition', faq === i && 'rotate-180')} />
                </button>
                {faq === i && <p className="px-5 pb-5 text-sm leading-relaxed text-ink-soft animate-fadeUp">{a}</p>}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* LOCATION & CONTACT */}
      <section className="bg-surface-muted py-16 md:py-24">
        <div className="container-x">
          <SectionHeader eyebrow="Location" title={t('sec.contact')} />
          <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
            <MapCard />
            <div className="card flex flex-col gap-5 p-6">
              {[[MapPin, 'Showroom', state.settings.address], [Phone, 'Sales & service', state.settings.phone], [Clock, 'Working hours', 'Mon – Sat, 9:00 AM – 7:30 PM\nSun, 10:00 AM – 2:00 PM']].map(([I, h, d]) => {
                const Icon = I as typeof MapPin;
                return (
                  <div key={h as string} className="flex gap-4">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-gold-400"><Icon size={18} /></span>
                    <div><p className="text-xs font-semibold uppercase tracking-wider text-ink-faint">{h as string}</p><p className="mt-1 whitespace-pre-line font-medium text-ink">{d as string}</p></div>
                  </div>
                );
              })}
              <div className="mt-auto grid grid-cols-2 gap-2">
                <a href={`tel:${state.settings.phone.replace(/\s/g, '')}`} className="btn btn-md btn-navy"><Phone size={15} />{t('common.call')}</a>
                <a href="https://maps.google.com/?q=Bawdikheda,Madhya+Pradesh" target="_blank" rel="noreferrer" className="btn btn-md btn-outline"><Navigation size={15} />Directions</a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-white pb-16 md:pb-24">
        <div className="container-x">
          <div className="relative overflow-hidden rounded-3xl bg-navy-900">
            <div className="absolute inset-0 opacity-40"><VehicleArt category="harvester" color="#c62a2a" scene="field" /></div>
            <div className="absolute inset-0 bg-gradient-to-r from-navy-950/95 via-navy-900/80 to-navy-900/30" />
            <div className="relative flex flex-col items-start gap-5 p-8 sm:p-12 md:p-16">
              <span className="rounded-full border border-white/30 px-3 py-1 text-xs font-medium text-white">Get started</span>
              <h2 className="max-w-xl text-3xl font-semibold leading-tight text-white sm:text-4xl">{t('cta.title')}</h2>
              <p className="max-w-lg text-white/70">{t('cta.sub')}</p>
              <div className="flex flex-wrap gap-3">
                <Link to="/inventory" className="btn btn-lg btn-gold">{t('hero.cta')}</Link>
                <a href={`https://wa.me/${state.settings.whatsapp}`} target="_blank" rel="noreferrer" className="btn btn-lg btn-outline-dark">{t('common.whatsapp')}</a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <Modal open={!!financeFor} onClose={() => setFinanceFor(null)} title={t('form.finance.title')} subtitle={financeFor ? `${financeFor.brand} ${financeFor.model}` : ''} size="lg">
        {financeFor && <FinanceForm vehicle={financeFor} />}
      </Modal>
    </>
  );
}

function NoStock({ loading }: { loading: boolean }) {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
      <p className="font-display text-lg font-semibold">{loading ? 'Loading vehicles…' : 'New stock is being added'}</p>
      {!loading && <p className="max-w-md text-sm text-ink-soft">Tell us what you are looking for and we will call you as soon as a matching vehicle arrives.</p>}
      {!loading && <Link to="/contact" className="btn btn-md btn-navy mt-1">Send an enquiry</Link>}
    </div>
  );
}

export function GoldArt() {
  return (
    <svg viewBox="0 0 480 360" preserveAspectRatio="xMidYMid slice" className="h-full w-full" role="img" aria-label="Gold coins and jewellery illustration">
      <defs>
        <linearGradient id="gbg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#14223f" /><stop offset="1" stopColor="#080f22" /></linearGradient>
        <linearGradient id="gc" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#faeecb" /><stop offset=".5" stopColor="#e5b134" /><stop offset="1" stopColor="#8c5714" /></linearGradient>
        <radialGradient id="gglow"><stop offset="0" stopColor="#e5b134" stopOpacity=".45" /><stop offset="1" stopColor="#e5b134" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="480" height="360" fill="url(#gbg)" />
      <circle cx="240" cy="200" r="170" fill="url(#gglow)" />
      {[[150, 250], [190, 236], [230, 222], [170, 210], [210, 196]].map(([x, y], i) => (
        <g key={i}><ellipse cx={x} cy={y + 8} rx="46" ry="14" fill="#623b18" /><ellipse cx={x} cy={y} rx="46" ry="14" fill="url(#gc)" /><ellipse cx={x} cy={y} rx="32" ry="9" fill="none" stroke="#b07514" strokeWidth="2" /></g>
      ))}
      <rect x="276" y="200" width="120" height="52" rx="6" fill="url(#gc)" />
      <rect x="290" y="166" width="96" height="40" rx="6" fill="url(#gc)" />
      <text x="338" y="191" textAnchor="middle" fontSize="12" fontWeight="700" fill="#734617">999.9</text>
      <circle cx="330" cy="110" r="44" fill="none" stroke="url(#gc)" strokeWidth="9" />
      <circle cx="330" cy="66" r="9" fill="#f4dc93" />
    </svg>
  );
}

function MapCard() {
  return (
    <div className="relative min-h-[320px] overflow-hidden rounded-2xl border border-[#e4e7ee] bg-[#e9edf3]">
      <svg viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
        <rect width="600" height="400" fill="#eef1f5" />
        {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M${i * 60},0 L${i * 60 - 40},400`} stroke="#e1e6ee" strokeWidth="1.5" />)}
        <path d="M-20,260 C120,230 200,300 320,250 S520,180 640,210" stroke="#cfe0f5" strokeWidth="18" fill="none" />
        <path d="M0,150 L600,190" stroke="#fff" strokeWidth="14" />
        <path d="M300,0 L270,400" stroke="#fff" strokeWidth="12" />
        <path d="M0,150 L600,190" stroke="#f4dc93" strokeWidth="3" strokeDasharray="10 8" />
        <rect x="360" y="60" width="90" height="60" rx="6" fill="#dfe8d6" />
        <rect x="80" y="210" width="120" height="70" rx="6" fill="#dfe8d6" />
      </svg>
      <div className="absolute left-[48%] top-[42%] -translate-x-1/2 -translate-y-full">
        <div className="flex flex-col items-center">
          <div className="rounded-xl bg-navy-900 px-3 py-2 text-xs font-semibold text-white shadow-lift">Lovewanshi Showroom</div>
          <MapPin size={36} className="-mt-1 fill-gold-400 text-navy-900" />
        </div>
      </div>
      <a href="https://maps.google.com/?q=Bawdikheda,Madhya+Pradesh" target="_blank" rel="noreferrer" className="absolute bottom-4 left-4 btn btn-sm btn-navy">Open in Google Maps</a>
      <span className="absolute bottom-4 right-4 rounded-full bg-white/90 px-2.5 py-1 text-[10px] text-ink-faint">Illustrative map</span>
    </div>
  );
}
