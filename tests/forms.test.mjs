// Bot check service (supabase/functions/form-pass) and the notification-link rule. Everything outside is mocked: no request leaves this computer.
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = mkdtempSync(join(ROOT, 'node_modules/.tmp-forms-'));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else { fail++; console.log(`  FAIL ${name}${info ? ' → ' + info : ''}`); } };
const HOST = 'www.lovewanshienterprises.com', PASS = 'a'.repeat(48);
try {
  // ---------------------------------------------------------------- form-pass Edge Function
  mkdirSync(join(dir, 'x'));
  writeFileSync(join(dir, 'x/mock.mjs'), 'export const calls = []; export const createClient = () => ({ rpc: async (n, a) => { calls.push([n, a]); return globalThis.rpcResult; } });');
  writeFileSync(join(dir, 'x/fn.ts'), readFileSync(join(ROOT, 'supabase/functions/form-pass/index.ts'), 'utf8').replace("'npm:@supabase/supabase-js@2'", "'./mock.mjs'"));
  const env = { SUPABASE_URL: 'http://db.invalid', SUPABASE_SERVICE_ROLE_KEY: 'service-key-mock' };
  let handler, answer, sent;
  globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
  globalThis.fetch = async (url, o) => { sent = { url: String(url), body: Object.fromEntries(o.body) }; if (answer instanceof Error) throw answer; return new Response(JSON.stringify(answer)); };
  const { stripTypeScriptTypes } = await import('node:module');
  const js = (f) => { const out = f.replace(/\.ts$/, '.mjs'); writeFileSync(out, stripTypeScriptTypes(readFileSync(f, 'utf8'))); return pathToFileURL(out).href; };
  await import(js(join(dir, 'x/fn.ts')));
  const { calls } = await import(pathToFileURL(join(dir, 'x/mock.mjs')).href);
  const call = async (body, o = {}) => { const r = await handler(new Request('http://f.invalid/form-pass', { method: o.method ?? 'POST', headers: { origin: `https://${HOST}`, 'cf-connecting-ip': '198.51.100.1', ...o.headers }, ...(o.method && o.method !== 'POST' ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }) })); return { status: r.status, text: await r.text(), h: r.headers }; };
  const good = { form: 'gold_loan', token: 'mock-token-0123456789' };
  globalThis.rpcResult = { data: PASS, error: null };
  let r = await call(good);
  ok('without the secret key it says "not configured"', r.status === 503 && !sent);
  env.TURNSTILE_SECRET_KEY = 'secret-mock';
  answer = { success: true, action: 'gold_loan', hostname: HOST };
  r = await call(good);
  ok('a confirmed visitor gets a pass', r.status === 200 && JSON.parse(r.text).pass === PASS, r.text);
  ok('Cloudflare is asked with secret, token and address only', sent.url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify' && Object.keys(sent.body).sort().join() === 'remoteip,response,secret');
  ok('the pass is issued for that form', JSON.stringify(calls.at(-1)) === JSON.stringify(['issue_form_pass', { p_form: 'gold_loan' }]));
  const n = calls.length;
  for (const [name, a] of [['a failed check', { success: false }], ['another form', { success: true, action: 'review', hostname: HOST }], ['another website', { success: true, action: 'gold_loan', hostname: 'example.com' }], ['a missing hostname', { success: true, action: 'gold_loan' }], ['a success that is not true', { success: 'yes', action: 'gold_loan', hostname: HOST }]]) {
    answer = a; r = await call(good); ok(`no pass for ${name}`, r.status === 403 && !r.text.includes(PASS), String(r.status));
  }
  answer = { success: true, action: 'gold_loan', hostname: HOST }; sent = null;
  for (const [name, b] of [['no body', ''], ['not JSON', '{'], ['null', 'null'], ['an unknown form', { ...good, form: 'x' }], ['no token', { form: 'review' }], ['a short token', { ...good, token: 'x' }], ['a very long token', { ...good, token: 'x'.repeat(3000) }], ['a token that is not text', { ...good, token: { a: 1 } }]]) {
    r = await call(b); ok(`refused: ${name}`, r.status === 400 && !sent, String(r.status));
  }
  ok('GET is refused', (await call('', { method: 'GET' })).status === 404);
  ok('nothing was issued by the refused requests', calls.length === n);
  r = await call(good, { headers: { origin: 'https://example.com' } });
  ok('other websites cannot read the answer', r.h.get('access-control-allow-origin') === `https://${HOST}`);
  const err = console.error; console.error = () => undefined;
  answer = new Error('offline'); r = await call(good); ok('Cloudflare not reachable: no pass', r.status === 502 && !/offline|secret/.test(r.text));
  answer = { success: true, action: 'gold_loan', hostname: HOST }; globalThis.rpcResult = { data: null, error: { message: 'private detail' } };
  r = await call(good); ok('database error: no detail in the answer', r.status === 502 && !/private detail/.test(r.text));
  console.error = err;

  // ---------------------------------------------------------------- links in notifications
  const f = join(dir, 'x/links.ts'); writeFileSync(f, readFileSync(join(ROOT, 'src/lib/links.ts'), 'utf8'));
  const { dashboardLink } = await import(js(f));
  for (const l of ['/app/owner/enquiries', '/app/customer/finance', '/app/bank/rc/c0000000-0000-0000-0000-000000000001', '/app/owner/banks?tab=rc', '/app/employee']) ok(`opens ${l}`, dashboardLink(l) === l);
  for (const l of [null, undefined, '', '/', '/login', '//example.com', '/\\example.com', 'https://example.com', 'javascript:void(0)', ' /app/owner', '/app/owner\n', '/app/admin', '/app/owner/../x', '/app/owner//x', '/app/owner/x?u=https://example.com', '/app/owner/%2e%2e', '/app/owner/' + 'a'.repeat(200)]) ok(`ignores ${JSON.stringify(l)?.slice(0, 40)}`, dashboardLink(l) === undefined);
} finally { rmSync(dir, { recursive: true, force: true }); }
console.log(`${pass} of ${pass + fail} form-protection checks passed.`);
if (fail) process.exit(1);
