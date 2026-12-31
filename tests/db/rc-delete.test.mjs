/**
 * The names of the RC section and deleting an RC (40), on a throwaway LOCAL
 * database with invented people:
 *   su postgres -c "PGHOST=/var/run/postgresql PGUSER=postgres node tests/db/rc-delete.test.mjs"
 */
import { execFile, execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const host = process.env.PGHOST || 'localhost';
if (!(host.startsWith('/') || ['localhost', '127.0.0.1', '::1'].includes(host)) || process.env.DATABASE_URL) { console.error('These tests create and drop databases, so they run only on a local server.'); process.exit(2); }
const HERE = dirname(fileURLToPath(import.meta.url)), SB = join(HERE, '../../supabase'), DB = 'lw_rcd_test';
const psql = (db, args, o = {}) => execFileSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-d', db, ...args], { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 1 << 26, ...o });
const sql = (s) => psql(DB, ['-c', s]).trim();
let n = 0, bad = 0;
const ok = (t, c, info = '') => { n++; if (!c) bad++; if (!c || process.env.VERBOSE) console.log(c ? 'ok  ' : 'FAIL', t, c ? '' : String(info).slice(0, 500)); };
const eq = (t, got, want) => ok(t, got === want, `got ${got} | wanted ${want}`);
const uid = (i) => `c0000000-0000-0000-0000-00000000000${i}`;
/** one statement as a signed-in person: 1 owner, 2 and 3 managers, 4 and 5 employees, 6 and 7 finance partners (companies 1 and 2), 8 customer */
const as = (who, s) => new Promise((res) => execFile('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-d', DB, '-c',
  `select set_config('request.jwt.claims','{"aal":"aal1"}',false), set_config('request.jwt.claim.sub','${typeof who === 'number' ? uid(who) : ''}',false); set role ${who === 'anon' ? 'anon' : 'authenticated'};`, '-c', s], { encoding: 'utf8' },
  (e, out, err) => res({ ok: !e, out: out.split('\n').slice(1).join('\n').trim(), err: (err || '').split('\n').filter((l) => /ERROR/.test(l)).join(' ').replace(/^ERROR:\s*/, '') })));
const refused = async (t, who, s, why) => { const r = await as(who, s); ok(t, !r.ok && why.test(r.err), r.ok ? `accepted: ${r.out}` : r.err); };

psql('postgres', ['-c', `drop database if exists ${DB}`]); psql('postgres', ['-c', `create database ${DB}`]); psql('postgres', ['-c', `alter database ${DB} set timezone to 'Asia/Kolkata'`]); // current_date is the date in India
psql(DB, ['-f', join(HERE, 'shim.sql')]);
const files = (d) => readdirSync(d).filter((f) => f.endsWith('.sql')).sort();
for (const f of files(join(SB, 'migrations'))) psql(DB, [], { input: readFileSync(join(SB, 'migrations', f), 'utf8').replace(/^create extension if not exists pg_(net|cron).*$/gm, '') });
psql(DB, ['-f', join(HERE, 'seed.sql')]);
const group = (f) => (/_(owner_two_step|sales_list|customer_details|sales_by_staff)\.sql$/.test(f) ? 0 : /_(notification_security|rc_amount_validation|rls_auto_enable_execute|smaller_rules)\.sql$/.test(f) ? 1 : 2);
const list = files(join(SB, 'proposed')).sort((a, b) => group(a) - group(b)), MINE = list.find((f) => /rc_names_and_delete/.test(f)), NAME = list.find((f) => /increase_limit_name/.test(f)), NOEXP = list.find((f) => /rc_without_expiry/.test(f));
for (const f of list) if (f !== MINE && f !== NAME && f !== NOEXP && !/delete_and_bring_back/.test(f)) psql(DB, ['-f', join(SB, 'proposed', f)]);

const [P1, P2] = sql(`select id from public.finance_partners order by sort limit 2`).split('\n');
const cat = Object.fromEntries(sql(`select name || '=' || id from public.rc_categories`).split('\n').map((x) => x.split('=')));
const FIG = (a) => sql(`select concat_ws('/', sanctioned::float8, outstanding::float8, pending_recovery::float8, available::float8) from private.rc_figures('${a}')`);
const mk = (who, name, limit, o = {}) => as(who, `select public.rc_create_account('${o.partner ?? P1}', '${name}', ${limit}, current_date, p_valid_from => ${o.from ?? 'current_date - 100'}, p_valid_to => ${o.to ?? 'current_date + 300'}, p_facility_ref => ${o.code ? `'${o.code}'` : 'null'}, p_categories => array['${cat.Tractors}']::uuid[])`);
let no = 0;
const use = (acc, amount, day = 'current_date', loan = `LAN-${++no}`) => `select public.rc_record('${acc}', 'utilization', ${amount}, ${day}, p_customer_ref => 'ZZ Customer', p_vehicle_ref => 'MP04ZZ0001', p_product_name => 'ZZ Model', p_invoice_no => '${loan}', p_invoice_date => ${day})`;
const up = (acc, amount, ref, day = 'current_date', submit = true) => `select public.rc_save_settlement(null, '${acc}', ${amount}, ${day}, ${ref ? `'${ref}'` : 'null'}, null, null, ${submit})`;
const step = (id, what, amount = 'null', note = null) => `select public.rc_settlement_step('${id}', '${what}', ${amount}, ${note ? `'${note}'` : 'null'})`;

// ---------------------------------------------------------------- the file itself
const A = (await mk(1, 'ZZ Axis Tractor', 3000000)).out;
await as(1, use(A, 700000)); await as(1, up(A, 200000, 'AG-0'));
const lines = () => sql(`select md5(string_agg(l::text, E'\\n' order by seq)) from public.rc_ledger l`) + sql(`select md5(string_agg(s::text, E'\\n' order by id)) from public.rc_settlements s`) + sql(`select md5(string_agg(a::text, E'\\n' order by id)) from public.rc_accounts a`);
const before = lines(), figBefore = FIG(A);
psql(DB, ['-f', join(SB, 'proposed', MINE)]);
// ---------------------------------------------------------------- 42: one new name in one message, nothing else
const fn = () => sql(`select pg_get_functiondef(oid) || proacl::text || prosecdef::text from pg_proc where proname = 'rc_record'`), rest = () => sql(`select md5(string_agg(pg_get_functiondef(p.oid), '' order by p.oid::regprocedure::text)) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.prokind = 'f' and p.proname <> 'rc_record'`);
const fn40 = fn(), rest40 = rest(); psql(DB, ['-f', join(SB, 'proposed', NAME)]);
ok('42 changes only the one text', fn() !== fn40 && fn() === fn40.replace("'Utilization of limit to confirm'", "'Increase limit to confirm'") && rest() === rest40);
psql(DB, ['-f', join(SB, 'proposed', NAME)]); ok('42 a second time changes nothing', fn().includes('Increase limit to confirm') && !fn().includes('Utilization of limit to confirm'));
psql(DB, ['-f', join(SB, 'proposed/rollback', NAME)]); ok('42 undone', fn() === fn40); psql(DB, ['-f', join(SB, 'proposed', NAME)]);
ok('the file changes no entry, no RC and no figure', lines() === before && FIG(A) === figBefore && figBefore === '3000000/700000/200000/2300000', FIG(A));

// ---------------------------------------------------------------- the example of the owner: 30 lakh, 10 lakh used, 3 lakh entered
const S0 = sql(`select id from public.rc_settlements where reference = 'AG-0'`); await as(1, step(S0, 'reject', 'null', 'start again'));
await as(1, use(A, 300000));
eq('30 lakh, 10 lakh used', FIG(A), '3000000/1000000/0/2000000');
const S1 = (await as(1, up(A, 300000, 'AG-1'))).out;
eq('waiting: the available limit stays', FIG(A), '3000000/1000000/300000/2000000');
ok('owner: available goes up to 23 lakh, the total stays 30 lakh', (await as(1, step(S1, 'confirm_restore'))).ok && FIG(A) === '3000000/700000/0/2300000', FIG(A));

// ---------------------------------------------------------------- the limit goes on: what is used stays used until it is made available again
const B = (await mk(2, 'ZZ HDFC Cars', 1000000, { code: 'DSA-77' })).out;
ok('used two months ago, still used today', (await as(2, use(B, 600000, 'current_date - 60'))).ok && FIG(B) === '1000000/600000/0/400000', FIG(B));
await refused('more than is left', 3, use(B, 400001), /^Not enough RC limit\. Available: ₹4,00,000\. This entry: ₹4,00,001\. Short by ₹1\./);
await refused('the same loan account number twice', 3, use(A, 1, 'current_date', 'lan-1'), /Loan account number lan-1 is already recorded in this RC \(RC-\d+\)/);
await refused('more than is used', 2, up(B, 600001, 'AG-M'), /more than the amount that is used \(₹6,00,000\)/);

// ---------------------------------------------------------------- names and numbers
const n1 = (await as(1, up(A, 1000, 'AG-1'))).ok;
ok('the same agreement number again with another amount', n1);
await refused('exactly the same entry twice', 1, up(A, 1000, 'ag-1'), /^This is already recorded \(ST-\d+\)/);
await refused('the agreement number is needed', 1, up(A, 1000, null), /Enter the agreement number/);
ok('one DSA code on two RCs', (await mk(1, 'ZZ HDFC Tractor', 500000, { code: 'DSA-77' })).ok);
await refused('the same RC twice', 1, `select public.rc_create_account('${P1}', 'zz hdfc tractor', 5, current_date, p_facility_ref => 'dsa-77')`, /This RC is already there/);
ok('the messages use the new names', sql(`select count(*) from public.notifications where title ~ '^(Limit used|Increase limit to confirm|Limit available again|New RC added)'`) > 5 && sql(`select count(*) from public.notifications where title ~ 'settlement' and created_at > (select min(created_at) from public.notifications where title like 'Limit used%')`) === '0');

// ---------------------------------------------------------------- deleting an RC
const count = (who) => as(who, `select concat_ws('/', (select count(*) from public.rc_overview()), (select count(*) from public.rc_accounts), (select count(distinct account_id) from public.rc_ledger), (select count(distinct account_id) from public.rc_settlements))`).then((r) => r.out);
const del = (acc, why = 'entered by mistake') => `select public.rc_delete_account('${acc}', '${why}')`, all0 = { owner: await count(1), bank: await count(6) };
const SO = (await as(2, up(A, 2000, 'AG-OPEN'))).out, figs2 = FIG(A), keep2 = lines();
const own = () => sql(`select md5(string_agg(l::text, '' order by seq)) from public.rc_ledger l where account_id = '${A}'`) + sql(`select md5(string_agg(s::text, '' order by id)) from public.rc_settlements s where account_id = '${A}'`) + sql(`select md5(a::text) from public.rc_accounts a where id = '${A}'`), own2 = own();
for (const w of [4, 6, 7, 8]) await refused(`person ${w} cannot delete`, w, del(A), /not authorised/);
await refused('nor somebody who is not signed in', 'anon', del(A), /permission denied/);
await refused('a reason is needed', 2, del(A, ' '), /Enter the reason/);
await as(1, `select public.rc_set_access('${P1}', 'a0000000-0000-0000-0000-000000000002', null, true, true, true, false)`);
await refused('a manager without the right to change limits', 3, del(A), /not authorised/);
ok('a manager deletes it', (await as(2, del(A))).ok);
ok('twice is harmless', (await as(1, del(A))).ok && sql(`select count(*) from public.rc_deleted`) === '1');
const less = (s, k) => s.split('/').map((v, i) => (k[i] ? v - 1 : +v)).join('/');
eq('gone from every list: the owner', await count(1), less(all0.owner, [1, 0, 0, 0]));
eq('gone completely for the finance partner', await count(6), less(all0.bank, [1, 1, 1, 1]));
eq('and for a manager without that right', await count(3), less(await count(1), [0, 1, 1, 1]));
for (const [t, s] of [['use', use(A, 1)], ['add', up(A, 1, 'AG-Z')], ['a step', step(SO, 'confirm_restore')], ['raise', `select public.rc_record('${A}', 'limit_enhancement', 1, current_date, p_remarks => 'x')`],
  ['a document', `select public.rc_add_document('${A}', 'Letter', '${P1}/${A}/a.pdf')`], ['details', `select public.rc_save_details('${A}', 'ZZ New name', null, null, current_date - 100, 10, 'active', null, null, array['${cat.Tractors}']::uuid[], '{}', null, null, null, 0, 0)`]]) await refused(`nothing can be done with it: ${t}`, 1, s, /This RC is deleted|not found/);
eq('nothing of it changed', lines(), keep2);
eq('no alert for it', (await sql(`select count(*) from jsonb_array_elements(public.automation_rc_alerts()->'items') i where i->'record'->>'account_id' = '${A}'`)), '0');
ok('a new one with the same name is possible', (await mk(1, 'ZZ Axis Tractor', 10)).ok);
eq('who may bring it back sees it with the reason', (await as(1, `select account_name || '|' || reason || '|' || sanctioned::float8 from public.rc_deleted_accounts()`)).out, 'ZZ Axis Tractor|entered by mistake|3000000');
eq('others do not', (await Promise.all([3, 4, 6, 8].map((w) => as(w, 'select count(*) from public.rc_deleted_accounts()')))).map((r) => r.out).join(''), '0000');
await refused('the list cannot be read directly', 1, 'select * from public.rc_deleted', /permission denied/);
ok('the reason is not in the history the finance partner reads', (await as(6, `select count(*) from public.finance_audit_log where new_data::text like '%entered by mistake%'`)).out === '0');
ok('the owner is told', sql(`select body from public.notifications where title = 'RC deleted · ZZ Axis Tractor' and recipient_role = 'owner'`).endsWith('entered by mistake'));
await refused('a finance partner cannot bring it back', 6, `select public.rc_restore_account('${A}')`, /not authorised/);
let stop = ''; try { psql(DB, ['-f', join(SB, 'proposed/rollback', MINE)]); } catch (e) { stop = String(e.stderr); } ok('the undo file stops while an RC is deleted', /Bring them back first/.test(stop), stop);
ok('brought back exactly as it was', (await as(1, `select public.rc_restore_account('${A}')`)).ok && own() === own2 && FIG(A) === figs2 && (await as(1, `select count(*) from public.rc_overview() where account_id = '${A}'`)).out === '1', FIG(A));
ok('and it works again', (await as(1, step(SO, 'confirm_restore'))).ok && (await as(1, use(A, 1))).ok);
ok('both steps are in the activity list', sql(`select string_agg(action, ',' order by created_at) from public.activity_logs where target like 'ZZ Axis Tractor%'`) === 'deleted the RC,brought back the RC');

// ---------------------------------------------------------------- nothing for others, and back
eq('employee, customer and another company see nothing', (await Promise.all([4, 7, 8].map((w) => as(w, 'select (select count(*) from public.rc_overview()) + (select count(*) from public.rc_ledger) + (select count(*) from public.rc_settlements)')))).map((r) => r.out).join(''), '000');
const now = lines(); psql(DB, ['-f', join(SB, 'proposed/rollback', MINE)]);
ok('undone: entries and figures stay', lines() === now && FIG(B) === '1000000/600000/0/400000', FIG(B));
psql(DB, ['-f', join(SB, 'proposed', MINE)]); eq('applied once more', FIG(B), '1000000/600000/0/400000');

// ---------------------------------------------------------------- 43: an RC limit has no expiry date
const C = (await mk(1, 'ZZ Dated RC', 500000, { code: 'DSA-43' })).out;
sql(`update public.rc_accounts set valid_from = current_date - 400, valid_to = current_date - 1 where id = '${C}'`);
await refused('with a date that has passed nothing could be used', 1, use(C, 1000), /expired/);
const dates = () => sql(`select string_agg(account_name || coalesce(valid_to::text, '-'), ',' order by id) from public.rc_accounts`), before43 = dates(), lines43 = lines().slice(0, 64), sums43 = sql('select sum(sanctioned_limit) from public.rc_accounts'), dated = sql('select count(valid_to) from public.rc_accounts');
psql(DB, ['-f', join(SB, 'proposed', NOEXP)]);
ok('43: no RC has an expiry date, limits and entries are the same', sql('select count(valid_to) from public.rc_accounts') === '0' && lines().slice(0, 64) === lines43 && sql('select sum(sanctioned_limit) from public.rc_accounts') === sums43);
eq('43: every date is kept in the activity list', sql(`select count(*) from public.activity_logs where action = 'removed the expiry date of the RC'`), dated);
ok('43: the limit can be used again', (await as(1, use(C, 1000))).ok && FIG(C) === '500000/1000/0/499000', FIG(C));
ok('43: a new RC needs no date', sql(`select valid_to is null from public.rc_accounts where account_name = 'ZZ HDFC Cars'`) === 't');
psql(DB, ['-f', join(SB, 'proposed/rollback', NOEXP)]); ok('43 undone: the date is back', dates() === before43); psql(DB, ['-f', join(SB, 'proposed', NOEXP)]);

console.log(`${n - bad} of ${n} RC delete checks passed.`); process.exit(bad ? 1 : 0);
