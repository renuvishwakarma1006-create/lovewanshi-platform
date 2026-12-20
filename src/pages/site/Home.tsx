import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BadgeCheck, ChevronDown, Clock, Handshake, MapPin, Navigation, Phone, Quote, ShieldCheck, Wrench } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import { useStore } from '@/store/AppStore';
import { CATEGORIES } from '@/data/catalog';
import { VehicleArt } from '@/components/site/VehicleArt';
import { FieldScene, ShowroomHero } from '@/components/site/Scenes';
import { Reveal, Tilt } from '@/components/site/Motion';
import { Showroom3D } from '@/components/site/Showroom3D';
import { Avatar, Modal, Stars } from '@/components/ui';
import { EnquiryForm, FinanceForm } from '@/components/shared/Forms';
import { cn, inr } from '@/lib/format';
import type { Vehicle, VehicleCategory } from '@/types';

const CAT_COPY: Record<VehicleCategory, [string, string]> = {
  car: ['Cars', 'Drive in Style'], tractor: ['Tractors', 'Power for Progress'], pickup: ['Pickups', 'Work Harder'],
  jcb: ['JCB & Machinery', 'Build a Stronger Tomorrow'], harvester: ['Harvesters', 'Harvest More, Faster'], matador: ['Matador', 'Carry Every Journey'],
};
const CAT_ORDER: VehicleCategory[] = ['car', 'tractor', 'pickup', 'jcb', 'harvester', 'matador'];
const CAT_COLOR: Record<VehicleCategory, string> = { car: '#f2f2f0', tractor: '#c8262c', pickup: '#f0f0ee', jcb: '#f2b31b', harvester: '#c62a2a', matador: '#f3f3f1' };

const FAQS = [
  ['Do you sell both new and used vehicles?', 'Yes. We are a multi-brand dealer for new tractors, cars, pickups, JCB and harvesters, and every pre-owned vehicle goes through a 120-point inspection with document verification.'],
  ['How quickly can I get vehicle finance?', 'Most applications get an in-principle decision from our partner banks within 24–72 hours once documents are complete. Our team collects documents at your village if required.'],
  ['Can I exchange my old tractor or car?', 'Yes. Our evaluators give a transparent valuation on the spot, adjusted directly against your new purchase.'],
  ['Do you service vehicles not bought from you?', 'Yes. The Lovewanshi Service Centre services all major tractor, car and commercial vehicle brands, with village pickup available.'],
];

function SectionTitle({ eyebrow, title, action, light }: { eyebrow: string; title: string; action?: React.ReactNode; light?: boolean }) {
  return (
    <div className="relative mb-10 flex flex-col items-center text-center">
      <p className={cn('flex items-center gap-3 text-[13px] font-bold uppercase tracking-[.2em]', light ? 'text-gold-300' : 'text-gold-600')}><span className="gold-rule" />{eyebrow}<span className="gold-rule r" /></p>
      <h2 className={cn('mt-2 font-wide text-[32px] leading-tight sm:text-[42px]', light ? 'text-white' : 'text-navy-900')}>{title}</h2>
      {action && <div className="mt-5 lg:absolute lg:right-0 lg:top-1/2 lg:mt-0 lg:-translate-y-1/2">{action}</div>}
    </div>
  );
}

function useInView<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    if (!ref.current || !('IntersectionObserver' in window)) { setInView(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setInView(true); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  return [ref, inView] as const;
}

export default function Home() {
  const { t, lang } = useI18n();
  const { state, publicReady } = useStore();
  const [financeFor, setFinanceFor] = useState<Vehicle | null>(null);
  const [enquireFor, setEnquireFor] = useState<Vehicle | null>(null);
  const [faq, setFaq] = useState(0);
  const [bannerRef, bannerIn] = useInView<HTMLDivElement>();
  const available = state.vehicles.filter((v) => v.status !== 'sold');
  const featured = useMemo(() => {
    // one of each main type first, like the reference (SUV, MPV, tractor, JCB), then any other featured
    const pick: Vehicle[] = [];
    (['car', 'car', 'tractor', 'jcb'] as VehicleCategory[]).forEach((c) => {
      const v = available.find((x) => x.category === c && !pick.includes(x));
      if (v) pick.push(v);
    });
    return pick.length >= 4 ? pick : available.slice(0, 4);
  }, [available]);
  const counts = useMemo(() => Object.fromEntries(CATEGORIES.map((c) => [c.id, available.filter((v) => v.category === c.id).length])) as Record<VehicleCategory, number>, [available]);
  const approved = state.reviews.filter((r) => r.status === 'approved');
  const avg = approved.length ? approved.reduce((a, r) => a + r.rating, 0) / approved.length : 0;

  return (
    <>
      {/* ================= HERO ================= */}
      <section className="relative overflow-hidden bg-gradient-to-br from-brand-ivory via-[#f7f2e6] to-brand-cream">
        <div className="container-x relative grid items-center gap-10 pb-24 pt-10 lg:grid-cols-[1.08fr_1fr] lg:pb-28 lg:pt-14">
          <div className="relative z-10">
            <p className="eyebrow animate-fadeUp"><span className="h-px w-8 bg-current" />{t('hero.eyebrow')}</p>
            <h1 className="mt-4 font-wide text-[38px] leading-[1.08] sm:text-[52px] lg:text-[46px] xl:whitespace-nowrap xl:text-[52px]">
              <span className="block text-navy-900 animate-blurIn">{t('hero.find1')}</span>
              <span className="text-gradient-gold block animate-blurIn [animation-delay:.25s]">{t('hero.find2')}</span>
            </h1>
            <p className="mt-6 max-w-md text-[18px] leading-relaxed text-ink animate-fadeUp [animation-delay:.45s]">{t('hero.lead')}</p>
            <div className="mt-8 flex flex-wrap gap-3 animate-fadeUp [animation-delay:.6s]">
              <Link to="/inventory" className="btn btn-lg btn-navy group">{t('hero.explore')} <ArrowRight size={17} className="transition group-hover:translate-x-1" /></Link>
              <Link to="/finance" className="btn btn-lg btn-outline">{t('hero.getFinance')}</Link>
            </div>
            <div className="mt-10 flex flex-wrap gap-6 animate-fadeUp [animation-delay:.75s]">
              {[['3,200+', t('stats.sold')], ['18 yrs', t('stats.years')], [`${Math.max(state.banks.length, 1)}`, t('stats.banks')]].map(([n, l]) => (
                <div key={l}><p className="font-wide text-[26px] text-navy-900">{n}</p><p className="text-[12.5px] text-ink-faint">{l}</p></div>
              ))}
            </div>
          </div>

          <div className="stage relative">
            <div className="relative aspect-[760/520] overflow-hidden rounded-[28px] shadow-lift ring-1 ring-black/5 lg:-mr-24 xl:-mr-40">
              <ShowroomHero />
            </div>
            {/* floating 3D glass chips */}
            <div className="absolute -left-3 top-6 hidden animate-float rounded-2xl border border-white/60 bg-white/80 px-4 py-3 shadow-lift backdrop-blur sm:block [animation-delay:-1s]">
              <p className="flex items-center gap-1.5 text-[13px] font-bold text-navy-900"><BadgeCheck size={16} className="text-navy-600" />120-point inspection</p>
              <p className="text-[11.5px] text-ink-faint">on every used vehicle</p>
            </div>
            <div className="absolute -bottom-5 right-4 hidden animate-float rounded-2xl bg-navy-900 px-4 py-3 text-white shadow-lift sm:block lg:right-0 [animation-delay:-3s]">
              <p className="text-[11.5px] text-white/70">Finance decision in</p>
              <p className="font-wide text-[20px] text-gold-300">24–72 hours</p>
            </div>
          </div>
        </div>
        {/* bottom-left emerald + gold swoosh */}
        <svg className="pointer-events-none absolute bottom-0 left-0 h-24 w-[70%] sm:h-28" viewBox="0 0 700 110" preserveAspectRatio="none" aria-hidden>
          <path d="M0 40 C180 70 330 104 700 110 L0 110 Z" fill="#073B32" />
          <path d="M0 28 C200 62 360 100 700 110" fill="none" stroke="#C5A052" strokeWidth="5" />
          <path d="M0 16 C220 54 380 96 700 110" fill="none" stroke="#D6C49A" strokeWidth="2" opacity=".7" />
        </svg>
      </section>

      {/* ================= CATEGORY CARDS ================= */}
      <section className="relative -mt-4 bg-brand-ivory pb-16 pt-10">
        <div className="container-x">
          <div className="grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-3 xl:grid-cols-6">
            {CAT_ORDER.map((id, i) => {
              const c = CATEGORIES.find((x) => x.id === id)!;
              return (
                <Reveal key={id} delay={i * 70}>
                  <Tilt className="h-full rounded-2xl">
                    <Link to={`/inventory?category=${id}`} className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-card transition-shadow hover:shadow-lift">
                      <div className="aspect-[4/3] overflow-hidden"><VehicleArt category={id} color={CAT_COLOR[id]} scene="day" className="transition duration-700 group-hover:scale-110" label={c.en} /></div>
                      <div className="z-pop-1 flex flex-1 items-center justify-between gap-2 bg-gradient-to-b from-white to-brand-ivory px-4 py-3.5">
                        <div className="min-w-0">
                          <p className="text-[15px] font-bold leading-tight text-ink">{lang === 'hi' ? c.hi : CAT_COPY[id][0]}</p>
                          <p className="mt-0.5 text-[12px] leading-snug text-ink-soft">{CAT_COPY[id][1]}</p>
                          <p className="mt-0.5 text-[11px] font-semibold text-gold-600">{counts[id]} in stock</p>
                        </div>
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gold-300 text-navy-900 transition group-hover:translate-x-0.5 group-hover:bg-gold-400"><ArrowRight size={15} /></span>
                      </div>
                    </Link>
                  </Tilt>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* ================= FEATURED VEHICLES ================= */}
      <section className="bg-brand-ivory pb-16 pt-6">
        <div className="container-x">
          <Reveal><SectionTitle eyebrow={t('sec.premium')} title={t('sec.featured')} action={<Link to="/inventory" className="btn btn-md btn-navy">{t('sec.viewAllVehicles')} <ArrowRight size={15} /></Link>} /></Reveal>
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
                            <p className="text-[13px] text-ink-soft">{CAT_COPY[v.category][0].replace(/s$/, '')} · {v.power} · {v.year}</p>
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

          {/* trust strip */}
          <Reveal className="mt-12">
            <div className="grid gap-6 rounded-3xl border border-line bg-brand-cream px-6 py-7 sm:grid-cols-3 sm:gap-0 sm:px-10">
              {[[ShieldCheck, t('trust.verified'), t('trust.verifiedSub')], [Handshake, t('trust.finance'), t('trust.financeSub')], [Wrench, t('trust.service'), t('trust.serviceSub')]].map(([I, h, d], i) => {
                const Icon = I as typeof ShieldCheck;
                return (
                  <div key={h as string} className={cn('group flex items-center justify-center gap-4', i > 0 && 'sm:border-l sm:border-gold-300')}>
                    <span className="stage"><span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-navy-700 shadow-card transition duration-700 [transform-style:preserve-3d] group-hover:[transform:rotateY(180deg)]"><Icon size={28} /></span></span>
                    <div><p className="font-wide text-[19px] text-navy-900">{h as string}</p><p className="text-[13.5px] text-ink-soft">{d as string}</p></div>
                  </div>
                );
              })}
            </div>
          </Reveal>
        </div>
      </section>

      {/* ================= 3D SHOWROOM ================= */}
      <section className="relative overflow-hidden bg-gradient-to-b from-brand-ivory to-brand-cream py-16">
        <div className="container-x">
          <Reveal><SectionTitle eyebrow={t('sec.walk')} title={t('sec.showroom3d')} /></Reveal>
          <Reveal delay={120}><Showroom3D vehicles={available.filter((v) => v.featured).length >= 6 ? available.filter((v) => v.featured) : available} /></Reveal>
        </div>
      </section>

      {/* ================= SERVICES ================= */}
      <section className="bg-brand-ivory py-16">
        <div className="container-x">
          <Reveal><SectionTitle eyebrow={t('sec.beyond')} title={t('sec.fsg')} /></Reveal>
          <div className="grid gap-5 md:grid-cols-3">
            {[
              { to: '/finance', title: t('sec.finance'), sub: t('sec.finance.sub'), cta: t('common.applyNow'), art: <VehicleArt category="pickup" color="#f0f0ee" scene="field" /> },
              { to: '/service', title: t('sec.service'), sub: t('sec.service.sub'), cta: t('common.bookService'), art: <VehicleArt category="tractor" color="#1f5fb5" scene="studio" flip /> },
              { to: '/gold-loan', title: t('sec.gold'), sub: t('sec.gold.sub'), cta: t('common.learnMore'), art: <GoldArt /> },
            ].map((c, i) => (
              <Reveal key={c.to} delay={i * 90}>
                <Tilt className="h-full rounded-3xl" max={5}>
                  <Link to={c.to} className="group flex h-full flex-col overflow-hidden rounded-3xl border border-line bg-white shadow-card">
                    <div className="relative aspect-[16/10] overflow-hidden"><div className="h-full w-full transition duration-700 group-hover:scale-105">{c.art}</div>
                      <span className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/40 to-transparent opacity-0 group-hover:animate-shine group-hover:opacity-100" /></div>
                    <div className="z-pop-1 flex flex-1 flex-col p-6">
                      <h3 className="font-wide text-[21px] text-navy-900">{c.title}</h3>
                      <p className="mt-2 flex-1 text-[14px] leading-relaxed text-ink-soft">{c.sub}</p>
                      <span className="mt-4 inline-flex items-center gap-2 text-[14px] font-bold text-gold-600">{c.cta}<ArrowRight size={15} className="transition group-hover:translate-x-1" /></span>
                    </div>
                  </Link>
                </Tilt>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ================= TRUSTED PARTNER BANNER ================= */}
      <section className="bg-brand-ivory">
        <div ref={bannerRef} className="relative grid overflow-hidden bg-navy-900 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="relative z-10 px-6 py-14 sm:px-10 lg:py-20 lg:pl-[max(2rem,calc((100vw-1240px)/2+2rem))]">
            <h2 className="font-wide text-[34px] leading-tight text-white sm:text-[44px]">{t('sec.trusted')}</h2>
            <p className="mt-4 max-w-md text-[17px] leading-relaxed text-white/80">{t('sec.trustedSub')}</p>
            <Link to="/reviews" className="btn btn-lg btn-gold mt-8">{t('common.knowMore')} <ArrowRight size={17} /></Link>
          </div>
          <div className="relative min-h-[260px] lg:min-h-[380px]">
            <div className="absolute inset-0"><FieldScene play={bannerIn} /></div>
            <svg className="absolute inset-y-0 left-0 hidden h-full w-28 lg:block" viewBox="0 0 100 400" preserveAspectRatio="none" aria-hidden>
              <path d="M0 0 L70 0 L0 400 Z" fill="#073B32" />
              <path d="M70 0 L84 0 L14 400 L0 400 Z" fill="#C5A052" />
            </svg>
          </div>
        </div>
        <div className="h-1.5 bg-gradient-to-r from-gold-500 via-gold-300 to-gold-500" />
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
