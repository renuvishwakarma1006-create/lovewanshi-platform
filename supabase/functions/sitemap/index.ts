// Live sitemap for the public website, served at https://<domain>/sitemap.xml (vercel.json proxies it here).
// Reads only public catalogue data (vehicles not sold, published spare parts and service categories,
// visible finance partners), so it always includes listings added since the last deploy.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SITE = 'https://www.lovewanmshienterprisescom.com';
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false } });
const FIXED: [string, string][] = [
  ['/', '1.0'], ['/inventory', '0.9'], ['/finance', '0.8'], ['/finance-partners', '0.7'], ['/gold-loan', '0.7'], ['/service', '0.8'],
  ['/service/book', '0.7'], ['/service/track', '0.4'], ['/parts', '0.7'], ['/reviews', '0.6'], ['/contact', '0.8'], ['/privacy', '0.3'],
];
const day = (s?: string | null) => (s ?? new Date().toISOString()).slice(0, 10);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

Deno.serve(async () => {
  const today = day();
  const [v, p, c, d] = await Promise.all([
    db.from('vehicles').select('id, listed_at').neq('status', 'sold').order('listed_at', { ascending: false }).limit(5000),
    db.from('spare_parts').select('id, updated_at').eq('published', true).limit(5000),
    db.from('service_categories').select('slug, updated_at').eq('published', true),
    db.rpc('finance_directory', { p_slug: null }),
  ]);
  const rows: [string, string, string][] = FIXED.map(([path, pr]) => [path, today, pr]);
  for (const x of v.data ?? []) rows.push([`/vehicle/${x.id}`, day(x.listed_at), '0.9']);
  for (const x of c.data ?? []) rows.push([`/service/${x.slug}`, day(x.updated_at), '0.7']);
  for (const x of (d.data ?? []) as { slug: string; last_verified_at: string | null }[]) if (x.slug) rows.push([`/finance-partners/${x.slug}`, day(x.last_verified_at), '0.6']);
  for (const x of p.data ?? []) rows.push([`/parts/${x.id}`, day(x.updated_at), '0.5']);
  // every page exists in English and in Hindi (?lang=hi); both are listed with hreflang alternates
  const alt = (path: string) => ['en', 'hi', 'x-default'].map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${esc(SITE + path + (l === 'hi' ? '?lang=hi' : ''))}"/>`).join('');
  const entry = (loc: string, path: string, mod: string, pr: string) => `  <url><loc>${esc(loc)}</loc><lastmod>${mod}</lastmod><priority>${pr}</priority>${alt(path)}</url>`;
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${rows
    .flatMap(([path, mod, pr]) => [entry(SITE + path, path, mod, pr), entry(`${SITE}${path}?lang=hi`, path, mod, pr)]).join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
});
