import { Link } from 'react-router-dom';
import { ArrowUp, Camera, Mail, MapPin, Phone, PlayCircle, ThumbsUp } from 'lucide-react';
import { LogoMark } from './Logo';
import { useI18n } from '@/i18n/I18nProvider';
import { useStore } from '@/store/AppStore';
import { CATEGORIES } from '@/data/catalog';

export function Footer() {
  const { t, lang } = useI18n();
  const { state, live } = useStore();
  return (
    <footer className="relative overflow-hidden bg-navy-950 text-white/70">
      <div className="container-x grid gap-10 pb-10 pt-16 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
        <div>
          <div className="flex items-center gap-3">
            <LogoMark size={44} />
            <div>
              <p className="font-display text-xl font-bold tracking-[.14em] text-white">LOVEWANSHI</p>
              <p className="text-[10px] font-semibold uppercase tracking-[.22em] text-gold-300">Enterprises &amp; Auto Dealer</p>
            </div>
          </div>
          <p className="mt-5 max-w-xs text-sm leading-relaxed">Trusted vehicle dealership, service centre and finance partner for farmers, transporters and families across Madhya Pradesh.</p>
          <div className="mt-5 flex gap-2">
            {[Camera, ThumbsUp, PlayCircle].map((I, i) => (
              <a key={i} href="#" onClick={(e) => e.preventDefault()} className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 transition hover:border-gold-400 hover:text-gold-400" aria-label="Social profile (demo)"><I size={15} /></a>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-4 text-xs font-semibold uppercase tracking-[.18em] text-white">{t('nav.inventory')}</p>
          <ul className="space-y-2.5 text-sm">
            {CATEGORIES.map((c) => <li key={c.id}><Link className="hover:text-gold-300" to={`/inventory?category=${c.id}`}>{lang === 'hi' ? c.hi : c.en}</Link></li>)}
          </ul>
        </div>
        <div>
          <p className="mb-4 text-xs font-semibold uppercase tracking-[.18em] text-white">Services</p>
          <ul className="space-y-2.5 text-sm">
            <li><Link className="hover:text-gold-300" to="/finance">{t('nav.finance')}</Link></li>
            <li><Link className="hover:text-gold-300" to="/service">{t('nav.service')}</Link></li>
            <li><Link className="hover:text-gold-300" to="/gold-loan">{t('nav.gold')}</Link></li>
            <li><Link className="hover:text-gold-300" to="/reviews">{t('nav.reviews')}</Link></li>
            <li><Link className="hover:text-gold-300" to="/login">{t('nav.login')}</Link></li>
          </ul>
        </div>
        <div>
          <p className="mb-4 text-xs font-semibold uppercase tracking-[.18em] text-white">{t('nav.contact')}</p>
          <ul className="space-y-3 text-sm">
            <li className="flex gap-2.5"><MapPin size={16} className="mt-0.5 shrink-0 text-gold-400" />{state.settings.address}</li>
            <li className="flex gap-2.5"><Phone size={16} className="mt-0.5 shrink-0 text-gold-400" />{state.settings.phone}</li>
            <li className="flex gap-2.5"><Mail size={16} className="mt-0.5 shrink-0 text-gold-400" />{state.settings.email}</li>
          </ul>
        </div>
      </div>
      <div className="container-x select-none" aria-hidden>
        <p className="text-gradient-gold text-center font-display text-[15vw] font-bold leading-[.85] tracking-tight opacity-90 lg:text-[188px]">LOVEWANSHI</p>
      </div>
      <div className="container-x mt-6 flex flex-col items-center justify-between gap-3 border-t border-white/10 py-6 text-xs sm:flex-row">
        <span>© {new Date().getFullYear()} Lovewanshi Enterprises and Auto Dealer · {live ? 'All rights reserved.' : 'Demo mode — all records are fictional.'}</span>
        <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="flex items-center gap-2 font-medium text-white">Back to top <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gold-400 text-navy-900"><ArrowUp size={14} /></span></button>
      </div>
    </footer>
  );
}
