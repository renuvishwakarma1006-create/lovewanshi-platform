import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, CircleArrowRight, CircleCheck, Clock, Crown, Handshake, Headset, MapPin, Navigation, Pause, Phone, Play, Quote, ShieldCheck, Wrench } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import { useStore } from '@/store/AppStore';
import { VehicleArt } from '@/components/site/VehicleArt';
import { Reveal, Tilt } from '@/components/site/Motion';
import { Showroom3D } from '@/components/site/Showroom3D';
import { Avatar, Modal, Stars } from '@/components/ui';
import { MixTitle } from '@/components/ui/MixTitle';
import { EnquiryForm, FinanceForm } from '@/components/shared/Forms';
import { cn, inr } from '@/lib/format';
import type { DictKey } from '@/i18n/dict';
import type { Vehicle, VehicleCategory } from '@/types';

const CAT_NAME: Record<VehicleCategory, string> = { car: 'Car', tractor: 'Tractor', pickup: 'Pickup', jcb: 'JCB', harvester: 'Harvester', matador: 'Matador' };

/** The banner photo (public/images/hero-banner.webp). Each slide drifts towards a different vehicle. */
const BANNER = '/images/hero-banner.webp';
const SLIDES: { key: DictKey; origin: string }[] = [
  { key: 'hero.s1', origin: '62% 70%' },
  { key: 'hero.s2', origin: '42% 75%' },
  { key: 'hero.s3', origin: '76% 70%' },
  { key: 'hero.s4', origin: '96% 70%' },
];
const SLIDE_MS = 6500;

/** Category cards of the template, with photos cut from the banner artwork. */
const RANGE: { img: string; to: string; en: [string, string]; hi: [string, string] }[] = [
  { img: 'cars', to: '/inventory?category=car', en: ['Cars', 'Stylish & Reliable'], hi: ['कार', 'स्टाइलिश और भरोसेमंद'] },
  { img: 'four-wheelers', to: '/inventory?category=car&condition=new', en: ['4-Wheelers', 'Power & Comfort'], hi: ['फोर-व्हीलर', 'ताकत और आराम'] },
  { img: 'matador', to: '/inventory?category=matador', en: ['Matador', 'For Every Journey'], hi: ['मैटाडोर', 'हर सफर के लिए'] },
  { img: 'pickup', to: '/inventory?category=pickup', en: ['Pickup', 'Work & Travel'], hi: ['पिकअप', 'काम और सफर'] },
  { img: 'jcb', to: '/inventory?category=jcb', en: ['JCB', 'Work Made Easy'], hi: ['जेसीबी', 'काम हुआ आसान'] },
  { img: 'tractor', to: '/inventory?category=tractor', en: ['Tractors', "Farmers' Pride"], hi: ['ट्रैक्टर', 'किसानों की शान'] },
  { img: 'harvester', to: '/inventory?category=harvester', en: ['Harvester', 'Greater Productivity'], hi: ['हार्वेस्टर', 'ज़्यादा पैदावार'] },
];

const FAQS = [
  ['Do you sell both new and used vehicles?', 'Yes. We are a multi-brand dealer for new tractors, cars, pickups, JCB and harvesters, and every pre-owned vehicle goes through a 120-point inspection with document verification.'],
  ['How quickly can I get vehicle finance?', 'Most applications get an in-principle decision from our partner banks within 24–72 hours once documents are complete. Our team collects documents at your village if required.'],
  ['Can I exchange my old tractor or car?', 'Yes. Our evaluators give a transparent valuation on the spot, adjusted directly against your new purchase.'],
  ['Do you service vehicles not bought from you?', 'Yes. The Lovewanshi Service Centre services all major tractor, car and commercial vehicle brands, with village pickup available.'],
];

const HAPPY = ['Ramesh Patel', 'Sunita Yadav', 'Mohan Lal', 'Kavita Sahu', 'Arjun Thakur'];

function SectionTitle({ eyebrow, title, action }: { eyebrow: string; title: string; action?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="flex items-center gap-2.5 font-display text-[12.5px] font-semibold uppercase tracking-[.2em] text-gold-700"><span className="h-px w-8 bg-gold-500" />{eyebrow}</p>
        <h2 className="mt-2 font-display text-[32px] leading-[1.1] tracking-tight sm:text-[44px]"><MixTitle swash>{title}</MixTitle></h2>
      </div>
      {action}
    </div>
  );
}

function GoldBars({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <defs><linearGradient id="gbars" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#F6D77A" /><stop offset="1" stopColor="#C8901F" /></linearGradient></defs>
      <path d="M4 40 L8 30 H22 L25 40 Z" fill="url(#gbars)" stroke="#a87418" strokeWidth="1" />
      <path d="M24 40 L28 30 H42 L45 40 Z" fill="url(#gbars)" stroke="#a87418" strokeWidth="1" />
      <path d="M14 29 L18 19 H32 L35 29 Z" fill="url(#gbars)" stroke="#a87418" strokeWidth="1" />
      <path d="M30 10 l1.4 3 3 1.4 -3 1.4 -1.4 3 -1.4 -3 -3 -1.4 3 -1.4z" fill="#F6D77A" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/*  Watch-video: a short showroom film made from the banner photo      */
/* ------------------------------------------------------------------ */
const SHOTS = [
  { pos: '58% 72%', size: 'auto 125%', en: 'Welcome to Lovewanshi Enterprises & Auto Dealer', hi: 'लववंशी एंटरप्राइजेज और ऑटो डीलर में आपका स्वागत है' },
  { pos: '40% 78%', size: 'auto 190%', en: 'Tractors for every farm', hi: 'हर खेत के लिए ट्रैक्टर' },
  { pos: '55% 80%', size: 'auto 175%', en: 'Hatchbacks, sedans & SUVs', hi: 'हैचबैक, सेडान और एसयूवी' },
  { pos: '76% 78%', size: 'auto 180%', en: 'Rugged 4-wheelers & pickups', hi: 'मज़बूत फोर-व्हीलर और पिकअप' },
  { pos: '99% 78%', size: 'auto 175%', en: 'JCB & construction machinery', hi: 'जेसीबी और निर्माण मशीनरी' },
  { pos: '80% 20%', size: 'auto 160%', en: 'Visit our showroom in Bawdikheda, M.P.', hi: 'बावड़ीखेड़ा (म.प्र.) में हमारे शोरूम पर आइए' },
];
const SHOT_MS = 3600;

function ShowroomFilm() {
  const { lang } = useI18n();
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    if (!playing) return;
    const id = window.setTimeout(() => setI((x) => (x + 1) % SHOTS.length), SHOT_MS);
    return () => window.clearTimeout(id);
  }, [i, playing]);
  const shot = SHOTS[i];
  return (
    <div className="overflow-hidden rounded-2xl bg-navy-950">
      <div className="relative aspect-video">
        <div className="absolute inset-0 transition-[background-position,background-size] duration-[2600ms] ease-in-out"
          style={{ backgroundImage: `url(${BANNER})`, backgroundRepeat: 'no-repeat', backgroundPosition: shot.pos, backgroundSize: shot.size }} role="img" aria-label="Lovewanshi showroom with tractor, cars, SUV, utility vehicle and JCB" />
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent" />
        <p key={i} className="absolute bottom-10 left-6 right-6 animate-fadeUp font-display text-[20px] font-bold text-white sm:text-[26px]">{lang === 'hi' ? shot.hi : shot.en}</p>
        <div className="absolute inset-x-0 bottom-0 flex items-center gap-3 px-4 pb-3">
          <button onClick={() => setPlaying((p) => !p)} className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur hover:bg-white/30" aria-label={playing ? 'Pause' : 'Play'}>
            {playing ? <Pause size={14} /> : <Play size={14} />}
          </button>
          <div className="flex flex-1 gap-1.5">
            {SHOTS.map((_, k) => (
              <button key={k} onClick={() => setI(k)} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30" aria-label={`Scene ${k + 1}`}>
                <span className={cn('block h-full origin-left rounded-full bg-gold-300', k < i ? 'scale-x-100' : k > i ? 'scale-x-0' : playing ? '' : 'scale-x-50')}
                  style={k === i && playing ? { animation: `progress ${SHOT_MS}ms linear both` } : undefined} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Hero                                                               */
/* ------------------------------------------------------------------ */
function Hero({ onWatch }: { onWatch: () => void }) {
  const { t, lang } = useI18n();
  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const go = useCallback((d: number) => setSlide((s) => (s + d + SLIDES.length) % SLIDES.length), []);
  useEffect(() => {
    if (paused) return;
    const id = window.setTimeout(() => go(1), SLIDE_MS);
    return () => window.clearTimeout(id);
  }, [slide, paused, go]);

  return (
    <section className="relative overflow-hidden rounded-b-[28px] bg-[linear-gradient(180deg,#a9cdea_0%,#d5e3ee_38%,#f6e4cf_72%,#faf3ea_100%)] hd:flex hd:aspect-[1536/480] hd:flex-col"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} aria-roledescription="carousel" aria-label="Highlights">
      {/* banner photo (desktop) with a slow Ken Burns drift that changes focus per slide */}
      <div className="absolute inset-0 hidden hd:block" aria-hidden>
        <div key={slide} className="absolute inset-0 bg-cover bg-no-repeat"
          style={{ backgroundImage: `url(${BANNER})`, backgroundPosition: 'right bottom', transformOrigin: SLIDES[slide].origin, animation: `heroFade .9s ease-out both, kenburns ${SLIDE_MS + 900}ms ease-out both` }} />
      </div>

      <div className="relative mx-auto w-full px-4 pb-8 pt-[112px] sm:px-6 lg:px-10 hd:flex hd:flex-1 hd:flex-col hd:justify-between hd:px-[3.4vw] hd:pb-[1.7vw] hd:pt-[calc(76px+1.6vw)]">
        <div className="max-w-[600px] hd:max-w-[38vw]">
          <p className="inline-flex items-center gap-2.5 rounded-full bg-white/55 py-1 pl-1 pr-4 font-display text-[14.5px] font-semibold text-ink shadow-[0_6px_20px_-12px_rgba(0,0,0,.4)] backdrop-blur animate-fadeUp">
            <span className="flex h-8 w-11 items-center justify-center rounded-full bg-[linear-gradient(180deg,#F3CB62,#DBA73C)] text-ink"><Crown size={16} fill="currentColor" /></span>{t('hero.badge')}
          </p>
          <h1 className="mt-4 font-hero text-[40px] leading-[1.04] sm:text-[54px] hd:mt-[.9vw] hd:text-[clamp(50px,3.85vw,72px)]" aria-live="polite">
            <span key={slide} className="block text-navy-900 animate-blurIn">{t(SLIDES[slide].key)}</span>
            {lang === 'hi'
              ? <span className="block" data-no-translate><span className="text-gradient-amber">लववंशी</span> <span className="font-light text-navy-900">के साथ</span></span>
              : <span className="block"><span className="font-light text-navy-900">With</span> <span className="text-gradient-amber">Lovewanshi</span></span>}
          </h1>
          <p className="mt-4 text-[16px] font-normal text-ink-soft sm:text-[18.5px] hd:mt-[.9vw] hd:text-[clamp(13.5px,1.04vw,20px)]">{t('hero.services')}</p>
          <div className="mt-7 flex flex-wrap gap-3 hd:mt-[1.4vw]">
            <Link to="/inventory" className="btn group h-[52px] hd:h-[clamp(44px,3.3vw,56px)] bg-navy-900 px-7 font-display text-[15px] text-white shadow-[0_14px_28px_-14px_rgba(7,59,50,.9)] hover:bg-navy-800">{t('hero.explore')} <ArrowRight size={18} className="transition group-hover:translate-x-1" /></Link>
            <button onClick={onWatch} className="btn h-[52px] hd:h-[clamp(44px,3.3vw,56px)] border-[1.5px] border-navy-900 bg-white/70 px-6 font-display text-[15px] text-navy-900 backdrop-blur hover:bg-white">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-navy-900 text-white"><Play size={11} fill="currentColor" /></span>{t('hero.watch')}
            </button>
          </div>
        </div>

        {/* banner photo (mobile / tablet) */}
        <img src="/images/hero-banner-mobile.webp" alt="Lovewanshi showroom with a tractor, cars, an SUV, a utility vehicle and a JCB" className="mt-8 w-full rounded-2xl shadow-lift hd:hidden" />

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 hd:mt-0">
          <div className="flex items-center gap-3">
            <div className="flex -space-x-2">{HAPPY.map((n) => <span key={n} className="rounded-full ring-2 ring-white"><Avatar name={n.split(' ')[0]} size={30} /></span>)}</div>
            <p className="font-display text-[13px] font-semibold text-ink">{t('hero.trustedBy')}</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2" role="tablist" aria-label="Slides">
              {SLIDES.map((s, k) => (
                <button key={s.key} onClick={() => setSlide(k)} role="tab" aria-selected={k === slide} aria-label={`Slide ${k + 1}`}
                  className={cn('relative h-2.5 overflow-hidden rounded-full transition-all', k === slide ? 'w-9 bg-white/60' : 'w-2.5 bg-white/80 hover:bg-white')}>
                  {k === slide && <span key={`${slide}-${paused}`} className="absolute inset-0 origin-left rounded-full bg-[#DBA73C]" style={{ animation: paused ? undefined : `progress ${SLIDE_MS}ms linear both` }} />}
                </button>
              ))}
            </div>
            <button onClick={() => go(-1)} className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-white bg-navy-900 text-white shadow-lift transition hover:bg-navy-700" aria-label="Previous slide"><ArrowRight size={18} className="rotate-180" /></button>
            <button onClick={() => go(1)} className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-white bg-navy-900 text-white shadow-lift transition hover:bg-navy-700" aria-label="Next slide"><ArrowRight size={18} /></button>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Range carousel                                                     */
/* ------------------------------------------------------------------ */
function RangeCarousel() {
  const { t, lang } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const update = () => {
    const el = ref.current; if (!el) return;
    setEdge({ start: el.scrollLeft < 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  };
  useEffect(() => { update(); window.addEventListener('resize', update); return () => window.removeEventListener('resize', update); }, []);
  const by = (d: number) => ref.current?.scrollBy({ left: d * Math.max(ref.current.clientWidth * 0.7, 200), behavior: 'smooth' });
  return (
    <section className="py-10">
      <div className="mx-auto grid w-full max-w-[1480px] items-center gap-8 px-4 sm:px-6 lg:grid-cols-[230px_1fr] lg:px-10">
        <Reveal>
          <p className="flex items-center gap-2.5 font-display text-[17px] font-light text-ink-soft"><span className="h-[18px] w-[3px] rounded-full bg-gold-500" />{t('range.eyebrow')}</p>
          <h2 className="font-display text-[44px] font-black leading-[1.02] tracking-tight text-navy-900">{t('range.title')}</h2>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{t('range.sub')}</p>
          <Link to="/inventory" className="btn btn-md mt-5 bg-navy-900 pr-2 font-display text-white hover:bg-navy-800">{t('sec.viewAllVehicles')} <CircleArrowRight size={20} /></Link>
        </Reveal>
        <div className="relative">
          <button onClick={() => by(-1)} disabled={edge.start} className="absolute -left-3 top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white text-ink shadow-lift transition hover:text-navy-700 disabled:opacity-0 sm:flex" aria-label="Scroll vehicle types left"><ChevronLeft size={20} /></button>
          <div ref={ref} onScroll={update} className="no-scrollbar -my-4 flex snap-x snap-mandatory gap-3 overflow-x-auto py-4">
            {RANGE.map((r, i) => {
              const [title, sub] = lang === 'hi' ? r.hi : r.en;
              return (
                <Reveal key={r.img} delay={i * 60} className="w-[160px] shrink-0 snap-start sm:w-[168px] 2xl:w-[calc((100%-72px)/7)]">
                  <Tilt className="h-full rounded-2xl" max={8}>
                    <Link to={r.to} className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line/70 bg-white shadow-card transition-shadow hover:shadow-lift">
                      <div className="overflow-hidden bg-gradient-to-b from-[#eef3f8] to-white"><img src={`/images/cat-${r.img}.webp`} alt={title} loading="lazy" className="aspect-[149/104] w-full object-cover transition duration-700 group-hover:scale-110" /></div>
                      <div className="z-pop-1 px-2 pb-3 pt-1.5 text-center">
                        <p className="font-display text-[15px] font-bold text-ink">{title}</p>
                        <p className="text-[11.5px] text-ink-soft">{sub}</p>
                      </div>
                    </Link>
                  </Tilt>
                </Reveal>
              );
            })}
          </div>
          <button onClick={() => by(1)} disabled={edge.end} className="absolute -right-3 top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white text-ink shadow-lift transition hover:text-navy-700 disabled:opacity-0 sm:flex" aria-label="Scroll vehicle types right"><ChevronRight size={20} /></button>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Trust strip + promo cards                                          */
/* ------------------------------------------------------------------ */
function TrustStrip() {
  const { t } = useI18n();
  const items: [React.ReactNode, DictKey, DictKey][] = [
    [<ShieldCheck key="s" size={44} className="text-white" fill="#0f5442" strokeWidth={2.2} />, 'tr.dealer', 'tr.dealerSub'],
    [<Wrench key="w" size={38} className="text-navy-900" strokeWidth={2.2} />, 'tr.service', 'tr.serviceSub'],
    [<Handshake key="h" size={42} className="text-navy-700" strokeWidth={2} />, 'tr.finance', 'tr.financeSub'],
    [<GoldBars key="g" />, 'tr.gold', 'tr.goldSub'],
    [<Headset key="c" size={40} className="text-navy-900" strokeWidth={2} />, 'tr.support', 'tr.supportSub'],
  ];
  return (
    <Reveal className="container-x">
      <div className="grid grid-cols-2 gap-y-5 rounded-2xl border border-line/70 bg-gradient-to-r from-[#f7f3ea] via-white to-[#f7f3ea] px-4 py-5 shadow-card sm:grid-cols-3 lg:grid-cols-5 lg:px-6">
        {items.map(([icon, h, d], i) => (
          <div key={h} className={cn('group flex items-center justify-center gap-3.5', i > 0 && 'lg:border-l lg:border-[#cfc6b4]', i === 4 && 'col-span-2 sm:col-span-1')}>
            <span className="stage"><span className="flex transition duration-700 [transform-style:preserve-3d] group-hover:[transform:rotateY(360deg)]">{icon}</span></span>
            <div><p className="font-display text-[15.5px] font-semibold text-ink">{t(h)}</p><p className="text-[13px] text-ink-soft">{t(d)}</p></div>
          </div>
        ))}
      </div>
    </Reveal>
  );
}

function PromoCards() {
  const { t } = useI18n();
  const fade = { WebkitMaskImage: 'linear-gradient(90deg, transparent 0%, #000 32%)', maskImage: 'linear-gradient(90deg, transparent 0%, #000 32%)' };
  return (
    <section className="py-8">
      <div className="mx-auto grid w-full max-w-[1480px] gap-4 px-4 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.22fr_1fr_1.15fr] lg:px-10">
        <Reveal>
          <Tilt className="h-full rounded-[22px]" max={4}>
            <div className="relative flex h-full min-h-[230px] overflow-hidden rounded-[22px] bg-[radial-gradient(circle_at_75%_20%,rgba(46,150,104,.55),transparent_55%),linear-gradient(135deg,#052f27,#0a4537_60%,#073B32)] p-7 text-white shadow-lift">
              <img src="/images/promo-finance.webp" alt="Finance approved clipboard with car keys" loading="lazy" className="absolute inset-y-0 right-0 h-full w-[44%] object-cover max-sm:w-[34%] max-sm:opacity-60" style={fade} />
              <div className="z-pop-1 relative max-w-[58%]">
                <p className="text-gradient-amber font-display text-[28px] font-extrabold leading-tight sm:text-[30px]">{t('pr.fin')}</p>
                <h3 className="font-display text-[21px] font-light leading-tight sm:text-[24px]">{t('pr.finH')}</h3>
                <p className="mt-3 text-[14.5px] leading-relaxed text-white/90">{t('pr.finP')}</p>
                <Link to="/finance" className="btn btn-md btn-amber mt-5 font-display">{t('pr.finCta')} <ArrowRight size={16} /></Link>
              </div>
            </div>
          </Tilt>
        </Reveal>
        <Reveal delay={90}>
          <Tilt className="h-full rounded-[22px]" max={4}>
            <div className="relative flex h-full min-h-[230px] overflow-hidden rounded-[22px] bg-[linear-gradient(135deg,#fdf7e8,#f4e2b6_55%,#e3bf75)] p-7 shadow-lift">
              <img src="/images/promo-gold.webp" alt="Gold bangles on a velvet cushion" loading="lazy" className="absolute inset-y-0 right-0 h-full w-[46%] object-cover max-sm:w-[34%] max-sm:opacity-70" style={fade} />
              <div className="z-pop-1 relative max-w-[56%]">
                <p className="font-display text-[28px] font-extrabold leading-tight text-[#b7832a] sm:text-[30px]">{t('pr.gold')}</p>
                <h3 className="font-display text-[19px] font-light leading-tight text-ink sm:text-[21px]">{t('pr.goldH')}</h3>
                <p className="mt-3 text-[14.5px] leading-relaxed text-ink-soft">{t('pr.goldP')}</p>
                <Link to="/gold-loan" className="btn btn-md mt-5 border-[1.5px] border-[#c99a3c] bg-white/60 font-display text-ink hover:bg-white">{t('pr.goldCta')} <ArrowRight size={16} /></Link>
              </div>
            </div>
          </Tilt>
        </Reveal>
        <Reveal delay={180} className="md:col-span-2 lg:col-span-1">
          <Tilt className="h-full rounded-[22px]" max={4}>
            <div className="relative flex h-full min-h-[230px] overflow-hidden rounded-[22px] border border-line/70 bg-white p-7 shadow-lift">
              <img src="/images/promo-journey.webp" alt="Your journey, our priority — open road through green fields" loading="lazy" className="absolute inset-y-0 right-0 h-full w-[46%] object-cover object-[35%_center] max-sm:w-[30%] max-sm:opacity-60" style={fade} />
              <div className="z-pop-1 relative max-w-[62%]">
                <h3 className="font-display text-[24px] text-ink"><MixTitle heavy="font-extrabold text-ink" light="font-light text-ink-soft">{t('pr.why')}</MixTitle></h3>
                <ul className="mt-3 space-y-2.5">
                  {(['pr.w1', 'pr.w2', 'pr.w3', 'pr.w4'] as DictKey[]).map((k) => (
                    <li key={k} className="flex items-center gap-2.5 text-[15px] text-ink"><CircleCheck size={21} className="shrink-0 text-white" fill="#176B50" strokeWidth={2.4} />{t(k)}</li>
                  ))}
                </ul>
              </div>
            </div>
          </Tilt>
        </Reveal>
      </div>
    </section>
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
  const { t } = useI18n();
  const { state, publicReady } = useStore();
  const [financeFor, setFinanceFor] = useState<Vehicle | null>(null);
  const [enquireFor, setEnquireFor] = useState<Vehicle | null>(null);
  const [watch, setWatch] = useState(false);
  const [faq, setFaq] = useState(0);
  const available = useMemo(() => state.vehicles.filter((v) => v.status !== 'sold'), [state.vehicles]);
  const featured = useFeatured(available);
  const approved = state.reviews.filter((r) => r.status === 'approved');
  const avg = approved.length ? approved.reduce((a, r) => a + r.rating, 0) / approved.length : 0;

  return (
    <>
      <Hero onWatch={() => setWatch(true)} />
      <RangeCarousel />
      <TrustStrip />
      <PromoCards />

      {/* ================= FEATURED VEHICLES ================= */}
      <section className="pb-16 pt-10">
        <div className="container-x">
          <Reveal><SectionTitle eyebrow={t('sec.premium')} title={t('sec.featured')} action={<Link to="/inventory" className="btn btn-md bg-navy-900 pr-2 font-display text-white hover:bg-navy-800">{t('sec.viewAllVehicles')} <CircleArrowRight size={20} /></Link>} /></Reveal>
          {featured.length ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {featured.map((v, i) => (
                <Reveal key={v.id} delay={i * 90}>
                  <Tilt className="h-full rounded-2xl" max={6}>
                    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-card">
                      <Link to={`/vehicle/${v.id}`} className="group relative block aspect-[16/11] overflow-hidden">
                        <VehicleArt category={v.category} color={v.color} scene="white" className="transition duration-700 group-hover:scale-105" label={`${v.brand} ${v.model}`} />
                        <span className={cn('absolute left-3 top-3 rounded-full px-3 py-1 text-[11.5px] font-bold', v.condition === 'new' ? 'bg-navy-900 text-white' : 'bg-gold-500 text-white')}>{v.condition === 'new' ? t('common.new') : t('common.used')}</span>
                      </Link>
                      <div className="z-pop-1 flex flex-1 flex-col px-4 pb-4 pt-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="truncate text-[17px] font-bold text-ink"><Link to={`/vehicle/${v.id}`} className="hover:text-navy-600">{v.brand} {v.model}</Link></h3>
                            <p className="text-[13px] text-ink-soft">{CAT_NAME[v.category]} · {v.power} · {v.year}</p>
                          </div>
                          <p className="shrink-0 text-[14px] font-bold text-gold-600">{inr(v.price, true)}</p>
                        </div>
                        <button onClick={() => setEnquireFor(v)} className="btn btn-md btn-navy mt-4 w-full">{t('common.enquireNow')} <ArrowRight size={15} /></button>
                      </div>
                    </article>
                  </Tilt>
                </Reveal>
              ))}
            </div>
          ) : <p className="rounded-2xl border border-line bg-white py-14 text-center text-ink-soft">{publicReady ? 'New stock is being added — call us for the latest availability.' : 'Loading vehicles…'}</p>}
        </div>
      </section>

      {/* ================= 3D SHOWROOM ================= */}
      <section className="relative overflow-hidden bg-gradient-to-b from-brand-ivory to-brand-cream py-16">
        <div className="container-x">
          <Reveal><SectionTitle eyebrow={t('sec.walk')} title={t('sec.showroom3d')} /></Reveal>
          <Reveal delay={120}><Showroom3D vehicles={available.filter((v) => v.featured).length >= 6 ? available.filter((v) => v.featured) : available} /></Reveal>
        </div>
      </section>

      {/* ================= BANK PARTNERS ================= */}
      <section className="border-b border-line bg-white py-9">
        <p className="mb-6 text-center text-[13px] font-bold uppercase tracking-[.2em] text-gold-600">{t('sec.banks')}</p>
        <div className="relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_10%,#000_90%,transparent)]">
          <div className="flex w-max animate-marquee gap-12">
            {[...state.banks, ...state.banks, ...state.banks, ...state.banks].map((b, i) => (
              <span key={i} className="flex items-center gap-3 text-[17px] font-semibold text-ink-soft">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl text-[10px] font-bold text-white shadow-card" style={{ background: b.color }}>{b.short.slice(0, 3)}</span>{b.name}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ================= TESTIMONIALS ================= */}
      <section className="bg-brand-ivory py-16">
        <div className="container-x">
          <Reveal><SectionTitle eyebrow={t('sec.reviews')} title={t('sec.whatSay')} action={<Link to="/reviews" className="btn btn-md btn-outline">Read all &amp; write a review</Link>} /></Reveal>
          {approved.length ? (
            <div className="grid gap-5 md:grid-cols-3">
              {approved.slice(0, 3).map((r, i) => (
                <Reveal key={r.id} delay={i * 90}>
                  <Tilt className="h-full rounded-3xl" max={5}>
                    <figure className="relative flex h-full flex-col rounded-3xl border border-line bg-white p-6 shadow-card">
                      <Quote size={34} className="text-gold-300" />
                      <blockquote className="z-pop-1 mt-3 flex-1 text-[15px] leading-relaxed text-ink">“{r.text}”</blockquote>
                      <figcaption className="mt-5 flex items-center gap-3 border-t border-line pt-4">
                        <Avatar name={r.name} size={40} />
                        <div className="flex-1"><p className="text-[14px] font-bold">{r.name}</p><p className="text-[12px] text-ink-faint">{r.location}</p></div>
                        <Stars value={r.rating} size={13} />
                      </figcaption>
                    </figure>
                  </Tilt>
                </Reveal>
              ))}
            </div>
          ) : <p className="text-center text-ink-soft">Be the first to share your experience.</p>}
          {approved.length > 0 && <p className="mt-6 text-center text-[14px] text-ink-soft"><b className="text-navy-900">{avg.toFixed(1)} / 5</b> from {approved.length} verified reviews</p>}
        </div>
      </section>

      {/* ================= FAQ + CONTACT ================= */}
      <section className="bg-white py-16">
        <div className="container-x grid gap-10 lg:grid-cols-[1fr_1.2fr]">
          <Reveal>
            <p className="eyebrow"><span className="h-px w-8 bg-current" />Visit us</p>
            <h2 className="mt-3 font-wide text-[34px] text-navy-900">{t('sec.visit')}</h2>
            <div className="mt-6 space-y-4">
              {[[MapPin, state.settings.address], [Phone, state.settings.phone], [Clock, 'Mon – Sat 9:00 AM – 7:30 PM · Sun 10:00 AM – 2:00 PM']].map(([I, d], i) => {
                const Icon = I as typeof MapPin;
                return <p key={i} className="flex items-start gap-3 text-[15px] text-ink"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-gold-300"><Icon size={17} /></span><span className="pt-2">{d as string}</span></p>;
              })}
            </div>
            <div className="mt-7 flex flex-wrap gap-3">
              <a href={`tel:${state.settings.phone.replace(/\s/g, '')}`} className="btn btn-md btn-navy"><Phone size={15} />{t('common.call')}</a>
              <a href="https://maps.google.com/?q=Bawdikheda,Madhya+Pradesh" target="_blank" rel="noreferrer" className="btn btn-md btn-outline"><Navigation size={15} />Get directions</a>
            </div>
          </Reveal>
          <Reveal delay={120}>
            <div className="divide-y divide-line rounded-3xl border border-line bg-brand-ivory">
              {FAQS.map(([q, a], i) => (
                <div key={q}>
                  <button onClick={() => setFaq(faq === i ? -1 : i)} className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left text-[15.5px] font-semibold text-ink" aria-expanded={faq === i}>
                    {q}<ChevronDown size={18} className={cn('shrink-0 text-gold-600 transition', faq === i && 'rotate-180')} />
                  </button>
                  {faq === i && <p className="px-6 pb-5 text-[14px] leading-relaxed text-ink-soft animate-fadeUp">{a}</p>}
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      <Modal open={!!enquireFor} onClose={() => setEnquireFor(null)} title="Enquire about this vehicle" subtitle={enquireFor ? `${enquireFor.brand} ${enquireFor.model} · ${inr(enquireFor.price)}` : ''} size="lg"
        footer={enquireFor?.financeAvailable ? <button className="btn btn-md btn-outline" onClick={() => { setFinanceFor(enquireFor); setEnquireFor(null); }}>Apply for finance instead</button> : undefined}>
        {enquireFor && <EnquiryForm vehicle={enquireFor} />}
      </Modal>
      <Modal open={watch} onClose={() => setWatch(false)} title={t('hero.watch')} subtitle="A short tour of our Bawdikheda showroom" size="lg">
        {watch && <ShowroomFilm />}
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
