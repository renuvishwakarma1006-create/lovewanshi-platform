import { Clock, Cog, Droplets, Gauge, ShieldCheck, Truck, Wrench, Zap } from 'lucide-react';
import { PageHero } from '@/components/site/SiteLayout';
import { ServiceForm } from '@/components/shared/Forms';
import { Card } from '@/components/ui';
import { useI18n } from '@/i18n/I18nProvider';

export default function Service() {
  const { t } = useI18n();
  return (
    <>
      <PageHero eyebrow="Service centre" title={t('sec.service')} sub={t('sec.service.sub')}>
        <div className="mt-7 flex flex-wrap gap-3 text-sm font-medium text-ink">
          {[[Clock, 'Same-day periodic service'], [Truck, 'Village pickup & drop'], [ShieldCheck, 'Genuine parts with warranty']].map(([I, l]) => { const Icon = I as typeof Clock; return <span key={l as string} className="flex items-center gap-2 rounded-full bg-white/75 px-3.5 py-2 shadow-card backdrop-blur"><Icon size={16} className="text-navy-600" />{l as string}</span>; })}
        </div>
      </PageHero>
      <section className="bg-surface-muted py-12">
        <div className="container-x grid gap-8 lg:grid-cols-[1fr_1.3fr]">
          <div className="space-y-6">
            <figure className="relative overflow-hidden rounded-[22px] shadow-lift">
              <img src="/images/showroom.webp" alt="Lovewanshi showroom and service centre with an SUV, a utility vehicle and a JCB" className="aspect-[16/10] w-full object-cover" />
              <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-navy-950/85 to-transparent p-5 pt-14 text-white">
                <p className="font-display text-[19px] font-bold">Expert care, under one roof</p>
                <p className="text-[13px] text-white/80">Tractors · cars · pickups · JCB · harvesters</p>
              </figcaption>
            </figure>
            <div className="grid grid-cols-2 gap-3">
              {[[Wrench, 'Periodic maintenance'], [Cog, 'Engine & gearbox'], [Droplets, 'Hydraulics & lift'], [Zap, 'Electricals & battery'], [Gauge, 'Diagnostics'], [Truck, 'Commercial vehicles']].map(([I, l]) => {
                const Icon = I as typeof Wrench;
                return <div key={l as string} className="card flex items-center gap-3 p-4"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-navy-900 text-gold-300"><Icon size={17} /></span><span className="text-sm font-medium">{l as string}</span></div>;
              })}
            </div>
          </div>
          <Card title={t('form.service.title')} subtitle="Choose a date — we confirm your slot by phone"><ServiceForm /></Card>
        </div>
      </section>
    </>
  );
}
