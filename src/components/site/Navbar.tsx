import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, LogOut, Menu, Phone, User, X } from 'lucide-react';
import { Logo } from './Logo';
import { LanguageSwitch } from './LanguageSwitch';
import { useI18n } from '@/i18n/I18nProvider';
import { useStore } from '@/store/AppStore';
import { cn } from '@/lib/format';
import { Avatar } from '@/components/ui';
import type { DictKey } from '@/i18n/dict';

const LINKS: { to: string; k: DictKey }[] = [
  { to: '/', k: 'nav.home' }, { to: '/inventory', k: 'nav.inventory' }, { to: '/finance', k: 'nav.finance' },
  { to: '/service', k: 'nav.service' }, { to: '/gold-loan', k: 'nav.gold' }, { to: '/reviews', k: 'nav.reviews' }, { to: '/contact', k: 'nav.contact' },
];

export const dashboardPath = (role: string) => `/app/${role}`;

export function Navbar() {
  const { t } = useI18n();
  const { state, actions, live } = useStore();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  const loc = useLocation();
  const nav = useNavigate();
  useEffect(() => { setOpen(false); setMenu(false); }, [loc.pathname]);
  useEffect(() => {
    const f = () => setScrolled(window.scrollY > 8);
    f();
    window.addEventListener('scroll', f, { passive: true });
    return () => window.removeEventListener('scroll', f);
  }, []);
  const s = state.session;
  return (
    <header className={cn('sticky top-0 z-50 border-b transition-all duration-300', scrolled ? 'border-[#e4e7ee] bg-white/90 shadow-[0_6px_24px_-12px_rgba(13,23,48,.18)] backdrop-blur-md' : 'border-transparent bg-white')}>
      <div className="bg-navy-900 text-[11.5px] text-white/75">
        <div className="container-x flex h-8 items-center justify-between gap-4">
          <span className="truncate">Bawdikheda, Madhya Pradesh · Mon–Sat 9:00 AM – 7:30 PM</span>
          {live ? null : <span className="hidden items-center gap-1.5 rounded-full bg-gold-400/15 px-2 py-0.5 font-medium text-gold-300 sm:inline-flex">● {t('demo.badge')}</span>}
        </div>
      </div>
      <div className="container-x flex h-[68px] items-center justify-between gap-4">
        <Logo />
        <nav className="hidden items-center gap-0.5 xl:flex" aria-label="Main">
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.to === '/'}
              className={({ isActive }) => cn('relative whitespace-nowrap rounded-full px-2.5 py-2 text-[13.5px] font-medium transition', isActive ? 'text-navy-900' : 'text-ink-soft hover:text-navy-900')}>
              {({ isActive }) => (<>{t(l.k)}{isActive && <span className="absolute inset-x-3 -bottom-0.5 h-0.5 rounded-full bg-gold-400" />}</>)}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <a href={`tel:${state.settings.phone.replace(/\s/g, '')}`} className="hidden items-center gap-2 whitespace-nowrap rounded-full bg-navy-50 py-1.5 pl-1.5 pr-3.5 text-[13px] font-semibold text-navy-900 lg:flex xl:hidden 2xl:flex">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-navy-900 text-gold-400"><Phone size={13} /></span>{state.settings.phone}
          </a>
          <div className="hidden sm:block"><LanguageSwitch /></div>
          {s ? (
            <div className="relative">
              <button onClick={() => setMenu((m) => !m)} className="flex items-center gap-2 rounded-full border border-[#e4e7ee] py-1 pl-1 pr-3 text-[13px] font-medium hover:border-navy-200" aria-expanded={menu}>
                <Avatar name={s.name} size={28} />
                <span className="hidden max-w-[110px] truncate md:inline">{s.name.split(' ')[0]}</span>
              </button>
              {menu && (
                <div className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-[#e4e7ee] bg-white py-1 shadow-lift animate-fadeUp">
                  <div className="border-b border-[#eef0f4] px-4 py-2.5 text-xs text-ink-faint">Signed in as <b className="block text-sm text-ink">{s.name}</b><span className="capitalize">{t(`role.${s.role}` as DictKey)}</span></div>
                  <Link to={dashboardPath(s.role)} className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-[#f5f6f8]"><LayoutDashboard size={15} />{t('nav.dashboard')}</Link>
                  {s.role === 'customer' && <Link to="/app/customer/profile" className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-[#f5f6f8]"><User size={15} />{t('dash.profile')}</Link>}
                  <button onClick={() => { actions.logout(); nav('/'); }} className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50"><LogOut size={15} />{t('nav.logout')}</button>
                </div>
              )}
            </div>
          ) : (
            <Link to="/login" className="btn btn-md btn-navy hidden sm:inline-flex"><User size={15} />{t('nav.login')}</Link>
          )}
          <button className="rounded-full p-2 text-navy-900 hover:bg-navy-50 xl:hidden" onClick={() => setOpen((o) => !o)} aria-label="Open menu" aria-expanded={open}>{open ? <X size={22} /> : <Menu size={22} />}</button>
        </div>
      </div>
      {open && (
        <div className="border-t border-[#eef0f4] bg-white xl:hidden animate-fadeUp">
          <nav className="container-x grid gap-1 py-3" aria-label="Mobile">
            {LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.to === '/'} className={({ isActive }) => cn('rounded-xl px-3 py-3 text-[15px] font-medium', isActive ? 'bg-navy-50 text-navy-900' : 'text-ink-soft')}>{t(l.k)}</NavLink>
            ))}
            <div className="mt-2 flex items-center justify-between gap-3 border-t border-[#eef0f4] pt-3">
              <LanguageSwitch />
              {!s && <Link to="/login" className="btn btn-md btn-navy">{t('nav.login')}</Link>}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
