import {
  Activity, BarChart3, Bell, Building2, Car, ClipboardList, Coins, FileText, Gauge, Handshake, Heart, History, Landmark, LayoutDashboard,
  MessageSquareQuote, PhoneCall, Settings, ShieldCheck, Star, User, UserCog, Users, Wrench, ScrollText, Wallet, type LucideIcon,
} from 'lucide-react';
import type { Role } from '@/types';
import { isLive } from '@/lib/mode';
import type { DictKey } from '@/i18n/dict';

export interface NavItem { to: string; k: DictKey; icon: LucideIcon; badge?: 'notifications' | 'followups' | 'newEnquiries' | 'pendingReviews' | 'newApps' }

const owner: NavItem[] = [
  { to: '', k: 'dash.overview', icon: LayoutDashboard }, { to: 'enquiries', k: 'dash.enquiries', icon: ClipboardList, badge: 'newEnquiries' },
  { to: 'customers', k: 'dash.customers', icon: Users }, { to: 'vehicles', k: 'dash.vehicles', icon: Car }, { to: 'managers', k: 'dash.managers', icon: UserCog },
  { to: 'employees', k: 'dash.employees', icon: Users }, { to: 'banks', k: 'dash.banks', icon: Landmark }, { to: 'finance', k: 'dash.finance', icon: FileText },
  { to: 'service', k: 'dash.service', icon: Wrench }, { to: 'gold', k: 'dash.gold', icon: Coins }, { to: 'follow-ups', k: 'dash.followups', icon: PhoneCall },
  { to: 'reviews', k: 'dash.reviews', icon: Star, badge: 'pendingReviews' }, { to: 'reports', k: 'dash.reports', icon: BarChart3 },
  { to: 'activity', k: 'dash.activity', icon: Activity }, { to: 'notifications', k: 'dash.notifications', icon: Bell, badge: 'notifications' },
  ...(isLive ? [{ to: 'staff', k: 'dash.staffAccounts', icon: ShieldCheck } as NavItem] : []), { to: 'settings', k: 'dash.settings', icon: Settings },
];
const manager: NavItem[] = [
  { to: '', k: 'dash.overview', icon: LayoutDashboard }, { to: 'cases', k: 'dash.cases', icon: ClipboardList, badge: 'newEnquiries' }, { to: 'team', k: 'dash.team', icon: Users },
  { to: 'follow-ups', k: 'dash.followups', icon: PhoneCall }, { to: 'service', k: 'dash.service', icon: Wrench },
  ...(isLive ? [{ to: 'finance', k: 'dash.financeEnquiries', icon: FileText } as NavItem] : []), { to: 'performance', k: 'dash.performance', icon: BarChart3 },
  { to: 'notifications', k: 'dash.notifications', icon: Bell, badge: 'notifications' }, { to: 'profile', k: 'dash.profile', icon: User },
];
const employee: NavItem[] = [
  { to: '', k: 'dash.overview', icon: LayoutDashboard }, { to: 'enquiries', k: 'dash.myEnquiries', icon: ClipboardList, badge: 'newEnquiries' }, { to: 'customers', k: 'dash.myCustomers', icon: Users },
  { to: 'follow-ups', k: 'dash.followups', icon: PhoneCall, badge: 'followups' }, { to: 'negotiations', k: 'dash.negotiations', icon: Handshake },
  { to: 'finance-leads', k: 'dash.financeLeads', icon: FileText }, { to: 'service-leads', k: 'dash.serviceLeads', icon: Wrench },
  { to: 'performance', k: 'dash.myPerformance', icon: Gauge }, { to: 'notifications', k: 'dash.notifications', icon: Bell, badge: 'notifications' }, { to: 'profile', k: 'dash.profile', icon: User },
];
const bank: NavItem[] = isLive ? [
  { to: '', k: 'dash.overview', icon: LayoutDashboard }, { to: 'enquiries', k: 'dash.enquiriesAssigned', icon: FileText },
  { to: 'rc', k: 'dash.rc', icon: Wallet }, { to: 'team', k: 'dash.team', icon: Users }, { to: 'reports', k: 'dash.reports', icon: BarChart3 },
  { to: 'audit', k: 'dash.audit', icon: ScrollText }, { to: 'notifications', k: 'dash.notifications', icon: Bell, badge: 'notifications' }, { to: 'profile', k: 'dash.profile', icon: Building2 },
] : [
  { to: '', k: 'dash.overview', icon: LayoutDashboard }, { to: 'applications', k: 'dash.applications', icon: FileText, badge: 'newApps' },
  { to: 'notifications', k: 'dash.notifications', icon: Bell, badge: 'notifications' }, { to: 'profile', k: 'dash.profile', icon: Building2 },
];
const customer: NavItem[] = [
  { to: '', k: 'dash.overview', icon: LayoutDashboard }, { to: 'saved', k: 'dash.saved', icon: Heart }, { to: 'enquiries', k: 'dash.myEnquiries', icon: ClipboardList },
  { to: 'finance', k: 'dash.finance', icon: FileText }, { to: 'service', k: 'dash.serviceRequests', icon: Wrench }, { to: 'interactions', k: 'dash.interactions', icon: History },
  { to: 'notifications', k: 'dash.notifications', icon: Bell, badge: 'notifications' }, { to: 'reviews', k: 'dash.feedback', icon: MessageSquareQuote }, { to: 'profile', k: 'dash.profile', icon: User },
];

export const NAV: Record<Role, NavItem[]> = { owner, manager, employee, bank, customer };
