import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, LayoutDashboard, LogOut, Menu, User, X } from 'lucide-react';
import { Logo } from './Logo';
import { LanguageSwitch } from './LanguageSwitch';
import { useI18n } from '@/i18n/I18nProvider';
import { useStore } from '@/store/AppStore';
import { cn } from '@/lib/format';
import { Avatar } from '@/components/ui';
import type { DictKey } from '@/i18n/dict';

const LINKS: { to: string; k: DictKey }[] = [
  { to: '/inventory', k: 'nav.inventory' }, { to: '/finance', k: 'nav.finance' }, { to: '/service', k: 'nav.service' },
  { to: '/gold-loan', k: 'nav.gold' }, { to: '/reviews', k: 'nav.reviews' }, { to: '/contact', k: 'nav.contact' },
];

export const dashboardPath = (role: string) => `/app/${role}`;

/** Dark, minimal navigation in the style of the reference: logo left, caps links right. */
export function Navbar() {
  const { t } = useI18n();
  const { state, actions, live } = useStore();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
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
    <header className={cn('sticky top-0 z-50 border-b text-white transition-colors duration-300', scrolled ? 'border-white/10 bg-navy-900/95 backdrop-blur-md' : 'border-white/[.06] bg-navy-900')}>
      <div className="container-x flex h-[68px] items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button className="-ml-2 p-2 text-white/80 hover:text-white xl:hidden" onClick={() => setOpen((o) => !o)} aria-label="Open menu" aria-expanded={open}>{open ? <X size={20} /> : <Menu size={20} />}</button>
          <Logo dark />
          {!live && <span className="hidden whitespace-nowrap border border-gold-400/40 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[.16em] text-gold-300 2xl:inline">Demo</span>}
        </div>
        <nav className="hidden items-center gap-6 xl:flex" aria-label="Main">
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to}
              className={({ isActive }) => cn('relative whitespace-nowrap py-2 text-[11px] font-semibold uppercase tracking-[.14em] transition', isActive ? 'text-white' : 'text-white/60 hover:text-white')}>
              {({ isActive }) => (<>{t(l.k)}{isActive && <span className="absolute inset-x-0 -bottom-[23px] h-px bg-white" />}</>)}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <div className="hidden sm:block"><LanguageSwitch dark /></div>
          {s ? (
            <div className="relative">
              <button onClick={() => setMenu((m) => !m)} className="flex items-center gap-2 border border-white/20 py-1 pl-1 pr-3 text-[11px] font-semibold uppercase tracking-[.1em] hover:border-white/50" aria-expanded={menu}>
                <Avatar name={s.name} size={26} />
                <span className="hidden max-w-[110px] truncate md:inline">{s.name.split(' ')[0]}</span>
              </button>
              {menu && (
                <div className="absolute right-0 mt-2 w-56 border border-[#e6e5e1] bg-white py-1 text-ink shadow-lift animate-fadeUp">
                  <div className="border-b border-[#efeeea] px-4 py-2.5 text-xs text-ink-faint">Signed in as <b className="block text-sm text-ink">{s.name}</b><span className="capitalize">{t(`role.${s.role}` as DictKey)}</span></div>
                  <Link to={dashboardPath(s.role)} className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-surface-muted"><LayoutDashboard size={15} />{t('nav.dashboard')}</Link>
                  {s.role === 'customer' && <Link to="/app/customer/profile" className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-surface-muted"><User size={15} />{t('dash.profile')}</Link>}
                  <button onClick={() => { actions.logout(); nav('/'); }} className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-red-700 hover:bg-red-50"><LogOut size={15} />{t('nav.logout')}</button>
                </div>
              )}
            </div>
          ) : (
            <Link to="/login" className="btn btn-sm btn-outline-dark hidden sm:inline-flex">{t('nav.login')}<ArrowUpRight size={13} /></Link>
          )}
        </div>
      </div>
      {open && (
        <div className="border-t border-white/10 bg-navy-900 xl:hidden animate-fadeUp">
          <nav className="container-x grid py-2" aria-label="Mobile">
            <NavLink to="/" end className={({ isActive }) => cn('border-b border-white/[.06] py-3.5 text-[12px] font-semibold uppercase tracking-[.16em]', isActive ? 'text-white' : 'text-white/60')}>{t('nav.home')}</NavLink>
            {LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} className={({ isActive }) => cn('border-b border-white/[.06] py-3.5 text-[12px] font-semibold uppercase tracking-[.16em]', isActive ? 'text-white' : 'text-white/60')}>{t(l.k)}</NavLink>
            ))}
            <div className="flex items-center justify-between gap-3 py-4">
              <LanguageSwitch dark />
              {!s && <Link to="/login" className="btn btn-sm btn-outline-dark">{t('nav.login')}</Link>}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
