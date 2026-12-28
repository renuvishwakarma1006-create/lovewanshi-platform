/**
 * Google Analytics 4: visits, phone and WhatsApp taps, and enquiries sent. Setup and reports: docs/ANALYTICS_SETUP_GUIDE.md.
 *
 * It is OFF until a Measurement ID is supplied: set VITE_GA4_ID in the Vercel project's Environment Variables and
 * redeploy. No ID is written in the code. Even then nothing loads until the visitor presses "Allow"
 * (src/components/site/AnalyticsConsent.tsx).
 *
 * Privacy rules (tested by tests/analytics.test.mjs):
 *  - only the public website is measured; account, sign-in and dashboard pages never are
 *  - every value sent is built here from fixed lists or from the public page address. Nothing typed into a form, no
 *    name, phone, email, message, amount or reference number is ever passed to this file
 *  - page addresses are rebuilt from the known website pages, without their query string (a booking reference can be in
 *    it), except the vehicle-category filter and the campaign tags (utm_…) of the first page
 *  - no advertising features
 */
import { VEHICLE_CATEGORIES } from './vehicle-url.js';

const GA_ID: string = (import.meta.env.VITE_GA4_ID as string | undefined)?.trim() ?? '';
/** true once a Measurement ID is configured (the consent question and the privacy text then appear). */
export const analyticsEnabled = /^G-[A-Z0-9]{4,16}$/.test(GA_ID);

type Gtag = (...args: unknown[]) => void;
type Params = Record<string, unknown>;
declare global { interface Window { dataLayer?: unknown[]; gtag?: Gtag } }

// ---------------------------------------------------------------- the visitor's choice
const CONSENT_KEY = 'lw.analytics';
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* storage blocked */ } };
/** The browser's own "do not share" signal (Global Privacy Control) counts as "no" and is not questioned. */
const browserSaysNo = () => (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl === true;

export function analyticsChoice(): 'yes' | 'no' | null {
  if (browserSaysNo()) return 'no';
  const v = read(CONSENT_KEY);
  return v === 'yes' || v === 'no' ? v : null;
}
export function setAnalyticsChoice(choice: 'yes' | 'no') {
  write(CONSENT_KEY, choice);
  if (choice === 'yes') { trackPageView(location.pathname, location.search); return; }
  block(true);
  write(SIGNUP_KEY, null);
  // remove the cookies Google Analytics set earlier
  const host = location.hostname.split('.');
  for (const name of document.cookie.split(';').map((c) => c.split('=')[0].trim()).filter((n) => /^_ga(_|$)/.test(n))) {
    document.cookie = `${name}=; Max-Age=0; path=/`;
    for (let i = 0; i < host.length - 1; i++) document.cookie = `${name}=; Max-Age=0; path=/; domain=.${host.slice(i).join('.')}`;
  }
}

const PRIVATE = /^\/(app|login|signup|staff-login|verify|recover|reset-password|auth|welcome|demo)(\/|$)/;
const isPrivate = (pathname = location.pathname) => PRIVATE.test(pathname);
const allowed = () => analyticsEnabled && analyticsChoice() === 'yes';
/** Google's own off switch: while true, the Google tag sends nothing and sets no cookies. */
function block(off: boolean) { (window as unknown as Record<string, boolean>)[`ga-disable-${GA_ID}`] = off; }

// ---------------------------------------------------------------- page addresses without personal data
const PAGES = /^\/(inventory|vehicle|vehicles|finance|finance-partners|privacy|service|parts|gold-loan|reviews|contact|faq|about|terms)(\/[a-z0-9-]{1,140})?$/;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const categoryOf = (x?: string | null) => (x ? VEHICLE_CATEGORIES.find((c) => c.slug === x || c.category === x)?.category : undefined);

/** The page address to report. Anything that is not a known website page (a mistyped address could hold anything) becomes /not-found. */
function cleanPath(pathname: string) {
  const hi = pathname === '/hi' || pathname.startsWith('/hi/');
  const p = (hi ? pathname.slice(3) : pathname).replace(/\/+$/, '') || '/';
  const ok = p === '/' || (PAGES.test(p) && !/\d{8,}/.test(p.replace(UUID, '')));
  return ok ? (hi ? (p === '/' ? '/hi' : `/hi${p}`) : p) : '/not-found';
}
const plain = (path: string) => path.replace(/^\/hi(?=\/|$)/, '') || '/';

/** Campaign tags from links the business shares (?utm_source=…). Values that could hold a phone number or email are dropped. */
function campaign(search: string) {
  const q = new URLSearchParams(search); const out: string[] = [];
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
    const v = q.get(k);
    if (v && /^[A-Za-z0-9 ._+-]{1,60}$/.test(v) && !/\d{7,}/.test(v.replace(/[ ._+-]/g, ''))) out.push(`${k}=${encodeURIComponent(v)}`);
  }
  return out;
}

/** The part of the website, for the "Content group" report: which kinds of vehicle and which services people look at. */
function group(path: string, search: string) {
  const [, section, slug = ''] = plain(path).split('/');
  if (section === 'inventory') { const c = categoryOf(new URLSearchParams(search).get('category')); return c ? `Vehicles: ${c}` : 'Vehicles: all'; }
  if (section === 'vehicles') return `Vehicles: ${categoryOf(slug) ?? 'all'}`;
  if (section === 'vehicle') return `Vehicles: ${listing(path)?.category ?? 'all'}`;
  return { '': 'Home', finance: 'Finance', 'finance-partners': 'Finance', 'gold-loan': 'Gold loan', service: 'Service centre', parts: 'Spare parts', 'not-found': 'Not found' }[section] ?? 'Other';
}

/** A listing's public name and kind, read from its address: /vehicle/used-swaraj-744-fe-2019-tractor-<id> */
function listing(path: string) {
  const slug = plain(path).split('/')[2] ?? ''; const id = slug.match(UUID)?.[0];
  if (!id || slug === id) return null;
  const words = slug.slice(0, -id.length - 1).split('-');
  return { id, name: words.join(' '), category: categoryOf(words[words.length - 1]) ?? 'other' };
}

// ---------------------------------------------------------------- loading Google's script
let started = false; let inserted = false;
let page: Params = {};

function start() {
  if (started) return;
  started = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() { window.dataLayer!.push(arguments); } as Gtag; // eslint-disable-line prefer-rest-params
  window.gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
  window.gtag('js', new Date());
  window.gtag('config', GA_ID, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false, ...page });
  document.addEventListener('click', onClick, { capture: true, passive: true });
  document.addEventListener('submit', onSubmit, { capture: true, passive: true });
}

/** Google's script is fetched only after the page has finished loading and the browser is idle. Events wait in dataLayer. */
function insertScript() {
  if (inserted) return;
  inserted = true;
  const add = () => {
    if (!allowed() || isPrivate()) { inserted = false; return; } // the visitor moved to an account page or said no: try again later
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
    document.head.appendChild(s);
  };
  const whenIdle = () => ('requestIdleCallback' in window ? window.requestIdleCallback(add, { timeout: 4000 }) : setTimeout(add, 1500));
  if (document.readyState === 'complete') whenIdle(); else window.addEventListener('load', whenIdle, { once: true });
}

// ---------------------------------------------------------------- page views
let lastView = '';   // the view counted last (path + vehicle category)
let waiting = '';    // a view about to be counted
const landing = typeof location === 'undefined' ? '' : location.search; // the first page's query, for its campaign tags (the visitor may allow statistics only later)
let previous = '';   // its address, reported as the page the visitor came from
let shown = '';      // id of the vehicle on screen, once the page has found it in the stock list
const SIGNUP_KEY = 'lw.analytics.signup';

/** Called on every address change by the app. Sent a moment later, once the page has set its own title. */
export function trackPageView(pathname: string, search: string) {
  if (!analyticsEnabled) return;
  if (!allowed() || isPrivate(pathname)) { block(true); lastView = waiting = ''; return; }
  block(false);
  const path = cleanPath(pathname);
  const cat = categoryOf(new URLSearchParams(search).get('category'));
  const key = `${path}?${cat ?? ''}`;
  if (key === lastView) return; // only a search word or sort order changed: still the same page
  const query = [...(cat ? [`category=${cat}`] : []), ...(previous ? [] : campaign(landing))];
  const url = `${location.origin}${path}${query.length ? `?${query.join('&')}` : ''}`;
  // campaign tags stay with the first page even if its address changes before the view is sent
  if (!(waiting === key && page.page_location)) page = { page_location: url, page_referrer: previous || referrer(), content_group: group(path, search) };
  waiting = key;
  start();
  window.gtag?.('set', page); // also used by the events Google's script sends by itself
  insertScript();
  window.setTimeout(() => {
    if (location.pathname !== pathname || waiting !== key || lastView === key || !allowed()) return; // moved on, or already sent
    lastView = key; previous = page.page_location as string;
    send('page_view', { page_title: path === '/not-found' ? 'Page not found' : document.title.slice(0, 150) });
    sendVehicle();
    if (read(SIGNUP_KEY)) { write(SIGNUP_KEY, null); send('sign_up', { method: 'email' }); }
  }, 900);
}

/** The vehicle page found this vehicle in the stock list (deleted and sold ones are not counted). */
export function trackVehicleView(id: string) { shown = id; sendVehicle(); }
function sendVehicle() {
  const v = listing(cleanPath(location.pathname));
  if (!v || v.id !== shown || lastView !== `${cleanPath(location.pathname)}?`) return; // sent after its page view
  shown = '';
  send('view_item', { items: [{ item_id: v.id, item_name: v.name, item_category: v.category }] });
}

/** Where the visitor came from: only the other website's name, never its full address. */
function referrer() {
  try { const r = new URL(document.referrer); return `${r.origin}/`; } catch { return ''; }
}

// ---------------------------------------------------------------- events
function send(event: string, params: Params = {}) {
  if (!allowed() || isPrivate() || !started) return;
  window.gtag?.('event', event, { ...page, site_language: /^\/hi(\/|$)/.test(location.pathname) ? 'hi' : 'en', ...params });
}

/** Where on the page a phone or WhatsApp link was tapped. */
const place = (el: Element) => (el.closest('[role="dialog"]') ? 'popup' : el.closest('header') ? 'header' : el.closest('footer') ? 'footer'
  : el.matches('.fixed') ? 'floating_button' : el.closest('.fixed') ? 'sticky_bar' : 'page');

function onClick(e: MouseEvent) {
  const t = e.target as Element | null;
  const a = t?.closest?.('a'); const href = a?.getAttribute('href') ?? '';
  if (a && href.startsWith('tel:')) send('phone_click', { link_location: place(a) });
  // a chat with the business has its number in the link; "share on WhatsApp" links have none and are not counted
  else if (a && /^https:\/\/(wa\.me\/\d|api\.whatsapp\.com\/send\?phone=)/i.test(href)) send('whatsapp_click', { link_location: place(a) });
  else tried(t?.closest?.('button[data-lead-form]'));
}
const onSubmit = (e: Event) => tried((e.target as Element | null)?.closest?.('form[data-lead-form]'));

/** The Send button was pressed. The form may still have mistakes or fail, so this is never counted as an enquiry. */
function tried(el?: Element | null) {
  const form = el?.getAttribute('data-lead-form');
  if (form && Object.keys(SENT).includes(form)) send('form_send_click', { form_type: form });
}

/** Each kind of form and the event that says it was received. */
const SENT = {
  vehicle_enquiry: 'vehicle_enquiry_sent', general_enquiry: 'general_enquiry_sent', finance_enquiry: 'finance_enquiry_sent', callback_request: 'callback_request_sent',
  gold_loan: 'gold_loan_enquiry_sent', service_request: 'service_enquiry_sent', service_booking: 'service_enquiry_sent', spare_part: 'parts_request_sent',
} as const;
export type LeadForm = keyof typeof SENT;

/**
 * The database accepted a form. Sends generate_lead (every enquiry, the one to count) and an event with the kind of
 * enquiry in its name (easy to read in the Events report). Only the kind of form and of vehicle: never the person's details.
 */
export function trackLead(form: LeadForm, category?: string) {
  const [, section, slug] = plain(cleanPath(location.pathname)).split('/');
  // the form's own vehicle type, or the vehicle page the visitor sent it from
  const c = categoryOf(category) ?? (section === 'vehicles' ? categoryOf(slug) : section === 'vehicle' ? listing(location.pathname)?.category : undefined);
  const params = { form_type: form, ...(c ? { vehicle_category: c } : {}) };
  send('generate_lead', params);
  send(SENT[form], params);
}
/** A review was sent (not an enquiry). */
export const trackReview = () => send('review_submitted');
/**
 * A customer account was created. Account pages are never measured, so only a mark is kept in this browser and the
 * event goes out with the next public page the visitor opens.
 */
export const trackSignUp = () => { if (allowed()) write(SIGNUP_KEY, '1'); };
