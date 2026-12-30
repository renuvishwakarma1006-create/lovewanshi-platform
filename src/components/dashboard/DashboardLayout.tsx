import { RoadLoader } from '@/motion/RoadLoader';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MixTitle } from '@/components/ui/MixTitle';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, ChevronDown, ExternalLink, LogOut, Menu, Search, ShieldAlert, X } from 'lucide-react';
import { Logo } from '@/components/site/Logo';
import { LanguageSwitch } from '@/components/site/LanguageSwitch';
import { Avatar } from '@/components/ui';
import { NAV, navGroups, PHONE_TABS } from './nav';
import { TabBar } from '@/components/ui/TabBar';
import { useScope } from './useScope';
import { useI18n } from '@/i18n/I18nProvider';
import { loadOfficeHindi } from '@/i18n/domTranslate';
import { useStore } from '@/store/AppStore';
import { cn } from '@/lib/format';
import { useGlide } from '@/motion/motion';
import { Pop } from '@/motion/parts';
import { now, relTime } from '@/lib/date';
import { dashboardLink } from '@/lib/links';
import type { Role } from '@/types';
import type { DictKey } from '@/i18n/dict';

function NotificationBell({ role }: { role: Role }) {
  const { notifications } = useScope();
  const { actions } = useStore();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const unread = notifications.filter((n) => !n.read).length;
  useEffect(() => {
    const f = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', f);
    return () => document.removeEventListener('mousedown', f);
  }, []);
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="relative flex h-11 w-11 items-center justify-center rounded-md text-ink-soft hover:bg-brand-cream/70" aria-label={`Notifications, ${unread} unread`}>
        <Bell size={19} />
        {unread > 0 && <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-700 px-1 text-xs font-bold text-white">{unread}</span>}
      </button>
      {open && (
        <Pop kind="menu" className="absolute right-0 z-50 mt-2 w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-line bg-white shadow-lift">
          <div className="flex items-center justify-between border-b border-line/70 px-4 py-3">
            <p className="font-display font-semibold">Notifications</p>
            {unread > 0 && <button onClick={() => actions.markAllRead(role, notifications[0]?.userId)} className="text-xs font-medium text-navy-600 hover:underline">Mark all read</button>}
          </div>
          <ul className="scrollbar-thin max-h-[360px] overflow-y-auto">
            {notifications.slice(0, 8).map((n) => (
              <li key={n.id}>
                <Link to={dashboardLink(n.link) ?? `/app/${role}/notifications`} onClick={() => { actions.markRead(n.id); setOpen(false); }} className={cn('flex gap-3 border-b border-line/60 px-4 py-3 hover:bg-brand-ivory', !n.read && 'bg-gold-50/40')}>
                  <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-gold-500')} />
                  <span className="min-w-0"><span className="block text-sm font-semibold text-ink">{n.title}</span><span className="block text-xs text-ink-soft">{n.body}</span><span className="mt-1 block text-xs text-ink-faint">{relTime(n.at)}</span></span>
                </Link>
              </li>
            ))}
            {notifications.length === 0 && <li className="px-4 py-8 text-center text-sm text-ink-faint">You’re all caught up.</li>}
          </ul>
          <Link to={`/app/${role}/notifications`} onClick={() => setOpen(false)} className="block bg-brand-ivory py-2.5 text-center text-xs font-semibold text-navy-700 hover:bg-brand-cream/70">View all notifications</Link>
        </Pop>
      )}
    </div>
  );
}

/**
 * Phones show each table row as a small list (see .table-x in index.css). That needs the column title next to every value,
 * so the titles are copied from the table head into data-l on the cells. Only attributes are added; content and events stay as they are.
 * The first column with a name in it (not a reference number) becomes the heading of the row.
 */
function useTableLabels() {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!root) return;
    const set = (el: Element, k: string, v: string) => { if (el.getAttribute(k) !== v) el.setAttribute(k, v); };
    const label = () => root.querySelectorAll('table.table-x').forEach((table) => {
      const heads = [...table.querySelectorAll('thead th')].map((h) => h.textContent?.trim() ?? '');
      if (!heads.length) return;
      const main = heads.findIndex((h) => /customer|vehicle|name|account|manager|employee|partner|bank|member|part|ग्राहक|वाहन|नाम|खाता|मैनेजर|कर्मचारी|पार्टनर|बैंक/i.test(h));
      table.classList.add('stack-ready');
      table.querySelectorAll('tbody tr').forEach((tr) => [...tr.children].forEach((td, i) => {
        if ((td as HTMLTableCellElement).colSpan > 1) return;
        set(td, 'data-l', heads[i] ?? '');
        if (i === Math.max(main, 0)) set(td, 'data-main', '');
      }));
    });
    label();
    let frame = 0;
    const mo = new MutationObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(label); });
    mo.observe(root, { childList: true, subtree: true, characterData: true });
    return () => { mo.disconnect(); cancelAnimationFrame(frame); };
  }, [root]);
  return setRoot;
}

function useBadges() {
  const scope = useScope();
  const { state } = useStore();
  return {
    notifications: scope.notifications.filter((n) => !n.read).length,
    followups: scope.followUps.filter((f) => f.status !== 'completed' && new Date(f.dueAt) <= new Date(now().getTime() + 864e5 * 0.6)).length,
    newEnquiries: scope.enquiries.filter((e) => e.status === 'new').length,
    pendingReviews: state.reviews.filter((r) => r.status === 'pending').length,
    newApps: scope.financeLeads.filter((f) => f.status === 'new').length,
  };
}

function Sidebar({ role, onNavigate }: { role: Role; onNavigate?: () => void }) {
  const { t } = useI18n();
  const scope = useScope();
  const { state } = useStore();
  const badges = useBadges();
  const who = scope.session;
  const { box, bar } = useGlide<HTMLElement>(useLocation().pathname, 'y');
  return (
    <div className="flex h-full flex-col bg-navy-900 text-white">
      <div className="flex h-[68px] items-center px-5"><Logo dark small to="/" /></div>
      <div className="flex items-center gap-3 border-y border-white/10 px-5 py-2.5">
        <Avatar name={who?.name ?? 'User'} size={32} />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{who?.name}</p>
          <p className="truncate text-xs text-gold-300">{t(`role.${role}` as DictKey)}{scope.employee ? ` · ${scope.employee.code}` : ''}</p>
        </div>
      </div>
      <nav ref={box} className="scrollbar-thin relative flex-1 overflow-y-auto px-3 py-2" aria-label="Dashboard">
        <span ref={bar} className="glide-row" aria-hidden />
        {navGroups(role, state.sales ? [] : ['sales']).map((g) => (
          <div key={g.title} role="group" aria-label={g.title || undefined}>
            {g.title && <p className="px-3 pb-1 pt-3 text-xs text-white/65">{g.title}</p>}
            {g.items.map((item) => {
              const count = item.badge ? badges[item.badge] : 0;
              return (
                <NavLink key={item.to} to={`/app/${role}${item.to ? `/${item.to}` : ''}`} end={item.to === ''} onClick={onNavigate}
                  className={({ isActive }) => cn('relative flex items-center gap-3 rounded px-3 py-1.5 text-sm transition-colors max-lg:min-h-11', isActive ? 'font-semibold text-white' : 'text-white/80 hover:bg-white/[.06] hover:text-white')}>
                  {({ isActive }) => (
                    <>
                      <item.icon size={17} strokeWidth={1.75} className={isActive ? 'text-gold-300' : 'text-white/60'} />
                      <span className="flex-1 truncate">{t(item.k)}</span>
                      {count > 0 && <span className="rounded bg-gold-300 px-1.5 text-xs font-semibold tabular-nums text-navy-950">{count}</span>}
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="border-t border-white/10 p-3">
        <Link to="/" className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-white/60 hover:bg-white/[.06] hover:text-white"><ExternalLink size={15} />{t('dash.backToSite')}</Link>
      </div>
    </div>
  );
}

export function DashboardLayout({ role }: { role: Role }) {
  const { state, actions, authReady } = useStore();
  const { t, lang } = useI18n();
  const [mobile, setMobile] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const wasIn = useRef(false);
  const [q, setQ] = useState('');
  const content = useTableLabels();
  const nav = useNavigate();
  const loc = useLocation();
  useEffect(() => { setMobile(false); setUserMenu(false); window.scrollTo(0, 0); }, [loc.pathname]);
  useEffect(() => { if (lang === 'hi') void loadOfficeHindi().catch(() => undefined); }, [lang]);

  if (!authReady) return <div className="flex min-h-screen items-center justify-center bg-surface-muted text-ink-faint" role="status" aria-label="Loading"><RoadLoader wide /></div>;
  const loginPath = role === 'owner' || role === 'manager' || role === 'employee' ? '/staff-login' : '/login';
  // after logging out here, a customer starts on the home page at the next login, not on this page again
  if (!state.session) return <Navigate to={loginPath} state={role === 'customer' && wasIn.current ? null : { from: loc.pathname }} replace />;
  wasIn.current = true;
  if (state.session.role !== role) return <AccessRestricted role={role} />;

  const searchTarget = role === 'owner' ? 'enquiries' : role === 'manager' ? 'cases' : role === 'employee' ? 'enquiries' : role === 'bank' ? 'applications' : 'enquiries';
  return (
    <div className="min-h-screen bg-surface-muted">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] lg:block"><Sidebar role={role} /></aside>
      {mobile && (
        <Pop kind="drawer" className="fixed inset-0 z-[60] lg:hidden">
          <div className="absolute inset-0 bg-navy-950/60" onClick={() => setMobile(false)} />
          <div className="absolute inset-y-0 left-0 w-[280px] max-w-[85vw] m-panel shadow-lift">
            <button onClick={() => setMobile(false)} className="absolute right-3 top-5 z-10 rounded-full p-1.5 text-white/70 hover:bg-white/10" aria-label="Close menu"><X size={18} /></button>
            <Sidebar role={role} onNavigate={() => setMobile(false)} />
          </div>
        </Pop>
      )}
      <div className="lg:pl-[248px]">
        <header className="sticky top-0 z-30 border-b border-line bg-white">
          <div className="flex h-[68px] items-center gap-3 px-4 sm:px-6">
            <button onClick={() => setMobile(true)} className="-ml-2 flex h-11 w-11 items-center justify-center rounded-md hover:bg-brand-cream/70 lg:hidden" aria-label="Open menu"><Menu size={20} /></button>
            <span className="[zoom:.84] md:hidden"><Logo small to={`/app/${role}`} /></span>
            <form onSubmit={(e) => { e.preventDefault(); nav(`/app/${role}/${searchTarget}?q=${encodeURIComponent(q)}`); }} className="relative hidden max-w-sm flex-1 md:block">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('dash.searchPh')} className="input h-10 rounded-md bg-brand-ivory pl-10" aria-label="Search" />
            </form>
            <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
              <span className="hidden rounded-md bg-navy-50 px-3 py-1.5 text-xs font-medium text-navy-700 xl:inline">Today · {now().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span>
              <div className="hidden sm:block"><LanguageSwitch /></div>
              <NotificationBell role={role} />
              <div className="relative">
                <button onClick={() => setUserMenu((u) => !u)} className="flex min-h-11 items-center gap-1.5 rounded-md p-1 hover:bg-brand-cream/70" aria-expanded={userMenu} aria-label="Account menu">
                  <Avatar name={state.session.name} size={32} src={state.session.avatarUrl} /><ChevronDown size={14} className="hidden text-ink-faint sm:block" />
                </button>
                {userMenu && (
                  <Pop kind="menu" className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-line bg-white py-1 shadow-lift">
                    <div className="border-b border-line/70 px-4 py-2.5"><p className="text-sm font-semibold">{state.session.name}</p><p className="text-xs capitalize text-ink-faint">{t(`role.${role}` as DictKey)} · {state.session.staffCode ?? state.session.email ?? state.session.method}</p></div>
                    <div className="px-4 py-2 sm:hidden"><LanguageSwitch /></div>
                    <button onClick={() => { actions.logout(); nav(loginPath); }} className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50"><LogOut size={15} />{t('nav.logout')}</button>
                  </Pop>
                )}
              </div>
            </div>
          </div>
        </header>
        <main className="px-4 pb-24 pt-5 sm:px-6 sm:pt-6 lg:py-8"><div ref={content} className="dash mx-auto max-w-[1400px]"><Outlet /></div></main>
      </div>
      <PhoneTabs role={role} onMenu={() => setMobile(true)} />
    </div>
  );
}

/** The most used pages of each role at the bottom of the screen on phones; everything else is in the menu. */
function PhoneTabs({ role, onMenu }: { role: Role; onMenu: () => void }) {
  const badges = useBadges();
  const { pathname } = useLocation();
  return (
    <TabBar label="Quick menu" className="lg:hidden" tabs={[
      ...PHONE_TABS[role].map(([to, label]) => {
        const item = NAV[role].find((n) => n.to === to)!, path = `/app/${role}${to ? `/${to}` : ''}`;
        return { label, icon: <item.icon size={20} />, to: path, active: to ? pathname.startsWith(path) : pathname.replace(/\/$/, '') === path, badge: item.badge ? badges[item.badge] : 0 };
      }),
      { label: 'Menu', icon: <Menu size={20} />, onClick: onMenu },
    ]} />
  );
}

function AccessRestricted({ role }: { role: Role }) {
  const { state } = useStore();
  const { t } = useI18n();
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-muted p-6">
      <div className="card max-w-md p-8 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600"><ShieldAlert size={26} /></span>
        <h1 className="mt-4 text-2xl font-semibold">Access restricted</h1>
        <p className="mt-2 text-sm text-ink-soft">You are signed in as <b>{t(`role.${state.session!.role}` as DictKey)}</b>. The {t(`role.${role}` as DictKey)} dashboard is not available to your account.</p>
        <div className="mt-6 flex flex-col gap-2">
          <Link to={`/app/${state.session!.role}`} className="btn btn-md btn-navy">Go to my dashboard</Link>
        </div>
      </div>
    </div>
  );
}

export function PageHeader({ title, sub, actions, children }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <h1 className="text-[1.7rem] leading-tight sm:text-4xl"><MixTitle>{title}</MixTitle></h1>
        {sub && <p className="mt-1 text-sm text-ink-faint sm:mt-1.5 sm:text-base">{sub}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap gap-2 max-sm:[&>*]:flex-1">{actions}</div>}
    </div>
  );
}
