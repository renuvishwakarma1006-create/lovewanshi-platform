import { useEffect, useRef, useState } from 'react';
import { VEHICLE_CATEGORIES } from '@/lib/vehicle-url.js';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { stripHindi } from '@/lib/seo';
import { ArrowRight, ChevronDown, LayoutDashboard, LogOut, Menu, Search, User, X } from 'lucide-react';
import { WaIcon, waLink } from './WhatsAppButton';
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
      // each kind of vehicle has its own landing page (/vehicles/tractors …)
      ...CATEGORIES.map((c) => ({ label: lang === 'hi' ? c.hi : c.en, to: `/vehicles/${VEHICLE_CATEGORIES.find((x) => x.category === c.id && !x.condition)?.slug ?? ''}`, sub: c.blurb })),
      { label: 'New vehicles', to: '/inventory?condition=new' }, { label: 'Used vehicles', to: '/inventory?condition=used' },
    ] },
    { label: t('nav.service'), to: '/service', items: [
      { label: lang === 'hi' ? 'सर्विस सेंटर' : 'Service centre', to: '/service' }, { label: lang === 'hi' ? 'सर्विस बुक करें' : 'Book a service', to: '/service/book' },
      { label: lang === 'hi' ? 'बुकिंग ट्रैक करें' : 'Track my booking', to: '/service/track' }, { label: lang === 'hi' ? 'स्पेयर पार्ट्स' : 'Spare parts', to: '/parts' },
    ] },
    { label: t('nav.finance'), to: '/finance', items: [
      { label: lang === 'hi' ? 'फाइनेंस और ईएमआई' : 'Finance & EMI planner', to: '/finance' }, { label: lang === 'hi' ? 'हमारे फाइनेंस पार्टनर' : 'Our finance partners', to: '/finance-partners' },
    ] },
    { label: t('nav.gold'), to: '/gold-loan' },
    { label: lang === 'hi' ? 'हमारे बारे में' : 'About', to: '/reviews' },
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
  const { t, lang } = useI18n();
  const { state, actions } = useStore();
  const menus = useMenus();
  const [open, setOpen] = useState(false);
  const [drop, setDrop] = useState<string | null>(null);
  const [userMenu, setUserMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const loc = { ...location, pathname: stripHindi(location.pathname) }; // Hindi pages (/hi/…) highlight the same menu
  const nav = useNavigate();
  useEffect(() => { setOpen(false); setDrop(null); setUserMenu(false); }, [loc.pathname, loc.search]);
  useEffect(() => {
    const f = () => setScrolled(window.scrollY > 12);
    f();
    window.addEventListener('scroll', f, { passive: true });
    return () => window.removeEventListener('scroll', f);
  }, []);
  const s = state.session;
  const overHero = loc.pathname === '/' && !scrolled && !open;
  const isActive = (m: MenuDef) => (m.to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(m.to.split('?')[0]) || (m.items ?? []).some((i) => loc.pathname === i.to.split('?')[0]));

  return (
    <>
      <header className={cn('sticky top-0 z-50 transition-all duration-300', overHero ? 'bg-transparent' : 'bg-white/90 shadow-[0_10px_30px_-18px_rgba(7,59,50,.45)] backdrop-blur-md')}>
        <div className="mx-auto flex h-[80px] w-full max-w-[1480px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-10 tight:gap-2 tight:px-6">
          {/* small phones: a slightly smaller logo, so it never runs under the buttons (one more button when signed in) */}
          <span className={cn('inline-flex shrink-0', s ? 'phone:[zoom:.82] phone-sm:[zoom:.66]' : 'phone:[zoom:.92] phone-sm:[zoom:.78]')}><Logo /></span>
          <nav className="hidden items-center gap-0.5 xl:flex tight:gap-0" aria-label="Main">
            {menus.map((m) => (
              <div key={m.label} className="relative" onMouseEnter={() => m.items && setDrop(m.label)} onMouseLeave={() => setDrop(null)}>
                <NavLink to={m.to} end={m.to === '/'}
                  className={cn('flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-2.5 font-display text-[14px] tight:px-2 tight:text-[13.5px] 2xl:px-[15px] 2xl:text-[14.5px] transition', isActive(m) ? 'bg-navy-900 font-semibold text-white shadow-[0_10px_22px_-10px_rgba(7,59,50,.8)]' : 'font-medium text-ink hover:text-navy-600')}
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
          <div className="flex items-center gap-2 phone:gap-1">
            <button onClick={() => setSearch(true)} className="flex h-10 w-10 items-center justify-center rounded-full text-ink transition hover:bg-white/70" aria-label="Search vehicles"><Search size={21} /></button>
            <span className="hidden md:block"><LanguageSwitch /></span>
            {s ? (
              <div className="relative">
                <button onClick={() => setUserMenu((u) => !u)} className="flex items-center gap-2 rounded-full border border-line bg-white py-1 pl-1 pr-3 text-[13px] font-semibold phone:border-0 phone:pr-1 xl:pr-1" aria-label={s.name} aria-expanded={userMenu}>
                  <Avatar name={s.name} size={30} src={s.avatarUrl} /><span className="hidden max-w-[110px] truncate md:inline xl:hidden">{s.name.split(' ')[0]}</span>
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
              <Link to="/login" className="hidden h-10 w-10 items-center justify-center rounded-full border border-line bg-white/80 text-navy-900 transition hover:bg-white sm:flex" aria-label={t('nav.login')} title={t('nav.login')}><User size={18} /></Link>
            )}
            <a href={waLink(state.settings.whatsapp)} target="_blank" rel="noreferrer" className="btn hidden h-12 gap-2.5 bg-navy-900 pl-5 pr-2 tight:gap-2 tight:pl-4 font-display text-[14.5px] text-white shadow-[0_12px_26px_-12px_rgba(7,59,50,.9)] hover:bg-navy-800 lg:inline-flex">
              {lang === 'hi' ? 'पूछताछ करें' : 'Enquiry Now'} <ArrowRight size={16} /><span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#25d366] text-[#063b2b]"><WaIcon size={17} /></span>
            </a>
            <button className="rounded-full p-2 text-navy-900 hover:bg-gold-100 xl:hidden" onClick={() => setOpen((o) => !o)} aria-label="Open menu" aria-expanded={open}>{open ? <X size={24} /> : <Menu size={24} />}</button>
          </div>
        </div>
        {open && (
          <div className="max-h-[75vh] overflow-y-auto border-t border-line bg-white xl:hidden animate-fadeUp">
            <nav className="container-x grid gap-1 py-3" aria-label="Mobile">
              {menus.map((m) => (
                <details key={m.label} className="group rounded-xl" open={false}>
                  <summary className={cn('flex cursor-pointer list-none items-center justify-between rounded-xl px-3 py-3 text-[15px] font-semibold', isActive(m) ? 'bg-navy-900 text-white' : 'text-ink')}
                    onClick={(e) => { if (!m.items) { e.preventDefault(); nav(m.to); } }}>
                    {m.label}{m.items && <ChevronDown size={16} className="transition group-open:rotate-180" />}
                  </summary>
                  {m.items && <div className="grid gap-0.5 pb-2 pl-3">{m.items.map((it) => <Link key={it.to + it.label} to={it.to} className="rounded-lg px-3 py-2 text-sm text-ink-soft hover:bg-white">{it.label}</Link>)}</div>}
                </details>
              ))}
              <div className="mt-2 flex items-center justify-between gap-3 px-1"><LanguageSwitch /></div>
              <a href={waLink(state.settings.whatsapp)} target="_blank" rel="noreferrer" className="btn btn-md mt-2 bg-[#25d366] text-[#063b2b]"><WaIcon size={16} />{lang === 'hi' ? 'व्हाट्सऐप पर पूछताछ' : 'Enquire on WhatsApp'}</a>
              {!s && <Link to="/login" className="btn btn-md btn-navy">{t('nav.login')}</Link>}
            </nav>
          </div>
        )}
      </header>
      {search && <SearchOverlay onClose={() => setSearch(false)} />}
    </>
  );
}
