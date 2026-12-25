// Runs at the end of `vite build` (see the seo-pages plugin in vite.config.ts), whatever build command is used.
//
// The site is a single-page app, so every URL used to return the same <head>. Search engines can run
// JavaScript, but WhatsApp, Facebook and many crawlers read only the first HTML response. This step writes
// one small HTML file per public page (dist/finance/index.html, dist/vehicle/<id>/index.html …) that is the normal app
// shell with that page's own title, description, canonical URL and sharing image already in the <head>.
// Pages for vehicles, spare parts, finance partners and service categories come from the live catalogue.
// If the catalogue cannot be read, the fixed pages are still written and the build continues.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const SEO = JSON.parse(readFileSync('src/lib/seo-routes.json', 'utf8'));
const SITE = SEO.site.url;
const NAME = SEO.site.name;
const DIST = 'dist';
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://hmvigwwbphxphrhbyjxn.supabase.co';
const KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_A9CzMEGrafFX8fnUwbtlXA_xj1Q1z9W';
const shell = readFileSync(join(DIST, 'index.html'), 'utf8');

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fullTitle = (t) => (/lovewanshi/i.test(t) ? t : `${t} | ${NAME}`);
const abs = (src) => (!src ? `${SITE}${SEO.site.image}` : /^https?:\/\//.test(src) ? src : `${SITE}${src.startsWith('/') ? '' : '/'}${src}`);
const inr = (n) => '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const clip = (s, n = 300) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

function page({ path, title, description, image, noindex, jsonLd }) {
  const url = `${SITE}${path === '/' ? '/' : path}`;
  const t = esc(fullTitle(title)); const d = esc(clip(description)); const img = esc(abs(image));
  let html = shell
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${t}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, `$1${d}$2`)
    .replace(/(<meta name="robots" content=")[^"]*(")/, `$1${noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}$2`)
    .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${esc(url)}$2`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${t}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${d}$2`)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${esc(url)}$2`)
    .replace(/(<meta property="og:image" content=")[^"]*(")/, `$1${img}$2`)
    .replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${t}$2`)
    .replace(/(<meta name="twitter:description" content=")[^"]*(")/, `$1${d}$2`)
    .replace(/(<meta name="twitter:image" content=")[^"]*(")/, `$1${img}$2`);
  // dist/index.html is also the fallback for pages without their own file (e.g. vehicles added after this build),
  // so it carries no fixed canonical URL; the app sets the right one when the page opens.
  if (path === '/') html = html.replace(/\s*<link rel="canonical" href="[^"]*" \/>/, '');
  // English and Hindi versions (Hindi = same address + ?lang=hi); not on the home file, which doubles as the app fallback
  if (!noindex && path !== '/') {
    const alt = [['en', url], ['hi', `${url}?lang=hi`], ['x-default', url]].map(([l, h]) => `    <link rel="alternate" hreflang="${l}" href="${esc(h)}" />`).join('\n');
    html = html.replace('</head>', `${alt}\n  </head>`);
  }
  if (image) html = html.replace(/\s*<meta property="og:image:(width|height)" content="[^"]*" \/>/g, ''); // not the 1200×630 default
  if (jsonLd) html = html.replace('</head>', `    <script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>\n  </head>`);
  const file = path === '/' ? join(DIST, 'index.html') : join(DIST, path.slice(1), 'index.html');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
}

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
const crumbs = (items) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE}${p}` })) });
const CAT = { tractor: 'Tractor', car: 'Car', pickup: 'Pickup', jcb: 'JCB / Backhoe loader', harvester: 'Harvester', matador: 'Matador' };

const today = new Date().toISOString().slice(0, 10);
const urls = []; // [path, lastmod, priority]

// fixed pages
for (const [path, m] of Object.entries(SEO.routes)) {
  page({ path, title: m.title, description: m.description, noindex: m.noindex, jsonLd: path === '/' ? business : null });
  if (!m.noindex) urls.push([path, today, path === '/' ? '1.0' : '0.8']);
}
page({ path: '/privacy', title: 'Privacy policy', description: 'How LOVEWANSHI ENTERPRISES AND AUTO DEALER collects, uses and protects the information you share on this website.' });
urls.push(['/privacy', today, '0.3']);
page({ path: '/finance-partners', title: 'Our Banking & Finance Partners', description: 'Explore vehicle finance options through the banking and financial partners of LOVEWANSHI ENTERPRISES AND AUTO DEALER for tractors, cars, harvesters, JCB, pickups and commercial vehicles.' });
urls.push(['/finance-partners', today, '0.7']);

// live catalogue
const [vehicles, partners, categories, parts] = await Promise.all([
  safe('vehicles', () => get('vehicles?select=id,brand,model,year,condition,category,price,location,status,photo_urls,fuel,power,usage,description,listed_at&status=neq.sold&order=listed_at.desc&limit=1000')),
  safe('finance partners', () => get('rpc/finance_directory', { p_slug: null })),
  safe('service categories', () => get('service_categories?select=slug,name,tagline,description,image_url,updated_at&published=eq.true')),
  safe('spare parts', () => get('spare_parts?select=id,name,brand,sku,images,stock_status,updated_at&published=eq.true&limit=2000')),
]);

for (const v of vehicles) {
  const kind = CAT[v.category] ?? v.category; const name = `${v.year} ${v.brand} ${v.model}`; const cond = v.condition === 'new' ? 'New' : 'Used';
  const photo = (v.photo_urls ?? [])[0] ?? null;
  page({
    path: `/vehicle/${v.id}`, image: photo,
    title: `${name} — ${cond} ${kind} for Sale in ${v.location}`,
    description: `${cond} ${name} ${kind.toLowerCase()} at ${inr(v.price)} in ${v.location}, Madhya Pradesh.${v.fuel ? ` ${v.fuel}` : ''}${v.power ? `, ${v.power}` : ''}${v.usage && v.condition === 'used' ? `, ${v.usage}` : ''}. Photos, details and easy finance at LOVEWANSHI.`,
    jsonLd: [{ '@context': 'https://schema.org', '@type': 'Product', name, category: kind, brand: { '@type': 'Brand', name: v.brand }, model: v.model,
      description: v.description || `${cond} ${name} ${kind.toLowerCase()} in ${v.location}.`, ...(v.photo_urls?.length ? { image: v.photo_urls } : {}),
      offers: { '@type': 'Offer', price: v.price, priceCurrency: 'INR', url: `${SITE}/vehicle/${v.id}`,
        availability: v.status === 'reserved' ? 'https://schema.org/LimitedAvailability' : 'https://schema.org/InStock',
        itemCondition: v.condition === 'new' ? 'https://schema.org/NewCondition' : 'https://schema.org/UsedCondition', seller: { '@id': `${SITE}/#business` } } },
      crumbs([['Home', '/'], ['Vehicles', '/inventory'], [name, `/vehicle/${v.id}`]])],
  });
  urls.push([`/vehicle/${v.id}`, (v.listed_at ?? today).slice(0, 10), '0.9']);
}
for (const p of partners) {
  if (!p.slug) continue;
  page({ path: `/finance-partners/${p.slug}`, image: p.logo_url, title: `${p.display_name} — Vehicle Finance Partner`,
    description: `${p.display_name} — finance options available through LOVEWANSHI ENTERPRISES AND AUTO DEALER. Eligibility, rates and terms are decided by the lender.`,
    jsonLd: crumbs([['Home', '/'], ['Finance partners', '/finance-partners'], [p.display_name, `/finance-partners/${p.slug}`]]) });
  urls.push([`/finance-partners/${p.slug}`, (p.last_verified_at ?? today).slice(0, 10), '0.6']);
}
for (const c of categories) {
  page({ path: `/service/${c.slug}`, image: c.image_url, title: `${c.name} Service & Repair`,
    description: c.description || c.tagline || `Book ${c.name.toLowerCase()} servicing and repairs at the LOVEWANSHI service centre, Bawdikheda (MP).`,
    jsonLd: crumbs([['Home', '/'], ['Service centre', '/service'], [c.name, `/service/${c.slug}`]]) });
  urls.push([`/service/${c.slug}`, (c.updated_at ?? today).slice(0, 10), '0.7']);
}
for (const p of parts) {
  page({ path: `/parts/${p.id}`, image: (p.images ?? [])[0] ?? null, title: `${p.name}${p.brand ? ` (${p.brand})` : ''} — Spare Part`,
    description: `${p.name}${p.brand ? ` by ${p.brand}` : ''}${p.sku ? `, part no. ${p.sku}` : ''}. ${p.stock_status === 'out-of-stock' ? 'Ask for availability' : 'Available'} at the LOVEWANSHI parts desk, Bawdikheda (MP).`,
    jsonLd: crumbs([['Home', '/'], ['Spare parts', '/parts'], [p.name, `/parts/${p.id}`]]) });
  urls.push([`/parts/${p.id}`, (p.updated_at ?? today).slice(0, 10), '0.5']);
}

// The sitemap itself is served live (Edge Function `sitemap`, proxied at /sitemap.xml by vercel.json),
// so it includes vehicles added after this build.
console.log(`[seo] ${urls.length} page files written · ${vehicles.length} vehicles · ${partners.length} partners · ${categories.length} service categories · ${parts.length} parts`);
