import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MixTitle } from '@/components/ui/MixTitle';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, ChevronDown, ExternalLink, Loader2, LogOut, Menu, RotateCcw, Search, ShieldAlert, X } from 'lucide-react';
import { switchMode } from '@/lib/mode';
import { Logo } from '@/components/site/Logo';
import { LanguageSwitch } from '@/components/site/LanguageSwitch';
import { Avatar } from '@/components/ui';
import { NAV } from './nav';
import { useScope } from './useScope';
import { useI18n } from '@/i18n/I18nProvider';
import { DEMO_IDENTITIES, useStore } from '@/store/AppStore';
import { cn } from '@/lib/format';
import { isRealClock, now, relTime } from '@/lib/date';
import type { Role } from '@/types';
import type { DictKey } from '@/i18n/dict';

const ROLES: Role[] = ['owner', 'manager', 'employee', 'bank', 'customer'];

export function RoleSwitcher({ compact }: { compact?: boolean }) {
  const { t } = useI18n();
  const { state, actions, live } = useStore();
  const nav = useNavigate();
  if (live) return <span className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Live data</span>;
  return (
    <label className={cn('flex items-center gap-2 rounded-full border border-dashed border-gold-400 bg-gold-50 py-1 pl-3 pr-1 text-xs font-medium text-gold-900', compact && 'pl-2')}>
      {!compact && <span className="hidden whitespace-nowrap md:inline">{t('dash.viewAs')}</span>}
      <select value={state.session?.role ?? ''} onChange={(e) => { const r = e.target.value as Role; actions.switchRole(r); nav(`/app/${r}`); }}
        className="rounded-full bg-white px-2 py-1 text-xs font-semibold text-navy-900 focus:outline-none" aria-label={t('dash.viewAs')}>
        {ROLES.map((r) => <option key={r} value={r}>{t(`role.${r}` as DictKey)}</option>)}
      </select>
    </label>
  );
}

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
      <button onClick={() => setOpen((o) => !o)} className="relative flex h-10 w-10 items-center justify-center rounded-full text-ink-soft hover:bg-[#f1f3f6]" aria-label={`Notifications, ${unread} unread`}>
        <Bell size={19} />
        {unread > 0 && <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">{unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-[#e4e7ee] bg-white shadow-lift animate-fadeUp">
          <div className="flex items-center justify-between border-b border-[#eef0f4] px-4 py-3">
            <p className="font-display font-semibold">Notifications</p>
            {unread > 0 && <button onClick={() => actions.markAllRead(role, notifications[0]?.userId)} className="text-xs font-medium text-navy-600 hover:underline">Mark all read</button>}
          </div>
          <ul className="scrollbar-thin max-h-[360px] overflow-y-auto">
            {notifications.slice(0, 8).map((n) => (
              <li key={n.id}>
                <Link to={n.link ?? `/app/${role}/notifications`} onClick={() => { actions.markRead(n.id); setOpen(false); }} className={cn('flex gap-3 border-b border-[#f3f4f7] px-4 py-3 hover:bg-[#fafbfc]', !n.read && 'bg-gold-50/40')}>
                  <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-gold-500')} />
                  <span className="min-w-0"><span className="block text-sm font-semibold text-ink">{n.title}</span><span className="block text-xs text-ink-soft">{n.body}</span><span className="mt-1 block text-[11px] text-ink-faint">{relTime(n.at)}</span></span>
                </Link>
              </li>
            ))}
            {notifications.length === 0 && <li className="px-4 py-8 text-center text-sm text-ink-faint">You’re all caught up.</li>}
          </ul>
          <Link to={`/app/${role}/notifications`} onClick={() => setOpen(false)} className="block bg-[#fafbfc] py-2.5 text-center text-xs font-semibold text-navy-700 hover:bg-[#f1f3f6]">View all notifications</Link>
        </div>
      )}
    </div>
  );
}

function Sidebar({ role, onNavigate }: { role: Role; onNavigate?: () => void }) {
  const { t } = useI18n();
  const scope = useScope();
  const { state } = useStore();
  const badges = {
    notifications: scope.notifications.filter((n) => !n.read).length,
    followups: scope.followUps.filter((f) => f.status !== 'completed' && new Date(f.dueAt) <= new Date(now().getTime() + 864e5 * 0.6)).length,
    newEnquiries: scope.enquiries.filter((e) => e.status === 'new').length,
    pendingReviews: state.reviews.filter((r) => r.status === 'pending').length,
    newApps: scope.financeApps.filter((f) => f.status === 'submitted').length,
  };
  const who = scope.session;
  return (
    <div className="flex h-full flex-col bg-navy-900 text-white">
      <div className="flex h-[68px] items-center px-5"><Logo dark small to="/" /></div>
      <div className="mx-4 mb-3 flex items-center gap-3 rounded-xl bg-white/[.06] p-3">
        <Avatar name={who?.name ?? 'User'} size={36} />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{who?.name}</p>
          <p className="text-[11px] font-medium uppercase tracking-wider text-gold-300">{t(`role.${role}` as DictKey)}{scope.employee ? ` · ${scope.employee.code}` : ''}</p>
        </div>
      </div>
      <nav className="scrollbar-thin flex-1 space-y-0.5 overflow-y-auto px-3 pb-4" aria-label="Dashboard">
        {NAV[role].map((item) => {
          const count = item.badge ? badges[item.badge] : 0;
          return (
            <NavLink key={item.to} to={`/app/${role}${item.to ? `/${item.to}` : ''}`} end={item.to === ''} onClick={onNavigate}
              className={({ isActive }) => cn('group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium transition', isActive ? 'bg-gold-400 text-navy-900 shadow-gold' : 'text-white/70 hover:bg-white/[.06] hover:text-white')}>
              {({ isActive }) => (
                <>
                  <item.icon size={17} className={isActive ? '' : 'text-white/50 group-hover:text-gold-300'} />
                  <span className="flex-1 truncate">{t(item.k)}</span>
                  {count > 0 && <span className={cn('rounded-full px-1.5 py-0.5 text-[10px] font-bold', isActive ? 'bg-navy-900 text-gold-300' : 'bg-white/10 text-white')}>{count}</span>}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>
      <div className="border-t border-white/10 p-3">
        <Link to="/" className="flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] text-white/60 hover:bg-white/[.06] hover:text-white"><ExternalLink size={15} />{t('dash.backToSite')}</Link>
      </div>
    </div>
  );
}

export function DashboardLayout({ role }: { role: Role }) {
  const { state, actions, resetDemo, live, authReady } = useStore();
  const { t } = useI18n();
  const [mobile, setMobile] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const [q, setQ] = useState('');
  const nav = useNavigate();
  const loc = useLocation();
  useEffect(() => { setMobile(false); setUserMenu(false); window.scrollTo(0, 0); }, [loc.pathname]);

  if (!authReady) return <div className="flex min-h-screen items-center justify-center bg-surface-muted text-ink-faint"><Loader2 className="animate-spin" size={28} /></div>;
  if (!state.session) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  if (state.session.role !== role) return <AccessRestricted role={role} />;

  const searchTarget = role === 'owner' ? 'enquiries' : role === 'manager' ? 'cases' : role === 'employee' ? 'enquiries' : role === 'bank' ? 'applications' : 'enquiries';
  return (
    <div className="min-h-screen bg-surface-muted">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[264px] lg:block"><Sidebar role={role} /></aside>
      {mobile && (
        <div className="fixed inset-0 z-[60] lg:hidden">
          <div className="absolute inset-0 bg-navy-950/60" onClick={() => setMobile(false)} />
          <div className="absolute inset-y-0 left-0 w-[280px] max-w-[85vw] animate-slideIn shadow-lift">
            <button onClick={() => setMobile(false)} className="absolute right-3 top-5 z-10 rounded-full p-1.5 text-white/70 hover:bg-white/10" aria-label="Close menu"><X size={18} /></button>
            <Sidebar role={role} onNavigate={() => setMobile(false)} />
          </div>
        </div>
      )}
      <div className="lg:pl-[264px]">
        <header className="sticky top-0 z-30 border-b border-[#e4e7ee] bg-white/90 backdrop-blur-md">
          <div className="flex h-[68px] items-center gap-3 px-4 sm:px-6">
            <button onClick={() => setMobile(true)} className="rounded-full p-2 hover:bg-[#f1f3f6] lg:hidden" aria-label="Open menu"><Menu size={20} /></button>
            <form onSubmit={(e) => { e.preventDefault(); nav(`/app/${role}/${searchTarget}?q=${encodeURIComponent(q)}`); }} className="relative hidden max-w-sm flex-1 md:block">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('dash.searchPh')} className="input h-10 rounded-full bg-[#f5f6f8] pl-10" aria-label="Search" />
            </form>
            <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
              <span className="hidden rounded-full bg-navy-50 px-3 py-1.5 text-[11px] font-medium text-navy-700 xl:inline">{isRealClock() ? 'Today' : 'Demo date'} · {now().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span>
              <RoleSwitcher />
              <div className="hidden sm:block"><LanguageSwitch /></div>
              <NotificationBell role={role} />
              <div className="relative">
                <button onClick={() => setUserMenu((u) => !u)} className="flex items-center gap-1.5 rounded-full p-1 hover:bg-[#f1f3f6]" aria-expanded={userMenu} aria-label="Account menu">
                  <Avatar name={state.session.name} size={32} /><ChevronDown size={14} className="hidden text-ink-faint sm:block" />
                </button>
                {userMenu && (
                  <div className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-[#e4e7ee] bg-white py-1 shadow-lift animate-fadeUp">
                    <div className="border-b border-[#eef0f4] px-4 py-2.5"><p className="text-sm font-semibold">{state.session.name}</p><p className="text-xs capitalize text-ink-faint">{t(`role.${role}` as DictKey)} · {state.session.method === 'demo' ? 'demo login' : state.session.method}</p></div>
                    <div className="px-4 py-2 sm:hidden"><LanguageSwitch /></div>
                    {live ? (
                      <button onClick={() => switchMode('demo', '/login')} className="flex w-full items-center gap-2 px-4 py-2.5 text-sm hover:bg-[#f5f6f8]"><RotateCcw size={15} />Open the demo (sample data)</button>
                    ) : (
                      <>
                        <button onClick={resetDemo} className="flex w-full items-center gap-2 px-4 py-2.5 text-sm hover:bg-[#f5f6f8]"><RotateCcw size={15} />Reset demo data</button>
                        <button onClick={() => switchMode('live', '/login')} className="flex w-full items-center gap-2 px-4 py-2.5 text-sm hover:bg-[#f5f6f8]"><ExternalLink size={15} />Leave demo · live site</button>
                      </>
                    )}
                    <button onClick={() => { actions.logout(); nav('/login'); }} className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50"><LogOut size={15} />{t('nav.logout')}</button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>
        <main className="px-4 py-6 sm:px-6 lg:py-8"><div className="mx-auto max-w-[1400px]"><Outlet /></div></main>
      </div>
    </div>
  );
}

function AccessRestricted({ role }: { role: Role }) {
  const { state, actions, live } = useStore();
  const { t } = useI18n();
  const nav = useNavigate();
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-muted p-6">
      <div className="card max-w-md p-8 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600"><ShieldAlert size={26} /></span>
        <h1 className="mt-4 text-2xl font-semibold">Access restricted</h1>
        <p className="mt-2 text-sm text-ink-soft">You are signed in as <b>{t(`role.${state.session!.role}` as DictKey)}</b>. The {t(`role.${role}` as DictKey)} dashboard is not available to your account.</p>
        <div className="mt-6 flex flex-col gap-2">
          <Link to={`/app/${state.session!.role}`} className="btn btn-md btn-navy">Go to my dashboard</Link>
          {!live && <button onClick={() => { actions.login(DEMO_IDENTITIES[role]); nav(`/app/${role}`); }} className="btn btn-md btn-outline">Demo: switch to {t(`role.${role}` as DictKey)}</button>}
        </div>
      </div>
    </div>
  );
}

export function PageHeader({ title, sub, actions, children }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-[32px] leading-[1.08] sm:text-[40px]"><MixTitle>{title}</MixTitle></h1>
        <span className="mt-2.5 block h-px w-24 bg-gradient-to-r from-gold-500 to-transparent" aria-hidden />
        {sub && <p className="mt-1.5 text-[14px] font-normal text-ink-soft">{sub}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
