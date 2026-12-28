// Safety check at the end of every production build (run by the seo-pages plugin in vite.config.ts).
// If anything here fails, the build fails, and Vercel keeps the current live version online —
// a broken update can never replace a working website.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DIST = 'dist';
const SEO = JSON.parse(readFileSync('src/lib/seo-routes.json', 'utf8'));
const problems = [];
const need = (ok, msg) => { if (!ok) problems.push(msg); };

// 1. the app shell (dist/app.html) loads its scripts and styles, and they exist
const shell = readFileSync(join(DIST, 'app.html'), 'utf8');
need(shell.includes('<div id="root"></div>'), 'app.html has no empty <div id="root">');
const assets = [...shell.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
need(assets.some((a) => a.endsWith('.js')), 'index.html loads no JavaScript bundle');
for (const a of assets) need(existsSync(join(DIST, a)), `missing file ${a}`);

// 2. every fixed public page has its own HTML file (English, and Hindi under /hi) with its own title, the same
//    scripts, a self-referencing canonical (or none when hidden from Google) and the right robots rule
const esc = (s) => s.replace(/&/g, '&amp;');
for (const [path, meta] of Object.entries({ ...SEO.routes, ...SEO.extra })) {
  // some pages are hidden from Google depending on live data (the lender list while it names unconfirmed lenders)
  const enFile = path === '/' ? join(DIST, 'index.html') : join(DIST, path.slice(1), 'index.html');
  const dynamicNoindex = !meta.noindex && existsSync(enFile) && readFileSync(enFile, 'utf8').includes('content="noindex, nofollow"');
  if (dynamicNoindex && path !== '/finance-partners') problems.push(`${path}: unexpectedly noindex`);
  const noindex = meta.noindex || dynamicNoindex;
  const versions = [[path, meta.title, 'en']];
  if (meta.hi && !noindex) versions.push([path === '/' ? '/hi' : `/hi${path}`, meta.hi.title, 'hi']);
  for (const [p, title, lang] of versions) {
    const file = p === '/' ? join(DIST, 'index.html') : join(DIST, p.slice(1), 'index.html');
    if (!existsSync(file)) { problems.push(`missing page file for ${p}`); continue; }
    const html = readFileSync(file, 'utf8');
    need(html.includes(esc(title)), `${p}: page title not in its HTML`);
    need(html.includes(`<html lang="${lang}">`), `${p}: <html lang> is not ${lang}`);
    for (const a of assets) need(html.includes(a), `${p}: does not load ${a}`);
    const canon = html.match(/<link rel="canonical" href="([^"]*)"/)?.[1];
    if (noindex) {
      need(html.includes('content="noindex, nofollow"'), `${p}: should be noindex`);
      need(!canon, `${p}: a noindex page should have no canonical`);
    } else {
      need(canon === `${SEO.site.url}${p}`, `${p}: canonical is ${canon}, expected ${SEO.site.url}${p}`);
      need(html.includes('class="seo-static"') && /<div id="root">\s*<div class="seo-static">[\s\S]*<h1>/.test(html), `${p}: no page summary with a heading inside #root`);
      need(!/images\/home-hd\//.test(html) || p === '/' || p === '/hi', `${p}: preloads the home banner`);
    }
  }
}

// 3. files search engines and browsers ask for
for (const f of ['robots.txt', 'og-image.jpg', 'site.webmanifest']) need(existsSync(join(DIST, f)), `missing ${f}`);
need(readFileSync(join(DIST, 'robots.txt'), 'utf8').includes(`Sitemap: ${SEO.site.url}/sitemap.xml`), 'robots.txt does not point to the sitemap');

// 4. hosting rules: every address must still reach the app (this is what broke on 25 Dec 2026)
const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));
need(!vercel.cleanUrls, 'vercel.json: cleanUrls breaks the app fallback — do not enable it');
const { classify, config: mw } = await import('../middleware.js');
const { pathToRegexp } = await import('path-to-regexp');
// the fallback answers for every address except files, exactly the addresses middleware.js checks: a missing file is then a real 404
const fallback = mw.matcher[0];
need((vercel.rewrites ?? []).some((r) => r.source === fallback && r.destination === '/app.html'), 'vercel.json: the app fallback rewrite (→ /app.html, same pattern as the matcher in middleware.js) is missing');
need(existsSync(join(DIST, '404.html')) && readFileSync(join(DIST, '404.html'), 'utf8').includes('noindex'), 'dist/404.html (the page for missing files) is missing or not noindex');
need(existsSync(join(DIST, 'app.html')) && readFileSync(join(DIST, 'app.html'), 'utf8').includes('<div id="root"></div>'), 'dist/app.html (the app fallback page) is missing or not an empty app shell');
for (const a of assets) need(readFileSync(join(DIST, 'app.html'), 'utf8').includes(a), `app.html: does not load ${a}`);
const last = (vercel.rewrites ?? []).at(-1);
need(last && last.source === fallback, 'vercel.json: the app fallback must be the last rewrite');

// 5. every address the app has is known to the server's status check (middleware.js), so it is never answered 404
const reaches = pathToRegexp(fallback);
const app = readFileSync('src/App.tsx', 'utf8');
const { VEHICLE_CATEGORIES } = await import('../src/lib/vehicle-url.js');
// category pages accept only the known category names; any other parameter is tested with a placeholder
const { FINANCE_PAGES } = await import('../src/lib/finance-pages.js');
const sample = (path) => (path === 'vehicles/:slug' ? `/vehicles/${VEHICLE_CATEGORIES[0].slug}` : path === 'finance/:slug' ? `/finance/${FINANCE_PAGES[0].slug}` : `/${path.replace(/:[a-zA-Z]+/g, 'x').replace(/\*$/, 'x')}`);
for (const [, path] of app.matchAll(/^ {4}<Route path="([^"]+)"/gm)) if (path !== '*') {
  for (const p of [sample(path), `/hi${sample(path)}`]) need(reaches.test(p) && classify(p).type !== 'unknown', `middleware.js does not know the website page ${p} (add it to ROUTES)`);
}
for (const [, path] of app.matchAll(/^ {8}<Route path="([^"]+)"/gm)) if (path !== 'hi?') need(reaches.test(sample(path)) && classify(sample(path)).type !== 'unknown', `middleware.js does not know the address /${path} (add it to ROUTES)`);
need(existsSync('middleware.js'), 'middleware.js is missing');

if (problems.length) {
  console.error(`\n[verify] BUILD STOPPED — ${problems.length} problem(s):\n  - ${problems.join('\n  - ')}\n`);
  process.exit(1);
}
console.log(`[verify] build checked: ${assets.length} assets, ${Object.keys(SEO.routes).length + Object.keys(SEO.extra).length - 1} page files, hosting rules OK`);
