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
  { name: 'Instagram', href: SOCIAL_LINKS.instagram, text: SOCIAL_LINKS.instagramHandle, bg: 'bg-[#c13584]', d: 'M12 7.4A4.6 4.6 0 1 0 16.6 12 4.6 4.6 0 0 0 12 7.4zm0 7.6a3 3 0 1 1 3-3 3 3 0 0 1-3 3zm5.9-7.8a1.1 1.1 0 1 1-1.1-1.1 1.1 1.1 0 0 1 1.1 1.1zM12 3.6c2.7 0 3 0 4.1.1 2.8.1 4.1 1.4 4.2 4.2.1 1.1.1 1.4.1 4.1s0 3-.1 4.1c-.1 2.8-1.4 4.1-4.2 4.2-1.1.1-1.4.1-4.1.1s-3 0-4.1-.1c-2.8-.1-4.1-1.4-4.2-4.2C3.6 15 3.6 14.7 3.6 12s0-3 .1-4.1C3.8 5.1 5.1 3.8 7.9 3.7 9 3.6 9.3 3.6 12 3.6z' },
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
          <div className="space-y-3 sm:space-y-4">
            {/* gives the page a proper heading order (h1 → h2 → card titles) for screen readers and search engines */}
            <h2 className="sr-only">Contact details</h2>
            {[[MapPin, 'Showroom address', state.settings.address], [Phone, 'Phone / WhatsApp', state.settings.phone], [Mail, 'Email', state.settings.email], [Clock, 'Hours', 'Mon–Sat 9:00 AM – 7:30 PM']].map(([I, h, d]) => {
              const Icon = I as typeof MapPin;
              return <div key={h as string} data-m="up" className="card flex gap-4 p-4 sm:p-5"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-navy-900 text-gold-300"><Icon size={18} /></span><div className="min-w-0"><p className="text-xs font-semibold text-ink-faint">{h as string}</p><p className="mt-1 font-medium [overflow-wrap:anywhere] max-sm:text-[15px]">{I === Phone ? <a href={`tel:${String(d).replace(/\s/g, '')}`} className="hover:underline max-sm:-my-3 max-sm:block max-sm:py-3">{d as string}</a> : I === Mail ? <a href={`mailto:${String(d)}`} className="hover:underline max-sm:-my-3 max-sm:block max-sm:py-3">{d as string}</a> : d as string}</p></div></div>;
            })}
            <div className="grid grid-cols-3 gap-3 sm:block sm:space-y-4">
            {SOCIAL_CARDS.map((c) => (
              <a key={c.name} href={c.href} target="_blank" rel="noopener noreferrer" data-m="up" className="card group flex items-center gap-4 p-5 max-sm:flex-col max-sm:gap-2 max-sm:p-3 max-sm:text-center">
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-white ${c.bg}`}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d={c.d} /></svg>
                </span>
                <div className="min-w-0 flex-1"><p className="text-xs text-ink-faint max-sm:text-sm max-sm:font-medium max-sm:text-ink">{c.name}</p><p className="mt-1 truncate max-sm:sr-only" data-no-translate>{c.text}</p></div>
                <span className="hidden text-sm text-navy-700 group-hover:underline sm:inline">Follow us →</span>
              </a>
            ))}
            </div>
            <a href="https://maps.google.com/?q=Bawdikheda,Madhya+Pradesh" target="_blank" rel="noreferrer" data-m="wipe" className="group relative block overflow-hidden rounded-xl">
              <Pic src="/images/showroom.webp" width={631} height={392} loading="lazy" decoding="async" alt="Lovewanshi showroom in Bawdikheda" className="aspect-[16/9] h-auto w-full object-cover" />
              <span className="absolute bottom-4 left-4 inline-flex items-center gap-2 rounded-md bg-white/90 px-4 py-2 font-display text-sm font-semibold text-navy-900 shadow-card"><MapPin size={15} />Get directions</span>
            </a>
          </div>
          <Card className="self-start" title="Send us a message"><EnquiryForm /></Card>
        </div>
      </section>
      <FaqBlock groups={['about', 'contact']} />
    </>
  );
}
