// Safety check at the end of every production build (run by the seo-pages plugin in vite.config.ts).
// If anything here fails, the build fails, and Vercel keeps the current live version online —
// a broken update can never replace a working website.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DIST = 'dist';
const SEO = JSON.parse(readFileSync('src/lib/seo-routes.json', 'utf8'));
const problems = [];
const need = (ok, msg) => { if (!ok) problems.push(msg); };

// 1. the app shell loads its scripts and styles, and they exist
const shell = readFileSync(join(DIST, 'index.html'), 'utf8');
need(shell.includes('<div id="root"></div>'), 'index.html has no <div id="root">');
const assets = [...shell.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
need(assets.some((a) => a.endsWith('.js')), 'index.html loads no JavaScript bundle');
for (const a of assets) need(existsSync(join(DIST, a)), `missing file ${a}`);

// 2. every fixed public page has its own HTML file with its own title and the same scripts
for (const [path, meta] of Object.entries({ ...SEO.routes, ...SEO.extra })) {
  if (path === '/') continue;
  const file = join(DIST, path.slice(1), 'index.html');
  if (!existsSync(file)) { problems.push(`missing page file for ${path}`); continue; }
  const html = readFileSync(file, 'utf8');
  need(html.includes(meta.title.replace(/&/g, '&amp;')), `${path}: page title not in its HTML`);
  for (const a of assets) need(html.includes(a), `${path}: does not load ${a}`);
}

// 3. files search engines and browsers ask for
for (const f of ['robots.txt', 'og-image.jpg', 'site.webmanifest']) need(existsSync(join(DIST, f)), `missing ${f}`);
need(readFileSync(join(DIST, 'robots.txt'), 'utf8').includes(`Sitemap: ${SEO.site.url}/sitemap.xml`), 'robots.txt does not point to the sitemap');

// 4. hosting rules: every address must still reach the app (this is what broke on 25 Dec 2026)
const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));
need(!vercel.cleanUrls, 'vercel.json: cleanUrls breaks the app fallback — do not enable it');
need((vercel.rewrites ?? []).some((r) => r.source === '/(.*)' && r.destination === '/index.html'), 'vercel.json: the "/(.*) → /index.html" fallback rewrite is missing');
const last = (vercel.rewrites ?? []).at(-1);
need(last && last.source === '/(.*)', 'vercel.json: the app fallback must be the last rewrite');

if (problems.length) {
  console.error(`\n[verify] BUILD STOPPED — ${problems.length} problem(s):\n  - ${problems.join('\n  - ')}\n`);
  process.exit(1);
}
console.log(`[verify] build checked: ${assets.length} assets, ${Object.keys(SEO.routes).length + Object.keys(SEO.extra).length - 1} page files, hosting rules OK`);
