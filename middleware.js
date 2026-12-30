// Vercel Routing Middleware: decides the HTTP status of website addresses before the page is served.
//
// A single-page app answers "200 OK" for every address, so a deleted vehicle or a mistyped address used to look
// like a real page to Google (a "soft 404"). Now:
//   - known website pages (ROUTES below)                   → the normal page, unchanged
//   - vehicle pages: an old or out-of-date address         → 301 to the current address (/vehicle/<readable-name>-<id>)
//                    available or reserved                 → normal page
//                    sold                                  → 410 Gone (the page still opens for people and shows "sold")
//                    deleted / never existed               → 404 Not Found
//   - service category, finance company and spare-part pages: published → normal page; unknown → 404
//   - sign-in, account and dashboard addresses              → normal page (already noindex; dashboards need a login)
//   - any other address                                     → 404 Not Found
//   - files (images, scripts, robots.txt, sitemap…)          → not checked here at all: a file that does not exist gets
//     Vercel's own 404 with dist/404.html (the app fallback in vercel.json uses the same pattern, so it never answers for files)
// 404/410 answers still open the website for people (the app shows its "not found" or "no longer available" page),
// are marked noindex and are cached for 5 minutes. Nothing is ever redirected to the home page.
// If the database is slow or down, or anything here fails, the page is served normally (fail open): a real page is
// never hidden by mistake. A 301 is used only where a genuine replacement exists; there is none in the data today.
import { next } from '@vercel/functions';
import { VEHICLE_CATEGORIES, vehicleIdFrom, vehiclePath } from './src/lib/vehicle-url.js';
import { FINANCE_PAGES } from './src/lib/finance-pages.js';

// every address except files (anything with a dot in the last part) and the asset folders
export const config = { matcher: ['/((?!assets/|images/|brand/|fonts/|.*\\.[a-zA-Z0-9]{2,12}$).*)'] };

/**
 * The addresses the app has (src/App.tsx). The build stops if App.tsx gains a route that is missing here
 * (scripts/verify-build.mjs), so a new page can never be answered with 404 by mistake.
 * Website pages also exist under /hi (Hindi); sign-in, account and dashboard addresses do not.
 */
export const ROUTES = {
  pages: ['/', '/inventory', '/finance', '/finance-partners', '/privacy', '/service', '/service/book', '/service/track', '/parts', '/gold-loan', '/reviews', '/gallery', '/contact', '/faq', '/about', '/terms', ...VEHICLE_CATEGORIES.map((c) => `/vehicles/${c.slug}`), ...FINANCE_PAGES.map((f) => `/finance/${f.slug}`)],
  private: ['/login', '/signup', '/staff-login', '/verify', '/recover', '/reset-password', '/auth', '/welcome', '/app', '/demo'],
  privateFolders: ['/auth', '/app', '/demo'], // only these have addresses below them
  dynamic: { '/vehicle': 'vehicle', '/service': 'service', '/finance-partners': 'partner', '/parts': 'part' },
};

const SUPABASE_URL = 'https://hmvigwwbphxphrhbyjxn.supabase.co';
// publishable key: the same read-only key the website uses in the browser (row-level security applies)
const KEY = 'sb_publishable_A9CzMEGrafFX8fnUwbtlXA_xj1Q1z9W';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9][a-z0-9-]{0,80}$/;

async function rest(path, fetchImpl, body) {
  const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/${path}`, {
    method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined,
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(2500),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/**
 * 'live' | 'sold' | 'missing' | null (could not check). `param` is the address part after /vehicle/
 * (readable name + id, or an old id-only address). For a live vehicle, `path` is its current address.
 */
export async function vehicleState(param, fetchImpl = fetch) {
  const id = vehicleIdFrom(param);
  if (!id || !UUID.test(id)) return { state: 'missing' };
  try {
    const rows = await rest(`vehicles?select=id,status,brand,model,year,condition,category&id=eq.${id}`, fetchImpl);
    if (!Array.isArray(rows)) return { state: null };
    if (!rows.length) return { state: 'missing' };
    return { state: rows[0].status === 'sold' ? 'sold' : 'live', path: vehiclePath(rows[0]) };
  } catch {
    return { state: null };
  }
}

/** 'live' | 'missing' | null for the other catalogue pages */
export async function catalogueState(kind, key, fetchImpl = fetch) {
  try {
    if (kind === 'service') {
      if (!SLUG.test(key)) return 'missing';
      const rows = await rest(`service_categories?select=slug&published=eq.true&slug=eq.${key}`, fetchImpl);
      return Array.isArray(rows) ? (rows.length ? 'live' : 'missing') : null;
    }
    if (kind === 'part') {
      if (!UUID.test(key)) return 'missing';
      const rows = await rest(`spare_parts?select=id&published=eq.true&id=eq.${key}`, fetchImpl);
      return Array.isArray(rows) ? (rows.length ? 'live' : 'missing') : null;
    }
    if (kind === 'partner') {
      if (!SLUG.test(key)) return 'missing';
      const rows = await rest('rpc/finance_directory', fetchImpl, { p_slug: key });
      return Array.isArray(rows) ? (rows.some((p) => p.slug === key) ? 'live' : 'missing') : null;
    }
  } catch { /* could not check */ }
  return null;
}

/** What an address is, without the database: 'page' | 'private' | 'vehicle' | 'service' | 'part' | 'partner' | 'unknown' */
export function classify(pathname) {
  let p = pathname.replace(/\/+$/, '') || '/';
  const hi = p === '/hi' || p.startsWith('/hi/');
  if (hi) p = p.slice(3) || '/';
  if (ROUTES.pages.includes(p)) return { type: 'page' };
  if (ROUTES.private.includes(p) || ROUTES.privateFolders.some((x) => p.startsWith(`${x}/`))) return { type: hi ? 'unknown' : 'private' };
  for (const [prefix, type] of Object.entries(ROUTES.dynamic)) {
    const m = p.match(new RegExp(`^${prefix}/([^/]+)$`));
    if (m) { try { return { type, key: decodeURIComponent(m[1]) }; } catch { return { type: 'unknown' }; } } // broken %-codes
  }
  return { type: 'unknown' };
}

const fallbackPage = (hi, vehicle) => {
  const t = vehicle ? (hi ? 'यह वाहन अब उपलब्ध नहीं है' : 'This vehicle is no longer available') : (hi ? 'पेज नहीं मिला' : 'Page not found');
  return `<!doctype html><html lang="${hi ? 'hi' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${t} | LOVEWANSHI ENTERPRISES AND AUTO DEALER</title></head><body style="font:16px/1.6 Georgia,serif;max-width:640px;margin:40px auto;padding:0 20px;color:#1f2a26"><h1 style="color:#073B32">${t}</h1><p><a href="${hi ? '/hi' : '/'}">${hi ? 'होम पेज' : 'Home page'}</a> · <a href="${hi ? '/hi/inventory' : '/inventory'}">${hi ? 'उपलब्ध वाहन देखें' : 'See the vehicles available now'}</a> · <a href="tel:+917697272905">+91 7697272905</a></p></body></html>`;
};

/** The app page (so people still get the full website), marked noindex, with the right status code. */
async function errorResponse(request, status, hi, fetchImpl, vehicle = false) {
  let html = null;
  try {
    const r = await fetchImpl(new URL('/app.html', request.url), { headers: { cookie: request.headers.get('cookie') ?? '' }, signal: AbortSignal.timeout(2500) });
    if (r.ok) {
      const text = await r.text();
      if (text.includes('<div id="root">')) {
        html = text.replace(/<meta name="robots" content="[^"]*"\s*\/?>/, '<meta name="robots" content="noindex, nofollow" />');
        if (hi) html = html.replace(/<html lang="[^"]*">/, '<html lang="hi">');
      }
    }
  } catch { /* use the small page below */ }
  return new Response(html ?? fallbackPage(hi, vehicle), {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex, nofollow', 'cache-control': 'public, max-age=0, s-maxage=300' },
  });
}

/** The decision itself (exported for tests/seo.test.mjs, which passes a fake fetch). */
export async function handle(request, fetchImpl) {
  try {
    const { pathname } = new URL(request.url);
    const hi = pathname === '/hi' || pathname.startsWith('/hi/');
    const c = classify(pathname);
    if (c.type === 'page' || c.type === 'private') return next();
    if (c.type === 'unknown') return errorResponse(request, 404, hi, fetchImpl);
    if (c.type === 'vehicle') {
      const { state, path } = await vehicleState(c.key, fetchImpl);
      if (state === 'sold') return errorResponse(request, 410, hi, fetchImpl, true);
      if (state === 'missing') return errorResponse(request, 404, hi, fetchImpl, true);
      // one address per vehicle: old id-only links and out-of-date names move permanently to the current one
      if (state === 'live' && path && decodeURIComponent(new URL(request.url).pathname).replace(/\/+$/, '') !== `${hi ? '/hi' : ''}${path}`) {
        const to = new URL(request.url); to.pathname = `${hi ? '/hi' : ''}${path}`;
        return new Response(null, { status: 301, headers: { location: to.pathname + to.search, 'cache-control': 'public, max-age=0, s-maxage=300' } });
      }
      return next();
    }
    const state = await catalogueState(c.type, c.key, fetchImpl);
    if (state === 'missing') return errorResponse(request, 404, hi, fetchImpl);
    return next();
  } catch {
    return next();
  }
}

// Vercel calls this with (request, context): the second argument is not a fetch function
export default function middleware(request) {
  return handle(request, fetch);
}
