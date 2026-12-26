import { Link } from 'react-router-dom';
import { Pic } from '@/components/site/Pic';
import { ArrowRight, Calculator, Handshake, IndianRupee, Lock, Percent, ShieldCheck, Zap } from 'lucide-react';
import { useStore } from '@/store/AppStore';
import { hasRate, minRate } from '@/lib/emi';
import { Reveal, Tilt } from './Motion';

function Coin({ children, small }: { children: React.ReactNode; small?: boolean }) {
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full bg-[radial-gradient(circle_at_30%_25%,#fdeaa8,#e5b54f_45%,#a8761f)] text-navy-950 shadow-[0_8px_16px_-8px_rgba(0,0,0,.55),inset_0_-3px_5px_rgba(0,0,0,.18),inset_0_2px_3px_rgba(255,255,255,.6)] ring-2 ring-[#f6dc93]/40 ${small ? 'h-9 w-9' : 'h-11 w-11'}`}>
      {children}
    </span>
  );
}

const FIN_POINTS = [
  { icon: IndianRupee, label: 'Banks & finance companies' },
  { icon: Zap, label: 'Help with documents' },
  { icon: Handshake, label: 'Multiple bank partners' },
  { icon: ShieldCheck, label: 'Flexible tenure' },
];
const GOLD_POINTS = [
  { icon: Zap, label: 'Simple Enquiry' },
  { icon: ShieldCheck, label: 'Lender Values Your Gold' },
  { icon: Percent, label: 'Rates Set by the Lender' },
  { icon: Handshake, label: 'Easy Process' },
];

/**
 * Home-page "apply" section: two banners in the style of the client's
 * Auto Finance and Gold Loan designs, each leading to its application form.
 */
export function ApplyBanners() {
  const { state } = useStore();
  const vehicleBanks = state.banks.filter((b) => b.products.some((p) => !/gold/i.test(p)));
  const rated = vehicleBanks.filter(hasRate);
  const best = rated.length ? Math.min(...rated.map(minRate)) : 0;
  // only lenders the owner has confirmed are counted as partners
  const partnerCount = state.banks.filter((b) => b.official).length;

  return (
    <section className="py-10">
      <div className="container-x grid gap-5 lg:grid-cols-2">
        {/* ---------- AUTO FINANCE ---------- */}
        <Reveal>
          <Tilt className="h-full rounded-[28px]" max={3}>
            <article className="relative flex h-full min-h-[560px] flex-col overflow-hidden rounded-[28px] bg-[linear-gradient(180deg,#c9ddef_0%,#e9eef0_45%,#f6ead7_100%)] shadow-lift">
              <div className="absolute inset-x-0 bottom-0 top-[44%] bg-finance-hero bg-cover bg-no-repeat transition duration-[1.5s] hover:scale-[1.03]" style={{ backgroundPosition: '60% 92%', WebkitMaskImage: 'linear-gradient(180deg, transparent 0%, #000 22%)', maskImage: 'linear-gradient(180deg, transparent 0%, #000 22%)' }} aria-hidden />

              <div className="relative flex-1 p-6 pb-[230px] sm:p-8 sm:pb-[250px]">
                <p className="font-caps flex items-center gap-3 text-[10.5px] text-navy-900"><span className="h-px w-8 bg-navy-900/50" />Lovewanshi Enterprises</p>
                <h2 className="mt-3 text-[44px] leading-[0.95] text-navy-900 sm:text-[54px]">Auto Finance</h2>
                <p className="mt-2 text-[22px] leading-tight text-navy-900 sm:text-[26px]">
                  <span className="font-soft-serif">Drive your dreams with </span>
                  <span className="relative inline-block font-elegant text-gradient-amber">easy finance
                    <svg viewBox="0 0 200 10" preserveAspectRatio="none" className="absolute -bottom-1.5 left-0 h-[7px] w-full" aria-hidden><path d="M2 7 C60 2 140 1 198 4 C140 5 70 7 4 9 Z" fill="#C5A052" /></svg>
                  </span>
                </p>
                <ul className="mt-6 grid max-w-[460px] grid-cols-2 gap-x-3 gap-y-3 sm:grid-cols-4 sm:gap-x-2">
                  {FIN_POINTS.map(({ icon: Icon, label }) => (
                    <li key={label} className="flex items-center gap-2.5 text-[13px] leading-tight text-navy-900 sm:flex-col sm:text-center"><Coin small><Icon size={16} strokeWidth={2.4} /></Coin>{label}</li>
                  ))}
                </ul>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Link to="/finance#apply" className="btn group h-12 gap-3 bg-navy-900 pl-6 pr-1.5 text-[15px] text-white shadow-[0_14px_26px_-12px_rgba(7,59,50,.9)] hover:bg-navy-800">
                    Apply for Finance <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[linear-gradient(180deg,#F3CB62,#DBA73C)] text-navy-950 transition group-hover:translate-x-0.5"><ArrowRight size={17} /></span>
                  </Link>
                  <Link to="/finance#emi" className="btn h-12 border-[1.5px] border-navy-900/70 bg-white/70 px-5 text-[14.5px] text-navy-900 backdrop-blur hover:bg-white"><Calculator size={16} />EMI calculator</Link>
                </div>
              </div>

              {/* emerald band */}
              <div className="relative">
                <svg viewBox="0 0 700 30" preserveAspectRatio="none" className="block h-[22px] w-full" aria-hidden>
                  <path d="M0 30 L0 18 C160 2 480 0 700 12 L700 30 Z" fill="#073B32" /><path d="M0 18 C160 2 480 0 700 12" fill="none" stroke="#C5A052" strokeWidth="2" />
                </svg>
                <div className="flex flex-wrap items-center justify-between gap-2 bg-navy-900 px-6 pb-4 pt-1 text-[13px] text-white/90 sm:px-8">
                  <span className="flex items-center gap-2 text-gold-200"><Handshake size={18} className="text-gold-300" />{partnerCount ? `${partnerCount} finance partner${partnerCount > 1 ? 's' : ''}` : 'Banks & finance companies'}</span>
                  {best > 0 && <span>Rates from <b className="figure text-[17px] text-gold-200">{best}%</b> p.a.</span>}
                  <span className="hidden sm:inline">Your trusted partner for vehicle finance</span>
                </div>
              </div>
            </article>
          </Tilt>
        </Reveal>

        {/* ---------- GOLD LOAN ---------- */}
        <Reveal delay={120}>
          <Tilt className="h-full rounded-[28px]" max={3}>
            <article className="relative flex h-full min-h-[440px] flex-col overflow-hidden rounded-[28px] bg-[radial-gradient(circle_at_72%_42%,rgba(214,175,82,.45),transparent_45%),radial-gradient(circle_at_0%_0%,rgba(46,150,104,.35),transparent_45%),linear-gradient(135deg,#032a22,#073B32_50%,#0b4a3a)] text-white shadow-lift">
              <div className="pointer-events-none absolute inset-0 opacity-60 [background:radial-gradient(circle_at_85%_15%,rgba(246,220,147,.25)_0,transparent_9%),radial-gradient(circle_at_60%_85%,rgba(246,220,147,.18)_0,transparent_8%)]" aria-hidden />
              <Pic src="/images/gold-jewellery.webp" loading="lazy" decoding="async" alt="" aria-hidden className="pointer-events-none absolute bottom-6 right-0 hidden w-[48%] max-w-[360px] animate-float [animation-duration:9s] sm:block"
                style={{ WebkitMaskImage: 'radial-gradient(ellipse 58% 56% at 50% 50%, #000 55%, transparent 100%)', maskImage: 'radial-gradient(ellipse 58% 56% at 50% 50%, #000 55%, transparent 100%)' }} />

              <div className="relative flex-1 p-6 sm:p-8">
                <p className="font-soft-serif text-[19px] text-gold-200 sm:text-[21px]">Unlock Your Financial Dreams</p>
                <h2 className="mt-1 leading-[0.95]">
                  <span className="text-gradient-amber block text-[48px] sm:text-[58px]">Gold Loan</span>
                  <span className="block text-[34px] text-white sm:text-[42px]">Application</span>
                </h2>
                <p className="mt-3 max-w-[300px] text-[14.5px] text-white/85">Get financial support against your gold jewellery</p>
                <span className="mt-4 block h-px w-full max-w-[300px] bg-gradient-to-r from-gold-400 to-transparent" aria-hidden />
                <ul className="mt-5 grid max-w-[300px] grid-cols-2 gap-x-3 gap-y-3 sm:max-w-[330px]">
                  {GOLD_POINTS.map(({ icon: Icon, label }) => (
                    <li key={label} className="flex items-center gap-2.5 text-[13px] leading-tight text-white/90"><Coin small><Icon size={16} strokeWidth={2.4} /></Coin>{label}</li>
                  ))}
                </ul>
                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <Link to="/gold-loan#apply" className="btn group h-12 gap-3 bg-[linear-gradient(180deg,#F3CB62,#DBA73C)] pl-6 pr-1.5 text-[15px] text-navy-950 shadow-gold hover:brightness-105">
                    Apply for Gold Loan <span className="flex h-9 w-9 items-center justify-center rounded-full bg-navy-900 text-gold-200 transition group-hover:translate-x-0.5"><ArrowRight size={17} /></span>
                  </Link>
                </div>
                <Pic src="/images/gold-jewellery.webp" loading="lazy" decoding="async" alt="" aria-hidden className="mx-auto mt-4 w-[78%] max-w-[300px] sm:hidden" style={{ WebkitMaskImage: 'radial-gradient(ellipse 58% 56% at 50% 50%, #000 55%, transparent 100%)', maskImage: 'radial-gradient(ellipse 58% 56% at 50% 50%, #000 55%, transparent 100%)' }} />
              </div>

              {/* cream band */}
              <div className="relative">
                <svg viewBox="0 0 700 30" preserveAspectRatio="none" className="block h-[22px] w-full" aria-hidden>
                  <path d="M0 30 L0 12 C220 0 520 2 700 18 L700 30 Z" fill="#FAF3E4" /><path d="M0 12 C220 0 520 2 700 18" fill="none" stroke="#C5A052" strokeWidth="2" />
                </svg>
                <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FAF3E4] px-6 pb-4 pt-1 text-[13px] text-navy-900 sm:px-8">
                  <span className="flex items-center gap-2"><ShieldCheck size={18} className="text-gold-600" />Your trust, our priority</span>
                  <span className="flex items-center gap-1.5 text-ink-soft"><Lock size={13} />Your information is safe with us</span>
                </div>
              </div>
            </article>
          </Tilt>
        </Reveal>
      </div>
    </section>
  );
}
