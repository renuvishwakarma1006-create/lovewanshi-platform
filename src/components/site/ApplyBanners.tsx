import { Link } from 'react-router-dom';
import { Pic } from '@/components/site/Pic';
import { Handshake, IndianRupee, Lock, Percent, ShieldCheck, Zap } from 'lucide-react';
import { useStore } from '@/store/AppStore';
import { hasRate, minRate } from '@/lib/emi';
import { Frame, Reveal } from './Motion';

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

function Points({ items, dark }: { items: typeof FIN_POINTS; dark?: boolean }) {
  return (
    <ul data-m="draw" className="my-5 grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
      {items.map(({ icon: Icon, label }) => (
        <li key={label} className="flex items-center gap-2.5 text-base"><Icon size={18} strokeWidth={1.75} className={dark ? 'text-gold-300' : 'text-gold-700'} />{label}</li>
      ))}
    </ul>
  );
}

/** Home-page "apply" section: vehicle finance and gold loan side by side, each leading to its application form. */
export function ApplyBanners() {
  const { state } = useStore();
  const vehicleBanks = state.banks.filter((b) => b.products.some((p) => !/gold/i.test(p)));
  const rated = vehicleBanks.filter(hasRate);
  const best = rated.length ? Math.min(...rated.map(minRate)) : 0;
  // only lenders the owner has confirmed are counted as partners
  const partnerCount = state.banks.filter((b) => b.official).length;

  return (
    <section className="py-10 lg:py-14">
      <div className="swipe swipe-wide container-x grid gap-5 lg:grid-cols-2">
        {/* ---------- AUTO FINANCE ---------- */}
        <Reveal>
          <article className="card flex h-full flex-col overflow-hidden">
            <Frame className="glint h-[150px] sm:h-[260px]"><Pic src="/images/finance-hero.webp" loading="lazy" decoding="async" alt="" aria-hidden width={1536} height={840} className="h-full w-full object-cover" style={{ objectPosition: '60% 78%' }} /></Frame>
            <div className="flex flex-1 flex-col p-5 sm:p-8">
              <h2 className="text-3xl sm:text-4xl">Auto Finance</h2>
              <p className="mt-2 text-lg text-ink-soft"><span>Drive your dreams with </span><span>easy finance</span></p>
              <Points items={FIN_POINTS} />
              <p className="text-sm text-ink-faint">
                {partnerCount > 0 && <span>{`${partnerCount} finance partner${partnerCount > 1 ? 's' : ''}`}</span>}
                {partnerCount > 0 && best > 0 && ' · '}
                {best > 0 && <span>Rates from <b className="text-ink">{best}%</b> p.a.</span>}
              </p>
              <div className="mt-auto flex flex-wrap gap-3 pt-6">
                <Link to="/finance#apply" className="btn btn-lg btn-navy">Apply for Finance</Link>
                <Link to="/finance#emi" className="btn btn-lg btn-outline">EMI calculator</Link>
              </div>
            </div>
          </article>
        </Reveal>

        {/* ---------- GOLD LOAN ---------- */}
        <Reveal delay={140}>
          <article data-spot className="relative flex h-full flex-col overflow-hidden rounded-md bg-navy-900 text-white">
            <Frame kind="wipe-right" className="glint h-[150px] sm:h-[260px]"><Pic src="/images/promo-gold.webp" loading="lazy" decoding="async" alt="" aria-hidden width={444} height={400} className="h-full w-full object-cover" style={{ objectPosition: '50% 45%' }} /></Frame>
            <span className="spot-light" aria-hidden />
            <div className="relative flex flex-1 flex-col p-5 sm:p-8">
              <h2 className="text-3xl sm:text-4xl">Gold Loan <span>Application</span></h2>
              <p className="mt-2 text-lg text-white/85">Get financial support against your gold jewellery</p>
              <Points items={GOLD_POINTS} dark />
              <p className="flex items-center gap-1.5 text-sm text-white/75"><Lock size={14} />Your information is safe with us</p>
              <div className="mt-auto pt-6"><Link to="/gold-loan#apply" className="btn btn-lg btn-gold">Apply for Gold Loan</Link></div>
            </div>
          </article>
        </Reveal>
      </div>
    </section>
  );
}
