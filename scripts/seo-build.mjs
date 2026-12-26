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
const fullTitle = (t, hi) => (hi ? (t.includes('लववंशी') ? t : `${t} | ${NAME_HI}`) : (/lovewanshi/i.test(t) ? t : `${t} | ${NAME}`));
const abs = (src) => (!src ? `${SITE}${SEO.site.image}` : /^https?:\/\//.test(src) ? src : `${SITE}${src.startsWith('/') ? '' : '/'}${src}`);
const inr = (n) => '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const clip = (s, n = 300) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
const hiPath = (p) => (p === '/' ? '/hi' : `/hi${p}`);
const S = SEO.site;

// ---------------------------------------------------------------- the plain-HTML page summary
const NAV = {
  en: [['/inventory', 'Vehicles for sale'], ['/finance', 'Vehicle finance'], ['/service', 'Service centre'], ['/parts', 'Spare parts'], ['/gold-loan', 'Gold loan'], ['/finance-partners', 'Finance partners'], ['/reviews', 'Reviews'], ['/contact', 'Contact']],
  hi: [['/inventory', 'बिक्री के लिए वाहन'], ['/finance', 'वाहन लोन'], ['/service', 'सर्विस सेंटर'], ['/parts', 'स्पेयर पार्ट्स'], ['/gold-loan', 'गोल्ड लोन'], ['/finance-partners', 'फाइनेंस पार्टनर'], ['/reviews', 'समीक्षाएँ'], ['/contact', 'संपर्क']],
};
const ABOUT = {
  en: `${NAME} is a vehicle dealer on ${S.street}, ${S.locality}, ${S.region}. New and used tractors, cars, pickups, JCB and construction equipment, harvesters and matadors; vehicle finance assistance through banks and finance companies; a vehicle service centre, spare parts and gold-loan assistance.`,
  hi: `${NAME_HI} — ${S.streetHi}, ${S.localityHi}, ${S.regionHi} में वाहन डीलर। नए और पुराने ट्रैक्टर, कार, पिकअप, जेसीबी, हार्वेस्टर और मेटाडोर; बैंकों और फाइनेंस कंपनियों के माध्यम से वाहन लोन सहायता; सर्विस सेंटर, स्पेयर पार्ट्स और गोल्ड लोन सहायता।`,
};
const L = {
  en: { addr: 'Address', phone: 'Phone / WhatsApp', hours: 'Opening hours', home: 'Home', loading: 'The full page is loading…', hoursText: S.hoursText, address: `${S.street}, ${S.locality}, ${S.region}, India` },
  hi: { addr: 'पता', phone: 'फ़ोन / व्हाट्सऐप', hours: 'खुलने का समय', home: 'होम', loading: 'पूरा पेज लोड हो रहा है…', hoursText: S.hoursTextHi, address: `${S.streetHi}, ${S.localityHi}, ${S.regionHi}, भारत` },
};
function summary({ lang, h1, description, facts = [], crumbs }) {
  const t = L[lang]; const p = (x) => (lang === 'hi' ? hiPath(x) : x);
  const tel = S.phone.replace(/\s+/g, '');
  const crumbHtml = crumbs?.length ? `<nav aria-label="Breadcrumb"><a href="${p('/')}">${t.home}</a>${crumbs.map(([n, href]) => ` › ${href ? `<a href="${esc(p(href))}">${esc(n)}</a>` : esc(n)}`).join('')}</nav>` : '';
  const factHtml = facts?.length ? `<ul>${facts.map(([k, v]) => `<li><b>${esc(k)}:</b> ${esc(v)}</li>`).join('')}</ul>` : '';
  return `<div class="seo-static">
      <header><a href="${p('/')}" class="seo-brand">${esc(lang === 'hi' ? NAME_HI : NAME)}</a></header>
      <main>${crumbHtml}
        <h1>${esc(h1)}</h1>
        <p>${esc(description)}</p>${factHtml}
        <p>${esc(ABOUT[lang])}</p>
        <address><b>${t.addr}:</b> ${esc(t.address)}<br><b>${t.phone}:</b> <a href="tel:${esc(tel)}">${esc(S.phone)}</a> · <a href="https://wa.me/${esc(S.whatsapp)}">WhatsApp</a> · <a href="mailto:${esc(S.email)}">${esc(S.email)}</a><br><b>${t.hours}:</b> ${esc(t.hoursText)}</address>
        <nav aria-label="Website">${NAV[lang].map(([href, label]) => `<a href="${p(href)}">${esc(label)}</a>`).join(' · ')}</nav>
        <p class="seo-loading">${t.loading}</p>
      </main>
    </div>`;
}
// shown only until the app starts; colours of the site (emerald text on ivory)
const STATIC_CSS = `<style>.seo-static{max-width:760px;margin:0 auto;padding:28px 20px 48px;font:16px/1.6 Georgia,'Times New Roman',serif;color:#1f2a26;background:#fbf8f1;min-height:100vh}.seo-static a{color:#073B32}.seo-static .seo-brand{font-weight:700;letter-spacing:.02em;text-decoration:none;font-size:18px}.seo-static h1{font-size:30px;line-height:1.15;color:#073B32;margin:22px 0 10px}.seo-static nav{font-size:14px;margin:10px 0}.seo-static address{font-style:normal;margin:14px 0}.seo-static ul{padding-left:20px;list-style:disc;margin:0 0 12px}.seo-static p{margin:0 0 12px}.seo-static .seo-loading{color:#6b726e;font-size:13px}</style>`;

// ---------------------------------------------------------------- one HTML file (English, plus Hindi when it has Hindi text)
const HERO_PRELOADS = /\s*<link rel="preload" as="image" href="\/images\/hero-banner(?:-mobile)?\.webp"[^>]*\/>/g;
function page({ path, title, description, image, noindex, jsonLd, hi, h1, facts, crumbs, preload }) {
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
    if (preload?.length) html = html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n${preload.map((x) => `    <link rel="preload" as="image" href="${esc(x.href)}" fetchpriority="high"${x.media ? ` media="${esc(x.media)}"` : ''} />`).join('\n')}`);
    if (image) html = html.replace(/\s*<meta property="og:image:(width|height)" content="[^"]*" \/>/g, ''); // not the 1200×630 default
    html = html.replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '');
    if (jsonLd) html = html.replace('</head>', `    <script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>\n  </head>`);
    if (!noindex) {
      html = html.replace('</head>', `    ${STATIC_CSS}\n  </head>`)
        .replace('<div id="root"></div>', `<div id="root">${summary({ lang, h1: (inHi ? hi.h1 : h1) || (inHi ? hi.title : title), description: dRaw, facts: inHi ? hi.facts : facts, crumbs: inHi ? hi.crumbs : crumbs })}</div>`);
    }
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

async function get(pathAndQuery, body) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${pathAndQuery}`, {
    method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(20000),
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error(`${pathAndQuery}: HTTP ${r.status}`);
  return r.json();
}
const safe = async (label, fn) => { try { return await fn(); } catch (e) { console.warn(`[seo] ${label} not read (${e.message}) — continuing without it`); return []; } };

const business = {
  '@context': 'https://schema.org', '@type': 'AutoDealer', '@id': `${SITE}/#business`, name: NAME, url: `${SITE}/`,
  image: abs(SEO.site.image), logo: `${SITE}/brand/icon-512.png`, telephone: SEO.site.phone, email: SEO.site.email,
  address: { '@type': 'PostalAddress', streetAddress: SEO.site.street, addressLocality: SEO.site.locality, addressRegion: SEO.site.region, addressCountry: SEO.site.country },
  areaServed: SEO.site.region,
};
const crumbsLd = (items) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE}${p}` })) });
const CAT = { tractor: 'Tractor', car: 'Car', pickup: 'Pickup', jcb: 'JCB / Backhoe loader', harvester: 'Harvester', matador: 'Matador' };
const CAT_HI = { tractor: 'ट्रैक्टर', car: 'कार', pickup: 'पिकअप', jcb: 'जेसीबी', harvester: 'हार्वेस्टर', matador: 'मेटाडोर' };
const FIXED_CRUMB = { '/service/book': [['Service centre', '/service'], ['Book a service']], '/service/track': [['Service centre', '/service'], ['Track a booking']] };

// live catalogue (read first: the inventory page preloads its first photo)
const [vehicles, partners, categories, parts] = await Promise.all([
  safe('vehicles', () => get('vehicles?select=id,brand,model,year,condition,category,price,location,status,photo_urls,fuel,power,usage,description,listed_at&status=neq.sold&order=listed_at.desc&limit=1000')),
  safe('finance partners', () => get('rpc/finance_directory', { p_slug: null })),
  safe('service categories', () => get('service_categories?select=slug,name,tagline,description,image_url,updated_at&published=eq.true')),
  safe('spare parts', () => get('spare_parts?select=id,name,brand,sku,images,stock_status,updated_at&published=eq.true&limit=2000')),
]);
const firstPhoto = vehicles.find((v) => v.photo_urls?.length)?.photo_urls[0];

// fixed pages
const PRELOAD = {
  '/finance': [{ href: '/images/finance-hero-mobile.webp', media: '(max-width: 1023px)' }, { href: '/images/finance-hero.webp', media: '(min-width: 1024px)' }],
  '/inventory': firstPhoto ? [{ href: firstPhoto }] : [],
};
let written = 0;
for (const [path, m] of Object.entries({ ...SEO.routes, ...SEO.extra })) {
  const crumbs = path === '/' ? null : FIXED_CRUMB[path] ?? [[m.title.split(' — ')[0]]];
  page({ path, title: m.title, description: m.description, noindex: m.noindex, hi: m.hi ? { ...m.hi, crumbs: crumbs && [[m.hi.title.split(' — ')[0]]] } : null,
    jsonLd: path === '/' ? business : null, h1: m.title.split(' — ')[0], crumbs, preload: PRELOAD[path] });
  written++;
}

for (const v of vehicles) {
  const kind = CAT[v.category] ?? v.category; const kindHi = CAT_HI[v.category] ?? kind;
  // the model text sometimes already contains the year ("605 NOVO 2025"): do not repeat it
  const name = String(v.model).includes(String(v.year)) ? `${v.brand} ${v.model}` : `${v.year} ${v.brand} ${v.model}`;
  const cond = v.condition === 'new' ? 'New' : 'Used'; const condHi = v.condition === 'new' ? 'नया' : 'पुराना';
  const photo = (v.photo_urls ?? [])[0] ?? null;
  const facts = [['Price', inr(v.price)], ['Condition', cond], ['Year', String(v.year)], ['Location', `${v.location}, Madhya Pradesh`], ...(v.fuel ? [['Fuel', v.fuel]] : []), ...(v.power ? [['Power', v.power]] : []), ...(v.usage && v.condition === 'used' ? [['Usage', v.usage]] : []), ['Status', v.status === 'reserved' ? 'Reserved' : 'Available']];
  const factsHi = [['कीमत', inr(v.price)], ['स्थिति', condHi], ['साल', String(v.year)], ['जगह', `${v.location}, मध्य प्रदेश`], ...(v.fuel ? [['ईंधन', v.fuel]] : []), ...(v.power ? [['पावर', v.power]] : []), ['उपलब्धता', v.status === 'reserved' ? 'रिज़र्व' : 'उपलब्ध']];
  page({
    path: `/vehicle/${v.id}`, image: photo, preload: photo ? [{ href: photo }] : null,
    title: `${name} — ${cond} ${kind} for Sale in ${v.location}`, h1: `${cond} ${name} ${kind.toLowerCase()} for sale`,
    description: `${cond} ${name} ${kind.toLowerCase()} at ${inr(v.price)} in ${v.location}, Madhya Pradesh.${v.fuel ? ` ${v.fuel}` : ''}${v.power ? `, ${v.power}` : ''}${v.usage && v.condition === 'used' ? `, ${v.usage}` : ''}. Photos, details and easy finance at LOVEWANSHI.`,
    facts, crumbs: [['Vehicles', '/inventory'], [name]],
    hi: { title: `${name} — ${condHi} ${kindHi} बिक्री के लिए, ${v.location}`, h1: `${condHi} ${name} ${kindHi} बिक्री के लिए`,
      description: `${v.location}, मध्य प्रदेश में ${inr(v.price)} में ${condHi} ${name} ${kindHi}।${v.fuel ? ` ${v.fuel}` : ''}${v.power ? `, ${v.power}` : ''}। फोटो, पूरी जानकारी और आसान लोन — लववंशी।`,
      facts: factsHi, crumbs: [['वाहन', '/inventory'], [name]] },
    jsonLd: [{ '@context': 'https://schema.org', '@type': 'Product', name, category: kind, brand: { '@type': 'Brand', name: v.brand }, model: v.model,
      description: v.description || `${cond} ${name} ${kind.toLowerCase()} in ${v.location}.`, ...(v.photo_urls?.length ? { image: v.photo_urls } : {}),
      offers: { '@type': 'Offer', price: v.price, priceCurrency: 'INR', url: `${SITE}/vehicle/${v.id}`,
        availability: v.status === 'reserved' ? 'https://schema.org/LimitedAvailability' : 'https://schema.org/InStock',
        itemCondition: v.condition === 'new' ? 'https://schema.org/NewCondition' : 'https://schema.org/UsedCondition', seller: { '@id': `${SITE}/#business` } } },
      crumbsLd([['Home', '/'], ['Vehicles', '/inventory'], [name, `/vehicle/${v.id}`]])],
  });
  written++;
}
for (const p of partners) {
  if (!p.slug) continue;
  page({ path: `/finance-partners/${p.slug}`, image: p.logo_url, title: `${p.display_name} — Vehicle Finance Partner`, h1: p.display_name,
    description: `${p.display_name} — finance options available through LOVEWANSHI ENTERPRISES AND AUTO DEALER. Eligibility, rates and terms are decided by the lender.`,
    crumbs: [['Finance partners', '/finance-partners'], [p.display_name]],
    hi: { title: `${p.display_name} — वाहन लोन पार्टनर`, h1: p.display_name, description: `${p.display_name} — लववंशी एंटरप्राइजेज एंड ऑटो डीलर के माध्यम से उपलब्ध लोन विकल्प। पात्रता, ब्याज दर और शर्तें बैंक/कंपनी तय करती है।`, crumbs: [['फाइनेंस पार्टनर', '/finance-partners'], [p.display_name]] },
    jsonLd: crumbsLd([['Home', '/'], ['Finance partners', '/finance-partners'], [p.display_name, `/finance-partners/${p.slug}`]]) });
  written++;
}
for (const c of categories) {
  page({ path: `/service/${c.slug}`, image: c.image_url, title: `${c.name} Service & Repair`, h1: `${c.name} service & repair`,
    description: (c.description || c.tagline || `Book ${c.name.toLowerCase()} servicing and repairs at the LOVEWANSHI service centre, Bawdikheda (MP).`).slice(0, 300),
    crumbs: [['Service centre', '/service'], [c.name]],
    hi: { title: `${c.name} सर्विस और रिपेयर`, h1: `${c.name} सर्विस और रिपेयर`, description: `लववंशी सर्विस सेंटर, बावड़ीखेड़ा (म.प्र.) में ${c.name} की सर्विस और रिपेयर बुक करें। साफ़ अनुमान, असली पार्ट्स और स्टेटस ट्रैकिंग।`, crumbs: [['सर्विस सेंटर', '/service'], [c.name]] },
    jsonLd: crumbsLd([['Home', '/'], ['Service centre', '/service'], [c.name, `/service/${c.slug}`]]) });
  written++;
}
for (const p of parts) {
  const nm = `${p.name}${p.brand ? ` (${p.brand})` : ''}`;
  page({ path: `/parts/${p.id}`, image: (p.images ?? [])[0] ?? null, title: `${nm} — Spare Part`, h1: nm,
    description: `${p.name}${p.brand ? ` by ${p.brand}` : ''}${p.sku ? `, part no. ${p.sku}` : ''}. ${p.stock_status === 'out-of-stock' ? 'Ask for availability' : 'Available'} at the LOVEWANSHI parts desk, Bawdikheda (MP).`,
    crumbs: [['Spare parts', '/parts'], [p.name]],
    hi: { title: `${nm} — स्पेयर पार्ट`, h1: nm, description: `${p.name}${p.brand ? `, ${p.brand}` : ''}${p.sku ? `, पार्ट नंबर ${p.sku}` : ''}। लववंशी पार्ट्स डेस्क, बावड़ीखेड़ा (म.प्र.) पर ${p.stock_status === 'out-of-stock' ? 'उपलब्धता पूछें' : 'उपलब्ध'}।`, crumbs: [['स्पेयर पार्ट्स', '/parts'], [p.name]] },
    jsonLd: crumbsLd([['Home', '/'], ['Spare parts', '/parts'], [p.name, `/parts/${p.id}`]]) });
  written++;
}

// The sitemap itself is served live (Edge Function `sitemap`, proxied at /sitemap.xml by vercel.json),
// so it includes vehicles added after this build.
console.log(`[seo] ${written} pages written in English and Hindi · ${vehicles.length} vehicles · ${partners.length} partners · ${categories.length} service categories · ${parts.length} parts`);
