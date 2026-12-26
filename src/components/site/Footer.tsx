import { Link } from 'react-router-dom';
import { ArrowUp, Mail, MapPin, Phone } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import { useStore } from '@/store/AppStore';
import { Logo } from './Logo';
import { SOCIAL_LINKS } from '@/lib/social';

const SOCIAL = [
  { label: 'Facebook', href: SOCIAL_LINKS.facebook, d: 'M14 8.5V7c0-.8.5-1 1-1h1.5V3H14c-2.5 0-3.5 1.8-3.5 3.8v1.7H8.5V12h2V21H14v-9h2.3l.4-3.5H14z' },
  { label: 'YouTube', href: SOCIAL_LINKS.youtube, d: 'M21.6 7.2a2.6 2.6 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.6 2.6 0 0 0 2.4 7.2 27 27 0 0 0 2 12a27 27 0 0 0 .4 4.8 2.6 2.6 0 0 0 1.8 1.8c1.6.4 7.8.4 7.8.4s6.2 0 7.8-.4a2.6 2.6 0 0 0 1.8-1.8A27 27 0 0 0 22 12a27 27 0 0 0-.4-4.8zM10 15V9l5.2 3L10 15z' },
  { label: 'Instagram', href: SOCIAL_LINKS.instagram, d: 'M12 7.4A4.6 4.6 0 1 0 16.6 12 4.6 4.6 0 0 0 12 7.4zm0 7.6a3 3 0 1 1 3-3 3 3 0 0 1-3 3zm5.9-7.8a1.1 1.1 0 1 1-1.1-1.1 1.1 1.1 0 0 1 1.1 1.1zM12 3.6c2.7 0 3 0 4.1.1 2.8.1 4.1 1.4 4.2 4.2.1 1.1.1 1.4.1 4.1s0 3-.1 4.1c-.1 2.8-1.4 4.1-4.2 4.2-1.1.1-1.4.1-4.1.1s-3 0-4.1-.1c-2.8-.1-4.1-1.4-4.2-4.2C3.6 15 3.6 14.7 3.6 12s0-3 .1-4.1C3.8 5.1 5.1 3.8 7.9 3.7 9 3.6 9.3 3.6 12 3.6z' },
  { label: 'LinkedIn', href: SOCIAL_LINKS.linkedin, d: 'M6.5 8.5H3.6V20h2.9V8.5zM5 3.8a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4zM20.4 13.4c0-3.1-1.7-4.6-3.9-4.6a3.4 3.4 0 0 0-3 1.6V8.5h-2.8V20h2.9v-5.7c0-1.5.3-3 2.2-3s1.8 1.7 1.8 3.1V20h2.9l-.1-6.6z' },
];

/** Emerald footer from the reference: logo, links, social icons, then copyright and tagline. */
export function Footer() {
  const { t } = useI18n();
  const { state } = useStore();
  return (
    <footer className="relative overflow-hidden bg-navy-900 text-white/75">
      <div className="h-1 bg-gradient-to-r from-gold-500 via-gold-300 to-gold-500" />
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-gold-300/10 blur-3xl" />
      <div className="container-x relative grid items-center gap-8 py-12 lg:grid-cols-[auto_1fr_auto]">
        <Logo dark />
        <nav className="flex flex-wrap justify-center gap-x-1 gap-y-2 text-[14.5px]" aria-label="Footer">
          {[['/', t('nav.home')], ['/inventory', t('nav.inventory')], ['/service', 'Services'], ['/finance', t('nav.finance')], ['/gold-loan', 'Gold loan'], ['/parts', 'Spare parts'], ['/faq', 'FAQ'], ['/reviews', 'About'], ['/contact', t('nav.contact')], ['/privacy', 'Privacy']].map(([to, l], i) => (
            <span key={to} className="flex items-center">{i > 0 && <span className="mx-3 h-3.5 w-px bg-white/25" />}<Link to={to} className="transition hover:text-gold-300">{l}</Link></span>
          ))}
        </nav>
        <div className="flex justify-center gap-3">
          {SOCIAL.map((s) => (
            <a key={s.label} href={s.href || '#'} {...(s.href ? { target: '_blank', rel: 'noopener noreferrer', title: s.label === 'Instagram' ? `Instagram ${SOCIAL_LINKS.instagramHandle}` : s.label } : { onClick: (e: React.MouseEvent) => e.preventDefault() })}
              aria-label={s.href ? `${s.label} — Lovewanshi Enterprises` : `${s.label} (coming soon)`}
              className={s.href ? 'flex h-10 w-10 items-center justify-center rounded-full bg-white text-navy-900 transition hover:-translate-y-0.5 hover:bg-gold-300' : 'flex h-10 w-10 cursor-default items-center justify-center rounded-full bg-white/25 text-navy-900/70'}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d={s.d} /></svg>
            </a>
          ))}
        </div>
      </div>
      <div className="container-x relative grid gap-3 border-t border-white/10 py-5 text-[13px] sm:grid-cols-3 sm:items-center">
        <span className="flex items-center gap-2"><MapPin size={14} className="text-gold-300" />{state.settings.address}</span>
        <span className="flex items-center gap-4 sm:justify-center"><a href={`tel:${state.settings.phone.replace(/\s/g, '')}`} className="flex items-center gap-1.5 hover:text-white"><Phone size={14} className="text-gold-300" />{state.settings.phone}</a><a href={`mailto:${state.settings.email}`} className="flex items-center gap-1.5 hover:text-white"><Mail size={14} className="text-gold-300" />{state.settings.email}</a></span>
        <span className="sm:text-right">Mon–Sat 9:00 AM – 7:30 PM</span>
      </div>
      <div className="relative border-t border-white/10">
        {/* extra space at the very bottom on phones, so the WhatsApp button and the Call / WhatsApp / Enquire bar never cover this row */}
        <div className="container-x flex flex-col items-center justify-between gap-3 pb-[96px] pt-5 text-[13px] sm:flex-row sm:pb-5">
          <span>© {new Date().getFullYear()} Lovewanshi Enterprises and Auto Dealer. All Rights Reserved.</span>
          <span className="flex items-center gap-5">
            <em className="font-editorial text-[16px] text-gold-300">{t('footer.tagline')}</em>
            <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="flex h-9 w-9 items-center justify-center rounded-full bg-gold-300 text-navy-900 transition hover:-translate-y-0.5" aria-label="Back to top"><ArrowUp size={16} /></button>
          </span>
        </div>
      </div>
    </footer>
  );
}
