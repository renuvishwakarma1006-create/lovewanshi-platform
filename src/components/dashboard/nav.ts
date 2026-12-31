import {
  Activity, BarChart3, Bell, Building2, Car, ClipboardList, Coins, FileSpreadsheet, FileText, Gauge, Handshake, Heart, History, Images, IndianRupee, Landmark, LayoutDashboard, LockKeyhole,
  MessageSquareQuote, PhoneCall, Settings, ShieldCheck, Star, User, UserCog, Users, Wrench, ScrollText, Wallet, Workflow, type LucideIcon,
} from 'lucide-react';
import type { Role } from '@/types';
import type { DictKey } from '@/i18n/dict';

export interface NavItem { to: string; k: DictKey; icon: LucideIcon; badge?: 'notifications' | 'followups' | 'newEnquiries' | 'pendingReviews' | 'newApps' }

const owner: NavItem[] = [
  { to: '', k: 'dash.overview', icon: LayoutDashboard }, { to: 'enquiries', k: 'dash.enquiries', icon: ClipboardList, badge: 'newEnquiries' },
  { to: 'customers', k: 'dash.customers', icon: Users }, { to: 'vehicles', k: 'dash.vehicles', icon: Car }, { to: 'sales', k: 'dash.sales', icon: IndianRupee }, { to: 'managers', k: 'dash.managers', icon: UserCog },
  { to: 'employees', k: 'dash.employees', icon: Users }, { to: 'banks', k: 'dash.banks', icon: Landmark }, { to: 'rc', k: 'dash.rc', icon: Wallet }, { to: 'finance', k: 'dash.finance', icon: FileText },
  { to: 'service', k: 'dash.service', icon: Wrench }, { to: 'gold', k: 'dash.gold', icon: Coins }, { to: 'follow-ups', k: 'dash.followups', icon: PhoneCall },
  { to: 'reviews', k: 'dash.reviews', icon: Star, badge: 'pendingReviews' }, { to: 'gallery', k: 'dash.gallery', icon: Images }, { to: 'reports', k: 'dash.reports', icon: BarChart3 }, { to: 'downloads', k: 'dash.downloads', icon: FileSpreadsheet },
  { to: 'activity', k: 'dash.activity', icon: Activity }, { to: 'notifications', k: 'dash.notifications', icon: Bell, badge: 'notifications' },
  { to: 'staff', k: 'dash.staffAccounts', icon: ShieldCheck }, { to: 'security', k: 'dash.security', icon: LockKeyhole }, { to: 'automation', k: 'dash.automation', icon: Workflow }, { to: 'settings', k: 'dash.settings', icon: Settings }, { to: 'profile', k: 'dash.profile', icon: User },
];
const manager: NavItem[] = [
  { to: '', k: 'dash.overview', icon: LayoutDashboard }, { to: 'cases', k: 'dash.cases', icon: ClipboardList, badge: 'newEnquiries' }, { to: 'customers', k: 'dash.customers', icon: Users }, { to: 'sales', k: 'dash.sales', icon: IndianRupee }, { to: 'team', k: 'dash.team', icon: UserCog },
  { to: 'vehicles', k: 'dash.vehicles', icon: Car }, { to: 'banks', k: 'dash.banks', icon: Landmark }, { to: 'rc', k: 'dash.rc', icon: Wallet }, { to: 'follow-ups', k: 'dash.followups', icon: PhoneCall }, { to: 'service', k: 'dash.service', icon: Wrench },
  { to: 'finance', k: 'dash.financeEnquiries', icon: FileText }, { to: 'gallery', k: 'dash.gallery', icon: Images }, { to: 'performance', k: 'dash.performance', icon: BarChart3 }, { to: 'downloads', k: 'dash.downloads', icon: FileSpreadsheet },
  { to: 'notifications', k: 'dash.notifications', icon: Bell, badge: 'notifications' }, { to: 'profile', k: 'dash.profile', icon: User },
];
const employee: NavItem[] = [
  { to: '', k: 'dash.overview', icon: LayoutDashboard }, { to: 'enquiries', k: 'dash.myEnquiries', icon: ClipboardList, badge: 'newEnquiries' }, { to: 'customers', k: 'dash.myCustomers', icon: Users }, { to: 'sales', k: 'dash.mySales', icon: IndianRupee },
  { to: 'follow-ups', k: 'dash.followups', icon: PhoneCall, badge: 'followups' }, { to: 'negotiations', k: 'dash.negotiations', icon: Handshake },
  { to: 'finance-leads', k: 'dash.financeLeads', icon: FileText }, { to: 'service-leads', k: 'dash.serviceLeads', icon: Wrench }, { to: 'rc', k: 'dash.rc', icon: Wallet },
  { to: 'performance', k: 'dash.myPerformance', icon: Gauge }, { to: 'notifications', k: 'dash.notifications', icon: Bell, badge: 'notifications' }, { to: 'profile', k: 'dash.profile', icon: User },
];
const bank: NavItem[] = [
  { to: '', k: 'dash.overview', icon: LayoutDashboard }, { to: 'enquiries', k: 'dash.enquiriesAssigned', icon: FileText },
  { to: 'rc', k: 'dash.rc', icon: Wallet }, { to: 'team', k: 'dash.team', icon: Users }, { to: 'reports', k: 'dash.reports', icon: BarChart3 },
  { to: 'audit', k: 'dash.audit', icon: ScrollText }, { to: 'notifications', k: 'dash.notifications', icon: Bell, badge: 'notifications' }, { to: 'profile', k: 'dash.profile', icon: Building2 },
];
const customer: NavItem[] = [
  { to: '', k: 'dash.overview', icon: LayoutDashboard }, { to: 'saved', k: 'dash.saved', icon: Heart }, { to: 'enquiries', k: 'dash.myEnquiries', icon: ClipboardList },
  { to: 'finance', k: 'dash.finance', icon: FileText }, { to: 'service', k: 'dash.serviceRequests', icon: Wrench }, { to: 'interactions', k: 'dash.interactions', icon: History },
  { to: 'notifications', k: 'dash.notifications', icon: Bell, badge: 'notifications' }, { to: 'reviews', k: 'dash.feedback', icon: MessageSquareQuote }, { to: 'profile', k: 'dash.profile', icon: User },
];

export const NAV: Record<Role, NavItem[]> = { owner, manager, employee, bank, customer };

/** The bar at the bottom on phones: page and short name (the fifth button opens the whole menu). */
export const PHONE_TABS: Record<Role, [string, string][]> = {
  owner: [['', 'Overview'], ['enquiries', 'Enquiries'], ['customers', 'Customers'], ['follow-ups', 'Reminders']],
  manager: [['', 'Overview'], ['cases', 'Cases'], ['customers', 'Customers'], ['follow-ups', 'Reminders']],
  employee: [['', 'Overview'], ['enquiries', 'Enquiries'], ['customers', 'Customers'], ['follow-ups', 'Reminders']],
  bank: [['', 'Overview'], ['enquiries', 'Enquiries'], ['rc', 'RC'], ['notifications', 'Messages']],
  customer: [['', 'Overview'], ['enquiries', 'Enquiries'], ['finance', 'Finance'], ['service', 'Service']],
};

/** Sidebar headings. Items keep the order above inside each group; anything not listed here is shown under "More". */
const GROUP_OF: Record<string, 'Sales' | 'Finance' | 'Team'> = {
  enquiries: 'Sales', cases: 'Sales', customers: 'Sales', vehicles: 'Sales', sales: 'Sales', 'follow-ups': 'Sales', negotiations: 'Sales', 'service-leads': 'Sales',
  banks: 'Finance', rc: 'Finance', finance: 'Finance', 'finance-leads': 'Finance', gold: 'Finance',
  managers: 'Team', employees: 'Team', team: 'Team', staff: 'Team', security: 'Team', performance: 'Team',
};
/** hide: pages this database cannot serve yet (the sales list before its table exists). */
export function navGroups(role: Role, hide: string[] = []): { title: string; items: NavItem[] }[] {
  const items = NAV[role].filter((i) => !hide.includes(i.to));
  if (role === 'bank' || role === 'customer') return [{ title: '', items }]; // short menus need no headings
  const pick = (g: string) => items.filter((i) => i.to && (GROUP_OF[i.to] ?? 'More') === g);
  return [{ title: '', items: items.filter((i) => !i.to) }, ...['Sales', 'Finance', 'Team', 'More'].map((title) => ({ title, items: pick(title) })).filter((g) => g.items.length)];
}
