import { BadgeCheck, Coins, Handshake, HeartHandshake, Percent, ShieldCheck, Timer, Zap } from 'lucide-react';
import { Pic } from '@/components/site/Pic';
import { FaqBlock } from '@/components/site/FaqList';
import { FINANCE_PAGES } from '@/lib/finance-pages.js';
import { Link } from 'react-router-dom';
import { GoldForm } from '@/components/shared/Forms';
import { InfoNote } from '@/components/ui';
import { useStore } from '@/store/AppStore';

/** Gold coin icon badge used across the page. */
function Coin({ children, size = 'md' }: { children: React.ReactNode; size?: 'md' | 'lg' }) {
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full bg-[radial-gradient(circle_at_30%_25%,#fdeaa8,#e5b54f_45%,#a8761f)] text-navy-950 shadow-[0_10px_20px_-10px_rgba(0,0,0,.6),inset_0_-3px_6px_rgba(0,0,0,.2),inset_0_2px_3px_rgba(255,255,255,.6)] ring-2 ring-[#f6dc93]/50 ${size === 'lg' ? 'h-16 w-16' : 'h-12 w-12'}`}>
      {children}
    </span>
  );
}

const HERO_POINTS = [
  // facts about how the assistance works, not promises about approval or rates (the lender decides those)
  { icon: Zap, label: 'Simple Enquiry' },
  { icon: ShieldCheck, label: 'Lender Values Your Gold' },
  { icon: Percent, label: 'Rates Set by the Lender' },
  { icon: Handshake, label: 'Help at Every Step' },
];

const WHY = [
  { icon: Coins, title: 'Valuation by the lender', sub: 'The bank or finance company weighs and values your gold' },
  { icon: Timer, title: 'One enquiry, then a call', sub: 'Our team calls you to explain the next steps' },
  { icon: BadgeCheck, title: 'Know the terms first', sub: 'The lender explains the amount, rate and terms before you agree' },
  { icon: HeartHandshake, title: 'Friendly support at every step', sub: 'We guide you from start to finish' },
];

/** Gold loan page after the client's reference: emerald jewellery hero with the application card. */
export default function GoldLoan() {
  const { state } = useStore();
  // only lenders the owner has confirmed as partners are named on public pages
  const partners = state.banks.filter((b) => b.official && b.products.includes('Gold loan'));

  return (
    <>
      {/* ================= HERO ================= */}
      <section className="relative overflow-x-clip bg-[radial-gradient(circle_at_62%_40%,rgba(214,175,82,.42),transparent_42%),radial-gradient(circle_at_10%_0%,rgba(46,150,104,.35),transparent_45%),linear-gradient(135deg,#032a22,#073B32_45%,#0b4a3a)] text-white">
        {/* soft gold bokeh */}
        <div className="pointer-events-none absolute inset-0 opacity-60 [background:radial-gradient(circle_at_78%_18%,rgba(246,220,147,.25)_0,transparent_9%),radial-gradient(circle_at_52%_78%,rgba(246,220,147,.18)_0,transparent_8%),radial-gradient(circle_at_92%_62%,rgba(246,220,147,.2)_0,transparent_7%)]" aria-hidden />
        <div className="container-x relative grid gap-8 pb-24 pt-10 lg:grid-cols-[1fr_400px] lg:pb-24 lg:pt-12 xl:grid-cols-[1fr_420px]">
          <div className="grid items-center gap-6 xl:grid-cols-[1.25fr_.9fr]">
            <div>
              <p className="font-soft-serif text-[22px] text-gold-200 sm:text-[26px]">Unlock Your Financial Dreams</p>
              <h1 className="mt-2 leading-[0.95]">
                <span className="text-gradient-amber block whitespace-nowrap text-[58px] sm:text-[80px] xl:text-[78px] 2xl:text-[92px]">Gold Loan</span>
                <span className="block text-[42px] text-white sm:text-[60px] xl:text-[58px] 2xl:text-[66px]">Assistance</span>
              </h1>
              <p className="mt-4 text-[17px] text-white/90 sm:text-[19px]">Get financial support against your gold jewellery</p>
              <span className="mt-5 block h-px w-full max-w-md bg-gradient-to-r from-gold-400 via-gold-300/60 to-transparent" aria-hidden />
              <ul className="mt-6 grid max-w-xl grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-0">
                {HERO_POINTS.map(({ icon: Icon, label }, i) => (
                  <li key={label} className={`flex flex-col items-center gap-2 text-center animate-fadeUp ${i > 0 ? 'sm:border-l sm:border-white/15' : ''}`} style={{ animationDelay: `${120 * i}ms` }}>
                    <Coin><Icon size={21} strokeWidth={2.4} /></Coin>
                    <span className="max-w-[110px] text-[13.5px] leading-tight text-white/90">{label}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="relative mx-auto w-full max-w-[300px] sm:max-w-[420px] lg:hidden xl:block">
              <div className="absolute inset-[8%] rounded-full bg-gold-300/25 blur-3xl" aria-hidden />
              <Pic src="/images/gold-jewellery.webp" width={852} height={1028} fetchPriority="high" alt="Gold necklace, earrings, bangles and a ring on an emerald display" className="relative h-auto w-full animate-float [animation-duration:9s]"
                style={{ WebkitMaskImage: 'radial-gradient(ellipse 58% 56% at 50% 50%, #000 55%, transparent 100%)', maskImage: 'radial-gradient(ellipse 58% 56% at 50% 50%, #000 55%, transparent 100%)' }} />
            </div>
          </div>
          {/* application card (overlaps the hero on desktop) */}
          <aside id="apply" className="relative z-10 scroll-mt-28 lg:-mb-[300px] lg:self-start">
            <div className="relative rounded-[26px] border border-gold-300/70 bg-[linear-gradient(180deg,#fffaf0,#fbf3e2)] p-5 shadow-[0_30px_60px_-30px_rgba(7,59,50,.55)] sm:p-6">
              <div className="rounded-2xl bg-[linear-gradient(135deg,#052f27,#0b4a3a)] px-5 py-4 text-center shadow-card">
                <h2 className="text-[26px] text-white sm:text-[28px]">Apply for Gold Loan</h2>
                <span className="mx-auto mt-2 block h-[3px] w-20 rounded-full bg-gradient-to-r from-gold-400 to-gold-200" aria-hidden />
              </div>
              <p className="mb-4 mt-4 text-center text-[14.5px] text-ink">Fill in the form and our team will call you.</p>
              <GoldForm hero />
            </div>
          </aside>
        </div>
        {/* gold-edged wave into the cream page */}
        <svg viewBox="0 0 1440 90" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 block h-[70px] w-full sm:h-[90px]" aria-hidden>
          <path d="M0 90 L0 52 C360 10 820 96 1440 30 L1440 90 Z" fill="#FAF8F2" />
          <path d="M0 52 C360 10 820 96 1440 30" fill="none" stroke="#C5A052" strokeWidth="3" />
        </svg>
      </section>

      {/* ================= FORM CARD + WHY ================= */}
      <section className="relative bg-brand-ivory pb-14">
        <div className="container-x grid gap-8 lg:grid-cols-[1fr_400px] xl:grid-cols-[1fr_420px]">

          <div className="pt-4 lg:pt-10">
            <div className="flex items-center gap-4">
              <span className="h-px flex-1 bg-gradient-to-r from-transparent to-gold-500" aria-hidden />
              <h2 className="text-center text-[28px] text-navy-900 sm:text-[34px]">Why Choose Our Gold Loan?</h2>
              <span className="h-px flex-1 bg-gradient-to-l from-transparent to-gold-500" aria-hidden />
            </div>
            <ul className="mt-7 grid grid-cols-2 gap-4 xl:grid-cols-4">
              {WHY.map(({ icon: Icon, title, sub }) => (
                <li key={title} className="group rounded-2xl border border-gold-300/60 bg-[linear-gradient(180deg,#fffdf8,#f8efdc)] p-5 text-center shadow-card transition hover:-translate-y-1 hover:shadow-lift">
                  <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-navy-900 text-gold-300 transition group-hover:scale-110"><Icon size={22} /></span>
                  <p className="mt-3 font-elegant text-[16.5px] leading-snug text-navy-900">{title}</p>
                  <p className="mt-1 text-[12.5px] text-ink-soft">{sub}</p>
                </li>
              ))}
            </ul>

            {partners.length > 0 && (
              <div className="mt-8 rounded-2xl border border-line bg-white p-5 shadow-card">
                <h3 className="flex items-center gap-2 text-[18px] text-navy-900"><span className="h-3.5 w-[3px] rounded-full bg-gold-500" aria-hidden />Loan assistance partners</h3>
                <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                  {partners.map((b) => (
                    <li key={b.id} className="flex items-center gap-3 rounded-xl border border-line/70 bg-brand-ivory px-3 py-2.5 text-[14px]">
                      <span className="flex h-9 w-9 items-center justify-center rounded-lg text-[9px] font-bold text-white" style={{ background: b.color }}>{b.short.slice(0, 4)}</span>
                      <span className="min-w-0 flex-1"><span className="block truncate">{b.name}</span><span className="text-[12px] text-ink-faint">{b.branch}</span></span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <nav aria-label="Vehicle loans" className="mt-6 flex flex-wrap gap-2 text-[13.5px]">
              <span className="py-2 text-ink-soft">Buying a vehicle?</span>
              {FINANCE_PAGES.map((p) => <Link key={p.slug} to={`/finance/${p.slug}`} className="inline-flex rounded-full border border-line bg-white px-4 py-2 font-medium text-navy-900 hover:border-gold-400">{p.en.h1}</Link>)}
            </nav>
            <div className="mt-5"><InfoNote>Lovewanshi provides lead assistance only. Loans are evaluated, sanctioned and disbursed by the bank or NBFC as per its own policy; the lender decides the amount, interest rate and terms.</InfoNote></div>
          </div>
          <div className="hidden lg:block" aria-hidden />
        </div>

        {/* ================= TRUST BANNER ================= */}
        <div className="container-x mt-12">
          <div className="relative overflow-hidden rounded-[26px] bg-[linear-gradient(120deg,#052f27,#0b4a3a_55%,#073B32)] text-white shadow-lift">
            <div className="pointer-events-none absolute -right-10 top-0 h-full w-[45%] bg-[radial-gradient(circle_at_70%_60%,rgba(229,181,79,.45),transparent_60%)]" aria-hidden />
            <img src="/images/gold-coins.webp" alt="" aria-hidden className="absolute bottom-0 right-0 hidden h-full w-auto object-contain sm:block"
              style={{ WebkitMaskImage: 'linear-gradient(90deg, transparent, #000 35%)', maskImage: 'linear-gradient(90deg, transparent, #000 35%)' }} />
            <div className="relative grid items-center gap-6 p-6 sm:p-8 md:grid-cols-[auto_1fr_auto] md:pr-[230px]">
              <span className="flex h-20 w-20 items-center justify-center rounded-[22px] bg-[radial-gradient(circle_at_30%_25%,#fdeaa8,#e5b54f_50%,#a8761f)] text-navy-950 shadow-gold"><ShieldCheck size={42} strokeWidth={2} /></span>
              <div>
                <h2 className="text-[28px] text-white sm:text-[34px]">Your Trust, Our Priority</h2>
                <p className="mt-1 text-[15px] text-white/85">Ask us about a loan against your gold. The lender explains the amount, rate and terms before you decide.</p>
              </div>
              <a href="#apply" className="font-soft-serif text-center text-[24px] leading-tight text-gold-200 transition hover:text-gold-100 md:text-right">Send an enquiry —<br />we will call you</a>
            </div>
          </div>
        </div>
      </section>
      <FaqBlock groups={['gold']} />
    </>
  );
}
