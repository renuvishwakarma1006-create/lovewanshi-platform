/**
 * Opens pages faster: the code of a page is fetched a moment before it is needed: when the pointer or finger touches a link,
 * and, once the browser has nothing else to do, for the pages people open most. Nothing is fetched ahead on "data saver" or 2G.
 */
type Load = () => Promise<unknown>;
const finance: Load = () => import('@/pages/site/Finance');
const partners: Load = () => import('@/pages/site/partners/FinancePartners');
const auth: Load = () => import('@/pages/auth/AuthPages');
const inventory: Load = () => import('@/pages/site/Inventory');
const vehicle: Load = () => import('@/pages/site/VehicleDetail');
const service: Load = () => import('@/pages/site/service/ServiceHome');
const contact: Load = () => import('@/pages/site/Contact');
const layout: Load = () => import('@/components/dashboard/DashboardLayout');
const serviceDesk: Load = () => import('@/pages/shared/ServiceRoutes');
const financeDesk: Load = () => import('@/pages/shared/FinanceRoutes');

/** first match wins */
const PAGES: [RegExp, Load][] = [
  [/^\/inventory/, inventory], [/^\/vehicle\//, vehicle], [/^\/vehicles\//, () => import('@/pages/site/VehicleCategory')],
  [/^\/finance-partners/, partners], [/^\/finance\/./, () => import('@/pages/site/FinanceTopic')], [/^\/finance/, finance],
  [/^\/service\/book/, () => import('@/pages/site/service/ServiceBook')], [/^\/service\/track/, () => import('@/pages/site/service/ServiceTrack')], [/^\/service\/./, () => import('@/pages/site/service/ServiceCategory')], [/^\/service/, service],
  [/^\/parts/, () => import('@/pages/site/service/Parts')], [/^\/gold-loan/, () => import('@/pages/site/GoldLoan')], [/^\/reviews/, () => import('@/pages/site/Reviews')], [/^\/gallery/, () => import('@/pages/site/Gallery')], [/^\/contact/, contact],
  [/^\/faq/, () => import('@/pages/site/Faq')], [/^\/about/, () => import('@/pages/site/About')], [/^\/privacy/, () => import('@/pages/site/Privacy')], [/^\/terms/, () => import('@/pages/site/Terms')],
  [/^\/(login|signup|staff-login|recover)/, auth],
  [/^\/app\/owner\/(service|service-centre)/, serviceDesk], [/^\/app\/owner\/(finance|banks)/, financeDesk], [/^\/app\/owner\/(employees|managers)/, () => import('@/pages/owner/People')], [/^\/app\/owner\/staff/, () => import('@/pages/owner/StaffAccounts')],
  [/^\/app\/(owner|manager|employee)\/sales/, () => import('@/pages/shared/Sales')], [/^\/app\/owner\/automation/, () => import('@/pages/owner/Automation')], [/^\/app\/(owner|manager)\/downloads/, () => import('@/pages/shared/Downloads')], [/^\/app\/\w+\/rc/, () => import('@/components/rc/RcScreens')],
  [/^\/app\/owner\/./, () => import('@/pages/owner/Pages')], [/^\/app\/owner/, () => import('@/pages/owner/Overview')],
  [/^\/app\/\w+\/service/, serviceDesk], [/^\/app\/(\w+\/finance|bank)/, financeDesk],
  [/^\/app\/manager/, () => import('@/pages/manager/Manager')], [/^\/app\/employee/, () => import('@/pages/employee/Employee')], [/^\/app\/customer/, () => import('@/pages/customer/Customer')],
];
const SITE = ['/inventory', '/vehicle/x', '/finance', '/service', '/contact'];
const DESK: Record<string, string[]> = {
  owner: ['', '/enquiries', '/employees', '/finance', '/service', '/staff', '/sales'], manager: ['', '/finance', '/service'], employee: ['', '/finance-leads', '/service-leads'], bank: [''], customer: ['', '/finance', '/service'],
};

const asked = new Set<Load>();
const saving = () => { const c = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection; return !!c && (!!c.saveData || /2g/.test(c.effectiveType ?? '')); };

export function prefetch(address: string): Promise<unknown> {
  const path = address.replace(/^\/hi(?=\/|$)/, '').replace(/[?#].*$/, '');
  const load = PAGES.find(([at]) => at.test(path))?.[1];
  if (!load || asked.has(load)) return Promise.resolve();
  asked.add(load);
  // offline for a moment: forget it, so opening the page tries again and shows its own message
  return load().catch(() => { asked.delete(load); });
}

/** A dashboard opened by its address or reloaded: its frame and page are fetched together with the login check, not after it. */
export function startWith(path: string) {
  if (/^\/app\//.test(path)) { void layout().catch(() => undefined); void prefetch(path); }
}

const idle = (fn: () => void) => ('requestIdleCallback' in window ? window.requestIdleCallback(fn, { timeout: 5000 }) : setTimeout(fn, 2000));
let warmed = '';
/** One page after the other, so nothing the visitor is waiting for gets slower. */
export function warmUp(path: string) {
  const role = /^\/app\/(\w+)/.exec(path)?.[1];
  if (/^\/(login|staff-login)/.test(path) && !saving()) idle(() => void layout().catch(() => undefined)); // the next thing after signing in
  const area = role ?? 'site';
  if (warmed === area || saving()) return;
  warmed = area;
  const list = role ? (DESK[role] ?? []).map((p) => `/app/${role}${p}`) : SITE;
  const next = (i: number) => { if (i < list.length && warmed === area) idle(() => void prefetch(list[i]).then(() => next(i + 1))); };
  if (document.readyState === 'complete') next(0); else window.addEventListener('load', () => next(0), { once: true });
}

/** A link that is pointed at, touched or reached with the keyboard is probably opened next. */
export function watchLinks() {
  const ready = (e: Event) => {
    const a = (e.target as Element | null)?.closest?.('a[href^="/"]');
    if (!a || saving()) return;
    const to = a.getAttribute('href')!;
    if (/^\/app\//.test(to)) void layout().catch(() => undefined);
    void prefetch(to);
  };
  for (const kind of ['pointerover', 'touchstart', 'focusin']) document.addEventListener(kind, ready, { passive: true });
}
