import { RoadLoader } from '@/motion/RoadLoader';
import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { SiteLayout, ScrollToTop } from '@/components/site/SiteLayout';
import { RouteSeo, useSeo, hasHindiPage, isHindiPath, toHindi } from '@/lib/seo';
import { useI18n } from '@/i18n/I18nProvider';
import { trackPageView } from '@/lib/track';
import { warmUp } from '@/lib/prefetch';
import { ReviewInvite } from '@/components/shared/ReviewInvite';
import { Toaster } from '@/components/ui';
import { AskDeleteHost } from '@/components/ui/AskDelete';
import { IdleGuard } from '@/components/IdleGuard';
import type { Role } from '@/types';
import { initialAuthUrl, supabase } from '@/lib/supabase';
import Home from '@/pages/site/Home';
import { ErrorBoundary } from '@/components/ErrorBoundary';

const Inventory = lazy(() => import('@/pages/site/Inventory'));
const VehicleDetail = lazy(() => import('@/pages/site/VehicleDetail'));
const VehicleCategory = lazy(() => import('@/pages/site/VehicleCategory'));
const FinanceTopic = lazy(() => import('@/pages/site/FinanceTopic'));
const Faq = lazy(() => import('@/pages/site/Faq'));
const About = lazy(() => import('@/pages/site/About'));
const Terms = lazy(() => import('@/pages/site/Terms'));
const Finance = lazy(() => import('@/pages/site/Finance'));
const ServiceHome = lazy(() => import('@/pages/site/service/ServiceHome'));
const ServiceCategory = lazy(() => import('@/pages/site/service/ServiceCategory'));
const ServiceBook = lazy(() => import('@/pages/site/service/ServiceBook'));
const ServiceTrack = lazy(() => import('@/pages/site/service/ServiceTrack'));
const Parts = lazy(() => import('@/pages/site/service/Parts'));
const PartDetail = lazy(() => import('@/pages/site/service/Parts').then((m) => ({ default: m.PartDetail })));
const sr = () => import('@/pages/shared/ServiceRoutes');
const fr = () => import('@/pages/shared/FinanceRoutes');
const FinancePartnersPage = lazy(() => import('@/pages/site/partners/FinancePartners'));
const FinancePartnerProfile = lazy(() => import('@/pages/site/partners/FinancePartners').then((m) => ({ default: m.FinancePartnerProfile })));
const Privacy = lazy(() => import('@/pages/site/Privacy'));
const GoldLoan = lazy(() => import('@/pages/site/GoldLoan'));
const Reviews = lazy(() => import('@/pages/site/Reviews'));
const Gallery = lazy(() => import('@/pages/site/Gallery'));
const BankPartners = lazy(() => import('@/components/finance/BankPartners'));
const BankPartner = lazy(() => import('@/components/finance/BankPartners').then((m) => ({ default: m.BankPartner })));
const GalleryAdmin = lazy(() => import('@/pages/shared/GalleryAdmin'));
const Contact = lazy(() => import('@/pages/site/Contact'));

const auth = () => import('@/pages/auth/AuthPages');
const Login = lazy(() => auth().then((m) => ({ default: m.Login })));
const Signup = lazy(() => auth().then((m) => ({ default: m.Signup })));
const StaffAccounts = lazy(() => import('@/pages/owner/StaffAccounts'));
const Security = lazy(() => import('@/pages/owner/Security'));
const ProfilePage = lz(() => import('@/pages/shared/Profile'), 'ProfilePage');
const StaffLogin = lazy(() => auth().then((m) => ({ default: m.StaffLogin })));
const VerifyOtp = lazy(() => auth().then((m) => ({ default: m.VerifyOtp })));
const Recover = lazy(() => auth().then((m) => ({ default: m.Recover })));
const ResetPassword = lazy(() => auth().then((m) => ({ default: m.ResetPassword })));
const AuthCallback = lazy(() => auth().then((m) => ({ default: m.AuthCallback })));
const CompleteProfile = lazy(() => auth().then((m) => ({ default: m.CompleteProfile })));

// Helper to lazy-load a named export
function lz<T extends Record<string, unknown>>(loader: () => Promise<T>, name: keyof T) {
  return lazy(() => loader().then((m) => ({ default: m[name] as React.ComponentType })));
}
const ow = () => import('@/pages/owner/Overview');
const op = () => import('@/pages/owner/Pages');
const ope = () => import('@/pages/owner/People');
const mg = () => import('@/pages/manager/Manager');
const em = () => import('@/pages/employee/Employee');
const bk = () => import('@/pages/bank/Bank');
const cu = () => import('@/pages/customer/Customer');
const rcs = () => import('@/components/rc/RcScreens');
const Sales = lazy(() => import('@/pages/shared/Sales'));
const Downloads = lazy(() => import('@/pages/shared/Downloads'));
const OwnerAutomation = lazy(() => import('@/pages/owner/Automation'));

const Owner = {
  Overview: lazy(ow), Enquiries: lz(op, 'OwnerEnquiries'), Customers: lz(op, 'OwnerCustomers'), Vehicles: lz(op, 'OwnerVehicles'), Managers: lz(ope, 'ManagersList'),
  Manager: lz(ope, 'ManagerProfile'), Employees: lz(ope, 'EmployeesList'), Employee: lz(ope, 'EmployeeProfile'), Banks: lz(fr, 'OwnerBanksRoute'), Partner: lz(fr, 'OwnerPartnerRoute'), Finance: lz(fr, 'OwnerFinanceRoute'), Enquiry: lz(fr, 'OwnerEnquiryRoute'),
  FinanceDetail: lz(fr, 'OwnerFinanceDetailRoute'), Service: lz(sr, 'OwnerServiceRoute'), Booking: lz(sr, 'OwnerBookingRoute'), Gold: lz(op, 'OwnerGold'), FollowUps: lz(op, 'OwnerFollowUps'), Reviews: lz(op, 'OwnerReviews'),
  Reports: lz(op, 'OwnerReports'), Activity: lz(op, 'OwnerActivity'), Settings: lz(op, 'OwnerSettings'), Notifications: lz(op, 'OwnerNotifications'), Rc: lz(rcs, 'OwnerRcPage'), RcAccount: lz(rcs, 'OwnerRcAccount'),
};
const Mgr = {
  Overview: lz(mg, 'ManagerOverview'), Customers: lz(mg, 'ManagerCustomers'), Cases: lz(mg, 'ManagerCases'), Team: lz(mg, 'ManagerTeam'), Member: lz(mg, 'ManagerTeamMember'), FollowUps: lz(mg, 'ManagerFollowUps'),
  Performance: lz(mg, 'ManagerPerformance'), Service: lz(sr, 'ManagerServiceRoute'), Finance: lz(fr, 'ManagerFinanceRoute'), FinanceDetail: lz(fr, 'ManagerFinanceDetailRoute'), Booking: lz(sr, 'ManagerBookingRoute'), Notifications: lz(mg, 'ManagerNotifications'), Profile: lz(mg, 'ManagerProfile'), Vehicles: lz(op, 'OwnerVehicles'), Rc: lz(rcs, 'ManagerRcPage'), RcAccount: lz(rcs, 'ManagerRcAccount'),
};
const Emp = {
  Overview: lz(em, 'EmployeeOverview'), Enquiries: lz(em, 'EmployeeEnquiries'), Customers: lz(em, 'EmployeeCustomers'), FollowUps: lz(em, 'EmployeeFollowUps'),
  Negotiations: lz(em, 'EmployeeNegotiations'), FinanceLeads: lz(fr, 'EmployeeFinanceRoute'), FinanceDetail: lz(fr, 'EmployeeFinanceDetailRoute'), ServiceLeads: lz(sr, 'EmployeeServiceRoute'), Booking: lz(sr, 'EmployeeBookingRoute'),
  Performance: lz(em, 'EmployeePerformance'), Notifications: lz(em, 'EmployeeNotifications'), Profile: lz(em, 'EmployeeProfile'), Rc: lz(rcs, 'EmployeeRcPage'), RcAccount: lz(rcs, 'EmployeeRcAccount'),
};
const Bnk = { Overview: lz(fr, 'BankOverviewRoute'), Enquiries: lz(fr, 'BankEnquiriesRoute'), Enquiry: lz(fr, 'BankEnquiryRoute'), Rc: lz(fr, 'BankRcRoute'), RcAccount: lz(rcs, 'BankRcAccount'), Team: lz(fr, 'BankTeamRoute'), Reports: lz(fr, 'BankReportsRoute'), Audit: lz(fr, 'BankAuditRoute'), Applications: lz(bk, 'BankApplications'), Detail: lz(bk, 'BankApplicationDetail'), Notifications: lz(bk, 'BankNotifications'), Profile: lz(bk, 'BankProfile') };
const Cus = {
  Overview: lz(cu, 'CustomerOverview'), Saved: lz(cu, 'CustomerSaved'), Enquiries: lz(cu, 'CustomerEnquiries'), Finance: lz(fr, 'CustomerFinanceRoute'), Service: lz(sr, 'CustomerServiceRoute'),
  Interactions: lz(cu, 'CustomerInteractions'), Notifications: lz(cu, 'CustomerNotifications'), Reviews: lz(cu, 'CustomerReviews'), Profile: lz(cu, 'CustomerProfile'),
};

function Loading() {
  // full height, so the footer does not jump down when the page arrives (layout shift)
  return <div className="flex min-h-screen items-center justify-center text-ink-faint" role="status" aria-label="Loading"><RoadLoader wide /></div>;
}
/** A page that is still loading shows the loader; one that cannot be shown gives a message (a new address starts afresh). */
const S = ({ children }: { children: ReactNode }) => <ErrorBoundary at={useLocation().pathname}><Suspense fallback={<Loading />}>{children}</Suspense></ErrorBoundary>;
/** Dashboards load only when someone opens one, keeping the public website quick. */
const DashboardLayoutLazy = lazy(() => import('@/components/dashboard/DashboardLayout').then((m) => ({ default: m.DashboardLayout })));
const DashboardLayout = ({ role }: { role: Role }) => <ErrorBoundary full><Suspense fallback={<Loading />}><DashboardLayoutLazy role={role} /></Suspense></ErrorBoundary>;

/**
 * Keeps the language and the address in step: a /hi/… address always shows Hindi, and a visitor who chose
 * Hindi moves to the Hindi address of the website page they open. Also reports page views (only when
 * Google Analytics is configured; see src/lib/track.ts).
 */
function LanguageAddress() {
  const { pathname, search, hash } = useLocation();
  const { lang, setLang } = useI18n();
  const navigate = useNavigate();
  useEffect(() => {
    if (isHindiPath(pathname)) { if (lang !== 'hi') setLang('hi'); return; }
    if (lang === 'hi' && hasHindiPage(pathname)) navigate(`${toHindi(pathname)}${search}${hash}`, { replace: true });
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { trackPageView(pathname, search); }, [pathname, search]);
  useEffect(() => { warmUp(pathname); }, [pathname]);
  return null;
}

function NotFound() {
  useSeo({ title: 'Page not found', description: 'This page does not exist on the LOVEWANSHI website.', path: '/404', noindex: true });
  return (
    <div className="container-x flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
      <img src="/images/promo-journey.webp" alt="" aria-hidden className="mb-2 h-40 w-auto rounded-md object-cover" />
      <p className="text-gradient-amber font-hero text-7xl">404</p>
      <h1 className="mt-3 font-display text-2xl font-semibold">This road doesn’t lead anywhere</h1>
      <p className="mt-2 text-ink-soft">The page you’re looking for has moved or doesn’t exist.</p>
      <Link to="/" className="btn btn-md btn-navy mt-6">Back to home</Link>
    </div>
  );
}

const siteRoutes = (
  <>
    <Route index element={<Home />} />
    <Route path="inventory" element={<S><Inventory /></S>} />
    <Route path="vehicle/:id" element={<S><VehicleDetail /></S>} />
    <Route path="vehicles/:slug" element={<S><VehicleCategory /></S>} />
    <Route path="finance" element={<S><Finance /></S>} />
    <Route path="finance/:slug" element={<S><FinanceTopic /></S>} />
    <Route path="finance-partners" element={<S><FinancePartnersPage /></S>} />
    <Route path="finance-partners/:slug" element={<S><FinancePartnerProfile /></S>} />
    <Route path="privacy" element={<S><Privacy /></S>} />
    <Route path="service" element={<S><ServiceHome /></S>} />
    <Route path="service/book" element={<S><ServiceBook /></S>} />
    <Route path="service/track" element={<S><ServiceTrack /></S>} />
    <Route path="service/:slug" element={<S><ServiceCategory /></S>} />
    <Route path="parts" element={<S><Parts /></S>} />
    <Route path="parts/:id" element={<S><PartDetail /></S>} />
    <Route path="gold-loan" element={<S><GoldLoan /></S>} />
    <Route path="reviews" element={<S><Reviews /></S>} />
    <Route path="gallery" element={<S><Gallery /></S>} />
    <Route path="contact" element={<S><Contact /></S>} />
    <Route path="faq" element={<S><Faq /></S>} />
    <Route path="about" element={<S><About /></S>} />
    <Route path="terms" element={<S><Terms /></S>} />
    <Route path="*" element={<NotFound />} />
  </>
);

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <LanguageAddress />
      <RouteSeo />
      <RecoveryRedirect />
      <Routes>
        {/* website pages, in English (/finance) and Hindi (/hi/finance); one layout, so switching does not reload it */}
        <Route path="hi?" element={<SiteLayout />}>{siteRoutes}</Route>
        <Route path="login" element={<S><Login /></S>} />
        <Route path="signup" element={<S><Signup /></S>} />
        <Route path="staff-login" element={<S><StaffLogin /></S>} />
        <Route path="verify" element={<S><VerifyOtp /></S>} />
        {/* old demo links */}
        <Route path="demo/*" element={<Navigate to="/" replace />} />
        <Route path="recover" element={<S><Recover /></S>} />
        <Route path="reset-password" element={<S><ResetPassword /></S>} />
        <Route path="auth/callback" element={<S><AuthCallback /></S>} />
        <Route path="welcome" element={<S><CompleteProfile /></S>} />

        <Route path="app/owner" element={<DashboardLayout role="owner" />}>
          <Route index element={<S><Owner.Overview /></S>} />
          <Route path="enquiries" element={<S><Owner.Enquiries /></S>} />
          <Route path="customers" element={<S><Owner.Customers /></S>} />
          <Route path="vehicles" element={<S><Owner.Vehicles /></S>} />
          <Route path="sales" element={<S><Sales /></S>} />
          <Route path="managers" element={<S><Owner.Managers /></S>} />
          <Route path="managers/:id" element={<S><Owner.Manager /></S>} />
          <Route path="employees" element={<S><Owner.Employees /></S>} />
          <Route path="employees/:id" element={<S><Owner.Employee /></S>} />
          <Route path="banks" element={<S><Owner.Banks /></S>} />
          <Route path="banks/:id" element={<S><Owner.Partner /></S>} />
          <Route path="finance" element={<S><Owner.Finance /></S>} />
          <Route path="finance/:id" element={<S><Owner.FinanceDetail /></S>} />
          <Route path="finance/enquiries/:id" element={<S><Owner.Enquiry /></S>} />
          <Route path="service" element={<S><Owner.Service /></S>} />
          <Route path="service/bookings/:id" element={<S><Owner.Booking /></S>} />
          <Route path="service-centre" element={<S><Owner.Service /></S>} />
          <Route path="service-centre/bookings/:id" element={<S><Owner.Booking /></S>} />
          <Route path="gold" element={<S><Owner.Gold /></S>} />
          <Route path="follow-ups" element={<S><Owner.FollowUps /></S>} />
          <Route path="reviews" element={<S><Owner.Reviews /></S>} />
          <Route path="reports" element={<S><Owner.Reports /></S>} />
          <Route path="gallery" element={<S><GalleryAdmin /></S>} />
          <Route path="activity" element={<S><Owner.Activity /></S>} />
          <Route path="notifications" element={<S><Owner.Notifications /></S>} />
          <Route path="settings" element={<S><Owner.Settings /></S>} />
          <Route path="staff" element={<S><StaffAccounts /></S>} />
          <Route path="security" element={<S><Security /></S>} />
          <Route path="profile" element={<S><ProfilePage /></S>} />
          <Route path="rc" element={<S><Owner.Rc /></S>} />
          <Route path="automation" element={<S><OwnerAutomation /></S>} />
          <Route path="downloads" element={<S><Downloads /></S>} />
          <Route path="rc/:id" element={<S><Owner.RcAccount /></S>} />
        </Route>
        <Route path="app/manager" element={<DashboardLayout role="manager" />}>
          <Route index element={<S><Mgr.Overview /></S>} />
          <Route path="cases" element={<S><Mgr.Cases /></S>} />
          <Route path="sales" element={<S><Sales /></S>} />
          <Route path="customers" element={<S><Mgr.Customers /></S>} />
          <Route path="downloads" element={<S><Downloads /></S>} />
          <Route path="team" element={<S><Mgr.Team /></S>} />
          <Route path="team/:id" element={<S><Mgr.Member /></S>} />
          <Route path="vehicles" element={<S><Mgr.Vehicles /></S>} />
          <Route path="gallery" element={<S><GalleryAdmin /></S>} />
          <Route path="banks" element={<S><BankPartners /></S>} />
          <Route path="banks/:id" element={<S><BankPartner /></S>} />
          <Route path="rc" element={<S><Mgr.Rc /></S>} />
          <Route path="rc/:id" element={<S><Mgr.RcAccount /></S>} />
          <Route path="follow-ups" element={<S><Mgr.FollowUps /></S>} />
          <Route path="performance" element={<S><Mgr.Performance /></S>} />
          <Route path="service" element={<S><Mgr.Service /></S>} />
          <Route path="service/:id" element={<S><Mgr.Booking /></S>} />
          <Route path="finance" element={<S><Mgr.Finance /></S>} />
          <Route path="finance/:id" element={<S><Mgr.FinanceDetail /></S>} />
          <Route path="notifications" element={<S><Mgr.Notifications /></S>} />
          <Route path="profile" element={<S><Mgr.Profile /></S>} />
        </Route>
        <Route path="app/employee" element={<DashboardLayout role="employee" />}>
          <Route index element={<S><Emp.Overview /></S>} />
          <Route path="enquiries" element={<S><Emp.Enquiries /></S>} />
          <Route path="sales" element={<S><Sales /></S>} />
          <Route path="customers" element={<S><Emp.Customers /></S>} />
          <Route path="follow-ups" element={<S><Emp.FollowUps /></S>} />
          <Route path="negotiations" element={<S><Emp.Negotiations /></S>} />
          <Route path="finance-leads" element={<S><Emp.FinanceLeads /></S>} />
          <Route path="finance-leads/:id" element={<S><Emp.FinanceDetail /></S>} />
          <Route path="service-leads" element={<S><Emp.ServiceLeads /></S>} />
          <Route path="service-leads/:id" element={<S><Emp.Booking /></S>} />
          <Route path="performance" element={<S><Emp.Performance /></S>} />
          <Route path="rc" element={<S><Emp.Rc /></S>} />
          <Route path="rc/:id" element={<S><Emp.RcAccount /></S>} />
          <Route path="notifications" element={<S><Emp.Notifications /></S>} />
          <Route path="profile" element={<S><Emp.Profile /></S>} />
        </Route>
        <Route path="app/bank" element={<DashboardLayout role="bank" />}>
          <Route index element={<S><Bnk.Overview /></S>} />
          <Route path="applications" element={<S><Bnk.Applications /></S>} />
          <Route path="applications/:id" element={<S><Bnk.Detail /></S>} />
          <Route path="enquiries" element={<S><Bnk.Enquiries /></S>} />
          <Route path="enquiries/:id" element={<S><Bnk.Enquiry /></S>} />
          <Route path="rc" element={<S><Bnk.Rc /></S>} />
          <Route path="rc/:id" element={<S><Bnk.RcAccount /></S>} />
          <Route path="team" element={<S><Bnk.Team /></S>} />
          <Route path="reports" element={<S><Bnk.Reports /></S>} />
          <Route path="audit" element={<S><Bnk.Audit /></S>} />
          <Route path="notifications" element={<S><Bnk.Notifications /></S>} />
          <Route path="profile" element={<S><Bnk.Profile /></S>} />
        </Route>
        <Route path="app/customer" element={<DashboardLayout role="customer" />}>
          <Route index element={<S><Cus.Overview /></S>} />
          <Route path="saved" element={<S><Cus.Saved /></S>} />
          <Route path="enquiries" element={<S><Cus.Enquiries /></S>} />
          <Route path="finance" element={<S><Cus.Finance /></S>} />
          <Route path="service" element={<S><Cus.Service /></S>} />
          <Route path="interactions" element={<S><Cus.Interactions /></S>} />
          <Route path="notifications" element={<S><Cus.Notifications /></S>} />
          <Route path="reviews" element={<S><Cus.Reviews /></S>} />
          <Route path="profile" element={<S><Cus.Profile /></S>} />
        </Route>
      </Routes>
      <ReviewInvite />
      <IdleGuard />
      <Toaster />
      <AskDeleteHost />
    </BrowserRouter>
  );
}

/**
 * A password-reset link always ends on "Choose a new password", even when Supabase sends
 * the visitor to the home page (it does that if /reset-password is not yet in the
 * project's allowed Redirect URLs).
 */
function RecoveryRedirect() {
  const nav = useNavigate();
  useEffect(() => {
    if (/(^|[#&?])type=recovery(&|$)/.test(initialAuthUrl.hash) && initialAuthUrl.path !== '/reset-password') nav('/reset-password', { replace: true });
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY' && window.location.pathname !== '/reset-password') nav('/reset-password', { replace: true });
    });
    return () => data.subscription.unsubscribe();
  }, [nav]);
  return null;
}
