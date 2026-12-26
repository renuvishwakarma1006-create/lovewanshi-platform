/**
 * Google Analytics 4: visits, phone and WhatsApp taps, and enquiries sent.
 *
 * It is OFF until a Measurement ID is supplied. Set VITE_GA4_ID (for example G-XXXXXXXXXX) in the Vercel
 * project's Environment Variables and redeploy. No ID is written in the code.
 *
 * Privacy rules (see docs/SEO_IMPLEMENTATION_REPORT.md):
 *  - only the public website is measured. Dashboards (/app/…), sign-in and account pages never load it
 *  - no names, phone numbers, emails, messages, amounts or reference numbers are ever sent
 *  - page addresses are sent without their query string, except the vehicle-category filter
 *  - IP anonymisation and no Google Signals or ad personalisation
 */
const GA_ID: string = (import.meta.env.VITE_GA4_ID as string | undefined)?.trim() ?? '';
const enabled = /^G-[A-Z0-9]{4,16}$/.test(GA_ID);
/** true once a Measurement ID is configured (the privacy policy then explains the statistics). */
export const analyticsEnabled = enabled;

type Gtag = (...args: unknown[]) => void;
declare global { interface Window { dataLayer?: unknown[]; gtag?: Gtag } }

const PRIVATE = /^\/(app|login|signup|staff-login|verify|recover|reset-password|auth|welcome)(\/|$)/;
let loaded = false;

function load() {
  if (loaded || !enabled) return;
  loaded = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() { window.dataLayer!.push(arguments); } as Gtag; // eslint-disable-line prefer-rest-params
  window.gtag('js', new Date());
  window.gtag('config', GA_ID, { send_page_view: false, anonymize_ip: true, allow_google_signals: false, allow_ad_personalization_signals: false });
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
  document.head.appendChild(s);
  document.addEventListener('click', onClick, { capture: true, passive: true });
}

const safePath = (pathname: string, search = '') => {
  const cat = new URLSearchParams(search).get('category');
  return `${pathname}${cat && /^[a-z-]{2,20}$/.test(cat) ? `?category=${cat}` : ''}`;
};
const isPrivate = () => PRIVATE.test(location.pathname);
const lang = () => (location.pathname === '/hi' || location.pathname.startsWith('/hi/') ? 'hi' : 'en');

let lastView = { path: '', at: 0 };
/** Called on every route change by the app. Sent a moment later, once the page has set its own title. */
export function trackPageView(pathname: string, search: string) {
  if (!enabled || PRIVATE.test(pathname)) return;
  load();
  const path = safePath(pathname, search);
  window.setTimeout(() => {
    if (location.pathname !== pathname) return; // the visitor already moved on
    const now = Date.now();
    if (lastView.path === path && now - lastView.at < 2000) return; // same view reported twice
    lastView = { path, at: now };
    window.gtag?.('event', 'page_view', { page_path: path, page_location: `${location.origin}${path}`, page_title: document.title, site_language: lang() });
  }, 900);
}

function onClick(e: MouseEvent) {
  if (isPrivate()) return;
  const a = (e.target as Element | null)?.closest?.('a');
  const href = a?.getAttribute('href') ?? '';
  if (href.startsWith('tel:')) send('phone_click');
  else if (/wa\.me|whatsapp\.com/i.test(href)) send('whatsapp_click');
}

function send(event: string, params: Record<string, string> = {}) {
  if (!enabled || isPrivate()) return;
  load();
  window.gtag?.('event', event, { page_path: safePath(location.pathname), site_language: lang(), ...params });
}

export type LeadForm = 'vehicle_enquiry' | 'finance_enquiry' | 'finance_application' | 'service_request' | 'service_booking' | 'gold_loan' | 'spare_part' | 'review';

/**
 * A form was sent successfully. Only the kind of form and a vehicle category are sent: never the person's details.
 * Reviews are counted separately and are not marked as leads.
 */
export function trackLead(form: LeadForm, category?: string) {
  const cat = category && /^[a-z-]{2,20}$/.test(category) ? category : undefined;
  if (form === 'review') send('review_submitted');
  else send('generate_lead', { form_type: form, ...(cat ? { vehicle_category: cat } : {}) });
}
