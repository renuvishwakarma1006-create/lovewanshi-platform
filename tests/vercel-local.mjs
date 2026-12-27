/**
 * A small local copy of how Vercel serves this site, for testing a production build before it goes live:
 *   1. Routing Middleware (middleware.js) for the paths in its matcher
 *   2. redirects from vercel.json (including "has" query conditions)
 *   3. files in dist/ (folder index.html files included)
 *   4. rewrites from vercel.json (the sitemap is proxied to its live address; the app fallback is dist/app.html)
 *   5. headers from vercel.json, gzip compression
 * Route patterns are matched with path-to-regexp 6, the same library Vercel uses.
 *
 *   npm run build && node tests/vercel-local.mjs            # http://localhost:4173
 *   PORT=4174 node tests/vercel-local.mjs
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { gzipSync } from 'node:zlib';
import { pathToRegexp, compile } from 'path-to-regexp';
import { handle as middleware, config as mwConfig } from '../middleware.js';

const DIST = 'dist';
const PORT = Number(process.env.PORT || 4173);
const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.avif': 'image/avif', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.xml': 'application/xml' };

function match(source, pathname) {
  const keys = []; const re = pathToRegexp(source, keys);
  const m = re.exec(pathname);
  if (!m) return null;
  const params = {}; keys.forEach((k, i) => { params[k.name] = m[i + 1]; });
  return params;
}
const hasOk = (rule, url) => (rule.has ?? []).every((h) => h.type === 'query' && (h.value === undefined ? url.searchParams.has(h.key) : url.searchParams.get(h.key) === h.value));
const fill = (dest, params) => {
  if (/^https?:/.test(dest)) { const u = new URL(dest); return u.origin + fill(u.pathname, params) + u.search; }
  // repeating params (:path*) need their segments as a list; plain params take the value as it is
  try { return compile(dest, { validate: false })(params); } catch { /* try segments */ }
  try { return compile(dest, { validate: false })(Object.fromEntries(Object.entries(params).map(([k, v]) => [k, v && v.includes('/') ? v.split('/') : v]))); } catch { return dest; }
};

function fileFor(pathname) {
  const p = decodeURIComponent(pathname);
  if (p.includes('..')) return null;
  const f = join(DIST, p);
  if (existsSync(f) && statSync(f).isFile()) return f;
  const idx = join(DIST, p, 'index.html');
  if (existsSync(idx)) return idx;
  return null;
}
function headersFor(pathname) {
  const out = {};
  for (const h of vercel.headers ?? []) if (match(h.source, pathname)) for (const { key, value } of h.headers) out[key.toLowerCase()] = value;
  return out;
}
function send(req, res, status, body, type, extra = {}) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const headers = { ...headersFor(url.pathname), 'content-type': type, ...extra };
  if (/gzip/.test(req.headers['accept-encoding'] ?? '') && /text|javascript|json|xml|svg|manifest/.test(type)) { body = gzipSync(body); headers['content-encoding'] = 'gzip'; }
  res.writeHead(status, headers); res.end(body);
}

const mwMatchers = mwConfig.matcher.map((m) => pathToRegexp(m));
const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  // the middleware fetches /app.html from the same site: serve it from dist directly
  const localFetch = (u, opts) => (String(u).startsWith(`http://localhost:${PORT}`) || String(u).startsWith('/') ? Promise.resolve(new Response(readFileSync(join(DIST, new URL(u, url).pathname)), { status: 200 })) : fetch(u, opts));
  // 1. middleware
  if (mwMatchers.some((re) => re.test(url.pathname))) {
    const r = await middleware(new Request(url, { headers: req.headers }), localFetch);
    if (!r.headers.get('x-middleware-next')) return send(req, res, r.status, Buffer.from(await r.text()), r.headers.get('content-type') ?? 'text/html', Object.fromEntries([...r.headers].filter(([k]) => k !== 'content-type')));
  }
  // 2. redirects
  for (const r of vercel.redirects ?? []) {
    const params = match(r.source, url.pathname);
    if (params && hasOk(r, url)) { res.writeHead(r.permanent ? 308 : 307, { location: fill(r.destination, params) + url.search }); return res.end(); }
  }
  // 3. files
  const f = fileFor(url.pathname);
  if (f) return send(req, res, 200, readFileSync(f), TYPES[extname(f)] ?? 'application/octet-stream');
  // 4. rewrites
  for (const r of vercel.rewrites ?? []) {
    const params = match(r.source, url.pathname);
    if (!params) continue;
    if (/^https?:/.test(r.destination)) { const up = await fetch(fill(r.destination, params)); return send(req, res, up.status, Buffer.from(await up.arrayBuffer()), up.headers.get('content-type') ?? 'text/plain'); }
    const target = fileFor(fill(r.destination, params));
    if (target) return send(req, res, 200, readFileSync(target), TYPES[extname(target)] ?? 'text/html');
  }
  // 6. nothing matched: Vercel serves the site's 404.html with status 404
  send(req, res, 404, readFileSync(join(DIST, '404.html')), 'text/html; charset=utf-8');
});
server.listen(PORT, () => console.log(`Vercel-like local server on http://localhost:${PORT}`));
