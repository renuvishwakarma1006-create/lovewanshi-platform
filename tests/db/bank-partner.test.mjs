/**
 * Adding a bank partner (45), on a throwaway LOCAL database with invented people:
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
const list = files(join(SB, 'proposed')).sort((a, b) => group(a) - group(b)), MINE = list.find((f) => /add_bank_partner/.test(f));
for (const f of list) if (f !== MINE) psql(DB, ['-f', join(SB, 'proposed', f)]);
const old = () => sql(`select md5(string_agg(f::text, '' order by id)) from public.finance_partners f where slug <> 'bajaj-finance' and display_name not like 'ZZ%'`), before = old();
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
console.log(`${n - bad} of ${n} bank partner checks passed.`); process.exit(bad ? 1 : 0);
