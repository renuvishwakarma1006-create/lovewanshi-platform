import { Clock, Cog, Droplets, Gauge, ShieldCheck, Truck, Wrench, Zap } from 'lucide-react';
import { PageHero } from '@/components/site/SiteLayout';
import { ServiceForm } from '@/components/shared/Forms';
import { Card } from '@/components/ui';
import { VehicleArt } from '@/components/site/VehicleArt';
import { useI18n } from '@/i18n/I18nProvider';

export default function Service() {
  const { t } = useI18n();
  return (
    <>
      <PageHero eyebrow="Service centre" title={t('sec.service')} sub={t('sec.service.sub')}>
        <div className="mt-8 flex flex-wrap gap-6 text-sm text-white/75">
          {[[Clock, 'Same-day periodic service'], [Truck, 'Village pickup & drop'], [ShieldCheck, 'Genuine parts with warranty']].map(([I, l]) => { const Icon = I as typeof Clock; return <span key={l as string} className="flex items-center gap-2"><Icon size={16} className="text-gold-400" />{l as string}</span>; })}
        </div>
      </PageHero>
      <section className="bg-surface-muted py-12">
        <div className="container-x grid gap-8 lg:grid-cols-[1fr_1.3fr]">
          <div className="space-y-6">
            <div className="overflow-hidden rounded-2xl"><div className="aspect-[16/10]"><VehicleArt category="tractor" color="#367c2b" scene="studio" zoom /></div></div>
            <div className="grid grid-cols-2 gap-3">
              {[[Wrench, 'Periodic maintenance'], [Cog, 'Engine & gearbox'], [Droplets, 'Hydraulics & lift'], [Zap, 'Electricals & battery'], [Gauge, 'Diagnostics'], [Truck, 'Commercial vehicles']].map(([I, l]) => {
                const Icon = I as typeof Wrench;
                return <div key={l as string} className="card flex items-center gap-3 p-4"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-gold-400"><Icon size={17} /></span><span className="text-sm font-medium">{l as string}</span></div>;
              })}
            </div>
          </div>
          <Card title={t('form.service.title')} subtitle="Choose a date — we confirm your slot by phone"><ServiceForm /></Card>
        </div>
      </section>
    </>
  );
}
