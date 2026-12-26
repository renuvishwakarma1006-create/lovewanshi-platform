/**
 * Technical SEO checks on a production build, served the way Vercel serves it (tests/vercel-local.mjs).
 * Reads only: nothing is created or changed. Uses the live catalogue (read-only) for vehicle checks.
 *
 *   npm run build
 *   node tests/vercel-local.mjs &        # http://localhost:4173
 *   node tests/seo.test.mjs              # BASE_URL=… to test another address
 */
import { readFileSync } from 'node:fs';
import { handle, vehicleState } from '../middleware.js';

const BASE = (process.env.BASE_URL || 'http://localhost:4173').replace(/\/$/, '');
const SITE = JSON.parse(readFileSync('src/lib/seo-routes.json', 'utf8')).site.url;
const results = [];
const check = (ok, name, extra = '') => { results.push({ ok, name }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !extra ? '' : `  → ${extra}`}`); };
const get = async (p) => { const r = await fetch(BASE + p, { redirect: 'manual' }); return { status: r.status, headers: r.headers, html: r.status < 300 ? await r.text() : '' }; };
const canon = (html) => html.match(/<link rel="canonical" href="([^"]*)"/)?.[1] ?? null;
const robots = (html) => html.match(/<meta name="robots" content="([^"]*)"/)?.[1] ?? null;
const hreflang = (html) => Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1], m[2]]));

// 1. English and Hindi pages: own canonical, matching hreflang pair, language, page summary in the raw HTML
for (const [en, hi] of [['/', '/hi'], ['/finance', '/hi/finance'], ['/inventory', '/hi/inventory'], ['/service', '/hi/service'], ['/contact', '/hi/contact'], ['/finance-partners', '/hi/finance-partners'], ['/service/tractors', '/hi/service/tractors']]) {
  const a = await get(en); const b = await get(hi);
  check(a.status === 200 && canon(a.html) === SITE + en, `${en}: 200 with self canonical`, `${a.status} ${canon(a.html)}`);
  check(b.status === 200 && canon(b.html) === SITE + hi, `${hi}: 200 with self canonical`, `${b.status} ${canon(b.html)}`);
  const ha = hreflang(a.html); const hb = hreflang(b.html);
  check(ha.en === SITE + en && ha.hi === SITE + hi && ha['x-default'] === SITE + en && JSON.stringify(ha) === JSON.stringify(hb), `${en} ↔ ${hi}: hreflang pair matches on both`);
  check(a.html.includes('<html lang="en">') && b.html.includes('<html lang="hi">'), `${en} / ${hi}: <html lang> en / hi`);
  check(/<div id="root">\s*<div class="seo-static">[\s\S]*?<h1>[^<]+<\/h1>[\s\S]*?tel:\+917697272905/.test(a.html) && /<h1>[^<]*[\u0900-\u097F]/.test(b.html), `${en} / ${hi}: crawlable summary (heading, phone) in the raw HTML, Hindi text on the Hindi page`);
  check(robots(a.html)?.startsWith('index') && robots(b.html)?.startsWith('index'), `${en} / ${hi}: indexable`);
}

// 2. old ?lang=hi addresses move permanently to /hi/…
for (const [from, to] of [['/?lang=hi', '/hi'], ['/finance?lang=hi', '/hi/finance'], ['/service/tractors?lang=hi', '/hi/service/tractors']]) {
  const r = await get(from);
  check([301, 308].includes(r.status) && (r.headers.get('location') ?? '').split('?')[0] === to, `${from} → ${to} (permanent)`, `${r.status} ${r.headers.get('location')}`);
}
check((await get('/login?lang=hi')).status === 200, '/login?lang=hi is not redirected (no Hindi address for sign-in)');

// 3. sign-in, account and dashboard pages are never indexed
for (const p of ['/login', '/signup', '/staff-login', '/recover', '/reset-password', '/verify', '/welcome', '/auth/callback', '/app/owner', '/app/customer', '/app/employee/enquiries']) {
  const r = await get(p);
  const header = r.headers.get('x-robots-tag') ?? '';
  check(r.status === 200 && /noindex/.test(header) && !canon(r.html), `${p}: X-Robots-Tag noindex, no canonical`, `${r.status} ${header} ${canon(r.html)}`);
}
check(/noindex/.test(robots((await get('/service/track')).html) ?? ''), '/service/track: noindex (no search value)');
const robotsTxt = await (await fetch(BASE + '/robots.txt')).text();
check(/Disallow: \/app\//.test(robotsTxt) && !/Disallow: \/login/.test(robotsTxt) && robotsTxt.includes(`Sitemap: ${SITE}/sitemap.xml`), 'robots.txt: blocks /app/, lets crawlers read the noindex on sign-in pages, points to the sitemap');

// 4. vehicles: live → 200, deleted/unknown → 404 noindex, bad address → 404; database down → normal page
const live = await (await fetch('https://hmvigwwbphxphrhbyjxn.supabase.co/rest/v1/vehicles?select=id&status=neq.sold&limit=1', { headers: { apikey: 'sb_publishable_A9CzMEGrafFX8fnUwbtlXA_xj1Q1z9W' } })).json();
if (live[0]) {
  for (const p of [`/vehicle/${live[0].id}`, `/hi/vehicle/${live[0].id}`]) {
    const r = await get(p);
    check(r.status === 200 && canon(r.html) === SITE + p && /"@type":"Product"/.test(r.html), `${p}: 200, self canonical, Product data`, `${r.status}`);
  }
}
for (const p of ['/vehicle/00000000-0000-0000-0000-000000000000', '/hi/vehicle/00000000-0000-0000-0000-000000000000', '/vehicle/not-a-real-id']) {
  const r = await fetch(BASE + p, { redirect: 'manual' });
  const html = await r.text();
  check(r.status === 404 && /noindex/.test(r.headers.get('x-robots-tag') ?? '') && /noindex/.test(robots(html) ?? '') && html.includes('<div id="root">'), `${p}: 404, noindex, still opens the website for people`, `${r.status}`);
}
// the decision logic with a fake database
const fakeDb = (rows, ok = true) => async (u) => (String(u).includes('/rest/v1/') ? new Response(ok ? JSON.stringify(rows) : 'down', { status: ok ? 200 : 503 }) : new Response('<html lang="en"><meta name="robots" content="index" /><div id="root"></div></html>'));
const id = '11111111-1111-4111-8111-111111111111';
check((await vehicleState(id, fakeDb([{ id, status: 'sold' }]))) === 'sold', 'middleware: a sold vehicle is recognised');
const sold = await handle(new Request(`https://x.test/vehicle/${id}`), fakeDb([{ id, status: 'sold' }]));
check(sold.status === 410 && /noindex/.test(await sold.text()), 'middleware: a sold vehicle answers 410 Gone, noindex');
const avail = await handle(new Request(`https://x.test/vehicle/${id}`), fakeDb([{ id, status: 'available' }]));
check(avail.headers.get('x-middleware-next') === '1', 'middleware: an available vehicle passes through unchanged');
const down = await handle(new Request(`https://x.test/vehicle/${id}`), fakeDb([], false));
check(down.headers.get('x-middleware-next') === '1', 'middleware: if the database is down, the page is served normally (never hidden by mistake)');
const noShell = await handle(new Request(`https://x.test/vehicle/${id}`), async (u) => (String(u).includes('/rest/v1/') ? new Response('[]') : new Response('', { status: 401 })));
check(noShell.status === 404 && /no longer available/.test(await noShell.text()), 'middleware: if the app page cannot be read, a small 404 page with links is served');

// 5. other pages: the home banner is preloaded on the home page only; dashboards get the plain shell
const fin = (await get('/finance')).html;
check(!/hero-banner/.test(fin) && /rel="preload" as="image" href="\/images\/finance-hero-mobile\.webp"/.test(fin), '/finance: preloads its own photo, not the home banner');
const home = (await get('/')).html;
check(/rel="preload" as="image" href="\/images\/hero-banner-mobile\.webp"/.test(home), '/: preloads the home banner');
const app = await get('/app/owner');
check(!/seo-static/.test(app.html) && !/hero-banner/.test(app.html) && !/application\/ld\+json/.test(app.html), '/app/…: plain app shell (no page summary, banner or business data)');

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
