import { BadgeIndianRupee, Clock, Lock, Percent } from 'lucide-react';
import { PageHero } from '@/components/site/SiteLayout';
import { GoldForm } from '@/components/shared/Forms';
import { Card, DemoNote } from '@/components/ui';
import { useStore } from '@/store/AppStore';
import { useI18n } from '@/i18n/I18nProvider';

export default function GoldLoan() {
  const { t } = useI18n();
  const { state } = useStore();
  return (
    <>
      <PageHero eyebrow="Gold loan assistance" title={t('sec.gold')} sub={t('sec.gold.sub')} />
      <section className="bg-surface-muted py-12">
        <div className="container-x grid gap-8 lg:grid-cols-[1fr_1.3fr]">
          <div className="space-y-6">
            <figure className="relative overflow-hidden rounded-[22px] bg-[linear-gradient(135deg,#fdf7e8,#f4e2b6_55%,#e3bf75)] shadow-lift">
              <img src="/images/promo-gold.webp" alt="Gold bangles on a velvet cushion" className="absolute inset-y-0 right-0 h-full w-[58%] object-cover" style={{ WebkitMaskImage: 'linear-gradient(90deg, transparent, #000 35%)', maskImage: 'linear-gradient(90deg, transparent, #000 35%)' }} />
              <figcaption className="relative flex aspect-[16/9] max-w-[55%] flex-col justify-center p-6">
                <p className="font-display text-[26px] font-extrabold leading-tight text-[#b7832a]">Gold Loan</p>
                <p className="font-display text-[18px] font-bold leading-snug text-ink">Turn your gold into opportunity</p>
                <p className="mt-2 text-[13.5px] text-ink-soft">Instant loans against your gold ornaments.</p>
              </figcaption>
            </figure>
            <div className="grid grid-cols-2 gap-3">
              {[[Clock, 'Disbursal in hours', 'Fast valuation with partner branch'], [Percent, 'Competitive rates', 'Compare banks & NBFCs'], [Lock, 'Safe custody', 'Gold stored in insured vaults'], [BadgeIndianRupee, 'Flexible repayment', 'Bullet or monthly interest']].map(([I, h, d]) => {
                const Icon = I as typeof Clock;
                return <div key={h as string} className="card p-4"><Icon size={18} className="text-gold-600" /><p className="mt-3 text-sm font-semibold">{h as string}</p><p className="mt-1 text-xs text-ink-faint">{d as string}</p></div>;
              })}
            </div>
            <Card title="Loan assistance partners">
              <ul className="space-y-3">{state.banks.filter((b) => b.products.includes('Gold loan')).map((b) => <li key={b.id} className="flex items-center gap-3 text-sm"><span className="flex h-8 w-8 items-center justify-center rounded-lg text-[9px] font-bold text-white" style={{ background: b.color }}>{b.short.slice(0, 4)}</span>{b.name}<span className="ml-auto text-xs text-ink-faint">{b.branch}</span></li>)}</ul>
            </Card>
            <DemoNote>Lovewanshi provides lead assistance only. Loans are evaluated, sanctioned and disbursed by the partner bank / NBFC as per their policy.</DemoNote>
          </div>
          <Card title={t('form.gold.title')} subtitle="Share a few details — our finance desk will call you"><GoldForm /></Card>
        </div>
      </section>
    </>
  );
}
