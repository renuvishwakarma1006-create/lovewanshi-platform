// Staff sign-in limits (supabase/functions/staff-auth) with an invented staff list in memory. Nothing is sent anywhere.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = mkdtempSync(join(ROOT, 'node_modules/.tmp-staff-'));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else { fail++; console.log(`  FAIL ${name}${info ? ' → ' + info : ''}`); } };
const rows = []; const STAFF = { 'MGR-901': 'manager', 'EMP-901': 'employee' }; const GOOD = 'right-password';
globalThis.mock = {
  from: (table) => {
    let list = table === 'staff_login_attempts' ? rows : Object.entries(STAFF).map(([staff_code, role]) => ({ id: staff_code, staff_code, role, is_active: true }));
    const q = {
      insert: async (r) => { rows.push({ id: rows.length, created_at: new Date().toISOString(), ...r }); return { error: null }; },
      select: () => q, limit: () => q,
      eq: (k, v) => { list = list.filter((r) => r[k] === v); return q; },
      gte: (k, v) => { list = list.filter((r) => r[k] >= v); return q; },
      maybeSingle: async () => ({ data: list[0] ?? null }),
      then: (done) => done({ data: list, count: list.length, error: null }),
    };
    return q;
  },
  auth: { admin: { getUserById: async (id) => ({ data: { user: { email: `${id}@test.invalid` } } }) },
    signInWithPassword: async ({ password }) => (password === GOOD ? { data: { session: { access_token: 'a', refresh_token: 'r' } } } : { data: {}, error: { message: 'x' } }) },
};
try {
  let handler;
  globalThis.Deno = { env: { get: () => 'http://db.invalid' }, serve: (h) => { handler = h; } };
  writeFileSync(join(dir, 'mock.mjs'), 'export const createClient = () => globalThis.mock;');
  writeFileSync(join(dir, 'fn.mjs'), stripTypeScriptTypes(readFileSync(join(ROOT, 'supabase/functions/staff-auth/index.ts'), 'utf8').replace("'npm:@supabase/supabase-js@2'", "'./mock.mjs'")));
  await import(pathToFileURL(join(dir, 'fn.mjs')).href);
  const login = async (staff_id, password, ip) => (await handler(new Request('http://f.invalid/staff-auth/login', { method: 'POST', headers: { 'x-forwarded-for': ip }, body: JSON.stringify({ staff_id, password }) }))).status;
  const HOME = '198.51.100.1', STRANGER = '198.51.100.2', NEW = '198.51.100.3';

  ok('the right password signs in', await login('MGR-901', GOOD, HOME) === 200);
  for (let i = 0; i < 5; i++) await login('MGR-901', 'wrong', STRANGER);
  ok('after 5 wrong attempts the stranger is paused, even with the right password', await login('MGR-901', GOOD, STRANGER) === 429);
  ok('so is every address this person has not used before', await login('MGR-901', GOOD, NEW) === 429);
  ok('the staff member can still sign in from the usual address', await login('MGR-901', GOOD, HOME) === 200);
  for (let i = 0; i < 4; i++) ok(`own wrong attempt ${i + 1} is answered as wrong`, await login('MGR-901', 'wrong', HOME) === 401);
  await login('MGR-901', 'wrong', HOME);
  ok('5 wrong attempts from the usual address pause it too', await login('MGR-901', GOOD, HOME) === 429);
  for (const r of rows) r.created_at = new Date(Date.now() - 16 * 60000).toISOString();
  ok('after 15 minutes it works again', await login('MGR-901', GOOD, STRANGER) === 200);
  rows.length = 0;
  rows.push({ staff_code: 'EMP-901', ip_hash: 'x', kind: 'login', ok: true, created_at: new Date().toISOString() });
  for (let i = 0; i < 5; i++) await login('EMP-901', 'wrong', STRANGER);
  ok('a sign-in from another address does not help the stranger', await login('EMP-901', GOOD, STRANGER) === 429);
  rows.length = 0; await login('EMP-901', GOOD, HOME); rows[0].created_at = new Date(Date.now() - 31 * 86400000).toISOString();
  for (let i = 0; i < 5; i++) await login('EMP-901', 'wrong', STRANGER);
  ok('a usual address is forgotten after 30 days', await login('EMP-901', GOOD, HOME) === 429);
  rows.length = 0;
  for (let i = 0; i < 20; i++) await login(`EMP-${800 + i}`, 'wrong', NEW);
  ok('one address: 20 wrong attempts over all IDs, as before', await login('EMP-901', GOOD, NEW) === 429);

  // two-step login: the owner-only functions want the code once the account has a phone set up
  const load = async (name) => {
    writeFileSync(join(dir, `${name}.mjs`), stripTypeScriptTypes(readFileSync(join(ROOT, `supabase/functions/${name}/index.ts`), 'utf8').replace("'npm:@supabase/supabase-js@2'", "'./mock.mjs'"), { mode: 'transform' }));
    await import(pathToFileURL(join(dir, `${name}.mjs`)).href); return handler;
  };
  const token = (claims) => `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x`;
  // answers every query with the owner's row, or with an empty list
  const owner = new Proxy({}, { get: (_, k) => (k === 'then' ? (done) => done({ data: [], error: null }) : k === 'maybeSingle' ? async () => ({ data: { role: 'owner', is_active: true } }) : () => owner) });
  let factors;
  globalThis.mock = { from: () => owner, rpc: async () => ({ data: [], error: null }), auth: { getUser: async () => ({ data: { user: { id: 'o', factors } } }), admin: { listUsers: async () => ({ data: { users: [] } }) } } };
  for (const [name, path, refused] of [['staff-admin', 'list', 401], ['whatsapp', 'check', 403]]) {
    const fn = await load(name);
    const call = async (t) => (await fn(new Request(`http://f.invalid/${name}/${path}`, { method: 'POST', headers: { authorization: `Bearer ${t}` }, body: '{}' }))).status;
    factors = undefined; ok(`${name}: works as before without two-step login`, await call(token({ aal: 'aal1' })) === 200, await call(token({ aal: 'aal1' })));
    factors = [{ status: 'unverified' }]; ok(`${name}: an unfinished set-up changes nothing`, await call(token({ aal: 'aal1' })) === 200);
    factors = [{ status: 'verified' }]; ok(`${name}: the password alone is refused`, await call(token({ aal: 'aal1' })) === refused && await call(token({})) === refused && await call('broken') === refused);
    ok(`${name}: works after the code`, await call(token({ aal: 'aal2' })) === 200);
  }
} finally { rmSync(dir, { recursive: true, force: true }); }
console.log(`${pass} of ${pass + fail} staff sign-in checks passed.`);
if (fail) process.exit(1);
