import { useSearchParams } from 'react-router-dom';
import { Clock, Mail, MapPin, Phone } from 'lucide-react';
import { PageHero } from '@/components/site/SiteLayout';
import { EnquiryForm } from '@/components/shared/Forms';
import { Card } from '@/components/ui';
import { useStore } from '@/store/AppStore';
import { useI18n } from '@/i18n/I18nProvider';

export default function Contact() {
  const { state } = useStore();
  const { t } = useI18n();
  const [p] = useSearchParams();
  return (
    <>
      <PageHero eyebrow="Contact" title={p.get('topic') === 'sell' ? 'Sell or exchange your vehicle' : t('sec.contact')} sub="Send us a message and the right person from our team will call you back — usually within 30 minutes during business hours." />
      <section className="bg-surface-muted py-12">
        <div className="container-x grid gap-8 lg:grid-cols-[1fr_1.4fr]">
          <div className="space-y-4">
            {[[MapPin, 'Showroom address', state.settings.address], [Phone, 'Phone / WhatsApp', state.settings.phone], [Mail, 'Email', state.settings.email], [Clock, 'Hours', 'Mon – Sat, 9:00 AM – 7:30 PM · Sun, 10:00 AM – 2:00 PM']].map(([I, h, d]) => {
              const Icon = I as typeof MapPin;
              return <div key={h as string} className="card flex gap-4 p-5 transition hover:-translate-y-0.5 hover:shadow-lift"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-navy-900 text-gold-300"><Icon size={18} /></span><div><p className="text-xs font-semibold uppercase tracking-wider text-ink-faint">{h as string}</p><p className="mt-1 font-medium">{d as string}</p></div></div>;
            })}
            <a href="https://maps.google.com/?q=Bawdikheda,Madhya+Pradesh" target="_blank" rel="noreferrer" className="group relative block overflow-hidden rounded-[22px] shadow-lift">
              <img src="/images/showroom.webp" alt="Lovewanshi showroom in Bawdikheda" className="aspect-[16/9] w-full object-cover transition duration-700 group-hover:scale-105" />
              <span className="absolute bottom-4 left-4 inline-flex items-center gap-2 rounded-full bg-white/90 px-4 py-2 font-display text-[13.5px] font-semibold text-navy-900 shadow-card backdrop-blur"><MapPin size={15} />Get directions</span>
            </a>
          </div>
          <Card title="Send us a message"><EnquiryForm /></Card>
        </div>
      </section>
    </>
  );
}
