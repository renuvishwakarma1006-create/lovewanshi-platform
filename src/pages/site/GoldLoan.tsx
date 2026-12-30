import { BadgeCheck, Coins, Handshake, HeartHandshake, Percent, ShieldCheck, Timer, Zap } from 'lucide-react';
import { Pic } from '@/components/site/Pic';
import { FaqBlock } from '@/components/site/FaqList';
import { FINANCE_PAGES } from '@/lib/finance-pages.js';
import { Link } from 'react-router-dom';
import { GoldForm } from '@/components/shared/Forms';
import { InfoNote } from '@/components/ui';
import { useStore } from '@/store/AppStore';
import { RoadLines } from '@/components/site/RoadLines';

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
      {/* ================= HERO: words, picture and the application card side by side ================= */}
      <section className="relative overflow-hidden bg-navy-900 text-white" data-spot>
        <span className="spot-light" aria-hidden /><RoadLines />
        <div className="container-x relative grid gap-8 py-8 lg:grid-cols-[1fr_400px] lg:py-12 xl:grid-cols-[1fr_420px] xl:gap-12">
          <div className="grid content-center items-center gap-6 xl:grid-cols-[1.15fr_.85fr] xl:gap-10">
            <div className="m-seq order-2 xl:order-none">
              <p className="mb-2 text-sm font-medium text-gold-300">Unlock Your Financial Dreams</p>
              <h1 className="text-[2.1rem] leading-[1.14] sm:text-[2.8rem]"><span className="block">Gold Loan</span> <span className="block">Assistance</span></h1>
              <p className="mt-4 text-lg text-white/85">Get financial support against your gold jewellery</p>
              <ul className="mt-6 grid gap-3 sm:grid-cols-2" data-m="draw">
                {HERO_POINTS.map(({ icon: Icon, label }) => (
                  <li key={label} className="flex items-center gap-3 text-base text-white/90"><Icon size={20} strokeWidth={1.75} className="shrink-0 text-gold-300" />{label}</li>
                ))}
              </ul>
            </div>
            <div className="glint order-1 overflow-hidden rounded-md xl:order-none" data-loop><Pic src="/images/gold-jewellery.webp" width={852} height={1028} fetchPriority="high" alt="Gold necklace, earrings, bangles and a ring on an emerald display"
              className="gold-drift h-[230px] w-full object-cover sm:h-[320px] xl:h-[460px]" /></div>
          </div>
          <aside id="apply" className="scroll-mt-28 self-start rounded-md bg-white p-5 text-ink sm:p-6">
            <h2 className="text-2xl">Apply for Gold Loan</h2>
            <p className="mb-4 mt-1 text-sm text-ink-soft">Fill in the form and our team will call you.</p>
            <GoldForm hero />
          </aside>
        </div>
      </section>

      {/* ================= WHY ================= */}
      <section className="py-12 md:py-16">
        <div className="container-x">
          <div>
            <h2 className="text-3xl sm:text-4xl" data-m="fade">Why Choose Our Gold Loan?</h2>
            <ul data-m="steps" className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2 xl:grid-cols-4">
              {WHY.map(({ icon: Icon, title, sub }) => (
                <li key={title} className="m-rule border-t-2 border-gold-300 pt-4">
                  <Icon size={22} strokeWidth={1.75} className="text-gold-700" />
                  <p className="mt-2 text-lg font-semibold leading-snug text-ink">{title}</p>
                  <p className="mt-1 text-sm text-ink-faint">{sub}</p>
                </li>
              ))}
            </ul>

            {partners.length > 0 && (
              <div className="card mt-8 p-5">
                <h3 className="text-xl">Loan assistance partners</h3>
                <ul data-m="logos" className="mt-4 grid gap-3 sm:grid-cols-2">
                  {partners.map((b) => (
                    <li key={b.id} className="flex items-center gap-3 rounded-xl border border-line/70 bg-brand-ivory px-3 py-2.5 text-sm">
                      <span className="flex h-9 w-9 items-center justify-center rounded-sm bg-navy-900 text-xs font-semibold text-white" >{b.short.slice(0, 4)}</span>
                      <span className="min-w-0 flex-1"><span className="block truncate">{b.name}</span><span className="text-xs text-ink-faint">{b.branch}</span></span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <nav aria-label="Vehicle loans" className="mt-6 flex flex-wrap gap-2 text-sm">
              <span className="py-2 text-ink-soft">Buying a vehicle?</span>
              {FINANCE_PAGES.map((p) => <Link key={p.slug} to={`/finance/${p.slug}`} className="inline-flex rounded-md border border-line bg-white px-4 py-2 font-medium text-navy-900 hover:border-gold-400">{p.en.h1}</Link>)}
            </nav>
            <div className="mt-5"><InfoNote>Lovewanshi provides lead assistance only. Loans are evaluated, sanctioned and disbursed by the bank or NBFC as per its own policy; the lender decides the amount, interest rate and terms.</InfoNote></div>
          </div>
        </div>

        {/* ================= TRUST BANNER ================= */}
        <div className="container-x mt-12">
          <div data-m="up" data-loop className="glint grid overflow-hidden rounded-md bg-navy-900 text-white sm:grid-cols-[1fr_220px]">
            <div className="p-6 sm:p-8">
              <h2 className="text-2xl sm:text-3xl">Your Trust, Our Priority</h2>
              <p className="mt-2 max-w-[60ch] text-base text-white/85">Ask us about a loan against your gold. The lender explains the amount, rate and terms before you decide.</p>
              <a href="#apply" className="mt-4 inline-flex min-h-[44px] items-center text-base font-semibold text-gold-200 underline underline-offset-4 hover:text-white"><span>Send an enquiry —</span>&nbsp;<span>we will call you</span></a>
            </div>
            <img src="/images/gold-coins.webp" alt="" aria-hidden className="hidden h-full w-full object-cover sm:block" />
          </div>
        </div>
      </section>
      <FaqBlock groups={['gold']} />
    </>
  );
}
