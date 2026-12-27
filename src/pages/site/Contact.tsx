import { useSearchParams } from 'react-router-dom';
import { Pic } from '@/components/site/Pic';
import { FaqBlock } from '@/components/site/FaqList';
import { Clock, Mail, MapPin, Phone } from 'lucide-react';
import { PageHero } from '@/components/site/SiteLayout';
import { EnquiryForm } from '@/components/shared/Forms';
import { Card } from '@/components/ui';
import { useStore } from '@/store/AppStore';
import { useI18n } from '@/i18n/I18nProvider';
import { SOCIAL_LINKS } from '@/lib/social';

/** Social profiles shown as contact cards; the addresses live in src/lib/social.ts. */
const SOCIAL_CARDS = [
  { name: 'Instagram', href: SOCIAL_LINKS.instagram, text: SOCIAL_LINKS.instagramHandle, bg: 'bg-[radial-gradient(circle_at_30%_110%,#fdd76b_0%,#f9813a_30%,#d72f7d_60%,#8c3bc4_100%)]', d: 'M12 7.4A4.6 4.6 0 1 0 16.6 12 4.6 4.6 0 0 0 12 7.4zm0 7.6a3 3 0 1 1 3-3 3 3 0 0 1-3 3zm5.9-7.8a1.1 1.1 0 1 1-1.1-1.1 1.1 1.1 0 0 1 1.1 1.1zM12 3.6c2.7 0 3 0 4.1.1 2.8.1 4.1 1.4 4.2 4.2.1 1.1.1 1.4.1 4.1s0 3-.1 4.1c-.1 2.8-1.4 4.1-4.2 4.2-1.1.1-1.4.1-4.1.1s-3 0-4.1-.1c-2.8-.1-4.1-1.4-4.2-4.2C3.6 15 3.6 14.7 3.6 12s0-3 .1-4.1C3.8 5.1 5.1 3.8 7.9 3.7 9 3.6 9.3 3.6 12 3.6z' },
  { name: 'YouTube', href: SOCIAL_LINKS.youtube, text: SOCIAL_LINKS.youtubeHandle, bg: 'bg-[#c4110f]', d: 'M21.6 7.2a2.6 2.6 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.6 2.6 0 0 0 2.4 7.2 27 27 0 0 0 2 12a27 27 0 0 0 .4 4.8 2.6 2.6 0 0 0 1.8 1.8c1.6.4 7.8.4 7.8.4s6.2 0 7.8-.4a2.6 2.6 0 0 0 1.8-1.8A27 27 0 0 0 22 12a27 27 0 0 0-.4-4.8zM10 15V9l5.2 3L10 15z' },
  { name: 'Facebook', href: SOCIAL_LINKS.facebook, text: 'Lovewanshi Enterprises', bg: 'bg-[#1764c0]', d: 'M14 8.5V7c0-.8.5-1 1-1h1.5V3H14c-2.5 0-3.5 1.8-3.5 3.8v1.7H8.5V12h2V21H14v-9h2.3l.4-3.5H14z' },
];

export default function Contact() {
  const { state } = useStore();
  const { t } = useI18n();
  const [p] = useSearchParams();
  return (
    <>
      <PageHero eyebrow="Contact" title={p.get('topic') === 'sell' ? 'Sell or exchange your vehicle' : t('sec.contact')} sub="Send us a message and the right person from our team will call you back." />
      <section className="bg-surface-muted py-12">
        <div className="container-x grid gap-8 lg:grid-cols-[1fr_1.4fr]">
          <div className="space-y-4">
            {/* gives the page a proper heading order (h1 → h2 → card titles) for screen readers and search engines */}
            <h2 className="sr-only">Contact details</h2>
            {[[MapPin, 'Showroom address', state.settings.address], [Phone, 'Phone / WhatsApp', state.settings.phone], [Mail, 'Email', state.settings.email], [Clock, 'Hours', 'Mon – Sat, 9:00 AM – 7:30 PM · Sun, 10:00 AM – 2:00 PM']].map(([I, h, d]) => {
              const Icon = I as typeof MapPin;
              return <div key={h as string} className="card flex gap-4 p-5 transition hover:-translate-y-0.5 hover:shadow-lift"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-navy-900 text-gold-300"><Icon size={18} /></span><div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wider text-ink-faint">{h as string}</p><p className="mt-1 font-medium [overflow-wrap:anywhere]">{d as string}</p></div></div>;
            })}
            {SOCIAL_CARDS.map((c) => (
              <a key={c.name} href={c.href} target="_blank" rel="noopener noreferrer" className="card group flex items-center gap-4 p-5 transition hover:-translate-y-0.5 hover:shadow-lift">
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white ${c.bg}`}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d={c.d} /></svg>
                </span>
                <div className="min-w-0 flex-1"><p className="font-caps text-[10.5px] text-ink-faint">{c.name}</p><p className="mt-1 truncate" data-no-translate>{c.text}</p></div>
                <span className="hidden text-[13px] text-navy-700 group-hover:underline sm:inline">Follow us →</span>
              </a>
            ))}
            <a href="https://maps.google.com/?q=Bawdikheda,Madhya+Pradesh" target="_blank" rel="noreferrer" className="group relative block overflow-hidden rounded-[22px] shadow-lift">
              <Pic src="/images/showroom.webp" width={631} height={392} loading="lazy" decoding="async" alt="Lovewanshi showroom in Bawdikheda" className="aspect-[16/9] h-auto w-full object-cover transition duration-700 group-hover:scale-105" />
              <span className="absolute bottom-4 left-4 inline-flex items-center gap-2 rounded-full bg-white/90 px-4 py-2 font-display text-[13.5px] font-semibold text-navy-900 shadow-card backdrop-blur"><MapPin size={15} />Get directions</span>
            </a>
          </div>
          <Card title="Send us a message"><EnquiryForm /></Card>
        </div>
      </section>
      <FaqBlock groups={['about', 'contact']} />
    </>
  );
}
