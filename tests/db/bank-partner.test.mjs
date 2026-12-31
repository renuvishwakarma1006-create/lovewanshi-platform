/**
 * Adding a bank partner (45), its services and editing (46), on a throwaway LOCAL database with invented people:
 *   su postgres -c "PGHOST=/var/run/postgresql PGUSER=postgres node tests/db/bank-partner.test.mjs"
 */
import { execFile, execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const host = process.env.PGHOST || 'localhost';
if (!(host.startsWith('/') || ['localhost', '127.0.0.1', '::1'].includes(host)) || process.env.DATABASE_URL) { console.error('These tests create and drop databases, so they run only on a local server.'); process.exit(2); }
const HERE = dirname(fileURLToPath(import.meta.url)), SB = join(HERE, '../../supabase'), DB = 'lw_bank_test';
const psql = (db, args, o = {}) => execFileSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-d', db, ...args], { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 1 << 26, ...o });
const sql = (s) => psql(DB, ['-c', s]).trim();
let n = 0, bad = 0;
const ok = (t, c, info = '') => { n++; if (!c) bad++; if (!c || process.env.VERBOSE) console.log(c ? 'ok  ' : 'FAIL', t, c ? '' : String(info).slice(0, 500)); };
/** 1 owner, 2 and 3 managers, 4 employee, 6 finance partner, 8 customer */
const as = (who, s) => new Promise((res) => execFile('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-d', DB, '-c',
  `select set_config('request.jwt.claims','{"aal":"aal1"}',false), set_config('request.jwt.claim.sub','${typeof who === 'number' ? `c0000000-0000-0000-0000-00000000000${who}` : ''}',false); set role ${who === 'anon' ? 'anon' : 'authenticated'};`, '-c', s], { encoding: 'utf8' },
  (e, out, err) => res({ ok: !e, out: out.split('\n').slice(1).join('\n').trim(), err: err || '' })));

psql('postgres', ['-c', `drop database if exists ${DB}`]); psql('postgres', ['-c', `create database ${DB}`]);
psql(DB, ['-f', join(HERE, 'shim.sql')]);
const files = (d) => readdirSync(d).filter((f) => f.endsWith('.sql')).sort();
for (const f of files(join(SB, 'migrations'))) psql(DB, [], { input: readFileSync(join(SB, 'migrations', f), 'utf8').replace(/^create extension if not exists pg_(net|cron).*$/gm, '') });
psql(DB, ['-f', join(HERE, 'seed.sql')]);
const group = (f) => (/_(owner_two_step|sales_list|customer_details|sales_by_staff)\.sql$/.test(f) ? 0 : /_(notification_security|rc_amount_validation|rls_auto_enable_execute|smaller_rules)\.sql$/.test(f) ? 1 : 2);
const list = files(join(SB, 'proposed')).sort((a, b) => group(a) - group(b)), MINE = list.find((f) => /add_bank_partner/.test(f)), NEXT = list.find((f) => /bank_partner_services/.test(f));
for (const f of list) if (f !== MINE && f !== NEXT) psql(DB, ['-f', join(SB, 'proposed', f)]);
const old = () => sql(`select md5(string_agg((to_jsonb(f) - 'details_shown')::text, '' order by id)) from public.finance_partners f where slug <> 'bajaj-finance' and display_name not like 'ZZ%'`), before = old();
psql(DB, ['-f', join(SB, 'proposed', MINE)]);

const LOGO = 'https://x.supabase.co/storage/v1/object/public/catalog-media/partner-logos/a-1.webp', add = (name, type = 'nbfc', logo = null, show = true) => `select public.add_bank_partner('${name}', '${type}', ${logo ? `'${logo}'` : 'null'}, ${show})`;
const shown = async (name) => (await as('anon', `select x->>'logo_url' is not null, x->>'official_partner' from jsonb_array_elements(public.finance_directory()) x where x->>'display_name' = '${name}'`)).out;
ok('the existing companies are the same', old() === before);
ok('visitors see Bajaj Finance, not as an official partner', (await shown('Bajaj Finance')) === 'f|false', await shown('Bajaj Finance'));
for (const [who, name] of [[1, 'the owner'], [2, 'a manager']]) {
  const r = await as(who, add(`ZZ Bank ${who}`, 'private_bank', LOGO));
  ok(`${name} adds a bank with its logo; visitors see it, not as an official partner`, r.ok && (await shown(`ZZ Bank ${who}`)) === 't|false', r.err);
}
ok('the owner is told about the one of the manager only', sql(`select string_agg(title, ',') from public.notifications where title like 'New bank partner%'`) === 'New bank partner · ZZ Bank 2');
ok('both are in the activity list', sql(`select count(*) from public.activity_logs where action = 'added the bank partner'`) === '2');
ok('hidden when chosen so', (await as(2, add('ZZ Hidden', 'nbfc', null, false))).ok && (await shown('ZZ Hidden')) === '');
for (const who of [4, 6, 8, 'anon']) ok(`account ${who} cannot add one or change a logo`, !(await as(who, add('ZZ No'))).ok && !(await as(who, `select public.set_bank_partner_logo((select id from public.finance_partners limit 1), '${LOGO}')`)).ok);
let r = await as(2, add('bajaj  FINANCE')); ok('the same name twice is refused', !r.ok && /already in the list/.test(r.err), r.err);
ok('no name, no type, a foreign logo address', !(await as(1, add(' '))).ok && !(await as(1, add('ZZ T', 'unverified'))).ok && !(await as(1, add('ZZ L', 'nbfc', 'https://evil.test/a.webp'))).ok);
r = await as(3, `select public.set_bank_partner_logo((select id from public.finance_partners where slug = 'bajaj-finance'), '${LOGO}')`);
ok('a manager adds the logo of Bajaj Finance', r.ok && (await shown('Bajaj Finance')) === 't|false', r.err);
r = await as(2, `update public.finance_partners set public_visibility = false where slug = 'axis-bank'`); ok('a manager still cannot hide or publish an existing company', !r.ok && /Only the owner/.test(r.err), r.err);
ok('the existing companies are still the same', old() === before);
psql(DB, ['-f', join(SB, 'proposed/rollback', MINE)]); ok('undone', old() === before && sql(`select count(*) from public.finance_partners where slug = 'bajaj-finance'`) === '0'); psql(DB, ['-f', join(SB, 'proposed', MINE)]);

// 46: services and editing
const dirOf = (cut) => sql(`select md5((select jsonb_agg(x ${cut ? "- 'services'" : ''} order by x->>'id') from jsonb_array_elements(public.finance_directory()) x)::text)`), list45 = dirOf(false), def45 = sql(`select md5(pg_get_functiondef('public.finance_directory'::regproc))`);
psql(DB, ['-f', join(SB, 'proposed', NEXT)]);
ok('the public list is the same, with an empty list of services', dirOf(true) === list45 && old() === before);
const BAJAJ = sql(`select id from public.finance_partners where slug = 'bajaj-finance'`), PHOTO = 'https://x.supabase.co/storage/v1/object/public/catalog-media/partner-services/a-1.webp';
const service = (name, photo = PHOTO, pub = true) => `insert into public.finance_partner_services (partner_id, name, details, photo_url, published) values ('${BAJAJ}', '${name}', 'Details', '${photo}', ${pub})`;
const seen = async () => (await as('anon', `select string_agg(v->>'name', ',' order by v->>'name') from jsonb_array_elements(public.finance_directory('bajaj-finance')->0->'services') v`)).out;
ok('the owner and a manager add services; visitors see the shown ones', (await as(1, service('ZZ One'))).ok && (await as(2, service('ZZ Two'))).ok && (await as(2, service('ZZ Secret', PHOTO, false))).ok && (await seen()) === 'ZZ One,ZZ Two', await seen());
const today = `(now() at time zone 'Asia/Kolkata')::date`, scheme = (name, day) => `insert into public.finance_partner_services (partner_id, kind, name, valid_until, published) values ('${BAJAJ}', 'scheme', '${name}', ${day}, true)`;
ok('schemes: shown until the last day, not after it', (await as(2, scheme('ZZ Today', today))).ok && (await as(2, scheme('ZZ Over', `${today} - 1`))).ok && (await seen()) === 'ZZ One,ZZ Today,ZZ Two', await seen());
ok('an unknown kind is refused', !(await as(1, `insert into public.finance_partner_services (partner_id, kind, name) values ('${BAJAJ}', 'loan', 'ZZ Kind')`)).ok);
await as(1, `delete from public.finance_partner_services where kind = 'scheme'`);
r = await as(3, `with u as (update public.finance_partner_services set name = 'ZZ Three' where name = 'ZZ One' returning id), d as (delete from public.finance_partner_services where name = 'ZZ Two' returning id) select (select count(*) from u) || '/' || (select count(*) from d)`);
ok('the other manager changes and deletes them', r.out === '1/1' && (await seen()) === 'ZZ Three', r.err + r.out);
ok('a foreign picture address and an empty name are refused', !(await as(1, service('ZZ Bad', 'https://evil.test/a.webp'))).ok && !(await as(1, service(' '))).ok);
for (const who of [4, 6, 8, 'anon']) {
  const w = await as(who, service('ZZ No')), v = await as(who, 'select count(*) from public.finance_partner_services'), c = await as(who, `update public.finance_partner_services set name = 'ZZ Hacked'`), e = await as(who, `select public.edit_bank_partner('${BAJAJ}', 'ZZ Hacked', 'nbfc')`);
  ok(`account ${who} cannot add, read, change services or edit a company`, !w.ok && (!v.ok || v.out === '0') && !e.ok && sql(`select count(*) from public.finance_partner_services where name = 'ZZ Hacked'`) === '0', c.err);
}
const edit = (name, type = 'nbfc', logo = 'null', show = true, more = '') => `select public.edit_bank_partner('${BAJAJ}', '${name}', '${type}', ${logo}, ${show}${more})`, row = () => sql(`select display_name || '|' || legal_name || '|' || company_type || '|' || slug || '|' || public_visibility || '|' || partnership_status || '|' || coalesce(logo_url, '-') from public.finance_partners where id = '${BAJAJ}'`);
r = await as(2, edit('Bajaj Finserv', 'finance_company', `'${LOGO}'`)); ok('a manager edits name, type and logo; the web address and the legal name stay', r.ok && row() === `Bajaj Finserv|Bajaj Finance Limited|finance_company|bajaj-finance|true|not_confirmed|${LOGO}`, r.err + row());
const info = async (s) => (await as('anon', `select concat_ws('|', x->>'company_type', x->>'description', x->>'official_website', x->>'customer_support_url', x->>'official_partner') from jsonb_array_elements(public.finance_directory('${s}')) x`)).out;
r = await as(1, `select public.edit_bank_partner((select id from public.finance_partners where slug = 'zz-bank-1'), 'ZZ Bank 1', 'public_bank', null, true, 'ZZ about', 'https://zz.test', 'https://zz.test/help')`);
ok('type, about text and links are shown after editing, never as an official partner', r.ok && (await info('zz-bank-1')) === 'public_bank|ZZ about|https://zz.test|https://zz.test/help|false', r.err + (await info('zz-bank-1')));
ok('a bad web address and a text that is too long are refused', !(await as(1, edit('Bajaj Finserv', 'nbfc', 'null', true, ", null, 'javascript:alert(1)'"))).ok && !(await as(1, edit('Bajaj Finserv', 'nbfc', 'null', true, ", repeat('x', 1501)"))).ok);
r = await as(1, edit('Bajaj Finance', 'nbfc', 'null', false)); ok('the owner hides it; the logo stays', r.ok && row().includes('|false|') && row().endsWith(LOGO) && (await shown('Bajaj Finance')) === '', r.err + row());
ok('the owner is told about the change of the manager only', sql(`select count(*) from public.notifications where title like 'Bank partner changed%'`) === '1');
r = await as(2, edit('Axis Bank')); ok('the name of another company is refused', !r.ok && /already in the list/.test(r.err), r.err);
ok('no change left the door of the system open', !(await as(2, `update public.finance_partners set public_visibility = false where slug = 'axis-bank'`)).ok && !(await as(2, `${edit('Bajaj Finance')}; update public.finance_partners set public_visibility = false where slug = 'axis-bank'`)).ok);
ok('every change is in the history of the owner', +sql(`select count(*) from public.finance_audit_log where table_name = 'finance_partner_services'`) === 9);
ok('the existing companies are the same to the end', old() === before);
psql(DB, ['-f', join(SB, 'proposed/rollback', NEXT)]); ok('46 undone', sql(`select md5(pg_get_functiondef('public.finance_directory'::regproc))`) === def45 && sql(`select to_regclass('public.finance_partner_services') is null`) === 't'); psql(DB, ['-f', join(SB, 'proposed', NEXT)]);
console.log(`${n - bad} of ${n} bank partner checks passed.`); process.exit(bad ? 1 : 0);
