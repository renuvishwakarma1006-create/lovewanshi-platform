// Vercel Routing Middleware: runs on the server, only for vehicle pages (/vehicle/<id> and /hi/vehicle/<id>).
//
// A single-page app answers "200 OK" for every address, so a deleted vehicle used to look like a real page to
// Google (a "soft 404"). Before the page is served, this checks the vehicle in the database:
//   - available or reserved      → the normal page (nothing changes)
//   - sold                       → 410 Gone: the page still opens for people (it shows "sold"), Google drops it
//   - deleted / never existed    → 404 Not Found, with the app's "no longer available" page and links to stock
//   - database slow or down      → the normal page (fail open: a real vehicle is never hidden by mistake)
// 404/410 answers are marked noindex and cached for 5 minutes. No vehicle is ever redirected to the home page.
// A 301 is used only where a genuine replacement exists; the database has no "replaced by" link yet, so there is none.
import { next } from '@vercel/functions';

export const config = { matcher: ['/vehicle/:path*', '/hi/vehicle/:path*'] };

const SUPABASE_URL = 'https://hmvigwwbphxphrhbyjxn.supabase.co';
// publishable key: the same read-only key the website uses in the browser (row-level security applies)
const KEY = 'sb_publishable_A9CzMEGrafFX8fnUwbtlXA_xj1Q1z9W';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 'live' | 'sold' | 'missing' | null (could not check) */
export async function vehicleState(id, fetchImpl = fetch) {
  if (!UUID.test(id)) return 'missing';
  try {
    const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/vehicles?select=id,status&id=eq.${id}`, {
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}` }, signal: AbortSignal.timeout(2500),
    });
    if (!r.ok) return null;
    const rows = await r.json();
    if (!Array.isArray(rows)) return null;
    if (!rows.length) return 'missing';
    return rows[0].status === 'sold' ? 'sold' : 'live';
  } catch {
    return null;
  }
}

const fallbackPage = (hi) => `<!doctype html><html lang="${hi ? 'hi' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${hi ? 'यह वाहन अब उपलब्ध नहीं है' : 'Vehicle no longer available'} | LOVEWANSHI ENTERPRISES AND AUTO DEALER</title></head><body style="font:16px/1.6 Georgia,serif;max-width:640px;margin:40px auto;padding:0 20px;color:#1f2a26"><h1 style="color:#073B32">${hi ? 'यह वाहन अब उपलब्ध नहीं है' : 'This vehicle is no longer available'}</h1><p>${hi ? 'यह बिक चुका है या हटा दिया गया है।' : 'It has been sold or removed.'}</p><p><a href="${hi ? '/hi/inventory' : '/inventory'}">${hi ? 'उपलब्ध वाहन देखें' : 'See the vehicles available now'}</a> · <a href="tel:+917697272905">+91 7697272905</a></p></body></html>`;

/** The app page (so people still get the full website), marked noindex, with the right status code. */
async function goneResponse(request, status, hi, fetchImpl) {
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
  return new Response(html ?? fallbackPage(hi), {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex, nofollow', 'cache-control': 'public, max-age=0, s-maxage=300' },
  });
}

/** The decision itself (exported for tests/middleware.test.mjs, which passes a fake fetch). */
export async function handle(request, fetchImpl) {
  try {
    const { pathname } = new URL(request.url);
    const m = pathname.match(/^(\/hi)?\/vehicle\/([^/]+)\/?$/);
    if (!m) return next();
    const state = await vehicleState(decodeURIComponent(m[2]), fetchImpl);
    if (state === 'sold') return goneResponse(request, 410, !!m[1], fetchImpl);
    if (state === 'missing') return goneResponse(request, 404, !!m[1], fetchImpl);
    return next();
  } catch {
    return next();
  }
}

// Vercel calls this with (request, context): the second argument is not a fetch function
export default function middleware(request) {
  return handle(request, fetch);
}
