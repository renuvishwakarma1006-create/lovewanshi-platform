import { Calculator, Handshake, IndianRupee, ShieldCheck, Zap } from 'lucide-react';
import { SplitHero } from '@/components/site/SplitHero';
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

/** Finance page opening: headline, the two main actions and the showroom photo, then the benefits and the partner banks. */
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
    <>
      <SplitHero
        eyebrow="Lovewanshi Enterprises"
        title="Vehicle Finance"
        lead={<><span className="block font-display text-2xl text-white"><span>Drive your dreams with </span><span>easy finance</span></span>
          <span className="mt-3 block">Help applying for a loan on your new or used vehicle — tractors, cars, loading vehicles, JCB and harvesters — with banks and finance companies. The lender decides approval and terms.</span></>}
        actions={<>
          <button type="button" onClick={() => scrollTo('apply')} className="btn btn-lg btn-gold flex-1 sm:flex-none">Apply for Finance</button>
          <button type="button" onClick={() => scrollTo('emi')} className="btn btn-lg btn-outline-dark flex-1 sm:flex-none"><Calculator size={17} />Calculate EMI</button>
        </>}
        note={best > 0 && (
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span>Rates from</span> <span className="figure text-xl text-gold-200">{best}% <span className="text-sm">p.a.</span></span>
            {emiFrom > 0 && <span>{`EMI from ${inr(emiFrom)}/month*`}</span>}
          </p>
        )}
        media={
          <picture>
            <source media="(min-width: 1024px)" type="image/avif" srcSet="/images/finance-hero.avif" />
            <source media="(min-width: 1024px)" srcSet="/images/finance-hero.webp" />
            <source type="image/avif" srcSet="/images/finance-hero-mobile.avif" />
            <img src="/images/finance-hero-mobile.webp" width={1156} height={540} fetchPriority="high" alt="Lovewanshi showroom with a tractor, JCB, SUVs and a sedan" className="absolute inset-0 h-full w-full object-cover object-[center_70%]" />
          </picture>
        }
        points={FEATURES.map(({ icon: Icon, title, sub }) => ({ icon: <Icon size={22} strokeWidth={1.75} />, title, sub }))}
      />
      <div className="bg-brand-cream">
        <div className="container-x flex flex-col gap-3 py-6 lg:flex-row lg:items-start lg:gap-10">
          <div className="shrink-0"><h2 className="text-xl">{banks.length ? <>Our finance partners</> : <>Banks &amp; finance companies</>}</h2><p className="text-sm text-ink-faint">Your trusted partner for vehicle finance</p></div>
          {banks.length === 0 ? <p className="max-w-[80ch] text-base text-ink-soft">We help you apply with banks and finance companies. Suitable lenders are suggested after your enquiry; the lender decides approval, rate and terms.</p> : (
            <ul data-m="logos" className="flex flex-wrap gap-2">
              {banks.map((b) => (
                <li key={b.id}><Link to="/finance-partners" className="flex min-h-[44px] items-center gap-2 rounded-md border border-line bg-white px-3 text-sm font-medium text-ink transition-colors hover:border-gold-500">{b.name}{b.rate && <span className="font-normal text-ink-faint">· {b.rate}</span>}</Link></li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}
