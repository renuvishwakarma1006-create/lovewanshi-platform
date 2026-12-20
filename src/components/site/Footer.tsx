import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, ArrowRight } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import { useStore } from '@/store/AppStore';
import { CATEGORIES } from '@/data/catalog';
import { VehicleArt } from './VehicleArt';

/** Editorial footer: newsletter line, link columns, and a giant wordmark behind floating vehicle frames. */
export function Footer() {
  const { t, lang } = useI18n();
  const { state, live, toast } = useStore();
  const [email, setEmail] = useState('');
  return (
    <footer className="relative overflow-hidden bg-navy-900 text-white/60">
      <div className="container-x grid gap-12 border-b border-white/10 pb-14 pt-20 lg:grid-cols-[1.3fr_1fr_1fr_1fr]">
        <div>
          <p className="font-editorial text-[34px] leading-[1.05] text-white">Be first to see<br /><em>new arrivals.</em></p>
          <p className="mt-3 max-w-xs text-sm">New stock, price drops and finance offers — once a month, never spam.</p>
          <form onSubmit={(e) => { e.preventDefault(); if (/^\S+@\S+\.\S+$/.test(email)) { toast('Thank you — you are on the list.'); setEmail(''); } else toast('Enter a valid email address', 'error'); }}
            className="mt-6 flex max-w-sm items-center border-b border-white/25 focus-within:border-white">
            <label htmlFor="nl" className="sr-only">Email address</label>
            <input id="nl" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="EMAIL ADDRESS" className="h-11 flex-1 bg-transparent text-[12px] font-semibold uppercase tracking-[.14em] text-white placeholder:text-white/35 focus:outline-none" />
            <button className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[.16em] text-white">Subscribe <ArrowRight size={13} /></button>
          </form>
        </div>
        <div>
          <p className="mb-5 text-[10.5px] font-semibold uppercase tracking-[.2em] text-white/40">{t('nav.inventory')}</p>
          <ul className="space-y-2.5 text-sm">{CATEGORIES.map((c) => <li key={c.id}><Link className="hover:text-white" to={`/inventory?category=${c.id}`}>{lang === 'hi' ? c.hi : c.en}</Link></li>)}</ul>
        </div>
        <div>
          <p className="mb-5 text-[10.5px] font-semibold uppercase tracking-[.2em] text-white/40">Services</p>
          <ul className="space-y-2.5 text-sm">
            <li><Link className="hover:text-white" to="/finance">{t('nav.finance')}</Link></li>
            <li><Link className="hover:text-white" to="/service">{t('nav.service')}</Link></li>
            <li><Link className="hover:text-white" to="/gold-loan">{t('nav.gold')}</Link></li>
            <li><Link className="hover:text-white" to="/reviews">{t('nav.reviews')}</Link></li>
            <li><Link className="hover:text-white" to="/login">{t('nav.login')}</Link></li>
          </ul>
        </div>
        <div>
          <p className="mb-5 text-[10.5px] font-semibold uppercase tracking-[.2em] text-white/40">{t('nav.contact')}</p>
          <ul className="space-y-2.5 text-sm">
            <li>{state.settings.address}</li>
            <li><a className="hover:text-white" href={`tel:${state.settings.phone.replace(/\s/g, '')}`}>{state.settings.phone}</a></li>
            <li><a className="hover:text-white" href={`mailto:${state.settings.email}`}>{state.settings.email}</a></li>
            <li>Mon–Sat 9:00–19:30 · Sun 10:00–14:00</li>
          </ul>
        </div>
      </div>

      <div className="container-x relative py-10 sm:py-16" aria-hidden>
        <p className="select-none text-center font-editorial text-[24vw] leading-[.8] text-white/[.07] lg:text-[300px]">Lovewanshi</p>
        <div className="pointer-events-none absolute inset-0 hidden items-center justify-between px-[8%] sm:flex">
          <div className="w-[24%] -translate-y-6 border border-white/10"><div className="aspect-[4/3] grayscale"><VehicleArt category="tractor" color="#c8262c" scene="studio" /></div></div>
          <div className="w-[16%] translate-y-10 border border-white/10"><div className="aspect-[3/4] grayscale"><VehicleArt category="harvester" color="#c62a2a" scene="studio" /></div></div>
          <div className="w-[24%] -translate-y-10 border border-white/10"><div className="aspect-[4/3] grayscale"><VehicleArt category="car" color="#9a9ca0" scene="studio" flip /></div></div>
        </div>
      </div>

      <div className="container-x flex flex-col items-center justify-between gap-3 border-t border-white/10 py-6 text-[10.5px] uppercase tracking-[.16em] sm:flex-row">
        <span>© {new Date().getFullYear()} Lovewanshi Enterprises and Auto Dealer{live ? '' : ' · demo, fictional records'}</span>
        <span className="flex gap-5"><Link to="/contact" className="hover:text-white">Privacy policy</Link><Link to="/contact" className="hover:text-white">Terms</Link></span>
        <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="flex items-center gap-2 font-semibold text-white">Back to top <span className="flex h-8 w-8 items-center justify-center border border-white/25"><ArrowUp size={13} /></span></button>
      </div>
    </footer>
  );
}
