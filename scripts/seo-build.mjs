// Runs at the end of `vite build` (see the seo-pages plugin in vite.config.ts), whatever build command is used.
//
// The site is a single-page app. Search engines can run JavaScript, but WhatsApp, Facebook, AI answer engines and
// many crawlers read only the first HTML response. This step writes one HTML file per public page, in English
// (dist/finance/index.html) and Hindi (dist/hi/finance/index.html). Each file is the normal app shell plus:
//   - that page's own title, description, robots rule, canonical address, hreflang links and sharing image
//   - a short plain-HTML summary of the page inside <div id="root"> (heading, description, key facts, business
//     address, phone, hours and links). React replaces it the moment the app starts, so visitors see the full page.
//   - a preload for that page's main image only (the home banner is preloaded on the home page only)
// Pages for vehicles, spare parts, finance partners and service categories come from the live catalogue.
// If the catalogue cannot be read, the fixed pages are still written and the build continues.
// dist/app.html is the plain shell used for every other address (dashboards, new vehicles added after this build…).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { existsSync, rmSync } from 'node:fs';
import { pageGraph } from '../src/lib/seo-schema.js';
import { VEHICLE_CATEGORIES, categoryFor, inCategory, photoSrcSet, usageText, vehiclePath } from '../src/lib/vehicle-url.js';
import { makeVehicleImages } from './vehicle-images.mjs';
import { FINANCE_PAGES, FINANCE_STEPS } from '../src/lib/finance-pages.js';
import { FAQ_FOR_PAGE, FAQ_GROUPS } from '../src/lib/faqs.js';
import { categoryLinks, relatedLinks, serviceNameHi } from '../src/lib/related-links.js';

const SEO = JSON.parse(readFileSync('src/lib/seo-routes.json', 'utf8'));
const SITE = SEO.site.url;
const NAME = SEO.site.name;
const NAME_HI = SEO.site.nameHi;
const DIST = 'dist';
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://hmvigwwbphxphrhbyjxn.supabase.co';
const KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_A9CzMEGrafFX8fnUwbtlXA_xj1Q1z9W';
let shell = readFileSync(join(DIST, 'index.html'), 'utf8');
// Optional Google Search Console HTML-tag verification: set GOOGLE_SITE_VERIFICATION (the code only, never invented here)
// in Vercel's Environment Variables. Domain (DNS TXT) verification needs no code and is preferred.
const GSC = (process.env.GOOGLE_SITE_VERIFICATION || '').trim();
if (/^[A-Za-z0-9_-]{20,80}$/.test(GSC)) shell = shell.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta name="google-site-verification" content="${GSC}" />`);

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// short brand suffix keeps titles inside what Google shows (about 60 characters)
const fullTitle = (t, hi) => (hi ? (t.includes('लववंशी') ? t : `${t} | ${SEO.site.shortNameHi}`) : (/lovewanshi/i.test(t) ? t : `${t} | ${SEO.site.shortName}`));
const abs = (src) => (!src ? `${SITE}${SEO.site.image}` : /^https?:\/\//.test(src) ? src : `${SITE}${src.startsWith('/') ? '' : '/'}${src}`);
const inr = (n) => '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const clip = (s, n = 300) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
const hiPath = (p) => (p === '/' ? '/hi' : `/hi${p}`);
const S = SEO.site;

// ---------------------------------------------------------------- the plain-HTML page summary
const NAV = {
  en: [['/inventory', 'Vehicles for sale'], ['/finance', 'Vehicle finance'], ['/service', 'Service centre'], ['/parts', 'Spare parts'], ['/gold-loan', 'Gold loan'], ['/faq', 'FAQ'], ['/about', 'About us'], ['/gallery', 'Photo gallery'], ['/reviews', 'Reviews'], ['/contact', 'Contact'], ['/terms', 'Terms']],
  hi: [['/inventory', 'बिक्री के लिए वाहन'], ['/finance', 'वाहन लोन'], ['/service', 'सर्विस सेंटर'], ['/parts', 'स्पेयर पार्ट्स'], ['/gold-loan', 'गोल्ड लोन'], ['/faq', 'अक्सर पूछे जाने वाले प्रश्न'], ['/about', 'हमारे बारे में'], ['/gallery', 'फोटो गैलरी'], ['/reviews', 'समीक्षाएँ'], ['/contact', 'संपर्क'], ['/terms', 'नियम और शर्तें']],
};
// who LOVEWANSHI is and what it does: the same text as the business data on the home page (seo-routes.json "about")
const ABOUT = { en: S.about, hi: S.aboutHi };
const L = {
  en: { addr: 'Address', phone: 'Phone / WhatsApp', hours: 'Opening hours', home: 'Home', loading: 'The full page is loading…', hoursText: S.hoursText, address: `${S.street}, ${S.locality}, ${S.region}, India` },
  hi: { addr: 'पता', phone: 'फ़ोन / व्हाट्सऐप', hours: 'खुलने का समय', home: 'होम', loading: 'पूरा पेज लोड हो रहा है…', hoursText: S.hoursTextHi, address: `${S.streetHi}, ${S.localityHi}, ${S.regionHi}, भारत` },
};
function summary({ lang, h1, description, facts = [], crumbs, links = [], faq = [], related = [], hero }) {
  const t = L[lang]; const p = (x) => (lang === 'hi' ? hiPath(x) : x);
  const tel = S.phone.replace(/\s+/g, '');
  const crumbHtml = crumbs?.length ? `<nav aria-label="Breadcrumb"><a href="${p('/')}">${t.home}</a>${crumbs.map(([n, href]) => ` › ${href ? `<a href="${esc(p(href))}">${esc(n)}</a>` : esc(n)}`).join('')}</nav>` : '';
  const factHtml = (facts?.length ? `<ul>${facts.map(([k, v]) => `<li><b>${esc(k)}:</b> ${esc(v)}</li>`).join('')}</ul>` : '')
    + (links?.length ? `<ul>${links.map(([label, href]) => `<li><a href="${esc(href)}">${esc(label)}</a></li>`).join('')}</ul>` : '')
    // questions and answers (src/lib/faqs.js) in the page's language
    + (faq?.length ? FAQ_GROUPS.filter((g) => faq.includes(g.id)).map((g) => `<h2>${esc(lang === 'hi' ? g.hi : g.en)}</h2><dl>${g.items.map((it) => { const [q, a] = lang === 'hi' ? it.hi : it.en; return `<dt>${esc(q)}</dt><dd>${esc(a)}${(it.links ?? []).map(([to, en, hiLabel]) => ` <a href="${esc(p(to))}">${esc(lang === 'hi' ? hiLabel : en)}</a>`).join('')}</dd>`; }).join('')}</dl>`).join('') : '');
  const linkNav = (label, list) => (list.length ? `\n        <nav aria-label="${label}"><b>${label}:</b> ${list.map(([to, en, hiLabel]) => `<a href="${esc(p(to))}">${esc(lang === 'hi' ? hiLabel : en)}</a>`).join(' · ')}</nav>` : '');
  return `<div class="seo-static">
      <header><a href="${p('/')}" class="seo-brand">${esc(lang === 'hi' ? NAME_HI : NAME)}</a></header>
      <main>${crumbHtml}${hero ? heroHtml(hero) : ''}
        <h1>${esc(h1)}</h1>
        <p>${esc(description)}</p>${factHtml}${linkNav(lang === 'hi' ? 'संबंधित पेज' : 'Related pages', related)}
        <p>${esc(ABOUT[lang])}</p>
        <address><b>${t.addr}:</b> ${esc(t.address)}<br><b>${t.phone}:</b> <a href="tel:${esc(tel)}">${esc(S.phone)}</a> · <a href="https://wa.me/${esc(S.whatsapp)}">WhatsApp</a> · <a href="mailto:${esc(S.email)}">${esc(S.email)}</a>${S.hoursConfirmed ? `<br><b>${t.hours}:</b> ${esc(t.hoursText)}` : ''}</address>
        <nav aria-label="Website">${NAV[lang].map(([href, label]) => `<a href="${p(href)}">${esc(label)}</a>`).join(' · ')}</nav>${linkNav(lang === 'hi' ? 'वाहन के प्रकार' : 'Vehicle types', categoryLinks())}
        <p class="seo-loading">${t.loading}</p>
      </main>
    </div>`;
}
// the page's main photo, shown at once in the plain-HTML version (same file and sizes as the page's preload, so it is
// downloaded only once and the app reuses it); the app replaces this version as soon as it starts
const SIZES_MAIN = '(min-width: 1024px) 760px, 100vw';
const SIZES_CARD = '(min-width: 1280px) 400px, (min-width: 640px) 50vw, 100vw';
const IMG_STYLE = 'display:block;width:100%;height:auto;border-radius:16px;margin:14px 0 4px';
function heroHtml(h) {
  if (h.sources) return `<picture>${h.sources.map((x) => `<source${x.media ? ` media="${x.media}"` : ''}${x.type ? ` type="${x.type}"` : ''} srcset="${esc(x.srcset)}">`).join('')}<img src="${esc(h.src)}" alt="${esc(h.alt)}" width="${h.w}" height="${h.h}" fetchpriority="high" decoding="async" style="${IMG_STYLE}${h.max ? `;max-width:${h.max}px;margin-left:auto;margin-right:auto` : ''}"></picture>`;
  return `<img src="${esc(h.src)}"${h.srcset ? ` srcset="${esc(h.srcset)}" sizes="${esc(h.sizes)}"` : ''} alt="${esc(h.alt)}" fetchpriority="high" decoding="async" style="${IMG_STYLE};aspect-ratio:16/10;object-fit:cover">`;
}
const HOME_HERO = { src: '/images/home-hd/showroom-m.webp', w: 1200, h: 603, alt: 'Cars for sale in front of the Lovewanshi Enterprises shop in Bawdikheda', sources: [
  { media: '(min-width: 1024px)', type: 'image/avif', srcset: '/images/home-hd/showroom.avif' }, { media: '(min-width: 1024px)', srcset: '/images/home-hd/showroom.webp' },
  { type: 'image/avif', srcset: '/images/home-hd/showroom-m.avif' }] };
const GOLD_HERO = { src: '/images/gold-jewellery.webp', w: 852, h: 1028, max: 300, alt: 'Gold necklace, earrings, bangles and a ring on an emerald display', sources: [{ type: 'image/avif', srcset: '/images/gold-jewellery.avif' }] };
const FIN_HERO = { src: '/images/finance-hero-mobile.webp', w: 1156, h: 540, alt: 'Lovewanshi showroom with a tractor, JCB, SUVs and a sedan', sources: [
  { media: '(min-width: 1024px)', type: 'image/avif', srcset: '/images/finance-hero.avif' }, { media: '(min-width: 1024px)', srcset: '/images/finance-hero.webp' },
  { type: 'image/avif', srcset: '/images/finance-hero-mobile.avif' }] };
// opening hours appear only once the owner has confirmed them (site.hoursConfirmed in seo-routes.json)
// shown only until the app starts; colours of the site (emerald text on ivory)
// side padding 16px = the app's own phone margin, so the main photo has the same size before and after the app starts
const STATIC_CSS = `<style>.seo-static{max-width:760px;margin:0 auto;padding:28px 16px 48px;font:16px/1.6 Georgia,'Times New Roman',serif;color:#1f2a26;background:#fbf8f1;min-height:100vh}.seo-static a{color:#073B32}.seo-static .seo-brand{font-weight:700;letter-spacing:.02em;text-decoration:none;font-size:18px}.seo-static h1{font-size:30px;line-height:1.15;color:#073B32;margin:22px 0 10px}.seo-static nav{font-size:14px;margin:10px 0}.seo-static address{font-style:normal;margin:14px 0}.seo-static ul{padding-left:20px;list-style:disc;margin:0 0 12px}.seo-static p{margin:0 0 12px}.seo-static h2{font-size:20px;color:#073B32;margin:18px 0 6px}.seo-static dt{font-weight:700;margin-top:8px}.seo-static dd{margin:0 0 6px}.seo-static .seo-loading{color:#6b726e;font-size:13px}</style>`;

// ---------------------------------------------------------------- one HTML file (English, plus Hindi when it has Hindi text)
const HERO_PRELOADS = /\s*<link rel="preload" as="image"(?: type="image\/avif")? href="\/images\/home-hd\/showroom(?:-m)?\.(?:webp|avif)"[^>]*\/>/g;
// each page's own code (its route file and what it imports), preloaded in its HTML so it downloads together with the
// main code instead of after it (vite manifest; the manifest file is removed at the end of this script)
const MANIFEST_FILE = join(DIST, '.vite', 'manifest.json');
const manifest = existsSync(MANIFEST_FILE) ? JSON.parse(readFileSync(MANIFEST_FILE, 'utf8')) : {};
const entryChunks = new Set();
(function walk(key) { const c = manifest[key]; if (!c || entryChunks.has(c.file)) return; entryChunks.add(c.file); (c.imports ?? []).forEach(walk); })('index.html');
function routeCode(src) {
  const out = new Set();
  (function walk(key) { const c = manifest[key]; if (!c || out.has(c.file) || entryChunks.has(c.file)) return; out.add(c.file); (c.imports ?? []).forEach(walk); })(src);
  return [...out];
}
const ROUTE_SRC = (path) => (path === '/' ? null
  : path.startsWith('/vehicle/') ? 'src/pages/site/VehicleDetail.tsx' : path.startsWith('/vehicles/') ? 'src/pages/site/VehicleCategory.tsx'
  : path.startsWith('/finance/') ? 'src/pages/site/FinanceTopic.tsx' : path.startsWith('/finance-partners') ? 'src/pages/site/partners/FinancePartners.tsx'
  : path.startsWith('/service/') && !['/service/book', '/service/track'].includes(path) ? 'src/pages/site/service/ServiceCategory.tsx'
  : path.startsWith('/parts') ? 'src/pages/site/service/Parts.tsx'
  : ({ '/inventory': 'src/pages/site/Inventory.tsx', '/finance': 'src/pages/site/Finance.tsx', '/gold-loan': 'src/pages/site/GoldLoan.tsx', '/service': 'src/pages/site/service/ServiceHome.tsx',
    '/service/book': 'src/pages/site/service/ServiceBook.tsx', '/service/track': 'src/pages/site/service/ServiceTrack.tsx', '/contact': 'src/pages/site/Contact.tsx', '/faq': 'src/pages/site/Faq.tsx', '/about': 'src/pages/site/About.tsx', '/terms': 'src/pages/site/Terms.tsx',
    '/reviews': 'src/pages/site/Reviews.tsx', '/gallery': 'src/pages/site/Gallery.tsx', '/privacy': 'src/pages/site/Privacy.tsx' })[path] ?? null);

// the vehicles a page shows, in its HTML, so the app can draw them before the database answers (src/services/live.ts bootVehicles)
// list pages need no descriptions (cards do not show them; the live data brings them a moment later)
const bootScript = (rows, full) => (rows?.length ? `<script id="lw-vehicles" type="application/json">${JSON.stringify(full ? rows : rows.map((r) => ({ ...r, description: '' }))).replace(/</g, '\\u003c')}</script>` : '');
function page({ path, title, description, image, noindex, jsonLd, hi, h1, facts, crumbs, preload, links, faq, hero, boot }) {
  const langs = hi && !noindex ? ['en', 'hi'] : ['en'];
  for (const lang of langs) {
    const inHi = lang === 'hi';
    const t = esc(fullTitle(inHi ? hi.title : title, inHi)); const dRaw = inHi ? hi.description : description; const d = esc(clip(dRaw)); const img = esc(abs(image));
    const ownPath = inHi ? hiPath(path) : path;
    const url = `${SITE}${ownPath}`;
    let html = shell
      .replace(/<html lang="[^"]*">/, `<html lang="${lang}">`)
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${t}</title>`)
      .replace(/(<meta name="description" content=")[^"]*(")/, `$1${d}$2`)
      .replace(/(<meta name="robots" content=")[^"]*(")/, `$1${noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}$2`)
      .replace(/(<meta property="og:locale" content=")[^"]*(")/, `$1${inHi ? 'hi_IN' : 'en_IN'}$2`)
      .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${t}$2`)
      .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${d}$2`)
      .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${esc(url)}$2`)
      .replace(/(<meta property="og:image" content=")[^"]*(")/, `$1${img}$2`)
      .replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${t}$2`)
      .replace(/(<meta name="twitter:description" content=")[^"]*(")/, `$1${d}$2`)
      .replace(/(<meta name="twitter:image" content=")[^"]*(")/, `$1${img}$2`);
    // pages hidden from Google carry no canonical; every other page points to itself in its own language
    html = noindex ? html.replace(/\s*<link rel="canonical" href="[^"]*" \/>/, '') : html.replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${esc(url)}$2`);
    if (hi && !noindex) {
      const en = `${SITE}${path}`; const h = `${SITE}${hiPath(path)}`;
      const alt = [['en', en], ['hi', h], ['x-default', en]].map(([l, href]) => `    <link rel="alternate" hreflang="${l}" href="${esc(href)}" />`).join('\n');
      html = html.replace('</head>', `${alt}\n  </head>`);
    }
    // the home banner is preloaded on the home page only; other pages preload their own main image (if any)
    if (path !== '/') html = html.replace(HERO_PRELOADS, '');
    if (preload?.length) html = html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n${preload.map((x) => `    <link rel="preload" as="image"${x.type ? ` type="${x.type}"` : ''} href="${esc(x.href)}"${x.srcset ? ` imagesrcset="${esc(x.srcset)}" imagesizes="${esc(x.sizes ?? '100vw')}"` : ''} fetchpriority="high"${x.media ? ` media="${esc(x.media)}"` : ''} />`).join('\n')}`);
    if (image) html = html.replace(/\s*<meta property="og:image:(width|height)" content="[^"]*" \/>/g, ''); // not the 1200×630 default
    html = html.replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '');
    const ld = typeof jsonLd === 'function' ? jsonLd(lang) : jsonLd;
    if (ld && !noindex) html = html.replace('</head>', `    <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n  </head>`);
    if (!noindex) {
      html = html.replace('</head>', `    ${STATIC_CSS}\n  </head>`)
        .replace('<div id="root"></div>', `<div id="root">${summary({ lang, h1: (inHi ? hi.h1 : h1) || (inHi ? hi.title : title), description: dRaw, facts: inHi ? hi.facts : facts, crumbs: inHi ? hi.crumbs : crumbs, links: inHi ? hi.links : links, faq, hero, related: relatedLinks(path, boot?.[0]) })}</div>`);
    }
    if (boot?.length && !noindex) html = html.replace('</body>', `  ${bootScript(boot, path.startsWith('/vehicle/'))}\n  </body>`);
    const code = ROUTE_SRC(path) ? routeCode(ROUTE_SRC(path)) : [];
    if (code.length) html = html.replace('</head>', `${code.map((f) => `    <link rel="modulepreload" crossorigin href="/${f}">`).join('\n')}\n  </head>`);
    const file = ownPath === '/' ? join(DIST, 'index.html') : join(DIST, ownPath.slice(1), 'index.html');
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, html);
  }
}

// dist/app.html: the plain shell for every address without its own file (dashboards, sign-in redirects,
// vehicles added after this build). No canonical, no page summary, no business data, no banner preload:
// the app sets the right tags when the page opens.
writeFileSync(join(DIST, 'app.html'), shell
  .replace(HERO_PRELOADS, '')
  .replace(/\s*<link rel="canonical" href="[^"]*" \/>/, '')
  .replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '')
  .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(NAME)}</title>`));

// dist/404.html: Vercel shows it, with status 404, when a file address does not exist (/old-photo.jpg, /anything.php).
// Other unknown addresses are answered by middleware.js.
writeFileSync(join(DIST, '404.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>Page not found | ${esc(NAME)}</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#FAF8F2;color:#202522;font-family:Georgia,serif;text-align:center;padding:24px;box-sizing:border-box}a{color:#073B32;margin:0 8px;line-height:2.2}</style></head>
<body><main><h1>Page not found</h1><p lang="hi">पेज नहीं मिला</p><p><a href="/">Home</a> <a href="/inventory">Vehicles for sale</a> <a href="/contact">Contact</a> <a href="/hi" lang="hi">हिंदी</a></p></main></body></html>
`);

async function get(pathAndQuery, body) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${pathAndQuery}`, {
    method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(20000),
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error(`${pathAndQuery}: HTTP ${r.status}`);
  return r.json();
}
const safe = async (label, fn) => { try { return await fn(); } catch (e) { console.warn(`[seo] ${label} not read (${e.message}) — continuing without it`); return []; } };

const CAT = { tractor: 'Tractor', car: 'Car', pickup: 'Loading Vehicle', jcb: 'JCB / Backhoe loader', harvester: 'Harvester', matador: 'Matador' };
const CAT_HI = { tractor: 'ट्रैक्टर', car: 'कार', pickup: 'लोडिंग वाहन', jcb: 'जेसीबी', harvester: 'हार्वेस्टर', matador: 'मेटाडोर' };

// live catalogue (read first: the inventory page preloads its first photo)
const [vehicles, partners, categories, parts] = await Promise.all([
  safe('vehicles', () => get('vehicles?select=*&status=neq.sold&order=listed_at.desc&limit=1000')),
  safe('finance partners', () => get('rpc/finance_directory', { p_slug: null })),
  safe('service categories', () => get('service_categories?select=slug,name,tagline,description,image_url,updated_at&published=eq.true')),
  safe('spare parts', () => get('spare_parts?select=id,name,brand,sku,images,stock_status,updated_at&published=eq.true&limit=2000')),
]);
const firstPhoto = vehicles.find((v) => v.photo_urls?.length)?.photo_urls[0];
// smaller copies of the vehicle photos (dist/vimg/…); originals in storage are never changed
await makeVehicleImages(vehicles);

// fixed pages
const PRELOAD = {
  // pages whose main photo is in their plain-HTML version need no separate preload (it would download the photo twice)
};
let written = 0;
const ALL = { ...SEO.routes, ...SEO.extra };
const crumbName = (m, lang) => (lang === 'hi' ? m.hi?.crumb : null) ?? m.crumb ?? m.title.split(' — ')[0];
for (const [path, m] of Object.entries(ALL)) {
  const parent = m.parent ? ALL[m.parent] : null;
  const crumbsFor = (lang) => (path === '/' ? null : [...(parent ? [[crumbName(parent, lang), m.parent]] : []), [crumbName(m, lang)]]);
  const inv = path === '/inventory';
  const fin = path === '/finance' || path === '/gold-loan';
  const finLinks = (lang) => [...FINANCE_PAGES.map((f) => [lang === 'hi' ? f.hi.h1 : f.en.h1, `${lang === 'hi' ? '/hi' : ''}/finance/${f.slug}`]),
    [lang === 'hi' ? 'गोल्ड लोन सहायता' : 'Gold loan assistance', `${lang === 'hi' ? '/hi' : ''}/gold-loan`]];
  const invLinks = (lang) => [...VEHICLE_CATEGORIES.filter((c) => !c.condition).map((c) => [lang === 'hi' ? c.hi.name : c.en.name, `${lang === 'hi' ? '/hi' : ''}/vehicles/${c.slug}`]),
    ...vehicles.slice(0, 30).map((v) => [`${v.brand} ${v.model} — ${inr(v.price)}`, `${lang === 'hi' ? '/hi' : ''}${vehiclePath(v)}`])];
  // the lender list is kept out of Google while it names any lender that is not a confirmed partner
  const hidden = m.noindex || (path === '/finance-partners' && (!partners.length || partners.some((p) => !p.official_partner)));
  page({ path, title: m.title, description: m.description, noindex: hidden, crumbs: crumbsFor('en'), faq: path === '/faq' ? FAQ_GROUPS.map((g) => g.id) : FAQ_FOR_PAGE[path], preload: PRELOAD[path],
    boot: path === '/' ? vehicles.slice(0, 8) : path === '/inventory' ? vehicles.slice(0, 24) : undefined,
    hero: path === '/' ? HOME_HERO : path === '/finance' ? FIN_HERO : path === '/gold-loan' ? GOLD_HERO : path === '/inventory' && firstPhoto ? { src: firstPhoto, srcset: photoSrcSet(firstPhoto), sizes: SIZES_CARD, alt: 'Vehicle for sale at LOVEWANSHI' } : undefined, links: inv ? invLinks('en') : fin ? finLinks('en') : undefined,
    h1: path === '/' ? NAME : m.title.split(' – ')[0].split(' — ')[0],
    hi: m.hi ? { ...m.hi, crumbs: crumbsFor('hi'), links: inv ? invLinks('hi') : fin ? finLinks('hi') : undefined, h1: path === '/' ? NAME_HI : m.hi.title.split(' – ')[0].split(' — ')[0] } : null,
    jsonLd: (lang) => pageGraph({ site: S, path, lang, title: lang === 'hi' ? m.hi.title : m.title, description: lang === 'hi' ? m.hi.description : m.description, type: m.type, crumbs: crumbsFor(lang), service: m.service }) });
  written++;
}

const graph = (path, title, description, crumbs, extra = {}) => (lang) => pageGraph({ site: S, path, lang, title: lang === 'hi' ? extra.hiTitle ?? title : title,
  description: lang === 'hi' ? extra.hiDescription ?? description : description, crumbs: lang === 'hi' ? extra.hiCrumbs ?? crumbs : crumbs, type: extra.type, image: extra.image,
  service: extra.service, extra: extra.nodes ?? [] });

for (const v of vehicles) {
  v.usage = usageText(v.usage);
  const kind = CAT[v.category] ?? v.category; const kindHi = CAT_HI[v.category] ?? kind;
  // the model text sometimes already contains the year ("605 NOVO 2025"): do not repeat it
  const name = String(v.model).includes(String(v.year)) ? `${v.brand} ${v.model}` : `${v.year} ${v.brand} ${v.model}`;
  const cond = v.condition === 'new' ? 'New' : 'Used'; const condHi = v.condition === 'new' ? 'नया' : 'पुराना';
  const photo = (v.photo_urls ?? [])[0] ?? null;
  // listings saved before the wording fix carry an automatic "Certified pre-owned" text: not a verified claim
  const desc = (v.description || '').replace(/^Certified pre-owned\b/i, 'Used') || `${cond} ${name} ${kind.toLowerCase()} in ${v.location}.`;
  const facts = [['Price', inr(v.price)], ['Condition', cond], ['Year', String(v.year)], ['Location', `${v.location}, Madhya Pradesh`], ...(v.fuel ? [['Fuel', v.fuel]] : []), ...(v.power ? [['Power', v.power]] : []), ...(v.usage && v.condition === 'used' ? [['Usage', v.usage]] : []), ['Status', v.status === 'reserved' ? 'Reserved' : 'Available']];
  const factsHi = [['कीमत', inr(v.price)], ['स्थिति', condHi], ['साल', String(v.year)], ['जगह', `${v.location}, मध्य प्रदेश`], ...(v.fuel ? [['ईंधन', v.fuel]] : []), ...(v.power ? [['पावर', v.power]] : []), ['उपलब्धता', v.status === 'reserved' ? 'रिज़र्व' : 'उपलब्ध']];
  const path = vehiclePath(v); const cp = categoryFor(v);
  // Product data only when the listing has a real price and at least one real photo (sold vehicles are not built at all)
  const productOk = v.price > 0 && (v.photo_urls?.length ?? 0) > 0;
  const crumbs = [['Vehicles for sale', '/inventory'], ...(cp ? [[cp.en.crumb, `/vehicles/${cp.slug}`]] : []), [name]];
  const crumbsHi = [['बिक्री के लिए वाहन', '/inventory'], ...(cp ? [[cp.hi.crumb, `/vehicles/${cp.slug}`]] : []), [name]];
  const product = { '@type': 'Product', '@id': `${SITE}${path}#product`, name, category: kind, brand: { '@type': 'Brand', name: v.brand }, model: v.model, description: desc,
    ...(v.photo_urls?.length ? { image: v.photo_urls } : {}),
    offers: { '@type': 'Offer', price: v.price, priceCurrency: 'INR', url: `${SITE}${path}`,
      availability: v.status === 'reserved' ? 'https://schema.org/LimitedAvailability' : 'https://schema.org/InStock',
      itemCondition: v.condition === 'new' ? 'https://schema.org/NewCondition' : 'https://schema.org/UsedCondition', seller: { '@id': `${SITE}/#business` } } };
  page({
    path, image: photo,
    boot: [v, ...vehicles.filter((x) => x.category === v.category && x.id !== v.id).slice(0, 3)],
    hero: photo ? { src: photo, srcset: photoSrcSet(photo), sizes: SIZES_MAIN, alt: `${cond} ${name} ${kind.toLowerCase()} – photo 1 of ${v.photo_urls.length}` } : undefined,
    title: `${name} — ${cond} ${kind} for Sale in ${v.location}`, h1: `${cond} ${name} ${kind.toLowerCase()} for sale`,
    description: `${cond} ${name} ${kind.toLowerCase()} at ${inr(v.price)} in ${v.location}, Madhya Pradesh.${v.fuel ? ` ${v.fuel}` : ''}${v.power ? `, ${v.power}` : ''}${v.usage && v.condition === 'used' ? `, ${v.usage}` : ''}. Photos, details and finance help at LOVEWANSHI.`,
    facts, crumbs,
    hi: { title: `${name} — ${condHi} ${kindHi} बिक्री के लिए, ${v.location}`, h1: `${condHi} ${name} ${kindHi} बिक्री के लिए`,
      description: `${v.location}, मध्य प्रदेश में ${inr(v.price)} में ${condHi} ${name} ${kindHi}।${v.fuel ? ` ${v.fuel}` : ''}${v.power ? `, ${v.power}` : ''}। फोटो, पूरी जानकारी और लोन सहायता — लववंशी।`,
      facts: factsHi, crumbs: crumbsHi },
    jsonLd: graph(path, name, desc, crumbs, { type: 'ItemPage', image: photo, hiTitle: name, hiCrumbs: crumbsHi, nodes: productOk ? [product] : [] }),
  });
  written++;
}
// vehicle category landing pages (/vehicles/tractors …). The HTML is always indexable: the app adds noindex while a
// category is empty, and the live sitemap lists only categories with stock, so new stock is never hidden by an old build.
for (const c of VEHICLE_CATEGORIES) {
  const items = vehicles.filter((v) => inCategory(c, v));
  const path = `/vehicles/${c.slug}`;
  const list = (lang) => items.slice(0, 30).map((v) => [`${v.brand} ${v.model} — ${inr(v.price)}`, `${lang === 'hi' ? '/hi' : ''}${vehiclePath(v)}`]);
  page({ path, title: c.en.title, h1: c.en.h1, description: c.en.description, crumbs: [['Vehicles for sale', '/inventory'], [c.en.crumb]], faq: FAQ_FOR_PAGE[path],
    facts: [['In stock now', String(items.length)]], links: list('en'),
    boot: items.slice(0, 24),
    hero: items[0]?.photo_urls?.[0] ? { src: items[0].photo_urls[0], srcset: photoSrcSet(items[0].photo_urls[0]), sizes: SIZES_CARD, alt: `${items[0].brand} ${items[0].model}` } : undefined,
    hi: { title: c.hi.title, h1: c.hi.h1, description: c.hi.description, crumbs: [['बिक्री के लिए वाहन', '/inventory'], [c.hi.crumb]], facts: [['अभी उपलब्ध', String(items.length)]], links: list('hi') },
    jsonLd: graph(path, c.en.h1, c.en.description, [['Vehicles for sale', '/inventory'], [c.en.crumb]], { type: 'CollectionPage', hiTitle: c.hi.h1, hiDescription: c.hi.description, hiCrumbs: [['बिक्री के लिए वाहन', '/inventory'], [c.hi.crumb]],
      nodes: items.length ? [{ '@type': 'ItemList', '@id': `${SITE}${path}#list`, numberOfItems: items.length, itemListElement: items.slice(0, 30).map((v, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}${vehiclePath(v)}`, name: `${v.brand} ${v.model}` })) }] : [] }) });
  written++;
}
// finance help pages (/finance/tractor-loan …): what LOVEWANSHI does, the 4-step process, documents; no rates or lender names
for (const f of FINANCE_PAGES) {
  const path = `/finance/${f.slug}`;
  const crumbs = [['Vehicle finance', '/finance'], [f.en.crumb]]; const crumbsHi = [['वाहन लोन', '/finance'], [f.hi.crumb]];
  const stockLinks = (lang) => VEHICLE_CATEGORIES.filter((c) => f.vehicles.includes(c.slug)).map((c) => [lang === 'hi' ? c.hi.name : c.en.name, `${lang === 'hi' ? '/hi' : ''}/vehicles/${c.slug}`]);
  page({ path, title: f.en.title, h1: f.en.h1, description: f.en.description, crumbs,
    facts: [...f.en.points.map((x) => ['We help with', x]), ...FINANCE_STEPS.en.map(([h, d], i) => [`Step ${i + 1}: ${h}`, d])], links: stockLinks('en'),
    hi: { title: f.hi.title, h1: f.hi.h1, description: f.hi.description, crumbs: crumbsHi,
      facts: [...f.hi.points.map((x) => ['हम मदद करते हैं', x]), ...FINANCE_STEPS.hi.map(([h, d], i) => [`चरण ${i + 1}: ${h}`, d])], links: stockLinks('hi') },
    jsonLd: graph(path, f.en.h1, f.en.description, crumbs, { hiTitle: f.hi.h1, hiDescription: f.hi.description, hiCrumbs: crumbsHi,
      service: { name: `${f.en.name} assistance`, serviceType: 'Loan application assistance (LOVEWANSHI is not a lender)' } }) });
  written++;
}
const TYPE = { private_bank: 'Private bank', public_bank: 'Public sector bank', small_finance_bank: 'Small finance bank', nbfc: 'NBFC' };
for (const p of partners) {
  if (!p.slug) continue;
  // transparency: a lender is a "partner" only when the owner has confirmed it (official_partner);
  // a lender that is not a confirmed partner is kept out of Google
  const official = !!p.official_partner;
  const type = TYPE[p.company_type] ? ` (${TYPE[p.company_type]})` : '';
  const desc = official
    ? `${p.display_name}${type} — vehicle finance through LOVEWANSHI ENTERPRISES AND AUTO DEALER, Bawdikheda (MP). Eligibility, rates and terms are decided by the lender.`
    : `${p.display_name}${type} — information about vehicle loans and how LOVEWANSHI, Bawdikheda (MP) can help you enquire. Partnership not yet confirmed; the lender decides eligibility, rates and terms.`;
  const descHi = official
    ? `${p.display_name} — लववंशी एंटरप्राइजेज एंड ऑटो डीलर के माध्यम से उपलब्ध लोन विकल्प। पात्रता, ब्याज दर और शर्तें बैंक/कंपनी तय करती है।`
    : `${p.display_name} — वाहन लोन की जानकारी और लववंशी, बावड़ीखेड़ा से पूछताछ में मदद। साझेदारी अभी पुष्ट नहीं; पात्रता, ब्याज दर और शर्तें बैंक/कंपनी तय करती है।`;
  const crumbs = [['Banks & finance companies', '/finance-partners'], [p.display_name]]; const crumbsHi = [['बैंक और फाइनेंस कंपनियाँ', '/finance-partners'], [p.display_name]];
  page({ path: `/finance-partners/${p.slug}`, image: p.logo_url, title: `${p.display_name} — ${official ? 'Vehicle Finance Partner' : 'Vehicle Loan Information'}`, h1: p.display_name,
    noindex: !official, description: desc, crumbs,
    hi: { title: `${p.display_name} — ${official ? 'वाहन लोन पार्टनर' : 'वाहन लोन जानकारी'}`, h1: p.display_name, description: descHi, crumbs: crumbsHi },
    jsonLd: graph(`/finance-partners/${p.slug}`, p.display_name, `Vehicle loan information: ${p.display_name}.`, crumbs, { hiTitle: p.display_name, hiCrumbs: crumbsHi }) });
  written++;
}
for (const c of categories) {
  // a very short text in the catalogue (e.g. "Tractors service") is replaced by a useful description
  const own = c.description || c.tagline || '';
  const desc = own.length >= 70 ? own.slice(0, 300) : `Servicing and repairs for ${c.name.toLowerCase()} at the LOVEWANSHI service centre, Bawdikheda (MP): periodic service, repairs and spare parts. Book online and track your booking.`;
  const crumbs = [['Service centre', '/service'], [c.name]]; const nameHi = serviceNameHi(c.slug, c.name); const crumbsHi = [['सर्विस सेंटर', '/service'], [nameHi]];
  page({ path: `/service/${c.slug}`, image: c.image_url, title: `${c.name} Service & Repair`, h1: `${c.name} service & repair`, description: desc, crumbs,
    hi: { title: `${nameHi} सर्विस और रिपेयर`, h1: `${nameHi} सर्विस और रिपेयर`, description: `लववंशी सर्विस सेंटर, बावड़ीखेड़ा (म.प्र.) में ${nameHi} की सर्विस और रिपेयर: नियमित सर्विस, रिपेयर और स्पेयर पार्ट्स। ऑनलाइन बुक करें और अपनी बुकिंग ट्रैक करें।`, crumbs: crumbsHi },
    jsonLd: graph(`/service/${c.slug}`, `${c.name} service & repair`, desc, crumbs, { image: c.image_url, hiTitle: `${nameHi} सर्विस और रिपेयर`, hiCrumbs: crumbsHi, service: { name: `${c.name} service and repair`, serviceType: 'Vehicle servicing and repair' } }) });
  written++;
}
for (const p of parts) {
  const nm = `${p.name}${p.brand ? ` (${p.brand})` : ''}`;
  const crumbs = [['Spare parts', '/parts'], [p.name]]; const crumbsHi = [['स्पेयर पार्ट्स', '/parts'], [p.name]];
  page({ path: `/parts/${p.id}`, image: (p.images ?? [])[0] ?? null, title: `${nm} — Spare Part`, h1: nm,
    description: `${p.name}${p.brand ? ` by ${p.brand}` : ''}${p.sku ? `, part no. ${p.sku}` : ''}. ${p.stock_status === 'out-of-stock' ? 'Ask for availability' : 'Available'} at the LOVEWANSHI parts desk, Bawdikheda (MP).`,
    crumbs, hi: { title: `${nm} — स्पेयर पार्ट`, h1: nm, description: `${p.name}${p.brand ? `, ${p.brand}` : ''}${p.sku ? `, पार्ट नंबर ${p.sku}` : ''}। लववंशी पार्ट्स डेस्क, बावड़ीखेड़ा (म.प्र.) पर ${p.stock_status === 'out-of-stock' ? 'उपलब्धता पूछें' : 'उपलब्ध'}।`, crumbs: crumbsHi },
    jsonLd: graph(`/parts/${p.id}`, p.name, `${p.name}${p.brand ? ` by ${p.brand}` : ''} at the LOVEWANSHI parts desk, Bawdikheda (MP).`, crumbs, { type: 'ItemPage', image: (p.images ?? [])[0] ?? null, hiTitle: p.name, hiCrumbs: crumbsHi }) });
  written++;
}

// The sitemap itself is served live (Edge Function `sitemap`, proxied at /sitemap.xml by vercel.json),
// so it includes vehicles added after this build.
console.log(`[seo] ${written} pages written in English and Hindi · ${vehicles.length} vehicles · ${partners.length} partners · ${categories.length} service categories · ${parts.length} parts`);

// the build manifest was only needed above
if (existsSync(join(DIST, '.vite'))) rmSync(join(DIST, '.vite'), { recursive: true, force: true });
