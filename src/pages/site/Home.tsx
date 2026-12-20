import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, MapPin, Phone, Search } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import { useStore } from '@/store/AppStore';
import { CATEGORIES, LOCATIONS } from '@/data/catalog';
import { HeroScene, RoadScene, VehicleArt } from '@/components/site/VehicleArt';
import { ArrowButton, HairGrid, Label, SerifHeading, WideTitle } from '@/components/site/Editorial';
import { Avatar, Modal, Stars } from '@/components/ui';
import { FinanceForm } from '@/components/shared/Forms';
import { cn, inr } from '@/lib/format';
import type { Vehicle, VehicleCategory } from '@/types';

const BUDGETS = [
  { id: '', en: 'Any budget' }, { id: '0-500000', en: 'Under ₹5 Lakh' }, { id: '500000-1000000', en: '₹5 – 10 Lakh' },
  { id: '1000000-2000000', en: '₹10 – 20 Lakh' }, { id: '2000000-99999999', en: 'Above ₹20 Lakh' },
];

function BlurWords({ text, delay = 0 }: { text: string; delay?: number }) {
  return <>{text.split(' ').map((w, i) => <span key={i} className="inline-block animate-blurIn" style={{ animationDelay: `${delay + i * 0.08}s` }}>{w}&nbsp;</span>)}</>;
}

/** Minimal search bar under the hero: three hairline fields and a search button. */
function HeroSearch() {
  const { t } = useI18n();
  const nav = useNavigate();
  const [cat, setCat] = useState('');
  const [budget, setBudget] = useState('');
  const [loc, setLoc] = useState('');
  const go = () => {
    const p = new URLSearchParams();
    if (cat) p.set('category', cat);
    if (budget) p.set('price', budget);
    if (loc) p.set('location', loc);
    nav(`/inventory?${p.toString()}`);
  };
  const field = 'h-12 w-full appearance-none bg-transparent pr-6 text-[13px] text-white focus:outline-none [&>option]:text-ink';
  return (
    <div className="grid border border-white/15 sm:grid-cols-[1fr_1fr_1fr_auto]">
      {[
        [t('search.category'), <select key="c" value={cat} onChange={(e) => setCat(e.target.value)} className={field} aria-label={t('search.category')}><option value="">{t('search.all')}</option>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.en}</option>)}</select>],
        [t('search.budget'), <select key="b" value={budget} onChange={(e) => setBudget(e.target.value)} className={field} aria-label={t('search.budget')}>{BUDGETS.map((b) => <option key={b.id} value={b.id}>{b.en}</option>)}</select>],
        [t('search.location'), <select key="l" value={loc} onChange={(e) => setLoc(e.target.value)} className={field} aria-label={t('search.location')}><option value="">{t('search.any')}</option>{LOCATIONS.map((l) => <option key={l}>{l}</option>)}</select>],
      ].map(([label, el], i) => (
        <label key={i} className="relative block border-b border-white/15 px-5 pt-3 sm:border-b-0 sm:border-r">
          <span className="block text-[9.5px] font-semibold uppercase tracking-[.2em] text-white/45">{label}</span>
          {el}
          <ChevronDown size={14} className="pointer-events-none absolute bottom-4 right-5 text-white/40" />
        </label>
      ))}
      <button onClick={go} className="flex h-16 items-center justify-center gap-2 bg-white px-8 text-[11.5px] font-semibold uppercase tracking-[.14em] text-ink transition hover:bg-gold-200 sm:h-auto"><Search size={15} />{t('search.go')}</button>
    </div>
  );
}

const BRAND_STYLE: Record<string, string> = {
  'Mahindra': 'font-wide text-[17px] tracking-[.08em]', 'Swaraj': 'font-editorial text-[30px] italic', 'John Deere': 'font-wide text-[14px] tracking-[.2em]',
  'Tata': 'font-wide text-[22px] tracking-[.35em]', 'Maruti Suzuki': 'text-[15px] font-semibold uppercase tracking-[.3em]', 'JCB': 'font-wide text-[26px] tracking-[.02em]',
  'Hyundai': 'font-editorial text-[30px]', 'Toyota': 'text-[16px] font-bold uppercase tracking-[.42em]', 'Preet': 'font-editorial text-[30px] italic',
  'Kubota': 'font-wide text-[16px] tracking-[.24em]', 'New Holland': 'text-[15px] font-medium uppercase tracking-[.32em]',
};

const FAQS = [
  ['Do you sell both new and used vehicles?', 'Yes. We are a multi-brand dealer for new tractors, cars, pickups, JCB and harvesters, and every pre-owned vehicle goes through a 120-point inspection with document verification.'],
  ['How quickly can I get vehicle finance?', 'Most applications get an in-principle decision from our partner banks within 24–72 hours once documents are complete. Our team collects documents at your village if required.'],
  ['Can I exchange my old tractor or car?', 'Yes. Our evaluators give a transparent valuation on the spot, adjusted directly against your new purchase.'],
  ['Do you service vehicles not bought from you?', 'Yes. The Lovewanshi Service Centre services all major tractor, car and commercial vehicle brands, with village pickup available.'],
  ['How does gold loan assistance work?', 'We connect you with trusted banks and NBFCs for gold loans, help with paperwork and schedule valuation. The loan is sanctioned and disbursed by the partner institution.'],
];

export default function Home() {
  const { t, lang } = useI18n();
  const { state, publicReady } = useStore();
  const [financeFor, setFinanceFor] = useState<Vehicle | null>(null);
  const [slide, setSlide] = useState(0);
  const [faq, setFaq] = useState(0);
  const available = state.vehicles.filter((v) => v.status !== 'sold');
  const showroom = (available.some((v) => v.featured) ? available.filter((v) => v.featured) : available).slice(0, 8);
  const cur = showroom[slide % Math.max(1, showroom.length)];
  const approved = state.reviews.filter((r) => r.status === 'approved');
  const avg = approved.length ? approved.reduce((a, r) => a + r.rating, 0) / approved.length : 0;
  const counts = useMemo(() => Object.fromEntries(CATEGORIES.map((c) => [c.id, available.filter((v) => v.category === c.id).length])) as Record<VehicleCategory, number>, [available]);
  const brands = useMemo(() => {
    const m = new Map<string, number>();
    available.forEach((v) => m.set(v.brand, (m.get(v.brand) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7);
  }, [available]);

  return (
    <>
      {/* ============ HERO (dark, full-bleed image, extended caps headline) ============ */}
      <section className="bg-navy-900 pb-16 pt-6 text-white sm:pb-24">
        <div className="container-x">
          <div className="relative">
            <div className="relative aspect-[4/3] overflow-hidden sm:aspect-[21/9]">
              <HeroScene />
              <div className="absolute inset-0 bg-gradient-to-t from-navy-900 via-transparent to-navy-900/40" />
            </div>
            <div className="relative -mt-10 flex flex-col items-center px-5 text-center sm:-mt-16">
              <p className="mb-4 text-[10.5px] font-semibold uppercase tracking-[.28em] text-white/55 animate-fadeUp">{t('hero.eyebrow')}</p>
              <h1 className="font-wide text-[34px] leading-[.98] sm:text-[56px] lg:text-[76px]">
                <BlurWords text={`${t('hero.title1')} ${t('hero.title2')}`} />
              </h1>
              <p className="mt-5 max-w-xl text-[14px] leading-relaxed text-white/65 animate-fadeUp [animation-delay:.5s]">A curated yard of new and certified tractors, cars, pickups, JCBs and harvesters — with bank finance, service and gold-loan assistance under one roof.</p>
              <div className="mt-7 flex flex-wrap justify-center gap-3 animate-fadeUp [animation-delay:.7s]">
                <ArrowButton to="/inventory" dark>{t('hero.cta')}</ArrowButton>
                <Link to="/finance" className="btn btn-md text-white/80 underline decoration-white/30 underline-offset-[6px] hover:text-white">{t('hero.cta2')}</Link>
              </div>
            </div>
          </div>
          <div className="mt-14"><HeroSearch /></div>
          <div className="mt-px grid grid-cols-2 border border-t-0 border-white/15 md:grid-cols-4">
            {[['3,200+', t('stats.sold')], ['9,500+', t('stats.customers')], [`${Math.max(state.banks.length, 1)}`, t('stats.banks')], ['18', t('stats.years')]].map(([n, l], i) => (
              <div key={l} className={cn('px-5 py-6', i % 2 === 0 && 'border-r border-white/15', i < 2 && 'border-b border-white/15 md:border-b-0', i === 1 && 'md:border-r', i === 2 && 'md:border-r')}>
                <p className="font-editorial text-[44px] leading-none text-white">{n}</p>
                <p className="mt-2 text-[10.5px] font-semibold uppercase tracking-[.18em] text-white/45">{l}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============ BRANDS (black hairline grid) ============ */}
      <section className="bg-navy-900 pb-24 text-white">
        <div className="container-x">
          <div className="grid grid-cols-2 border-l border-t border-white/10 lg:grid-cols-3">
            <div className="col-span-2 flex min-h-[260px] flex-col justify-between border-b border-r border-white/10 p-6 sm:col-span-1 sm:row-span-2 sm:min-h-[400px] sm:p-8">
              <WideTitle dark>World-class<br />automotive<br />brands</WideTitle>
              <div>
                <p className="max-w-xs text-[13px] leading-relaxed text-white/55">Authorised and multi-brand stock from the names farmers, transporters and families trust — new and certified pre-owned.</p>
                <Link to="/inventory" className="mt-5 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[.16em] text-white">All brands <ArrowRight size={13} /></Link>
              </div>
            </div>
            {(brands.length ? brands : [['Mahindra', 0], ['Swaraj', 0], ['John Deere', 0], ['Tata', 0], ['JCB', 0], ['Maruti Suzuki', 0]] as [string, number][]).map(([b, n]) => (
              <Link key={b} to={`/inventory?brand=${encodeURIComponent(b)}`} className="group relative flex min-h-[132px] items-center justify-center border-b border-r border-white/10 p-6 transition hover:bg-white/[.03] sm:min-h-[200px]">
                <span className={cn('text-center text-white/70 transition group-hover:text-white max-sm:!text-[13px]', BRAND_STYLE[b] ?? 'font-wide text-[16px] tracking-[.14em]')}>{b}</span>
                {n > 0 && <span className="absolute bottom-4 right-5 text-[10px] font-semibold uppercase tracking-[.16em] text-white/30 opacity-0 transition group-hover:opacity-100">{n} in stock →</span>}
              </Link>
            ))}
            <div className="min-h-[132px] border-b border-r border-white/10 sm:min-h-[200px] lg:hidden" aria-hidden />
          </div>
        </div>
      </section>

      {/* ============ WELCOME STATEMENT (white) ============ */}
      <section className="bg-white py-20 sm:py-28">
        <div className="container-x">
          <Label>Welcome to Lovewanshi</Label>
          <p className="mt-8 max-w-5xl text-[26px] font-medium leading-[1.22] tracking-tight text-ink sm:text-[38px] [text-indent:18%]">
            We believe the vehicle that carries your harvest, your family and your business deserves an equally honest experience. Every vehicle in our yard is inspected, documented and priced to earn your trust.
          </p>
          <p className="ml-auto mt-10 max-w-sm text-[13px] leading-relaxed text-ink-soft">Serving Bawdikheda and the surrounding districts of Madhya Pradesh since 2008 — sales, finance, service and gold-loan assistance from one family-run team.</p>
        </div>
      </section>
      <section className="bg-white">
        <div className="aspect-[16/9] sm:aspect-[21/8]"><RoadScene category="car" color="#f2f2f0" /></div>
      </section>

      {/* ============ SHOWROOM CAROUSEL (white, product on white) ============ */}
      <section className="bg-white py-20 sm:py-28">
        <div className="container-x">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <WideTitle>Available in<br />our showroom</WideTitle>
            <ArrowButton to="/inventory">{t('hero.cta')}</ArrowButton>
          </div>
          {cur ? (
            <div className="mx-auto mt-10 max-w-4xl text-center">
              <Link to={`/vehicle/${cur.id}`} className="block aspect-[16/9] animate-fadeUp" key={cur.id} aria-label={`${cur.brand} ${cur.model}`}>
                <VehicleArt category={cur.category} color={cur.color} scene="white" label={`${cur.brand} ${cur.model}`} />
              </Link>
              <div className="mt-2 flex items-center justify-center gap-4">
                <button onClick={() => setSlide((s) => (s - 1 + showroom.length) % showroom.length)} className="p-2 text-ink-soft hover:text-ink" aria-label="Previous vehicle"><ChevronLeft size={18} /></button>
                <div className="relative h-px w-40 bg-black/15"><span className="absolute inset-y-[-1px] left-0 bg-ink transition-all duration-500" style={{ width: `${((slide % showroom.length) + 1) / showroom.length * 100}%` }} /></div>
                <button onClick={() => setSlide((s) => (s + 1) % showroom.length)} className="p-2 text-ink-soft hover:text-ink" aria-label="Next vehicle"><ChevronRight size={18} /></button>
              </div>
              <h3 className="mt-8 font-wide text-[20px] sm:text-[24px]">{cur.brand} {cur.model}</h3>
              <p className="mx-auto mt-3 max-w-xl text-[13px] leading-relaxed text-ink-soft">{cur.description}</p>
              <div className="mx-auto mt-7 grid max-w-2xl grid-cols-2 border-y border-black/10 text-left sm:grid-cols-4">
                {[['Year', String(cur.year)], ['Power', cur.power], [cur.condition === 'new' ? 'Condition' : 'Usage', cur.condition === 'new' ? 'New' : cur.usage], ['Price', inr(cur.price)]].map(([k, v], i) => (
                  <div key={k} className={cn('px-4 py-4', i % 2 === 0 && 'border-r border-black/10', i === 1 && 'sm:border-r', i < 2 && 'border-b border-black/10 sm:border-b-0')}>
                    <p className="text-[9.5px] font-semibold uppercase tracking-[.2em] text-ink-faint">{k}</p>
                    <p className="mt-1 text-[14px] font-semibold">{v}</p>
                  </div>
                ))}
              </div>
              <div className="mt-7 flex flex-wrap justify-center gap-3">
                <Link to={`/vehicle/${cur.id}`} className="btn btn-md btn-navy">{t('common.viewDetails')}<ChevronRight size={14} /></Link>
                {cur.financeAvailable && <button onClick={() => setFinanceFor(cur)} className="btn btn-md btn-outline">{t('common.financeEnquiry')}</button>}
              </div>
            </div>
          ) : (
            <div className="mt-10 border border-black/10 px-6 py-16 text-center">
              <p className="font-editorial text-[30px]">{publicReady ? <>New stock <em>is on its way.</em></> : 'Loading vehicles…'}</p>
              {publicReady && <Link to="/contact" className="btn btn-md btn-outline mt-6">Tell us what you need</Link>}
            </div>
          )}
        </div>
      </section>

      {/* ============ QUOTE IN PARENTHESES (dark, hairline grid) ============ */}
      <section className="relative overflow-hidden bg-navy-900 py-24 text-white sm:py-32">
        <HairGrid cols={4} dark />
        <div className="container-x relative">
          <div className="relative mx-auto flex max-w-5xl items-center justify-center px-10 sm:px-24">
            <span className="absolute left-0 top-1/2 -translate-y-1/2 font-editorial text-[150px] leading-none text-white/90 sm:text-[260px]" aria-hidden>(</span>
            <blockquote className="text-center font-editorial text-[24px] leading-[1.25] sm:text-[34px]">
              One family, one yard. Every vehicle is inspected, every document checked, and every customer <em>treated like family.</em>
            </blockquote>
            <span className="absolute right-0 top-1/2 -translate-y-1/2 font-editorial text-[150px] leading-none text-white/90 sm:text-[260px]" aria-hidden>)</span>
          </div>
          <p className="mt-10 text-center text-[10px] font-semibold uppercase tracking-[.24em] text-white/40">Since 2008 · Bawdikheda, M.P.</p>
          <div className="mt-16 flex flex-wrap items-center justify-center gap-x-12 gap-y-5 border-t border-white/10 pt-10 text-white/45">
            {state.banks.map((b, i) => (
              <span key={b.id} className={cn('text-[15px]', i % 3 === 0 ? 'font-wide tracking-[.12em]' : i % 3 === 1 ? 'font-editorial text-[22px] italic' : 'font-semibold uppercase tracking-[.3em] text-[13px]')}>{b.short === 'MMFSL' ? 'Mahindra Finance' : b.name.replace(' Finance', '')}</span>
            ))}
          </div>
        </div>
      </section>

      {/* ============ CATEGORIES (light editorial panels) ============ */}
      <section className="relative bg-surface-muted py-20 sm:py-28">
        <HairGrid cols={4} />
        <div className="container-x relative">
          <div className="grid gap-8 border-b border-black/10 pb-10 md:grid-cols-[1fr_1fr]">
            <SerifHeading a="Six categories," b="one trusted yard." />
            <p className="max-w-sm self-end text-[13px] leading-relaxed text-ink-soft md:ml-auto">{t('sec.categories.sub')} Every listing shows the real price, the real condition and the finance you can expect.</p>
          </div>
          <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3">
            {CATEGORIES.map((c, i) => (
              <Link key={c.id} to={`/inventory?category=${c.id}`} className="group block">
                <div className="aspect-[4/3] overflow-hidden bg-navy-900">
                  <VehicleArt category={c.id} scene={(['studio', 'dusk', 'studio', 'dusk', 'field', 'studio'] as const)[i]} color={['#c8262c', '#2c3e66', '#f0f0ee', '#e8e8e4', '#f2b31b', '#c62a2a'][i]} className="transition duration-700 group-hover:scale-[1.04]" label={c.en} />
                </div>
                <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-black/10 pt-3">
                  <h3 className="min-w-0 truncate font-wide text-[13px] sm:text-[15px]">{lang === 'hi' ? c.hi : c.en.split(' /')[0]}</h3>
                  <span className="shrink-0 text-[10px] font-semibold uppercase tracking-[.16em] text-ink-faint">{counts[c.id]} in stock</span>
                </div>
                <p className="mt-1.5 hidden text-[12.5px] text-ink-soft sm:block">{c.blurb}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ============ NUMBERS (white, hairline columns) ============ */}
      <section className="relative bg-white py-20 sm:py-28">
        <HairGrid cols={4} />
        <div className="container-x relative">
          <div className="grid gap-8 md:grid-cols-[1fr_1fr]">
            <SerifHeading a="Eighteen years," b="one promise." />
            <p className="max-w-sm self-end text-[13px] leading-relaxed text-ink-soft md:ml-auto">We sell what we would buy ourselves — and we stay with you after the sale, through finance, service and the next upgrade.</p>
          </div>
          <div className="mt-16 grid grid-cols-2 lg:grid-cols-4">
            {[['Founded', '2008', 'A small yard on Main Road, Bawdikheda.'], ['Delivered', '3,200+', 'Tractors, cars and commercial vehicles.'], ['Bank partners', String(Math.max(state.banks.length, 1)), 'Loans compared for every buyer.'], ['Rating', approved.length ? avg.toFixed(1) : '—', approved.length ? `From ${approved.length} published reviews.` : 'Reviews appear as customers post them.']].map(([k, n, d]) => (
              <div key={k} className="px-1 py-6 sm:px-5">
                <Label>{k}</Label>
                <p className="mt-3 font-editorial text-[52px] leading-none sm:text-[64px]">{n}</p>
                <p className="mt-3 max-w-[220px] text-[12.5px] text-ink-soft">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============ HOW BUYING WORKS (dark timeline) ============ */}
      <section className="relative bg-navy-900 py-20 text-white sm:py-28">
        <HairGrid cols={4} dark />
        <div className="container-x relative">
          <SerifHeading dark a="How buying works," b="step by step." />
          <div className="mt-14 grid gap-10 lg:grid-cols-[1fr_1.15fr]">
            <div className="aspect-[4/5] overflow-hidden grayscale"><VehicleArt category="tractor" color="#c8262c" scene="dusk" flip label="Tractor at dusk" /></div>
            <ol>
              {[['01', 'Choose your vehicle', 'Browse the yard online or visit Bawdikheda. Test drives on request, exchange valuation on the spot.'],
                ['02', 'Finance in a day', 'We send your application to the partner bank that suits you and track it until approval.'],
                ['03', 'Paperwork handled', 'Aadhaar, PAN, land records, RTO and insurance — collected at your village if needed.'],
                ['04', 'Delivered and serviced', 'Handover with training, free first services at the Lovewanshi Service Centre.'],
                ['05', 'Here for the next one', 'Service reminders, gold-loan assistance and a fair exchange when it is time to upgrade.']].map(([n, h, d]) => (
                <li key={n} className="grid grid-cols-[56px_1fr] gap-4 border-t border-white/10 py-6 last:border-b">
                  <span className="text-[10.5px] font-semibold tracking-[.2em] text-white/40">{n}</span>
                  <div><p className="text-[15px] font-semibold text-white">{h}</p><p className="mt-1.5 text-[13px] leading-relaxed text-white/55">{d}</p></div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* ============ SERVICES (three panels) ============ */}
      <section className="relative bg-surface-muted py-20 sm:py-28">
        <HairGrid cols={4} />
        <div className="container-x relative">
          <div className="grid gap-8 border-b border-black/10 pb-10 md:grid-cols-[1fr_1fr]">
            <SerifHeading a="Finance, service," b="and gold loans." />
            <p className="max-w-sm self-end text-[13px] leading-relaxed text-ink-soft md:ml-auto">Everything after the purchase, handled by the same team that sold you the vehicle.</p>
          </div>
          <div className="mt-10 grid gap-x-4 gap-y-10 md:grid-cols-3">
            {[
              { to: '/finance', label: t('sec.finance'), sub: t('sec.finance.sub'), art: <VehicleArt category="pickup" color="#f0f0ee" scene="day" /> },
              { to: '/service', label: t('sec.service'), sub: t('sec.service.sub'), art: <VehicleArt category="tractor" color="#1f5fb5" scene="studio" flip /> },
              { to: '/gold-loan', label: t('sec.gold'), sub: t('sec.gold.sub'), art: <GoldArt /> },
            ].map((c) => (
              <Link key={c.to} to={c.to} className="group block">
                <div className="aspect-[4/3] overflow-hidden"><div className="h-full w-full transition duration-700 group-hover:scale-[1.04]">{c.art}</div></div>
                <div className="mt-4 flex items-center justify-between border-t border-black/10 pt-3">
                  <h3 className="font-wide text-[13px]">{c.label}</h3>
                  <ArrowUpRight size={16} className="text-ink-faint transition group-hover:rotate-45 group-hover:text-ink" />
                </div>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-soft">{c.sub}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ============ REVIEWS (white, four columns) ============ */}
      <section className="relative bg-white py-20 sm:py-28">
        <div className="container-x relative">
          <div className="grid gap-8 border-b border-black/10 pb-10 md:grid-cols-[1fr_1fr]">
            <SerifHeading a="What our customers" b="say about us." />
            <div className="self-end md:ml-auto md:text-right">
              {approved.length > 0 && <div className="flex items-center gap-3 md:justify-end"><Stars value={Math.round(avg)} /><span className="text-[13px] text-ink-soft">{avg.toFixed(1)} from {approved.length} reviews</span></div>}
              <ArrowButton to="/reviews" className="mt-4">Read all · write a review</ArrowButton>
            </div>
          </div>
          {approved.length ? (
            <div className="mt-10 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {approved.slice(0, 4).map((r) => (
                <figure key={r.id} className="flex flex-col">
                  <Stars value={r.rating} size={13} />
                  <blockquote className="mt-4 flex-1 font-editorial text-[20px] leading-[1.3]">“{r.text}”</blockquote>
                  <figcaption className="mt-5 flex items-center gap-3 border-t border-black/10 pt-4"><Avatar name={r.name} size={30} /><div><p className="text-[13px] font-semibold">{r.name}</p><p className="text-[11px] uppercase tracking-[.14em] text-ink-faint">{r.location}</p></div></figcaption>
                </figure>
              ))}
            </div>
          ) : <p className="mt-10 font-editorial text-[24px] text-ink-soft">Be the first to <em>share your experience.</em></p>}
        </div>
      </section>

      {/* ============ FAQ + CONTACT (light) ============ */}
      <section className="bg-surface-muted py-20 sm:py-28">
        <div className="container-x grid gap-12 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <SerifHeading a="Questions," b="answered." />
            <div className="mt-10 space-y-4 text-[13px] text-ink-soft">
              <p className="flex gap-3"><MapPin size={16} className="mt-0.5 shrink-0 text-ink" />{state.settings.address}</p>
              <p className="flex gap-3"><Phone size={16} className="mt-0.5 shrink-0 text-ink" />{state.settings.phone}</p>
            </div>
          </div>
          <div className="border-t border-black/10">
            {FAQS.map(([q, a], i) => (
              <div key={q} className="border-b border-black/10">
                <button onClick={() => setFaq(faq === i ? -1 : i)} className="flex w-full items-center justify-between gap-6 py-5 text-left" aria-expanded={faq === i}>
                  <span className="flex gap-5"><span className="pt-0.5 text-[10.5px] font-semibold tracking-[.2em] text-ink-faint">0{i + 1}</span><span className="text-[15px] font-medium">{q}</span></span>
                  <span className={cn('text-xl font-light leading-none transition', faq === i && 'rotate-45')}>+</span>
                </button>
                {faq === i && <p className="pb-6 pl-11 pr-8 text-[13.5px] leading-relaxed text-ink-soft animate-fadeUp">{a}</p>}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============ CTA (dark image) ============ */}
      <section className="relative overflow-hidden bg-navy-900 text-white">
        <div className="absolute inset-0 opacity-50 grayscale"><VehicleArt category="harvester" color="#c62a2a" scene="dusk" /></div>
        <div className="absolute inset-0 bg-gradient-to-r from-navy-950 via-navy-950/70 to-navy-950/20" />
        <HairGrid cols={4} dark />
        <div className="container-x relative flex min-h-[520px] flex-col justify-between py-16 sm:min-h-[620px] sm:py-20">
          <SerifHeading dark a="Visit the showroom," b="by appointment." className="sm:text-[72px]" />
          <div className="max-w-sm sm:ml-auto">
            <p className="text-[13px] leading-relaxed text-white/65">Main Road, Bawdikheda. Monday to Saturday, 9:00 to 19:30. Tell us when you are coming and we will keep the vehicle ready.</p>
            <div className="mt-5 flex gap-3">
              <Link to="/contact" className="btn btn-md btn-outline-dark">Book a visit</Link>
              <a href={`https://wa.me/${state.settings.whatsapp}`} target="_blank" rel="noreferrer" className="btn btn-md btn-ghost-dark">{t('common.whatsapp')}</a>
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

export function GoldArt() {
  return (
    <svg viewBox="0 0 480 360" preserveAspectRatio="xMidYMid slice" className="h-full w-full" role="img" aria-label="Gold coins and bars illustration">
      <defs>
        <linearGradient id="gbg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#141414" /><stop offset="1" stopColor="#050505" /></linearGradient>
        <linearGradient id="gc" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#f3ead2" /><stop offset=".5" stopColor="#c9a866" /><stop offset="1" stopColor="#6e5428" /></linearGradient>
        <radialGradient id="gglow"><stop offset="0" stopColor="#c2b79c" stopOpacity=".3" /><stop offset="1" stopColor="#c2b79c" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="480" height="360" fill="url(#gbg)" />
      <circle cx="240" cy="210" r="170" fill="url(#gglow)" />
      {[[150, 250], [190, 236], [230, 222], [170, 210], [210, 196]].map(([x, y], i) => (
        <g key={i}><ellipse cx={x} cy={y + 8} rx="46" ry="14" fill="#4a3a1e" /><ellipse cx={x} cy={y} rx="46" ry="14" fill="url(#gc)" /><ellipse cx={x} cy={y} rx="32" ry="9" fill="none" stroke="#8f7238" strokeWidth="2" /></g>
      ))}
      <rect x="276" y="200" width="120" height="52" fill="url(#gc)" />
      <rect x="290" y="166" width="96" height="40" fill="url(#gc)" />
      <text x="338" y="191" textAnchor="middle" fontSize="12" fontWeight="700" fill="#5a4520">999.9</text>
    </svg>
  );
}
