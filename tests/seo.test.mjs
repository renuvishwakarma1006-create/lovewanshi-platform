/**
 * Technical SEO checks on a production build, served the way Vercel serves it (tests/vercel-local.mjs).
 * Reads only: nothing is created or changed. Uses the live catalogue (read-only) for vehicle checks.
 *
 *   npm run build
 *   node tests/vercel-local.mjs &        # http://localhost:4173
 *   node tests/seo.test.mjs              # BASE_URL=… to test another address
 */
import { existsSync, readFileSync } from 'node:fs';
import { handle, vehicleState } from '../middleware.js';
import { stripTypeScriptTypes } from 'node:module';
import { VEHICLE_CATEGORIES, inCategory, vehiclePath, vehicleSlug, photoVariant, usageText, VARIANT_WIDTHS } from '../src/lib/vehicle-url.js';
import { FINANCE_PAGES } from '../src/lib/finance-pages.js';
import { FAQ_GROUPS } from '../src/lib/faqs.js';
import { relatedLinks } from '../src/lib/related-links.js';
import { join as pjoin } from 'node:path';
import { readdirSync } from 'node:fs';

const BASE = (process.env.BASE_URL || 'http://localhost:4173').replace(/\/$/, '');
const SITE = JSON.parse(readFileSync('src/lib/seo-routes.json', 'utf8')).site.url;
const SITE_INFO = JSON.parse(readFileSync('src/lib/seo-routes.json', 'utf8')).site;
const HOURS_OK = SITE_INFO.hoursConfirmed === true;
const results = [];
const check = (ok, name, extra = '') => { results.push({ ok, name }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !extra ? '' : `  → ${extra}`}`); };
const get = async (p) => { const r = await fetch(BASE + p, { redirect: 'manual' }); return { status: r.status, headers: r.headers, html: r.status < 300 ? await r.text() : '' }; };
const canon = (html) => html.match(/<link rel="canonical" href="([^"]*)"/)?.[1] ?? null;
const robots = (html) => html.match(/<meta name="robots" content="([^"]*)"/)?.[1] ?? null;
const hreflang = (html) => Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1], m[2]]));

// 1. English and Hindi pages: own canonical, matching hreflang pair, language, page summary in the raw HTML
for (const [en, hi] of [['/', '/hi'], ['/finance', '/hi/finance'], ['/inventory', '/hi/inventory'], ['/service', '/hi/service'], ['/contact', '/hi/contact'], ['/gold-loan', '/hi/gold-loan'], ['/service/tractors', '/hi/service/tractors']]) {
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

// 4. vehicles: readable address 200 (+ Hindi), old id-only address → 301, deleted/unknown → 404, sold → 410; database down → normal page
const live = await (await fetch('https://hmvigwwbphxphrhbyjxn.supabase.co/rest/v1/vehicles?select=id,brand,model,year,condition,category,price,photo_urls&status=neq.sold', { headers: { apikey: 'sb_publishable_A9CzMEGrafFX8fnUwbtlXA_xj1Q1z9W' } })).json();
for (const v of live) {
  const p = vehiclePath(v);
  check(/^\/vehicle\/(new|used)-[a-z0-9-]+-[0-9a-f-]{36}$/.test(p), `${p}: readable address with condition, name and id`);
  for (const q of [p, `/hi${p}`]) {
    const r = await get(q);
    const eligible = v.price > 0 && v.photo_urls?.length > 0;
    check(r.status === 200 && canon(r.html) === SITE + q && (/"@type":"Product"/.test(r.html) === eligible), `${q}: 200, self canonical, Product data ${eligible ? 'present' : 'absent (not eligible)'}`, `${r.status}`);
    check(/<h1>[^<]*for sale[^<]*<\/h1>|<h1>[^<]*बिक्री के लिए[^<]*<\/h1>/.test(r.html) && /tel:\+917697272905/.test(r.html), `${q}: summary heading and phone link in the raw HTML`);
    check(/"@type":"BreadcrumbList"[\s\S]*\/vehicles\//.test(r.html), `${q}: breadcrumb goes through the vehicle's category page`);
  }
  for (const old of [`/vehicle/${v.id}`, `/vehicle/old-name-${v.id}`, `/hi/vehicle/${v.id}`]) {
    const r = await fetch(BASE + old + '?ref=wa', { redirect: 'manual' });
    const want = `${old.startsWith('/hi') ? '/hi' : ''}${p}?ref=wa`;
    check(r.status === 301 && r.headers.get('location') === want, `${old}: 301 to the current address (query kept)`, `${r.status} ${r.headers.get('location')}`);
  }
}
for (const p of ['/vehicle/00000000-0000-0000-0000-000000000000', '/hi/vehicle/used-x-tractor-00000000-0000-0000-0000-000000000000', '/vehicle/not-a-real-id']) {
  const r = await fetch(BASE + p, { redirect: 'manual' });
  const html = await r.text();
  check(r.status === 404 && /noindex/.test(r.headers.get('x-robots-tag') ?? '') && /noindex/.test(robots(html) ?? '') && html.includes('<div id="root">'), `${p}: 404, noindex, still opens the website for people`, `${r.status}`);
}
// the decision logic with a fake database
const fakeDb = (rows, ok = true) => async (u) => (String(u).includes('/rest/v1/') ? new Response(ok ? JSON.stringify(rows) : 'down', { status: ok ? 200 : 503 }) : new Response('<html lang="en"><meta name="robots" content="index" /><div id="root"></div></html>'));
const id = '11111111-1111-4111-8111-111111111111';
const fake = { id, brand: 'Swaraj', model: '744 FE', year: 2019, condition: 'used', category: 'tractor' };
const fakePath = vehiclePath(fake);
check(fakePath === `/vehicle/used-swaraj-744-fe-2019-tractor-${id}`, 'vehicle address: built only from the listing fields', fakePath);
check((await vehicleState(`x-${id}`, fakeDb([{ ...fake, status: 'sold' }]))).state === 'sold', 'middleware: a sold vehicle is recognised');
const sold = await handle(new Request(`https://x.test${fakePath}`), fakeDb([{ ...fake, status: 'sold' }]));
check(sold.status === 410 && /noindex/.test(await sold.text()), 'middleware: a sold vehicle answers 410 Gone, noindex');
const avail = await handle(new Request(`https://x.test${fakePath}`), fakeDb([{ ...fake, status: 'available' }]));
check(avail.headers.get('x-middleware-next') === '1', 'middleware: an available vehicle at its current address passes through unchanged');
const reserved = await handle(new Request(`https://x.test${fakePath}`), fakeDb([{ ...fake, status: 'reserved' }]));
check(reserved.headers.get('x-middleware-next') === '1', 'middleware: a reserved vehicle stays a normal page (marked "limited availability" in its data)');
const renamed = await handle(new Request(`https://x.test/vehicle/used-wrong-name-${id}`), fakeDb([{ ...fake, status: 'available' }]));
check(renamed.status === 301 && renamed.headers.get('location') === fakePath, 'middleware: an out-of-date name moves permanently to the current address');
const down = await handle(new Request(`https://x.test${fakePath}`), fakeDb([], false));
check(down.headers.get('x-middleware-next') === '1', 'middleware: if the database is down, the page is served normally (never hidden by mistake)');
const noShell = await handle(new Request(`https://x.test${fakePath}`), async (u) => (String(u).includes('/rest/v1/') ? new Response('[]') : new Response('', { status: 401 })));
check(noShell.status === 404 && /no longer available/.test(await noShell.text()), 'middleware: if the app page cannot be read, a small 404 page with links is served');

check(['0 hrs', '0', '0 KM', '0 hours', '', null, ' 0.0 hrs '].every((x) => usageText(x) === '') && ['800 HRS', '65000 KM', '10 hrs', '2,100 hrs'].every((x) => usageText(x) === x), 'usage: "0 hrs" is not shown, real hours and km are kept');

// 5. other pages: the home banner is preloaded on the home page only; dashboards get the plain shell
const fin = (await get('/finance')).html;
check(!/images\/home-hd\//.test(fin) && /<source type="image\/avif" srcset="\/images\/finance-hero-mobile\.avif">/.test(fin), '/finance: shows its own photo at once (AVIF, WebP fallback), not the home banner');
const home = (await get('/')).html;
check(/rel="preload" as="image" type="image\/avif" href="\/images\/home-hd\/showroom-m\.avif"/.test(home), '/: preloads the home banner (AVIF)');
const app = await get('/app/owner');
check(!/seo-static/.test(app.html) && !/images\/home-hd\//.test(app.html) && !/application\/ld\+json/.test(app.html), '/app/…: plain app shell (no page summary, banner or business data)');

// 6. Stage C: every unknown address answers 404 (the app still opens for people); real pages and files stay 200
for (const p of ['/no-such-page', '/hi/no-such-page', '/inventory/extra', '/hi/login', '/service/not-a-service', '/finance-partners/not-a-lender', '/parts/not-a-part', '/hi/app/owner']) {
  const r = await fetch(BASE + p, { redirect: 'manual' });
  const html = await r.text();
  check(r.status === 404 && /noindex/.test(r.headers.get('x-robots-tag') ?? '') && html.includes('<div id="root">'), `${p}: 404, noindex, website still opens`, `${r.status}`);
}
for (const p of ['/finance/', '/service/book', '/service/tractors', '/hi/service/tractors', '/finance-partners/sk-finance', '/app/owner/enquiries', '/auth/callback', '/demo/anything', '/robots.txt', '/og-image.jpg', '/brand/lw-mark-sm.webp', '/site.webmanifest']) {
  const r = await fetch(BASE + p, { redirect: 'manual' });
  check(r.status === 200, `${p}: 200`, `${r.status}`);
}

// 7. Stage C: titles unique and short enough, structured data valid and honest
// (the lender list and lender pages are noindex while no partnership is confirmed: checked in section 9)
const PAGES = ['/', '/inventory', '/finance', '/gold-loan', '/service', '/service/book', '/parts', '/reviews', '/gallery', '/contact', '/privacy', '/about', '/terms', '/service/tractors', '/finance/tractor-loan', '/finance/car-loan', '/finance/jcb-loan', '/finance/used-vehicle-loan', '/vehicles/tractors'];
const titles = new Map();
for (const p of [...PAGES, ...PAGES.map((x) => (x === '/' ? '/hi' : `/hi${x}`))]) {
  const { html } = await get(p);
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1]?.replace(/&amp;/g, '&') ?? '';
  titles.set(p, title);
  const lds = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  let ok = lds.length === 1; let graph = [];
  try { graph = JSON.parse(lds[0])['@graph'] ?? []; } catch { ok = false; }
  const types = graph.map((n) => n['@type']);
  check(ok && types.some((t) => /Page$/.test(t)), `${p}: one valid JSON-LD block with a page node (${types.join(', ')})`);
  check(!/aggregateRating|"review"/i.test(lds[0] ?? '') && (HOURS_OK || !/openingHours/.test(lds[0] ?? '')), `${p}: no ratings, reviews or unconfirmed opening hours in structured data`);
  if (p !== '/' && p !== '/hi') check(types.includes('BreadcrumbList'), `${p}: breadcrumb data`);
  check(HOURS_OK ? html.includes(p === '/hi' || p.startsWith('/hi/') ? SITE_INFO.hoursTextHi : SITE_INFO.hoursText) : !/Opening hours|खुलने का समय/.test(html), `${p}: page summary shows the opening hours only as confirmed by the owner`);
}
const homeGraph = JSON.parse((await get('/')).html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
const biz = homeGraph.find((n) => n['@type'] === 'AutoDealer');
check(biz && biz.address?.addressLocality === 'Bawdikheda' && biz.telephone && homeGraph.some((n) => n['@type'] === 'WebSite') && !biz.geo, 'home: AutoDealer (address, phone, no invented map position) and WebSite data');
const uniq = new Set(titles.values());
check(uniq.size === titles.size, `titles: all ${titles.size} pages (English and Hindi) have different titles`, [...titles].filter(([, t], i, arr) => arr.findIndex(([, u]) => u === t) !== i).map(([p]) => p).join(', '));
const long = [...titles].filter(([, t]) => t.length > 75);
check(long.length === 0, 'titles: none longer than 75 characters', long.map(([p, t]) => `${p} (${t.length})`).join(', '));
const sk = (await get('/finance-partners/sk-finance')).html;
check(/Vehicle Loan Information/.test(sk) && !/Vehicle Finance Partner/.test(sk) && /noindex/.test(robots(sk) ?? ''), 'finance company not confirmed as partner: not called a partner, and noindex');
const unv = await get('/finance-partners/baid-finance');
check(unv.status === 200 && /noindex/.test(robots(unv.html) ?? ''), 'finance company with unconfirmed identity: noindex');
for (const p of ['/', '/inventory']) { const { html } = await get(p); check(!/10,000\+|10 locations|certified/i.test(html), `${p}: no unverified claims (10,000+ customers, 10 locations, "certified") in the HTML`); }

// 8. Stage D: vehicle category pages
const stockAll = live;
for (const c of VEHICLE_CATEGORIES) {
  for (const q of [`/vehicles/${c.slug}`, `/hi/vehicles/${c.slug}`]) {
    const r = await get(q);
    const n = stockAll.filter((v) => inCategory(c, { ...v, status: 'available' })).length;
    const ok = r.status === 200 && canon(r.html) === SITE + q && /"@type":"CollectionPage"/.test(r.html) && /<h1>[^<]+<\/h1>/.test(r.html);
    check(ok, `${q}: 200, self canonical, CollectionPage data, heading (${n} in stock)`, `${r.status}`);
    const links = [...r.html.matchAll(/<a href="([^"]*\/vehicle\/[^"]+)"/g)].map((m) => m[1]);
    check(links.length === n, `${q}: links to each of its ${n} vehicles in the raw HTML`, `${links.length}`);
  }
}
check((await fetch(BASE + '/vehicles/not-a-category', { redirect: 'manual' })).status === 404, '/vehicles/not-a-category: 404');
const inv = (await get('/inventory')).html;
check(VEHICLE_CATEGORIES.filter((c) => !c.condition).every((c) => inv.includes(`href="/vehicles/${c.slug}"`)), '/inventory: links to every category page in the raw HTML');
// cannibalisation: category titles differ from each other and from vehicle titles
const catTitles = VEHICLE_CATEGORIES.map((c) => c.en.title);
check(new Set(catTitles).size === catTitles.length && VEHICLE_CATEGORIES.every((c) => c.en.title.length + 13 <= 75 && c.hi.title.length + 9 <= 80), 'category titles: unique and short enough');
// the sitemap function's copy of the address builder gives the same addresses
const fnSrc = readFileSync('supabase/functions/sitemap/index.ts', 'utf8');
const block = fnSrc.slice(fnSrc.indexOf('const CATEGORY_WORD'), fnSrc.indexOf('const CATEGORY_PAGES'));
const fnSlug = new Function(`${stripTypeScriptTypes(block).replace('export function', 'function')}; return vehicleSlug;`)();
const samples = [...live, fake, { ...fake, brand: 'JCB', model: '3DX Plus', category: 'jcb', condition: 'new', year: 2024 }, { ...fake, brand: 'MAHINDRA 605 NOVO 4WILL', model: '2025', year: 2025 }];
check(samples.every((v) => fnSlug(v) === vehicleSlug(v)), 'sitemap function and website build the same vehicle addresses');
check(VEHICLE_CATEGORIES.every((c) => fnSrc.includes(`['${c.slug}', '${c.category}', ${c.condition ? `'${c.condition}'` : 'null'}]`)), 'sitemap function knows every category page');

// 9. Stage E: finance help pages, honest wording, confirmed lenders only
const lenders = await (await fetch('https://hmvigwwbphxphrhbyjxn.supabase.co/rest/v1/rpc/finance_directory', { method: 'POST', headers: { apikey: 'sb_publishable_A9CzMEGrafFX8fnUwbtlXA_xj1Q1z9W', 'Content-Type': 'application/json' }, body: '{"p_slug":null}' })).json();
const unconfirmed = lenders.filter((l) => !l.official_partner);
const BANNED = /guaranteed|instant approval|quick approval|fast approval|attractive interest|lowest (interest|rate)|best rate|same-day finance|24[–-]72 hours|insured vaults|funds in hours|100% genuine/i;
for (const f of FINANCE_PAGES) {
  const en = `/finance/${f.slug}`; const hi = `/hi${en}`;
  const a = await get(en); const b = await get(hi);
  check(a.status === 200 && canon(a.html) === SITE + en && b.status === 200 && canon(b.html) === SITE + hi, `${en} / ${hi}: 200 with self canonicals`);
  const ha = hreflang(a.html); const hb = hreflang(b.html);
  check(ha.en === SITE + en && ha.hi === SITE + hi && JSON.stringify(ha) === JSON.stringify(hb), `${en}: reciprocal hreflang`);
  check(/"@type":"Service"/.test(a.html) && /not a lender/.test(a.html) && /"@type":"BreadcrumbList"/.test(a.html) && !/FinancialProduct|LoanOrCredit|interestRate|aggregateRating/.test(a.html), `${en}: Service + breadcrumb data, no loan-product, rate or rating data`);
  check(/<h1>[^<]+<\/h1>/.test(a.html) && /Step 4: The lender decides/.test(a.html) && /चरण 4/.test(b.html), `${en}: heading and the 4-step process (incl. "the lender decides") in the raw HTML, both languages`);
  check(!BANNED.test(a.html) && !/\d+(\.\d+)?\s?% ?(p\.a\.|interest)/i.test(a.html), `${en}: no approval/speed/rate promises and no interest rates`);
  check(!unconfirmed.some((l) => a.html.includes(l.display_name)), `${en}: names no unconfirmed lender`);
}
check((await fetch(BASE + '/finance/not-a-loan', { redirect: 'manual' })).status === 404, '/finance/not-a-loan: 404');
const fpl = await get('/finance-partners');
check(/noindex/.test(robots(fpl.html) ?? '') && !canon(fpl.html), '/finance-partners: noindex while it names lenders that are not confirmed partners');
for (const l of lenders) {
  const r = await get(`/finance-partners/${l.slug}`);
  check(l.official_partner ? robots(r.html)?.startsWith('index') : /noindex/.test(robots(r.html) ?? ''), `/finance-partners/${l.slug}: ${l.official_partner ? 'indexable (confirmed partner)' : 'noindex (partnership not confirmed)'}`);
  check(!/application\/ld\+json/.test(r.html) || l.official_partner, `/finance-partners/${l.slug}: no structured data unless a confirmed partner`);
}
for (const p of ['/', '/finance', '/gold-loan', '/inventory', '/vehicles/tractors', ...live.map(vehiclePath)]) {
  const { html } = await get(p);
  check(!unconfirmed.some((l) => html.includes(l.display_name)) && !BANNED.test(html), `${p}: no unconfirmed lender names and no unsupported finance claims in the HTML`);
}
// the app code itself (what visitors see after it starts) no longer contains the removed claims
const bundle = readdirSync('dist/assets').filter((f) => f.endsWith('.js')).map((f) => readFileSync(`dist/assets/${f}`, 'utf8')).join('\n');
const found = ['Quick Approval', 'Attractive Interest Rates', 'Attractive interest rates', 'Fast approval', 'Funds in hours', 'insured vaults', 'Same-day finance', '24–72 hours', 'instant financial support', 'instant assistance', 'instant loans', '100% Genuine'].filter((x) => bundle.includes(x));
check(found.length === 0, 'app code: removed claims are gone', found.join(', '));
const finHub = (await get('/finance')).html;
check(FINANCE_PAGES.every((f) => finHub.includes(`href="/finance/${f.slug}"`)) && finHub.includes('href="/gold-loan"'), '/finance: links to every finance help page and gold loan in the raw HTML');
check(FINANCE_PAGES.every((f) => fnSrc.includes(`'${f.slug}'`)), 'sitemap function lists every finance help page');

// 10. Stage F: structured data validation on every built page (English and Hindi)
const SEOJ = JSON.parse(readFileSync('src/lib/seo-routes.json', 'utf8'));
const builtPages = [];
const walk = (dir, base = '') => { for (const e of readdirSync(dir, { withFileTypes: true })) { if (e.isDirectory() && !['assets', 'images', 'brand', 'fonts'].includes(e.name)) walk(pjoin(dir, e.name), `${base}/${e.name}`); else if (e.name === 'index.html') builtPages.push(base || '/'); } };
walk('dist');
const FORBIDDEN = ['FAQPage', 'Review', 'AggregateRating', 'LoanOrCredit', 'FinancialProduct', 'Rating'];
const AVAIL = /^https:\/\/schema\.org\/(InStock|LimitedAvailability|SoldOut)$/;
let ldPages = 0; const ldProblems = [];
for (const p of builtPages) {
  const html = readFileSync(p === '/' ? 'dist/index.html' : `dist${p}/index.html`, 'utf8');
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const noindex = /content="noindex/.test(html);
  if (noindex) { if (blocks.length) ldProblems.push(`${p}: noindex page carries structured data`); continue; }
  ldPages++;
  if (blocks.length !== 1) { ldProblems.push(`${p}: ${blocks.length} JSON-LD blocks`); continue; }
  let g; try { g = JSON.parse(blocks[0]); } catch { ldProblems.push(`${p}: invalid JSON`); continue; }
  const nodes = g['@graph'] ?? []; const ids = nodes.map((n) => n['@id']).filter(Boolean);
  const lang = html.match(/<html lang="(\w+)"/)?.[1]; const url = canon(html);
  if (g['@context'] !== 'https://schema.org') ldProblems.push(`${p}: @context`);
  if (new Set(ids).size !== ids.length) ldProblems.push(`${p}: duplicate @id`);
  const json = blocks[0];
  for (const f of FORBIDDEN) if (new RegExp(`"@type":"${f}"`).test(json)) ldProblems.push(`${p}: forbidden type ${f}`);
  if (/"geo"|aggregateRating|"review"/.test(json) || (!HOURS_OK && /openingHours/.test(json))) ldProblems.push(`${p}: unconfirmed hours / coordinates / ratings`);
  const page = nodes.find((n) => /Page$/.test(n['@type']));
  if (!page || page.url !== url || !page.name || page.inLanguage !== (lang === 'hi' ? 'hi-IN' : 'en-IN') || page.isPartOf?.['@id'] !== `${SITE}/#website`) ldProblems.push(`${p}: page node (url/name/language/isPartOf)`);
  for (const n of nodes) {
    if (!n['@type']) ldProblems.push(`${p}: node without @type`);
    if (n['@type'] === 'BreadcrumbList') {
      const items = n.itemListElement;
      if (!items.every((it, i) => it.position === i + 1 && it.name)) ldProblems.push(`${p}: breadcrumb positions/names`);
      if (!items.slice(0, -1).every((it) => it.item?.startsWith(SITE + (lang === 'hi' ? '/hi' : '')))) ldProblems.push(`${p}: breadcrumb links not in the page's language`);
      if (items.at(-1).item !== url) ldProblems.push(`${p}: last breadcrumb is not this page`);
    }
    if (n['@type'] === 'Product') {
      const o = n.offers ?? {};
      if (!n.name || !(o.price > 0) || o.priceCurrency !== 'INR' || !AVAIL.test(o.availability) || !/Condition$/.test(o.itemCondition ?? '') || !n.image?.length) ldProblems.push(`${p}: Product missing name/price/currency/availability/condition/image`);
      if (o.availability === 'https://schema.org/SoldOut') ldProblems.push(`${p}: Product for a sold vehicle`);
    }
    if (n['@type'] === 'Service' && (n.provider?.['@id'] !== `${SITE}/#business` || !n.name || !n.serviceType)) ldProblems.push(`${p}: Service provider/name/type`);
    if (n['@type'] === 'AutoDealer') {
      if (p !== '/' && p !== '/hi') ldProblems.push(`${p}: business node outside the home page`);
      if (n.name !== SEOJ.site.name || n.telephone !== SEOJ.site.phone || n.url !== `${SITE}/` || n.address?.addressLocality !== SEOJ.site.locality || n.address?.streetAddress !== SEOJ.site.street) ldProblems.push(`${p}: business name/phone/url/address differ from the verified details`);
    }
  }
}
check(ldProblems.length === 0, `structured data: ${ldPages} indexable built pages valid, one block each, consistent business details, no forbidden types`, ldProblems.slice(0, 6).join(' | '));

// 11. Stage F: FAQ page and FAQ content
for (const q of ['/faq', '/hi/faq']) {
  const r = await get(q);
  const qs = [...r.html.matchAll(/<dt>([^<]+)<\/dt>/g)].length;
  const total = FAQ_GROUPS.reduce((a, g) => a + g.items.length, 0);
  check(r.status === 200 && canon(r.html) === SITE + q && qs === total && !/"@type":"FAQPage"/.test(r.html), `${q}: 200, self canonical, all ${total} questions in the raw HTML, no FAQPage markup`, `${r.status} ${qs}`);
}
const faqText = JSON.stringify(FAQ_GROUPS);
check(!/guarantee|instant|same[- ]day|within \d|\d+ ?(minutes|hours|days)|village pickup|doorstep|on the spot|on-the-spot|lowest|best rate|certified|authori[sz]ed dealer|10,000|partner banks/i.test(faqText), 'FAQ answers: no promises, timelines, unconfirmed services or claims');
check(FAQ_GROUPS.every((g) => g.items.every((it) => it.en[0] && it.en[1] && it.hi[0] && it.hi[1] && /[\u0900-\u097F]/.test(it.hi[1]))), 'FAQ: every question has an English and a Hindi version');
check(/LOVEWANSHI is not|not a lender|does not give the loan/i.test(faqText) && /lender decides|decides approval/i.test(faqText), 'FAQ: says LOVEWANSHI is not a lender and that the lender decides');
for (const [p, gid] of [['/finance', 'finance'], ['/gold-loan', 'gold'], ['/service', 'service'], ['/contact', 'contact'], ['/inventory', 'buying'], ['/vehicles/tractors', 'tractors']]) {
  const html = (await get(p)).html; const g = FAQ_GROUPS.find((x) => x.id === gid);
  check(g.items.every((it) => html.includes(it.en[0].replace(/&/g, '&amp;').replace(/’/g, '’'))), `${p}: its "${g.en}" questions are in the raw HTML`);
}

// 12. Stage F: internal links in the raw HTML of every built page lead somewhere real (no 404/410)
const targets = new Set();
for (const p of builtPages) {
  const html = readFileSync(p === '/' ? 'dist/index.html' : `dist${p}/index.html`, 'utf8');
  for (const m of html.matchAll(/<a href="(\/[^"#]*)"/g)) targets.add(m[1].replace(/&amp;/g, '&'));
}
const broken = [];
for (const t of targets) { const r = await fetch(BASE + t, { redirect: 'manual' }); if (![200, 301, 308].includes(r.status)) broken.push(`${t} → ${r.status}`); }
check(broken.length === 0, `internal links: all ${targets.size} distinct links in the raw HTML of ${builtPages.length} pages work`, broken.join(', '));

// 13. Stage G: images — smaller copies, AVIF, every image address in the HTML works, originals untouched
const photos = [...new Set(live.flatMap((v) => v.photo_urls ?? []))];
let copiesOk = 0;
for (const u of photos) for (const w of VARIANT_WIDTHS) {
  const r = await fetch(BASE + photoVariant(u, w));
  const buf = Buffer.from(await r.arrayBuffer());
  if (r.status === 200 && buf.subarray(8, 12).toString() === 'WEBP' && buf.length < 400 * 1024) copiesOk++;
}
check(copiesOk === photos.length * VARIANT_WIDTHS.length, `vehicle photos: ${copiesOk}/${photos.length * VARIANT_WIDTHS.length} smaller WebP copies served (${VARIANT_WIDTHS.join(' / ')} px)`);
if (photos[0]) {
  const fb = await fetch(BASE + photoVariant(photos[0], 999));
  check(fb.status === 200 && /image\//.test(fb.headers.get('content-type') ?? ''), 'a copy that was not built falls back to the original photo (no broken image)');
  const orig = await fetch(photos[0], { method: 'HEAD' });
  check(orig.status === 200, 'original photos in storage are untouched and still load');
}
for (const f of [...['showroom', 'team', 'office', 'sign', 'greeting'].flatMap((n) => [`home-hd/${n}`, `home-hd/${n}-m`]), 'hero-banner-mobile', 'hero-banner', 'finance-hero-mobile', 'finance-hero', 'gold-jewellery', 'showroom']) {
  const a = await fetch(`${BASE}/images/${f}.avif`); const w = await fetch(`${BASE}/images/${f}.webp`);
  check(a.status === 200 && /avif/.test(a.headers.get('content-type') ?? '') && w.status === 200, `/images/${f}: AVIF copy and original WebP both served`);
}
const imgUrls = new Set();
for (const p of builtPages) {
  const html = readFileSync(p === '/' ? 'dist/index.html' : `dist${p}/index.html`, 'utf8');
  for (const m of html.matchAll(/<(?:img|source)[^>]+?(?:src|srcset)="([^"]+)"/g)) for (const part of m[1].split(',')) imgUrls.add(part.trim().split(/\s+/)[0]);
  for (const m of html.matchAll(/<link rel="preload" as="image"[^>]*?href="([^"]+)"(?:[^>]*?imagesrcset="([^"]+)")?/g)) { imgUrls.add(m[1]); for (const part of (m[2] ?? '').split(',')) if (part.trim()) imgUrls.add(part.trim().split(/\s+/)[0]); }
}
const badImg = [];
for (const u of imgUrls) { const r = await fetch(u.startsWith('http') ? u : BASE + u, { method: 'GET' }); if (r.status !== 200) badImg.push(`${u} → ${r.status}`); }
check(badImg.length === 0, `image addresses: all ${imgUrls.size} images, sources and preloads in the raw HTML load`, badImg.join(', '));
const homeHtml = readFileSync('dist/index.html', 'utf8');
check(/rel="preload" as="image" type="image\/avif" href="\/images\/home-hd\/showroom-m\.avif"/.test(homeHtml) && /rel="preconnect" href="https:\/\/hmvigwwbphxphrhbyjxn\.supabase\.co"/.test(homeHtml), 'home: AVIF banner preload and early connection to the photo server');
const vHtml = live[0] ? readFileSync(`dist${vehiclePath(live[0])}/index.html`, 'utf8') : '';
check(!live[0] || (/<img src="https:[^"]+catalog-media[^"]+" srcset="\/vimg\/480\/[^"]+ 480w, \/vimg\/800\/[^"]+ 800w, https:[^"]+ 1600w"[^>]*fetchpriority="high"/.test(vHtml) && !/rel="preload" as="image"[^>]*catalog-media/.test(vHtml)), 'vehicle page: the main photo is shown at once in the raw HTML with its smaller copies (downloaded once, no duplicate preload)');

// 14. Stage H: business identity and topic links for search engines and AI answer systems (plain HTML, EN = HI)
const escH = (x) => x.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const readBuilt = (p) => readFileSync(p === '/' ? 'dist/index.html' : `dist${p}/index.html`, 'utf8');
const site = SEOJ.site;
const indexable = builtPages.filter((p) => !/name="robots" content="noindex/.test(readBuilt(p)));
const noAbout = indexable.filter((p) => !readBuilt(p).includes(escH(p === '/hi' || p.startsWith('/hi/') ? site.aboutHi : site.about)));
check(noAbout.length === 0, `identity: the business description is in the raw HTML of all ${indexable.length} indexable pages, in the page's language`, noAbout.slice(0, 4).join(', '));
check(/is not a bank or lender/.test(site.about) && /बैंक या लेंडर नहीं/.test(site.aboutHi) && [site.street, site.locality, site.region].every((x) => site.about.includes(x)) && [site.streetHi, site.localityHi, site.regionHi].every((x) => site.aboutHi.includes(x)), 'identity: English and Hindi descriptions give the same address and both say it is not a lender');
const homeBiz = JSON.parse(readBuilt('/').match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'].find((n) => n['@type'] === 'AutoDealer');
check(homeBiz?.description === site.about && !homeBiz.aggregateRating && (site.hoursConfirmed ? JSON.stringify(homeBiz.openingHoursSpecification?.map((h) => [h.dayOfWeek, h.opens, h.closes])) === JSON.stringify(site.hours.map((h) => [h.days, h.opens, h.closes])) : !homeBiz.openingHoursSpecification) && !homeBiz.geo, 'identity: structured data uses the same description; no ratings or coordinates, and only confirmed opening hours');
const missingRel = [];
for (const p of builtPages.filter((x) => !/^\/hi(\/|$)/.test(x) && !x.startsWith('/vehicle/'))) for (const [to, en] of relatedLinks(p)) {
  if (!readBuilt(p).includes(`<a href="${to}">${escH(en)}</a>`)) missingRel.push(`${p} → ${to}`);
  const h = `dist/hi${p}/index.html`; if (existsSync(h) && !readFileSync(h, 'utf8').includes(`<a href="/hi${to}">`)) missingRel.push(`/hi${p} → ${to}`);
}
check(missingRel.length === 0, 'topic links: vehicle, finance, gold-loan and service pages link to each other in the raw HTML, EN and HI', missingRel.slice(0, 5).join(', '));
const publicText = builtPages.map(readBuilt).join('\n').replace(/<script[\s\S]*?<\/script>/g, '');
check(!existsSync('dist/llms.txt'), 'no special "AI" file is published: AI search uses the normal pages');
check(!/असली पार्ट्स|साफ़ अनुमान|10,000\+|Quick Approval|100% Genuine|13 finance partners|village pickup|certified/i.test(publicText), 'no unverified claims in the crawlable text of any page, English or Hindi');

// 15. Stage I: missing files are real 404s, nothing unknown is sent to the home page, private pages stay out of Google
const SCRATCH = ['/no-such-file.txt', '/llms.txt', '/old-photo.jpg', '/images/no-such.webp', '/images/no-such', '/assets/index-old.js', '/brand/no-such.png', '/wp-login.php', '/index.php', '/.env', '/hi/no-such-file.pdf', '/finance/no-such.html'];
for (const p of SCRATCH) {
  const r = await fetch(BASE + p, { redirect: 'manual' }); const html = await r.text();
  check(r.status === 404 && /noindex/.test(robots(html) ?? '') && !/http-equiv="refresh"|<script/i.test(html) && html.includes('href="/inventory"'), `${p}: missing file → 404 with a small noindex page and links`, `${r.status}`);
}
for (const p of ['/vehicle/%ZZ', '/%E0%A4%A', '/login/extra', '/signup/x/y', '/welcome/old', '/hi/auth/callback', '/hi/demo']) {
  const r = await fetch(BASE + p, { redirect: 'manual' });
  check(r.status === 404 && !r.headers.get('location') && /noindex/.test(r.headers.get('x-robots-tag') ?? ''), `${p}: 404, noindex, not redirected`, `${r.status} ${r.headers.get('location') ?? ''}`);
}
for (const p of ['/app', '/app/owner', '/app/customer/profile', '/login', '/signup', '/staff-login', '/verify', '/recover', '/reset-password', '/welcome', '/auth', '/auth/callback', '/demo', '/demo/x', '/app.html', '/404.html']) {
  const r = await fetch(BASE + p, { redirect: 'manual' });
  check(r.status === 200 && /noindex/.test(r.headers.get('x-robots-tag') ?? ''), `${p}: private page works and is noindex`, `${r.status} ${r.headers.get('x-robots-tag')}`);
}
const vj = JSON.parse(readFileSync('vercel.json', 'utf8'));
check(!(vj.redirects ?? []).some((r) => r.destination === '/' && /\*|\(/.test(r.source)), 'no catch-all redirect to the home page');

// the sitemap this branch will serve (the function's own code, run here against the live catalogue, read-only)
const { createClient } = await import('@supabase/supabase-js');
const keySrc = readFileSync('middleware.js', 'utf8');
const env = { SUPABASE_URL: keySrc.match(/https:\/\/[a-z]+\.supabase\.co/)[0], SUPABASE_ANON_KEY: keySrc.match(/sb_publishable_[\w-]+/)[0] };
let serve;
new Function('createClient', 'Deno', stripTypeScriptTypes(fnSrc).replace(/^import .*$/gm, '').replace(/^export /gm, ''))(createClient, { env: { get: (k) => env[k] }, serve: (f) => { serve = f; } });
const sm = await (await serve(new Request('https://x/functions/v1/sitemap?hi=path'))).text();
const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
const badLoc = [];
for (const l of locs) {
  const r = await get(l.slice(SITE.length) || '/');
  if (!l.startsWith(SITE) || r.status !== 200 || /noindex/.test(robots(r.html) ?? '') || /noindex/.test(r.headers.get('x-robots-tag') ?? '') || canon(r.html)?.replace(/\/$/, '') !== l.replace(/\/$/, '')) badLoc.push(`${l} (${r.status}, canonical ${canon(r.html)}, ${robots(r.html)})`);
}
check(locs.length > 20 && badLoc.length === 0, `sitemap: all ${locs.length} addresses answer 200, are indexable and are their own canonical`, badLoc.slice(0, 4).join(' | '));
const inMap = new Set(locs.map((l) => l.slice(SITE.length).replace(/\/$/, '')));
// pages that are empty today are left out on purpose: the website marks them noindex once it sees there is nothing to show
const { data: stockNow } = await createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, { auth: { persistSession: false } }).from('vehicles').select('*').neq('status', 'sold');
const mayBeEmpty = (p) => { const x = p.replace(/^\/hi/, ''); return x === '/parts' || x === '/reviews' || x === '/gallery' || VEHICLE_CATEGORIES.some((c) => x === `/vehicles/${c.slug}` && !inCategory(stockNow ?? [], c).length); };
const missing = indexable.filter((p) => !inMap.has(p === '/' ? '' : p) && !mayBeEmpty(p));
check(missing.length === 0 && new Set(locs).size === locs.length, `sitemap: every indexable page that has something to show is listed, none twice`, missing.join(', '));
check(!locs.some((l) => /\/(app|login|signup|staff-login|verify|recover|reset-password|welcome|auth|demo)(\/|$)|track/.test(l)), 'sitemap: no private page is listed');

// security headers: enforced on every page, and every inline handler of the built pages is allowed by its fingerprint
{
  const { createHash } = await import('node:crypto');
  for (const p of ['/', '/hi', '/contact', '/login', '/app/owner', '/nothing-here']) {
    const h = (await get(p)).headers, csp = h.get('content-security-policy') ?? '';
    const script = csp.match(/script-src ([^;]*)/)?.[1] ?? '';
    check(/default-src 'self'/.test(csp) && /object-src 'none'/.test(csp) && /frame-ancestors 'none'/.test(csp) && script && !/'unsafe-inline'|'unsafe-eval'|\*|(^| )(https?|data|blob):( |$)/.test(script) && !h.get('content-security-policy-report-only'), `${p}: content security policy is enforced`, csp.slice(0, 160));
    check(h.get('x-frame-options') === 'DENY' && h.get('x-content-type-options') === 'nosniff' && /max-age=63072000/.test(h.get('strict-transport-security') ?? '') && /camera=\(\)/.test(h.get('permissions-policy') ?? '') && !!h.get('cross-origin-opener-policy') && !!h.get('referrer-policy'), `${p}: security headers`);
  }
  const csp = (await get('/')).headers.get('content-security-policy') ?? ''; const page = readBuilt('/');
  const inline = [...page.matchAll(/\son[a-z]+="([^"]*)"/g)].map((m) => m[1]).concat([...page.matchAll(/<script(?![^>]*(?:src=|application\/(?:ld\+)?json))[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]));
  const unknown = [...new Set(inline)].filter((x) => !csp.includes(`'sha256-${createHash('sha256').update(x).digest('base64')}'`));
  check(unknown.length === 0, `inline code of the pages is allowed by its fingerprint (${new Set(inline).size})`, unknown.join(' | ').slice(0, 200));
  const st = await get('/.well-known/security.txt'); check(st.status === 200 && /^Contact: https:\/\/www\.lovewanshienterprises\.com\//m.test(st.html) && new Date(st.html.match(/^Expires: (.*)$/m)?.[1]) > new Date(), 'security.txt: contact, not expired');
}

// analytics: off, and no Measurement ID written anywhere, unless one is configured for the build
const built = readdirSync('dist/assets').filter((f) => f.endsWith('.js')).map((f) => readFileSync(`dist/assets/${f}`, 'utf8')).join('\n') + readBuilt('/');
if (!process.env.VITE_GA4_ID) check(!/["'`]G-[A-Z0-9]{6,12}["'`]/.test(built) && !/<script[^>]+googletagmanager/.test(built), 'analytics: no Measurement ID in the built website');

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
