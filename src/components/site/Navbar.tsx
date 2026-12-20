import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, LayoutDashboard, LogOut, Mail, MapPin, Menu, Phone, Search, User, X } from 'lucide-react';
import { Logo } from './Logo';
import { LanguageSwitch } from './LanguageSwitch';
import { useI18n } from '@/i18n/I18nProvider';
import { useStore } from '@/store/AppStore';
import { CATEGORIES } from '@/data/catalog';
import { cn } from '@/lib/format';
import { Avatar } from '@/components/ui';
import type { DictKey } from '@/i18n/dict';

export const dashboardPath = (role: string) => `/app/${role}`;

interface MenuDef { label: string; to: string; items?: { label: string; to: string; sub?: string }[] }

function useMenus(): MenuDef[] {
  const { t, lang } = useI18n();
  return [
    { label: t('nav.home'), to: '/' },
    { label: t('nav.inventory'), to: '/inventory', items: [
      ...CATEGORIES.map((c) => ({ label: lang === 'hi' ? c.hi : c.en, to: `/inventory?category=${c.id}`, sub: c.blurb })),
      { label: 'New vehicles', to: '/inventory?condition=new' }, { label: 'Certified used', to: '/inventory?condition=used' },
    ] },
    { label: 'Services', to: '/service', items: [
      { label: t('nav.service'), to: '/service', sub: 'Maintenance, repairs, village pickup' },
      { label: t('nav.gold'), to: '/gold-loan', sub: 'Quick funds against gold' },
    ] },
    { label: t('nav.finance'), to: '/finance', items: [
      { label: 'Apply for vehicle finance', to: '/finance', sub: 'Compare partner banks' },
      { label: 'EMI calculator', to: '/finance#emi', sub: 'Plan your monthly payment' },
    ] },
    { label: 'About', to: '/reviews', items: [
      { label: t('nav.reviews'), to: '/reviews', sub: 'What customers say' },
      { label: 'Visit the showroom', to: '/contact', sub: 'Location & hours' },
    ] },
    { label: t('nav.contact'), to: '/contact' },
  ];
}

function SearchOverlay({ onClose }: { onClose: () => void }) {
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, [onClose]);
  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center bg-navy-950/50 px-4 pt-28 backdrop-blur-sm animate-fadeUp" onClick={onClose}>
      <form onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); nav(`/inventory?q=${encodeURIComponent(q)}`); onClose(); }}
        className="flex w-full max-w-2xl items-center gap-3 rounded-full bg-white p-2 pl-6 shadow-lift">
        <Search size={20} className="text-gold-600" />
        <input ref={ref} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tractors, cars, JCB, brands…" className="h-11 flex-1 bg-transparent text-[15px] focus:outline-none" aria-label="Search vehicles" />
        <button className="btn btn-md btn-navy">Search</button>
      </form>
    </div>
  );
}

export function Navbar() {
  const { t } = useI18n();
  const { state, actions, live } = useStore();
  const menus = useMenus();
  const [open, setOpen] = useState(false);
  const [drop, setDrop] = useState<string | null>(null);
  const [userMenu, setUserMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const loc = useLocation();
  const nav = useNavigate();
  useEffect(() => { setOpen(false); setDrop(null); setUserMenu(false); }, [loc.pathname, loc.search]);
  useEffect(() => {
    const f = () => setScrolled(window.scrollY > 12);
    f();
    window.addEventListener('scroll', f, { passive: true });
    return () => window.removeEventListener('scroll', f);
  }, []);
  const s = state.session;
  const isActive = (m: MenuDef) => (m.to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(m.to.split('?')[0]) || (m.items ?? []).some((i) => loc.pathname === i.to.split('?')[0]));

  return (
    <>
      {/* Top info bar */}
      <div className="bg-navy-900 text-[12.5px] text-white/85">
        <div className="container-x flex h-9 items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4 sm:gap-6">
            <a href={`tel:${state.settings.phone.replace(/\s/g, '')}`} className="flex items-center gap-1.5 hover:text-white"><Phone size={13} className="text-gold-300" />{state.settings.phone}</a>
            <span className="hidden h-3 w-px bg-white/25 md:block" />
            <a href={`mailto:${state.settings.email}`} className="hidden items-center gap-1.5 hover:text-white md:flex"><Mail size={13} className="text-gold-300" />{state.settings.email}</a>
            <span className="hidden h-3 w-px bg-white/25 lg:block" />
            <span className="hidden items-center gap-1.5 truncate lg:flex"><MapPin size={13} className="text-gold-300" />Main Road, Bawdikheda, M.P.</span>
          </div>
          <div className="flex items-center gap-3">
            <nav className="hidden items-center gap-2 sm:flex" aria-label="Quick links">
              <Link to="/inventory" className="hover:text-gold-300">Sales</Link><span className="text-white/30">|</span>
              <Link to="/service" className="hover:text-gold-300">Service</Link><span className="text-white/30">|</span>
              <Link to="/finance" className="hover:text-gold-300">Finance</Link>
            </nav>
            {!live && <span className="hidden rounded-full bg-gold-300/15 px-2 py-0.5 text-[10.5px] font-semibold text-gold-300 md:inline">Demo</span>}
            <LanguageSwitch dark />
          </div>
        </div>
      </div>

      {/* Main header */}
      <header className={cn('sticky top-0 z-50 transition-all duration-300', scrolled ? 'bg-brand-ivory/90 shadow-[0_10px_30px_-18px_rgba(7,59,50,.45)] backdrop-blur-md' : 'bg-brand-ivory')}>
        <div className="container-x flex h-[84px] items-center justify-between gap-4">
          <Logo />
          <nav className="hidden items-center gap-1 xl:flex" aria-label="Main">
            {menus.map((m) => (
              <div key={m.label} className="relative" onMouseEnter={() => m.items && setDrop(m.label)} onMouseLeave={() => setDrop(null)}>
                <NavLink to={m.to} end={m.to === '/'}
                  className={cn('flex items-center gap-1 rounded-full px-4 py-2 text-[15px] font-semibold transition', isActive(m) ? 'bg-gold-300 text-navy-900 shadow-gold' : 'text-ink hover:text-navy-600')}
                  aria-haspopup={m.items ? 'menu' : undefined} aria-expanded={m.items ? drop === m.label : undefined}>
                  {m.label}{m.items && <ChevronDown size={15} className={cn('transition', drop === m.label && 'rotate-180')} />}
                </NavLink>
                {m.items && drop === m.label && (
                  <div className="absolute left-1/2 top-full z-50 w-[300px] -translate-x-1/2 pt-3">
                    <div className="stage"><div className="origin-top animate-fadeUp overflow-hidden rounded-2xl border border-line bg-white p-2 shadow-lift" role="menu">
                      {m.items.map((it) => (
                        <Link key={it.to + it.label} to={it.to} role="menuitem" className="group flex flex-col rounded-xl px-3.5 py-2.5 transition hover:bg-brand-ivory">
                          <span className="text-[14px] font-semibold text-ink group-hover:text-navy-700">{it.label}</span>
                          {it.sub && <span className="text-xs text-ink-faint">{it.sub}</span>}
                        </Link>
                      ))}
                    </div></div>
                  </div>
                )}
              </div>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <button onClick={() => setSearch(true)} className="flex h-10 w-10 items-center justify-center rounded-full text-navy-900 transition hover:bg-gold-100" aria-label="Search vehicles"><Search size={20} /></button>
            {s ? (
              <div className="relative">
                <button onClick={() => setUserMenu((u) => !u)} className="flex items-center gap-2 rounded-full border border-line bg-white py-1 pl-1 pr-3 text-[13px] font-semibold" aria-expanded={userMenu}>
                  <Avatar name={s.name} size={30} /><span className="hidden max-w-[110px] truncate md:inline">{s.name.split(' ')[0]}</span>
                </button>
                {userMenu && (
                  <div className="absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl border border-line bg-white py-1 shadow-lift animate-fadeUp">
                    <div className="border-b border-line px-4 py-2.5 text-xs text-ink-faint">Signed in as <b className="block text-sm text-ink">{s.name}</b><span className="capitalize">{t(`role.${s.role}` as DictKey)}</span></div>
                    <Link to={dashboardPath(s.role)} className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-brand-ivory"><LayoutDashboard size={15} />{t('nav.dashboard')}</Link>
                    {s.role === 'customer' && <Link to="/app/customer/profile" className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-brand-ivory"><User size={15} />{t('dash.profile')}</Link>}
                    <button onClick={() => { actions.logout(); nav('/'); }} className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-red-700 hover:bg-red-50"><LogOut size={15} />{t('nav.logout')}</button>
                  </div>
                )}
              </div>
            ) : (
              <Link to="/login" className="btn btn-sm btn-navy hidden sm:inline-flex"><User size={14} />{t('nav.login')}</Link>
            )}
            <button className="rounded-full p-2 text-navy-900 hover:bg-gold-100 xl:hidden" onClick={() => setOpen((o) => !o)} aria-label="Open menu" aria-expanded={open}>{open ? <X size={22} /> : <Menu size={22} />}</button>
          </div>
        </div>
        {open && (
          <div className="max-h-[75vh] overflow-y-auto border-t border-line bg-brand-ivory xl:hidden animate-fadeUp">
            <nav className="container-x grid gap-1 py-3" aria-label="Mobile">
              {menus.map((m) => (
                <details key={m.label} className="group rounded-xl" open={false}>
                  <summary className={cn('flex cursor-pointer list-none items-center justify-between rounded-xl px-3 py-3 text-[15px] font-semibold', isActive(m) ? 'bg-gold-300 text-navy-900' : 'text-ink')}
                    onClick={(e) => { if (!m.items) { e.preventDefault(); nav(m.to); } }}>
                    {m.label}{m.items && <ChevronDown size={16} className="transition group-open:rotate-180" />}
                  </summary>
                  {m.items && <div className="grid gap-0.5 pb-2 pl-3">{m.items.map((it) => <Link key={it.to + it.label} to={it.to} className="rounded-lg px-3 py-2 text-sm text-ink-soft hover:bg-white">{it.label}</Link>)}</div>}
                </details>
              ))}
              {!s && <Link to="/login" className="btn btn-md btn-navy mt-2">{t('nav.login')}</Link>}
            </nav>
          </div>
        )}
      </header>
      {search && <SearchOverlay onClose={() => setSearch(false)} />}
    </>
  );
}
