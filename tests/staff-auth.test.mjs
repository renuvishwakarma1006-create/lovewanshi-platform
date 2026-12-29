// Staff sign-in limits (supabase/functions/staff-auth) with an invented staff list in memory. Nothing is sent anywhere.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';
import { stripTypeScriptTypes } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = mkdtempSync(join(ROOT, 'node_modules/.tmp-staff-'));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else { fail++; console.log(`  FAIL ${name}${info ? ' → ' + info : ''}`); } };
const rows = []; const STAFF = { 'MGR-901': 'manager', 'EMP-901': 'employee' }; const GOOD = 'right-password'; let countFails = false;
globalThis.mock = {
  from: (table) => {
    let list = table === 'staff_login_attempts' ? rows : Object.entries(STAFF).map(([staff_code, role]) => ({ id: staff_code, staff_code, role, is_active: true }));
    const q = {
      insert: async (r) => { rows.push({ id: rows.length, created_at: new Date().toISOString(), ...r }); return { error: null }; },
      select: () => q, limit: () => q,
      eq: (k, v) => { list = list.filter((r) => r[k] === v); return q; },
      gte: (k, v) => { list = list.filter((r) => r[k] >= v); return q; },
      maybeSingle: async () => ({ data: list[0] ?? null }),
      then: (done) => done(countFails ? { data: null, count: null, error: { message: 'x' } } : { data: list, count: list.length, error: null }),
    };
    return q;
  },
  auth: { admin: { getUserById: async (id) => ({ data: { user: { email: `${id}@test.invalid` } } }) },
    signInWithPassword: async ({ password }) => (password === GOOD ? { data: { session: { access_token: 'a', refresh_token: 'r' } } } : { data: {}, error: { message: 'x' } }) },
};
try {
  let handler;
  globalThis.Deno = { env: { get: (k) => (k === 'SITE_ORIGINS' ? undefined : 'http://db.invalid') }, serve: (h) => { handler = h; } };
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

  rows.length = 0;
  const from = async (ip, claimed, origin, password = 'wrong', id = 'EMP-901') => (await handler(new Request('http://f.invalid/staff-auth/login', { method: 'POST', body: JSON.stringify({ staff_id: id, password }),
    headers: { 'cf-connecting-ip': ip, 'x-forwarded-for': `${claimed}, ${ip}`, ...(origin ? { origin } : {}) } })));
  for (let i = 0; i < 20; i++) await from('198.51.100.9', `203.0.113.${i}`, null, 'wrong', `EMP-${700 + i}`);
  ok('an address made up by the visitor does not get around the limit', (await from('198.51.100.9', '203.0.113.99', null, GOOD)).status === 429 && new Set(rows.map((r) => r.ip_hash)).size === 1);
  rows.length = 0;
  let a = await from(HOME, HOME, 'https://www.lovewanshienterprises.com', GOOD);
  ok('our website may sign people in', a.status === 200 && a.headers.get('access-control-allow-origin') === 'https://www.lovewanshienterprises.com' && a.headers.get('cache-control') === 'no-store');
  a = await from(HOME, HOME, 'https://evil.example', GOOD);
  ok('another website may not, and nothing is counted', a.status === 403 && a.headers.get('access-control-allow-origin') !== 'https://evil.example' && rows.length === 1);
  a = await handler(new Request('http://f.invalid/staff-auth/login', { method: 'OPTIONS', headers: { origin: 'https://www.lovewanshienterprises.com' } }));
  ok('the browser’s question before the sign-in is answered', a.status === 200 && /POST/.test(a.headers.get('access-control-allow-methods')) && /content-type/.test(a.headers.get('access-control-allow-headers')));
  countFails = true; ok('when attempts cannot be counted, nobody signs in', (await from(HOME, HOME, null, GOOD)).status === 500); countFails = false;

  // two-step login: the owner-only functions want the code once the account has a phone set up
  let copy = 0;
  const load = async (name) => { // each copy takes the pretend database that is in place now
    const f = `${name}-${++copy}.mjs`;
    writeFileSync(join(dir, f), stripTypeScriptTypes(readFileSync(join(ROOT, `supabase/functions/${name}/index.ts`), 'utf8').replace("'npm:@supabase/supabase-js@2'", "'./mock.mjs'"), { mode: 'transform' }));
    await import(pathToFileURL(join(dir, f)).href); return handler;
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

  // lost phone: every code of that person goes, the devices are logged out, and it is written down
  {
    const did = []; factors = undefined;
    const table = (t) => { const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: t === 'employees' ? { id: 'e1' } : { id: 'u1', role: 'owner', is_active: true, full_name: 'Owner' } }), insert: async (r) => { did.push(`log ${r.action} ${r.target}`); return {}; } }; return q; };
    globalThis.mock = { from: table, rpc: async (f, a) => { did.push(`${f} ${a.p_user}`); return {}; },
      auth: { getUser: async (t) => ({ data: { user: t ? { id: 'o', factors } : null } }), admin: { mfa: { listFactors: async () => ({ data: { factors: [{ id: 'f1' }, { id: 'f2' }] }, error: null }), deleteFactor: async ({ id, userId }) => { did.push(`delete ${id} ${userId}`); return { error: null }; } } } } };
    const fn = await load('staff-admin');
    const call = async (code, headers = { authorization: 'Bearer x.e30.x' }) => (await fn(new Request('http://f.invalid/staff-admin/reset-two-step', { method: 'POST', headers, body: JSON.stringify({ code }) }))).status;
    ok('staff-admin: lost phone', await call('EMP-901') === 200 && did.join() === 'delete f1 u1,delete f2 u1,staff_revoke_sessions u1,log switched off two-step login EMP-901', did.join());
    did.length = 0; ok('not for the owner’s own ID, and not without signing in', await call('OWN-001') === 400 && await call('EMP-901', {}) === 401 && !did.length, did.join());
    ok('staff-admin refuses other websites', await call('EMP-901', { authorization: 'Bearer x.e30.x', origin: 'https://evil.example' }) === 403 && !did.length);
  }
  // managers: only employees of the own team, and only some of the routes
  {
    factors = undefined; const writes = []; const team = { m1: null, m2: 'm1', m3: null }; let me = { id: 'u', role: 'manager', is_active: true, full_name: 'Mgr Two', manager_id: 'm2' }; let taken = 0; const created = [];
    const EMP = { 'EMP-901': { id: 'e1', code: 'EMP-901', name: 'One', manager_id: 'm1', status: 'active' }, 'EMP-902': { id: 'e2', code: 'EMP-902', name: 'Two', manager_id: 'm2', status: 'inactive' }, 'EMP-903': { id: 'e3', code: 'EMP-903', name: 'Three', manager_id: 'm3', status: 'active' } };
    const PRO = { 'EMP-901': { id: 'p1', role: 'employee', is_active: true, staff_code: 'EMP-901' }, 'EMP-903': { id: 'p3', role: 'employee', is_active: true, staff_code: 'EMP-903' }, 'MGR-901': { id: 'p9', role: 'manager', is_active: true, staff_code: 'MGR-901' } };
    const table = (t) => { let code, id; const q = { select: () => q, not: () => q, like: () => q, order: () => q, eq: (k, v) => { if (k === 'code' || k === 'staff_code') code = v; if (k === 'id') id = v; return q; },
      maybeSingle: async () => ({ data: t === 'employees' ? EMP[code] ?? null : t === 'managers' ? (id ? { id } : code === 'MGR-901' ? { id: 'm1', code, name: 'Mgr One' } : null) : code ? PRO[code] ?? null : me }),
      then: (done) => done({ data: t === 'employees' ? Object.values(EMP) : t === 'managers' ? Object.entries(team).map(([i, w], n) => ({ id: i, team_with: w, code: `MGR-90${n + 1}` })) : Object.values(PRO), error: null }),
      insert: async (r) => { if (t === 'employees' && taken-- > 0) return { error: { code: '23505' } }; writes.push([t, r]); return { error: null }; }, update: (r) => { writes.push([t, r]); return q; } }; return q; };
    globalThis.mock = { from: table, rpc: async () => ({ data: [] }), auth: { getUser: async () => ({ data: { user: { id: 'u', factors } } }), admin: { createUser: async (u) => { created.push(u); return { data: { user: { id: 'new' } } }; }, updateUserById: async (i) => { writes.push(['password', i]); return { error: null }; } } } };
    const fn = await load('staff-admin');
    const call = async (route, body = {}) => { const r = await fn(new Request(`http://f.invalid/staff-admin/${route}`, { method: 'POST', headers: { authorization: 'Bearer x.e30.x' }, body: JSON.stringify(body) })); return [r.status, await r.json()]; };
    const PW = 'Test-password-1'; const sent = () => writes.filter(([t]) => t === 'notifications').map(([, r]) => `${r.recipient_role}:${r.recipient_id}:${r.title}`).join('|');
    let r = await call('list'); ok('a manager lists the shared team only, without emails', r[0] === 200 && r[1].staff.map((x) => x.code).join() === 'EMP-901,EMP-902' && r[1].staff.every((x) => x.recovery_email === null), JSON.stringify(r[1]));
    r = await call('add-slot', { kind: 'employee', manager_code: 'MGR-903' }); ok('a manager makes the next employee ID, always for the own team', r[1].code === 'EMP-904' && writes.at(-2)[1].manager_id === 'm2', JSON.stringify(writes.at(-2)));
    taken = 2; r = await call('add-slot', { kind: 'employee' }); ok('when somebody else was faster, it is tried again', r[0] === 200); taken = 9; r = await call('add-slot', { kind: 'employee' }); ok('but not for ever', r[0] === 400); taken = 0;
    ok('a manager cannot make a manager ID', (await call('add-slot', { kind: 'manager' }))[0] === 403);
    writes.length = 0; r = await call('activate', { code: 'EMP-902', name: 'New Person', phone: '', password: PW, recovery_email: 'someone@test.invalid' });
    ok('a manager opens the account; the recovery email is left to the owner', r[0] === 200 && created[0].app_metadata.staff_code === 'EMP-902' && created[0].email.endsWith('@staff.lovewanshi.internal'), JSON.stringify(r));
    ok('the team and the owner are told', sent() === 'manager:m2:New employee in your team|owner:null:New employee added', sent());
    writes.length = 0; ok('a new password for the own team', (await call('set-password', { code: 'EMP-901', password: PW }))[0] === 200 && writes.some(([t, i]) => t === 'password' && i === 'p1'));
    writes.length = 0; ok('removing from the own team', (await call('deactivate', { code: 'EMP-901' }))[0] === 200 && sent() === 'manager:m1:Employee removed from your team|owner:null:Employee removed', sent());
    writes.length = 0; let refused = true; for (const [route, code] of [['set-password', 'EMP-903'], ['deactivate', 'EMP-903'], ['activate', 'EMP-903'], ['set-password', 'MGR-901'], ['deactivate', 'MGR-901'], ['activate', 'MGR-901'], ['set-password', 'OWN-001'], ['reactivate', 'EMP-901'], ['update', 'EMP-901'], ['reset-two-step', 'EMP-901']]) { const x = await call(route, { code, password: PW, name: 'X Y', phone: '' }); if (x[0] < 400) { refused = false; console.log('   ', route, code, x); } }
    ok('other teams, managers, the owner and all other routes are refused, and nothing is written', refused && !writes.length, JSON.stringify(writes));
    for (const [who, x] of [['a deactivated manager', { ...me, is_active: false }], ['a manager without a team record', { ...me, manager_id: null }], ['an employee', { ...me, role: 'employee' }], ['a customer', { ...me, role: 'customer' }], ['a bank user', { ...me, role: 'bank' }]]) { const keep = me; me = x; ok(`${who} is refused`, (await call('list'))[0] === 403 && (await call('add-slot', { kind: 'employee' }))[0] === 403); me = keep; }
    factors = [{ status: 'verified' }]; ok('two-step login comes first for managers too', (await call('list'))[0] === 401); factors = undefined;
    me = { id: 'o', role: 'owner', is_active: true, full_name: 'Owner', manager_id: null }; writes.length = 0;
    r = await call('add-slot', { kind: 'manager' }); ok('the owner makes the next manager ID', r[1].code === 'MGR-904', JSON.stringify(r));
    writes.length = 0; r = await call('activate', { code: 'EMP-902', name: 'New Person', phone: '', password: PW, manager_code: 'MGR-901' }); ok('the owner chooses the manager in the same step', writes.some(([t, x]) => t === 'employees' && x.manager_id === 'm1'), JSON.stringify(writes));
    writes.length = 0; await call('activate', { code: 'EMP-902', name: 'New Person', phone: '', password: PW }); ok('when the owner adds someone, only the team is told', sent() === 'manager:m2:New employee in your team', sent());
  }
  // WhatsApp: only messages signed by Meta are saved
  {
    const saved = []; let secret = null;
    const q = { select: () => q, eq: () => q, order: () => q, limit: () => q, maybeSingle: async () => ({ data: null }), insert: async (r) => { saved.push(r); return {}; }, update: () => q };
    globalThis.mock = { from: () => q, rpc: async () => ({ data: { app_secret: secret, verify_token: 'token-901', hook_secret: 'hook-901' } }) };
    const fn = await load('whatsapp');
    const body = JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ from: '910000000901', type: 'text', id: 'm1', text: { body: 'ZZ TEST' } }] } }] }] });
    const sign = (s) => `sha256=${createHmac('sha256', s).update(body).digest('hex')}`;
    const send = async (sig) => (await fn(new Request('http://f.invalid/whatsapp/webhook', { method: 'POST', body, headers: sig ? { 'x-hub-signature-256': sig } : {} }))).status;
    ok('whatsapp: without the App Secret nothing is accepted', await send() === 401 && await send(sign('')) === 401 && !saved.length);
    secret = 's'.repeat(32);
    ok('whatsapp: unsigned and wrongly signed messages are refused', await send() === 401 && await send(sign('other')) === 401 && !saved.length);
    ok('whatsapp: a message signed by Meta is saved', await send(sign(secret)) === 200 && saved.length === 1 && saved[0].body === 'ZZ TEST');
    const get = async (t) => { const r = await fn(new Request(`http://f.invalid/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=${t}&hub.challenge=42`)); return `${r.status} ${await r.text()}`; };
    ok('whatsapp: the set-up question from Meta works', await get('token-901') === '200 42' && (await get('wrong')).startsWith('403'));
    const hook = async (h) => (await fn(new Request('http://f.invalid/whatsapp/dispatch', { method: 'POST', body: '{}', headers: { 'x-lw-hook': h } }))).status;
    ok('whatsapp: our own server calls need the hook secret', await hook('hook-901') === 200 && await hook('hook-902') === 403 && await hook('') === 403);
  }
} finally { rmSync(dir, { recursive: true, force: true }); }
console.log(`${pass} of ${pass + fail} staff sign-in checks passed.`);
if (fail) process.exit(1);
