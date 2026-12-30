// Live sitemap for the public website, served at https://<domain>/sitemap.xml (vercel.json proxies it here).
// Reads only public catalogue data (vehicles not sold, published spare parts and service categories,
// visible finance partners), so it always includes listings added since the last deploy.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SITE = 'https://www.lovewanshienterprises.com';
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false } });
const FIXED: [string, string][] = [
  ['/', '1.0'], ['/inventory', '0.9'], ['/finance', '0.8'], ['/finance-partners', '0.7'], ['/gold-loan', '0.7'], ['/service', '0.8'],
  ['/service/book', '0.7'], ['/service/track', '0.4'], ['/parts', '0.7'], ['/reviews', '0.6'], ['/gallery', '0.6'], ['/contact', '0.8'], ['/faq', '0.7'], ['/about', '0.6'], ['/privacy', '0.3'], ['/terms', '0.3'],
];
// Copy of vehicleSlug() and the category pages from src/lib/vehicle-url.js (this function is deployed on its own);
// tests/seo.test.mjs checks both give the same addresses.
const CATEGORY_WORD: Record<string, string> = { tractor: 'tractor', car: 'car', pickup: 'pickup', jcb: 'jcb', harvester: 'harvester', matador: 'matador' };
const words = (s: unknown) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
type V = { id: string; brand: string; model: string; year: number; condition: string; category: string; listed_at: string | null };
export function vehicleSlug(v: V) {
  const year = String(v.year ?? '');
  const parts = [v.condition === 'new' ? 'new' : 'used', v.brand, v.model, year && !String(v.model ?? '').includes(year) ? year : '', CATEGORY_WORD[v.category] ?? v.category];
  const out: string[] = []; const seen = new Set<string>();
  for (const w of parts.map(words).join('-').split('-')) {
    if (!w || (/^[a-z]+$/.test(w) && seen.has(w))) continue;
    seen.add(w); out.push(w);
  }
  return out.join('-').slice(0, 90).replace(/-+$/, '') || 'vehicle';
}
const CATEGORY_PAGES: [string, string, string | null][] = [
  ['tractors', 'tractor', null], ['used-tractors', 'tractor', 'used'], ['new-tractors', 'tractor', 'new'], ['cars', 'car', null], ['used-cars', 'car', 'used'],
  ['harvesters', 'harvester', null], ['jcb', 'jcb', null], ['matador', 'matador', null], ['pickups', 'pickup', null],
];
const FINANCE_PAGES = ['tractor-loan', 'car-loan', 'jcb-loan', 'used-vehicle-loan'];
const day = (s?: string | null) => (s ?? new Date().toISOString()).slice(0, 10);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

Deno.serve(async (req) => {
  // ?hi=path (used by the website since the Hindi pages moved to /hi/…): Hindi addresses are /hi/<page>, and
  // pages hidden from Google (/service/track) are left out. Without it, the older ?lang=hi format is returned.
  const hiPath = new URL(req.url).searchParams.get('hi') === 'path';
  const hiUrl = (path: string) => (hiPath ? `${SITE}${path === '/' ? '/hi' : `/hi${path}`}` : `${SITE}${path}?lang=hi`);
  const today = day();
  const [v, p, c, d] = await Promise.all([
    db.from('vehicles').select('id, brand, model, year, condition, category, listed_at').neq('status', 'sold').order('listed_at', { ascending: false }).limit(5000),
    db.from('spare_parts').select('id, updated_at').eq('published', true).limit(5000),
    db.from('service_categories').select('slug, updated_at').eq('published', true),
    db.rpc('finance_directory', { p_slug: null }),
  ]);
  const lenders = (d.data ?? []) as { official_partner?: boolean }[];
  // ?hi=path: the lender list is left out while it names a lender that is not a confirmed partner (it is noindex then)
  const listHidden = !lenders.length || lenders.some((x) => !x.official_partner);
  // ?hi=path: the reviews page, the gallery and the parts catalogue are left out while empty (the website marks them noindex then)
  const { count: reviewCount } = hiPath ? await db.from('reviews').select('id', { count: 'exact', head: true }).eq('status', 'approved') : { count: 1 };
  const { count: photoCount } = await db.from('gallery_photos').select('id', { count: 'exact', head: true }).eq('published', true);
  const empty = (path: string) => (path === '/reviews' && !reviewCount) || (path === '/gallery' && !photoCount) || (path === '/parts' && !(p.data ?? []).length);
  const rows: [string, string, string][] = FIXED.filter(([path]) => !(!hiPath && ['/faq', '/about', '/terms', '/gallery'].includes(path)) && !(hiPath && (path === '/service/track' || (path === '/finance-partners' && listHidden) || empty(path)))).map(([path, pr]) => [path, today, pr]);
  // finance help pages (copy of the list in src/lib/finance-pages.js; tests/seo.test.mjs checks they match)
  if (hiPath) for (const slug of FINANCE_PAGES) rows.push([`/finance/${slug}`, today, '0.8']);
  // with ?hi=path: readable vehicle addresses, and the category pages that have vehicles (empty ones are noindex)
  const stock = (v.data ?? []) as V[];
  for (const x of stock) rows.push([hiPath ? `/vehicle/${vehicleSlug(x)}-${x.id}` : `/vehicle/${x.id}`, day(x.listed_at), '0.9']);
  if (hiPath) for (const [slug, cat, cond] of CATEGORY_PAGES) {
    const items = stock.filter((x) => x.category === cat && (!cond || x.condition === cond));
    if (items.length) rows.push([`/vehicles/${slug}`, day(items.map((x) => x.listed_at ?? '').sort().at(-1)), '0.8']);
  }
  for (const x of c.data ?? []) rows.push([`/service/${x.slug}`, day(x.updated_at), '0.7']);
  // with ?hi=path, only lenders the owner has confirmed as partners are listed (the others are noindex)
  for (const x of (d.data ?? []) as { slug: string; last_verified_at: string | null; official_partner?: boolean; company_type?: string }[]) {
    if (!x.slug || (hiPath && !x.official_partner)) continue;
    rows.push([`/finance-partners/${x.slug}`, day(x.last_verified_at), '0.6']);
  }
  for (const x of p.data ?? []) rows.push([`/parts/${x.id}`, day(x.updated_at), '0.5']);
  // every page exists in English and in Hindi; both are listed with hreflang alternates
  const alt = (path: string) => ['en', 'hi', 'x-default'].map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${esc(l === 'hi' ? hiUrl(path) : SITE + path)}"/>`).join('');
  const entry = (loc: string, path: string, mod: string, pr: string) => `  <url><loc>${esc(loc)}</loc><lastmod>${mod}</lastmod><priority>${pr}</priority>${alt(path)}</url>`;
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${rows
    .flatMap(([path, mod, pr]) => [entry(SITE + path, path, mod, pr), entry(hiUrl(path), path, mod, pr)]).join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
});
