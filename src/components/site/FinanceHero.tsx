import { ArrowRight, Calculator, Handshake, IndianRupee, ShieldCheck, Zap } from 'lucide-react';
import { BLANK } from '@/components/site/SiteLayout';
import { useStore } from '@/store/AppStore';
import { Link } from 'react-router-dom';
import { hasRate, instalment, minRate } from '@/lib/emi';
import { inr } from '@/lib/format';

const FEATURES = [
  { icon: IndianRupee, title: 'Compare lenders', sub: 'Banks and NBFCs in one place' },
  { icon: Zap, title: 'One enquiry', sub: 'Choose one or more partners' },
  { icon: Handshake, title: 'Help at every step', sub: 'We follow up with the lender' },
  { icon: ShieldCheck, title: 'Lender decides terms', sub: 'Rates and approval set by the lender' },
];

function GoldCoin({ children }: { children: React.ReactNode }) {
  return (
    <span className="relative flex h-10 w-10 shrink-0 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-[radial-gradient(circle_at_30%_25%,#fbe7a8,#e2b44f_45%,#a8761f)] text-navy-950 shadow-[0_8px_18px_-8px_rgba(168,118,31,.9),inset_0_-3px_6px_rgba(0,0,0,.18),inset_0_2px_3px_rgba(255,255,255,.6)] ring-2 ring-white/60">
      {children}
    </span>
  );
}

/**
 * Finance page hero, after the client's "Auto Finance" banner: the showroom
 * photo with live headline, a glass panel of benefits, a floating rate badge
 * and a curved emerald band with the partner banks.
 */
export function FinanceHero() {
  const { state } = useStore();
  // only lenders the owner has confirmed as partners are named on public pages
  const banks = state.banks.filter((b) => b.official);
  const rated = banks.filter((b) => hasRate(b) && b.products.some((p) => !/gold/i.test(p)));
  const best = rated.length ? Math.min(...rated.map(minRate)) : 0;
  const cheapest = state.vehicles.filter((v) => v.status !== 'sold' && v.financeAvailable).sort((a, b) => a.price - b.price)[0];
  const emiFrom = cheapest && best ? Math.round(instalment(cheapest.price * 0.8, best, 60) / 100) * 100 : 0;
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <section className="relative overflow-hidden rounded-b-[30px] bg-[linear-gradient(180deg,#bcd6ec_0%,#e4ecef_40%,#f7e7cf_80%,#faf3ea_100%)]">
      {/* photo (desktop) */}
      <div className="absolute inset-0 hidden lg:block" aria-hidden>
        <div className="bg-finance-hero absolute inset-0 bg-cover bg-[center_62%]" style={{ animation: 'kenburns 18s ease-out both' }} />
        <div className="absolute inset-y-0 left-0 w-[52%] bg-gradient-to-r from-[#faf6ee]/55 via-[#faf6ee]/20 to-transparent" />
      </div>

      <div className="container-x relative grid gap-8 pb-10 pt-10 lg:min-h-[700px] lg:grid-cols-[1.1fr_1fr] lg:pb-[150px] lg:pt-12 xl:min-h-[780px]">
        {/* headline */}
        <div className="max-w-[620px]">
          <p className="font-caps flex items-center gap-3 text-[11.5px] text-navy-900"><span className="h-px w-10 bg-navy-900/60" />Lovewanshi Enterprises<span className="h-px w-10 bg-navy-900/60" /></p>
          <h1 className="mt-4 text-[54px] leading-[0.98] text-navy-900 sm:text-[72px] xl:text-[84px]">Vehicle Finance</h1>
          <p className="mt-3 text-[26px] leading-tight text-navy-900 sm:text-[34px]">
            <span className="font-soft-serif">Drive your dreams with </span>
            <span className="relative inline-block font-elegant text-gradient-amber">easy finance
              <svg viewBox="0 0 200 10" preserveAspectRatio="none" className="absolute -bottom-2 left-0 h-[8px] w-full" aria-hidden><path d="M2 7 C60 2 140 1 198 4 C140 5 70 7 4 9 Z" fill="#C5A052" /></svg>
            </span>
          </p>
          <p className="mt-6 max-w-md text-[16.5px] leading-relaxed text-ink">Help applying for a loan on your new or used vehicle — tractors, cars, pickups, JCB and harvesters — with banks and finance companies. The lender decides approval and terms.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <button type="button" onClick={() => scrollTo('apply')} className="btn group h-[54px] gap-3 bg-navy-900 pl-7 pr-2 text-[16px] text-white shadow-[0_16px_30px_-14px_rgba(7,59,50,.9)] hover:bg-navy-800">
              Apply for Finance <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[linear-gradient(180deg,#F3CB62,#DBA73C)] text-navy-950 transition group-hover:translate-x-0.5"><ArrowRight size={18} /></span>
            </button>
            <button type="button" onClick={() => scrollTo('emi')} className="btn h-[54px] border-[1.5px] border-navy-900 bg-white/70 px-6 text-[16px] text-navy-900 backdrop-blur hover:bg-white"><Calculator size={17} />Calculate EMI</button>
          </div>
        </div>

        {/* photo (mobile / tablet) */}
        {/* phones and tablets only: desktops (where it is hidden) do not download it; width/height reserve its space */}
        <picture>
          <source media="(max-width: 1023px)" type="image/avif" srcSet="/images/finance-hero-mobile.avif" />
          <source media="(max-width: 1023px)" srcSet="/images/finance-hero-mobile.webp" />
          <img src={BLANK} width={1156} height={540} fetchPriority="high" alt="Lovewanshi showroom with a tractor, JCB, SUVs and a sedan" className="h-auto w-full rounded-2xl shadow-lift lg:hidden" />
        </picture>

        {/* benefits panel */}
        <div className="lg:flex lg:justify-end">
          <ul className="grid grid-cols-2 gap-3 lg:w-[330px] lg:grid-cols-1 lg:gap-0 lg:self-start lg:rounded-[26px] lg:border lg:border-white/70 lg:bg-white/45 lg:p-2.5 lg:shadow-[0_24px_50px_-30px_rgba(7,59,50,.55)] lg:backdrop-blur-md">
            {FEATURES.map(({ icon: Icon, title, sub }, i) => (
              <li key={title} className="group flex items-center gap-2.5 rounded-2xl sm:gap-3.5 border border-white/70 bg-white/70 p-3 shadow-card backdrop-blur animate-fadeUp lg:border-0 lg:bg-transparent lg:py-2 lg:shadow-none lg:hover:bg-white/60" style={{ animationDelay: `${150 + i * 120}ms` }}>
                <GoldCoin><Icon size={20} strokeWidth={2.4} /></GoldCoin>
                <span className="min-w-0"><span className="block text-[15.5px] leading-tight text-navy-900 font-elegant lg:text-[17px]">{title}</span><span className="hidden text-[12px] text-ink-soft sm:block">{sub}</span></span>
              </li>
            ))}
          </ul>
        </div>

        {/* floating rate badge (desktop) */}
        {best > 0 && (
          <div className="pointer-events-none absolute left-[43%] top-[250px] hidden animate-float xl:top-[270px] rounded-2xl border border-white/70 bg-white/80 px-4 py-3 shadow-lift backdrop-blur lg:block" aria-hidden={false}>
            <p className="font-caps text-[10px] text-gold-700">Rates from</p>
            <p className="figure text-[28px] leading-none text-navy-900">{best}% <span className="text-[13px] text-ink-soft">p.a.</span></p>
            {emiFrom > 0 && <p className="mt-1 text-[12px] text-ink-soft">{`EMI from ${inr(emiFrom)}/month*`}</p>}
          </div>
        )}
      </div>


      {/* curved emerald band with partner banks */}
      <div className="relative lg:absolute lg:inset-x-0 lg:bottom-0">
        <svg viewBox="0 0 1440 60" preserveAspectRatio="none" className="block h-[34px] w-full lg:h-[46px]" aria-hidden>
          <path d="M0 60 L0 34 C320 4 1000 0 1440 22 L1440 60 Z" fill="#073B32" />
          <path d="M0 34 C320 4 1000 0 1440 22" fill="none" stroke="#C5A052" strokeWidth="2.5" />
        </svg>
        <div className="bg-navy-900 pb-5 text-white lg:pb-6">
          <div className="container-x flex flex-col items-center gap-4 lg:flex-row lg:gap-6">
            <p className="flex shrink-0 items-center gap-2.5 text-[15px] text-gold-200"><Handshake size={26} className="text-gold-300" strokeWidth={1.6} /><span className="leading-tight">{banks.length ? <>Our finance<br className="hidden lg:block" /> partners</> : <>Banks &amp;<br className="hidden lg:block" /> finance companies</>}</span></p>
            <span className="hidden h-10 w-px bg-white/20 lg:block" />
            {banks.length === 0 ? <p className="min-w-0 flex-1 text-center text-[14px] leading-snug text-white/85 lg:text-left">We help you apply with banks and finance companies. Suitable lenders are suggested after your enquiry; the lender decides approval, rate and terms.</p> : (
            <div className="relative min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_6%,#000_94%,transparent)]">
              <div className="flex w-max animate-marquee gap-3 hover:[animation-play-state:paused]">
                {[...banks, ...banks, ...banks].map((b, i) => (
                  <Link to="/finance-partners" key={`${b.id}-${i}`} className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-[13.5px] text-ink shadow-card">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg text-[9px] font-bold text-white" style={{ background: b.color }}>{b.short.split(/\s+/).map((w) => w[0]).join('').slice(0, 3)}</span>
                    {b.name}{b.rate && <span className="text-[11.5px] text-ink-faint">· {b.rate}</span>}
                  </Link>
                ))}
              </div>
            </div>)}
            <span className="hidden h-10 w-px bg-white/20 lg:block" />
            <p className="relative shrink-0 text-center text-[15px] leading-snug text-white lg:text-left">Your trusted partner<br className="hidden lg:block" /> for vehicle finance
              <svg viewBox="0 0 160 8" className="absolute -bottom-2 right-0 h-[6px] w-[150px]" aria-hidden><path d="M2 6 C50 1 110 1 158 3" fill="none" stroke="#C5A052" strokeWidth="2" strokeLinecap="round" /></svg>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
