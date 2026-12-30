import { LenderLogos } from '@/components/site/LenderLogos';
import { useCallback, useEffect, useMemo, useState, lazy, Suspense } from 'react';
import { FAQ_GROUPS } from '@/lib/faqs.js';
import { vehiclePath } from '@/lib/vehicle-url.js';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, Clock, Coins, Handshake, Headset, MapPin, Navigation, Pause, Phone, Play, ShieldCheck, Wrench, type LucideIcon } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import { useStore } from '@/store/AppStore';
import { VehicleArt } from '@/components/site/VehicleArt';
import { Reveal, Tilt } from '@/components/site/Motion';
import { RoadLines } from '@/components/site/RoadLines';
import { Pic } from '@/components/site/Pic';
import { motionOk } from '@/motion/motion';
import { Words } from '@/motion/parts';
const GalleryRing = lazy(() => import('@/components/site/GalleryRing').then((m) => ({ default: m.GalleryRing })));
const Showroom3D = lazy(() => import('@/components/site/Showroom3D').then((m) => ({ default: m.Showroom3D })));
import { ApplyBanners } from '@/components/site/ApplyBanners';
import { Avatar, Modal, Stars } from '@/components/ui';
import { MixTitle } from '@/components/ui/MixTitle';
import { EnquiryForm, FinanceForm } from '@/components/shared/Forms';
import { cn, inr } from '@/lib/format';
import type { DictKey } from '@/i18n/dict';
import type { Vehicle, VehicleCategory } from '@/types';

const CAT_NAME: Record<VehicleCategory, string> = { car: 'Car', tractor: 'Tractor', pickup: 'Loading Vehicle', jcb: 'JCB', harvester: 'Harvester', matador: 'Matador' };

/**
 * The business's own photos, one for each headline (public/images/home-hd). `name-m` is the crop for phones and tablets;
 * `wide` and `small` say which part stays in view when the screen is narrower than the photo;
 * `zoom` is the point the slow movement keeps still (so nobody slides under the green edge).
 */
const SLIDES: { key: DictKey; img: string; alt: string; wide: string; small: string; zoom?: string }[] = [
  { key: 'hero.s1', img: 'showroom', alt: 'Cars for sale in front of the Lovewanshi Enterprises shop in Bawdikheda', wide: '78% 100%', small: '75% 75%' },
  { key: 'hero.s6', img: 'team', alt: 'Group photo at a finance company event, with a framed certificate', wide: '42% 45%', small: '50% 40%' },
  { key: 'hero.s3', img: 'office', alt: 'Three people with a 2025 calendar at the desk in the Lovewanshi office', wide: '92% 30%', small: '60% 25%' },
  { key: 'hero.s4', img: 'sign', alt: 'Lovewanshi Enterprises painted in gold on the office wall, with flower garlands', wide: '55% 40%', small: '30% 35%' },
  { key: 'hero.s5', img: 'greeting', alt: 'Two people shaking hands in the Lovewanshi office', wide: '50% 12%', small: '50% 20%', zoom: '0% 40%' },
];
/** Same split as the preloads in index.html: the layout with the photo beside the words starts at 1024px. */
function SlidePhoto({ s, first, hidden }: { s: (typeof SLIDES)[number]; first?: boolean; hidden?: boolean }) {
  const src = `/images/home-hd/${s.img}`;
  return (
    <>
      <source media="(max-width: 1023px)" type="image/avif" srcSet={`${src}-m.avif`} />
      <source media="(max-width: 1023px)" srcSet={`${src}-m.webp`} />
      <source type="image/avif" srcSet={`${src}.avif`} />
      <img src={`${src}.webp`} alt={hidden ? '' : s.alt} fetchPriority={first ? 'high' : hidden ? 'low' : undefined} decoding={first || hidden ? 'async' : 'sync'} style={{ '--wide': s.wide, '--small': s.small, transformOrigin: s.zoom } as React.CSSProperties} />
    </>
  );
}
const SLIDE_MS = 6500;

/** Category cards of the template, with photos cut from the banner artwork. */
const RANGE: { img: string; to: string; en: [string, string]; hi: [string, string] }[] = [
  { img: 'cars', to: '/inventory?category=car', en: ['Cars', 'Stylish & Reliable'], hi: ['कार', 'स्टाइलिश और भरोसेमंद'] },
  { img: 'four-wheelers', to: '/inventory?category=car&condition=new', en: ['4-Wheelers', 'Power & Comfort'], hi: ['फोर-व्हीलर', 'ताकत और आराम'] },
  { img: 'matador', to: '/inventory?category=matador', en: ['Matador', 'For Every Journey'], hi: ['मैटाडोर', 'हर सफर के लिए'] },
  { img: 'pickup', to: '/inventory?category=pickup', en: ['Loading Vehicle', 'Work & Travel'], hi: ['लोडिंग वाहन', 'काम और सफर'] },
  { img: 'jcb', to: '/inventory?category=jcb', en: ['JCB', 'Work Made Easy'], hi: ['जेसीबी', 'काम हुआ आसान'] },
  { img: 'tractor', to: '/inventory?category=tractor', en: ['Tractors', "Farmers' Pride"], hi: ['ट्रैक्टर', 'किसानों की शान'] },
  { img: 'harvester', to: '/inventory?category=harvester', en: ['Harvester', 'Greater Productivity'], hi: ['हार्वेस्टर', 'ज़्यादा पैदावार'] },
];

/** Four common questions from the shared FAQ (src/lib/faqs.js); the full list is on /faq. */
const HOME_FAQ: [string, number][] = [['buying', 0], ['buying', 3], ['finance', 1], ['service', 0]];
const homeFaq = (lang: string) => HOME_FAQ.map(([g, n]) => { const it = FAQ_GROUPS.find((x) => x.id === g)!.items[n]; return lang === 'hi' ? it.hi : it.en; });

function SectionTitle({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 md:mb-8">
      <h2 className="m-dash text-3xl sm:text-4xl" data-m="title"><span className="block"><MixTitle>{title}</MixTitle></span></h2>
      {action && <Reveal kind="fade" delay={260}>{action}</Reveal>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Hero                                                               */
/* ------------------------------------------------------------------ */
type Layer = { n: number; slide: number };

function Hero() {
  const { t, lang } = useI18n();
  // the last two pictures stay on the page: the new one slides over the one before it
  const [layers, setLayers] = useState<Layer[]>([{ n: 0, slide: 0 }]);
  const { slide } = layers[layers.length - 1];
  const show = useCallback((next: (s: number) => number) => setLayers((ls) => {
    const top = ls[ls.length - 1], to = (next(top.slide) + SLIDES.length) % SLIDES.length;
    return to === top.slide ? ls : [top, { n: top.n + 1, slide: to }];
  }), []);
  const [paused, setPaused] = useState(false);
  // visitors who ask for reduced motion start with the slides standing still
  const [stopped, setStopped] = useState(() => !motionOk());
  const still = paused || stopped;
  // the other photos are fetched once the page has settled, so a slide never opens on an empty picture
  const [fetchRest, setFetchRest] = useState(false);
  useEffect(() => { const id = window.setTimeout(() => setFetchRest(true), 2500); return () => window.clearTimeout(id); }, []);
  // the pause button also stops the slow lights and lines behind the words
  useEffect(() => {
    document.documentElement.classList.toggle('m-still', stopped);
    return () => document.documentElement.classList.remove('m-still');
  }, [stopped]);
  useEffect(() => {
    if (still) return;
    const id = window.setTimeout(() => show((s) => s + 1), SLIDE_MS);
    return () => window.clearTimeout(id);
  }, [slide, still, show]);

  return (
    <section className="overflow-x-clip" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)} aria-roledescription="carousel" aria-label="Highlights">
      <div data-spot className="flex flex-col bg-navy-900 text-white lg:grid lg:min-h-[min(640px,calc(100svh-150px))] lg:grid-cols-[42fr_58fr]">
        {/* the words have their own solid area, so nothing covers the vehicles */}
        <div className="hero-panel order-2 z-[1] lg:order-none">
          <RoadLines />
          <span className="spot-light" aria-hidden />
          <div className="m-seq relative flex h-full flex-col justify-center px-4 pb-8 pt-7 sm:px-6 lg:pb-24 lg:pl-[max(2.5rem,calc((100vw-1480px)/2+2.5rem))] lg:pr-6 lg:pt-12">
            <div>
              <h1 className="min-h-[2.2em] text-[2.1rem] leading-[1.14] sm:text-[2.8rem] hd:text-[3.5rem]" aria-live="polite">
                <span key={slide} className="block"><Words>{t(SLIDES[slide].key)}</Words></span>
                <span className="block" data-no-translate>{lang === 'hi' ? 'लववंशी के साथ' : 'With Lovewanshi'}</span>
              </h1>
            </div>
            <p className="mt-5 max-w-[44ch] text-lg leading-relaxed text-white/85">{t('hero.lead')}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/inventory" className="btn btn-lg btn-gold flex-1 sm:flex-none">{t('hero.explore')}</Link>
              <Link to="/finance#emi" className="btn btn-lg btn-outline-dark flex-1 sm:flex-none">EMI calculator</Link>
            </div>
            <div className="mt-6 flex items-center gap-1">
              <button onClick={() => show((s) => s - 1)} className="-ml-2 flex h-11 w-11 items-center justify-center rounded-md text-white/80 transition-colors hover:bg-white/10 hover:text-white" aria-label="Previous slide"><ChevronLeft size={20} /></button>
              <div className="flex items-center" role="tablist" aria-label="Slides">
                {SLIDES.map((s, k) => (
                  <button key={s.key} onClick={() => show(() => k)} role="tab" aria-selected={k === slide} aria-label={`Slide ${k + 1}`} className="flex h-11 w-9 items-center justify-center">
                    <span className="hero-tick">{k === slide && <i key={still ? 'still' : 'play'} className={still ? undefined : 'play'} />}</span>
                  </button>
                ))}
              </div>
              <button onClick={() => show((s) => s + 1)} className="flex h-11 w-11 items-center justify-center rounded-md text-white/80 transition-colors hover:bg-white/10 hover:text-white" aria-label="Next slide"><ChevronRight size={20} /></button>
              <button onClick={() => setStopped((x) => !x)} className="flex h-11 w-11 items-center justify-center rounded-md text-white/80 transition-colors hover:bg-white/10 hover:text-white" aria-label={stopped ? 'Play slides' : 'Pause slides'}>{stopped ? <Play size={16} /> : <Pause size={16} />}</button>
            </div>
            <p className="mt-2 text-sm text-white/75">{t('hero.trustedBy')}</p>
          </div>
        </div>
        <div className="relative order-1 h-[230px] w-full overflow-hidden sm:h-[340px] lg:order-none lg:h-auto">
          <div className="hero-depth">
            {layers.map((l, i) => {
              const top = i === layers.length - 1;
              return (
                <picture key={l.n} className={cn('hero-layer block', l.n > 0 && 'next')} aria-hidden={!top || undefined}>
                  <SlidePhoto s={SLIDES[l.slide]} first={l.n === 0} />
                </picture>
              );
            })}
          </div>
          {fetchRest && <div hidden aria-hidden>{SLIDES.slice(1).map((s) => <picture key={s.img}><SlidePhoto s={s} hidden /></picture>)}</div>}
        </div>
      </div>
      <VehicleTypes />
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Vehicle types: every kind is one tap away from the first screen     */
/* ------------------------------------------------------------------ */
function VehicleTypes() {
  const { t, lang } = useI18n();
  return (
    <div className="container-x relative z-[2] max-sm:px-0 lg:-mt-12">
      <h2 className="sr-only">{t('range.eyebrow')} {t('range.title')}</h2>
      <div data-m="drive" className="grid grid-cols-4 gap-px overflow-hidden border-y border-line bg-line sm:rounded-md sm:border lg:grid-cols-8">
        {RANGE.map((r) => {
          const [title, sub] = lang === 'hi' ? r.hi : r.en;
          return (
            <Link key={r.img} to={r.to} className="group flex flex-col bg-white px-1.5 pb-3 pt-2 text-center transition-colors hover:bg-brand-ivory lg:px-3 lg:pt-3">
              <span className="lift-edge block overflow-hidden rounded-sm"><img src={`/images/cat-${r.img}.webp`} alt="" width={318} height={208} className="lift-img aspect-[149/104] w-full object-cover" /></span>
              <span className="mt-2 text-sm font-semibold text-ink lg:text-base">{title}</span>
              <span className="mt-0.5 hidden text-xs text-ink-faint lg:block">{sub}</span>
            </Link>
          );
        })}
        <Link to="/inventory" className="group flex flex-col items-center justify-center gap-2 bg-white px-1.5 py-3 text-center text-sm font-semibold text-navy-900 transition-colors hover:bg-brand-ivory lg:text-base"><ArrowRight size={20} className="text-gold-700 transition-transform duration-300" />{t('sec.viewAllVehicles')}</Link>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Showroom story: while the visitor scrolls, the picture opens up to   */
/*  the full width and the sentence under it lights up word by word      */
/* ------------------------------------------------------------------ */
function ShowroomStory() {
  const { t } = useI18n();
  return (
    <section className="story overflow-x-clip bg-navy-900 text-white">
      <div className="story-pic h-[190px] overflow-hidden sm:h-[420px] lg:h-[560px]">
        <Pic src="/images/finance-hero.webp" loading="lazy" decoding="async" alt="" aria-hidden width={1536} height={840} className="h-full w-full object-cover object-[60%_85%]" />
      </div>
      <span className="story-line" aria-hidden />
      <div className="container-x py-12 lg:py-20">
        <h2 className="text-lg text-gold-300">{t('sec.trusted')}</h2>
        <p className="mt-3 max-w-[24ch] font-serif text-3xl leading-tight sm:text-5xl lg:max-w-[26ch] lg:text-6xl"><Words scroll>{t('sec.trustedSub')}</Words></p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Trust strip + promo cards                                          */
/* ------------------------------------------------------------------ */
function TrustStrip() {
  const { t } = useI18n();
  const items: [LucideIcon, DictKey, DictKey][] = [
    [ShieldCheck, 'tr.dealer', 'tr.dealerSub'],
    [Wrench, 'tr.service', 'tr.serviceSub'],
    [Handshake, 'tr.finance', 'tr.financeSub'],
    [Coins, 'tr.gold', 'tr.goldSub'],
    [Headset, 'tr.support', 'tr.supportSub'],
  ];
  return (
    <div className="container-x pt-8 lg:pt-10">
      <ul className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
        {items.map(([Icon, h, d]) => (
          <li key={h} data-m="draw" className="flex items-start gap-3">
            <Icon size={22} className="mt-0.5 shrink-0 text-gold-700" strokeWidth={1.75} />
            <div><p className="text-base font-semibold text-ink">{t(h)}</p><p className="text-sm text-ink-faint">{t(d)}</p></div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function useFeatured(available: Vehicle[]) {
  return useMemo(() => {
    const pick: Vehicle[] = [];
    (['car', 'car', 'tractor', 'jcb'] as VehicleCategory[]).forEach((c) => {
      const v = available.find((x) => x.category === c && !pick.includes(x));
      if (v) pick.push(v);
    });
    return pick.length >= 4 ? pick : available.slice(0, 4);
  }, [available]);
}

export default function Home() {
  const { t, lang } = useI18n();
  const { state, publicReady } = useStore();
  const confirmedBanks = state.banks.filter((b) => b.official);
  const [financeFor, setFinanceFor] = useState<Vehicle | null>(null);
  const [enquireFor, setEnquireFor] = useState<Vehicle | null>(null);
  const [faq, setFaq] = useState(0);
  const available = useMemo(() => state.vehicles.filter((v) => v.status !== 'sold'), [state.vehicles]);
  const featured = useFeatured(available);
  const approved = state.reviews.filter((r) => r.status === 'approved');
  const avg = approved.length ? approved.reduce((a, r) => a + r.rating, 0) / approved.length : 0;

  return (
    <>
      <Hero />
      <TrustStrip />
      <ApplyBanners />

      {/* ================= FEATURED VEHICLES ================= */}
      <section className="pb-12 pt-4 lg:pb-16">
        <div className="container-x">
          <SectionTitle title={t('sec.featured')} action={<Link to="/inventory" className="btn btn-md btn-outline">{t('sec.viewAllVehicles')}</Link>} />
          {featured.length ? (
            <div className="swipe grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {featured.map((v) => (
                <Reveal key={v.id} kind="card">
                  <Tilt className="h-full rounded-2xl" max={6}>
                    <article className="lift group card flex h-full flex-col overflow-hidden hover:border-navy-700">
                      <Link to={vehiclePath(v)} className="lift-edge relative block aspect-[16/11] overflow-hidden bg-brand-cream">
                        <VehicleArt category={v.category} color={v.color} src={v.photos?.[0]} scene="white" className="lift-img" label={`${v.brand} ${v.model}`} />
                      </Link>
                      <div className="flex flex-1 flex-col p-4">
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="text-xl text-ink"><Link to={vehiclePath(v)} className="hover:text-navy-600">{v.brand} {v.model}</Link></h3>
                          <span className="shrink-0 text-sm text-ink-faint">{v.condition === 'new' ? t('common.new') : t('common.used')}</span>
                        </div>
                        <p className="mt-1 text-sm text-ink-faint">{[CAT_NAME[v.category], v.power, v.year].filter((x) => String(x ?? '').trim()).join(' · ')}</p>
                        <p className="figure mt-3 text-2xl text-navy-900">{inr(v.price, true)}</p>
                        <div className="mt-auto pt-4"><button onClick={() => setEnquireFor(v)} className="btn btn-md btn-navy w-full">{t('common.enquireNow')}</button></div>
                      </div>
                    </article>
                  </Tilt>
                </Reveal>
              ))}
            </div>
          ) : <p className="rounded-2xl border border-line bg-white py-14 text-center text-ink-soft">{publicReady ? 'New stock is being added — call us for the latest availability.' : 'Loading vehicles…'}</p>}
        </div>
      </section>

      {/* ================= 3D SHOWROOM (shown once there is real stock) ================= */}
      {available.length > 0 && <section className="relative overflow-hidden border-y border-line bg-brand-cream py-12 lg:py-16">
        <div className="container-x">
          <SectionTitle title={t('sec.showroom3d')} />
          <Reveal kind="fade" delay={120}><Suspense fallback={<div className="h-[412px] sm:h-[442px] lg:h-[482px]" aria-hidden />}><Showroom3D vehicles={available.filter((v) => v.featured).length >= 6 ? available.filter((v) => v.featured) : available} /></Suspense></Reveal>
        </div>
      </section>}

      <ShowroomStory />

      {/* ================= BANK PARTNERS (only lenders the owner has confirmed) ================= */}
      {confirmedBanks.length > 0 && <section className="border-b border-line bg-white py-8">
        <div className="container-x">
          <h2 className="mb-5 text-2xl">{t('sec.banks')}</h2>
          <ul data-m="logos" className="flex flex-wrap gap-x-10 gap-y-4">
            {confirmedBanks.map((b, i) => (
              <li key={i} className="flex items-center gap-3 text-lg font-medium text-ink-soft">
                <span className="flex h-10 w-10 items-center justify-center rounded text-xs font-semibold text-white" style={{ background: b.color }}>{b.short.slice(0, 3)}</span>{b.name}
              </li>
            ))}
          </ul>
        </div>
      </section>}

      {/* ================= LENDER LOGOS (supplied by the owner; no partnership claim) ================= */}
      <section className="border-b border-line bg-brand-cream py-10"><div className="container-x"><LenderLogos /></div></section>

      {/* ================= PHOTO GALLERY (only when the owner or a manager has added photos) ================= */}
      <Suspense fallback={null}><GalleryRing /></Suspense>

      {/* ================= TESTIMONIALS ================= */}
      <section className="py-12 lg:py-16">
        <div className="container-x">
          <SectionTitle title={t('sec.whatSay')} action={<Link to="/reviews" className="btn btn-md btn-outline">Read all &amp; write a review</Link>} />
          {approved.length ? (
            <div className="swipe grid gap-5 md:grid-cols-3">
              {approved.slice(0, 3).map((r) => (
                <Reveal key={r.id} kind="turn">
                  <Tilt className="h-full rounded-3xl" max={5}>
                    <figure className="card flex h-full flex-col p-6">
                      <Stars value={r.rating} size={16} />
                      <blockquote className="mt-3 flex-1 text-base text-ink">“{r.text}”</blockquote>
                      <figcaption className="mt-5 flex items-center gap-3 border-t border-line pt-4">
                        <Avatar name={r.name} size={40} />
                        <div className="flex-1"><p className="text-sm font-semibold">{r.name}</p><p className="text-xs text-ink-faint">{r.location}</p></div>
                      </figcaption>
                    </figure>
                  </Tilt>
                </Reveal>
              ))}
            </div>
          ) : <p className="text-center text-ink-soft">Be the first to share your experience.</p>}
          {approved.length > 0 && <p className="mt-6 text-center text-sm text-ink-soft"><b className="text-navy-900">{avg.toFixed(1)} / 5</b> from {approved.length} verified reviews</p>}
        </div>
      </section>

      {/* ================= FAQ + CONTACT ================= */}
      <section className="border-t border-line bg-white py-12 lg:py-16">
        <div className="container-x grid gap-10 lg:grid-cols-[1fr_1.2fr]">
          <Reveal>
            <h2 className="m-dash text-3xl sm:text-4xl">{t('sec.visit')}</h2>
            <div className="mt-6 space-y-4" data-m="list">
              {[[MapPin, state.settings.address], [Phone, state.settings.phone], [Clock, 'Mon–Sat 9:00 AM – 7:30 PM']].map(([I, d], i) => {
                const Icon = I as typeof MapPin;
                return <p key={i} className="flex items-start gap-3 text-base text-ink"><Icon size={20} className="mt-0.5 shrink-0 text-gold-700" strokeWidth={1.75} /><span>{d as string}</span></p>;
              })}
            </div>
            <div className="mt-7 flex flex-wrap gap-3">
              <a href={`tel:${state.settings.phone.replace(/\s/g, '')}`} className="btn btn-md btn-navy"><Phone size={15} />{t('common.call')}</a>
              <a href="https://maps.google.com/?q=Bawdikheda,Madhya+Pradesh" target="_blank" rel="noreferrer" className="btn btn-md btn-outline"><Navigation size={15} />Get directions</a>
            </div>
          </Reveal>
          <div>
            <div className="divide-y divide-line border-y border-line" data-m="list">
              {homeFaq(lang).map(([q, a], i) => (
                <div key={q}>
                  <button onClick={() => setFaq(faq === i ? -1 : i)} className="flex w-full items-center justify-between gap-4 min-h-14 py-4 text-left text-base font-semibold text-ink" aria-expanded={faq === i}>
                    {q}<ChevronDown size={18} className={cn('shrink-0 text-gold-600 transition', faq === i && 'rotate-180')} />
                  </button>
                  {faq === i && <p className="pb-5 text-base leading-relaxed text-ink-soft animate-fadeUp">{a}</p>}
                </div>
              ))}
              <p className="py-4 text-base"><Link to="/faq" className="font-semibold text-navy-700 hover:underline">{lang === 'hi' ? 'सभी प्रश्न देखें' : 'See all questions'} →</Link></p>
            </div>
          </div>
        </div>
      </section>

      <Modal open={!!enquireFor} onClose={() => setEnquireFor(null)} title="Enquire about this vehicle" subtitle={enquireFor ? `${enquireFor.brand} ${enquireFor.model} · ${inr(enquireFor.price)}` : ''} size="lg"
        footer={enquireFor?.financeAvailable ? <button className="btn btn-md btn-outline" onClick={() => { setFinanceFor(enquireFor); setEnquireFor(null); }}>Apply for finance instead</button> : undefined}>
        {enquireFor && <EnquiryForm vehicle={enquireFor} />}
      </Modal>
      <Modal open={!!financeFor} onClose={() => setFinanceFor(null)} title={t('form.finance.title')} subtitle={financeFor ? `${financeFor.brand} ${financeFor.model}` : ''} size="lg">
        {financeFor && <FinanceForm vehicle={financeFor} />}
      </Modal>
    </>
  );
}

export function GoldArt() {
  return (
    <svg viewBox="0 0 480 300" preserveAspectRatio="xMidYMid slice" className="h-full w-full" role="img" aria-label="Gold coins and bars illustration">
      <defs>
        <linearGradient id="gbg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#0b4639" /><stop offset="1" stopColor="#04261f" /></linearGradient>
        <linearGradient id="gc" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#f5eedb" /><stop offset=".5" stopColor="#C5A052" /><stop offset="1" stopColor="#86692b" /></linearGradient>
        <radialGradient id="gglow"><stop offset="0" stopColor="#D6C49A" stopOpacity=".45" /><stop offset="1" stopColor="#D6C49A" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="480" height="300" fill="url(#gbg)" />
      <circle cx="240" cy="180" r="160" fill="url(#gglow)" />
      {[[150, 215], [190, 201], [230, 187], [170, 175], [210, 161]].map(([x, y], i) => (
        <g key={i}><ellipse cx={x} cy={y + 8} rx="46" ry="14" fill="#654f22" /><ellipse cx={x} cy={y} rx="46" ry="14" fill="url(#gc)" /><ellipse cx={x} cy={y} rx="32" ry="9" fill="none" stroke="#a88538" strokeWidth="2" /></g>
      ))}
      <rect x="276" y="168" width="120" height="52" rx="6" fill="url(#gc)" />
      <rect x="290" y="134" width="96" height="40" rx="6" fill="url(#gc)" />
      <text x="338" y="159" textAnchor="middle" fontSize="12" fontWeight="700" fill="#654f22">999.9</text>
    </svg>
  );
}
