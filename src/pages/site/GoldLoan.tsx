import { BadgeIndianRupee, Clock, Lock, Percent } from 'lucide-react';
import { PageHero } from '@/components/site/SiteLayout';
import { GoldForm } from '@/components/shared/Forms';
import { Card, DemoNote } from '@/components/ui';
import { GoldArt } from './Home';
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
            <div className="overflow-hidden rounded-2xl"><div className="aspect-[16/10]"><GoldArt /></div></div>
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
