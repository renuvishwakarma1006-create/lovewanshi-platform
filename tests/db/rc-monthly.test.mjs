/**
 * RC limits that are full again on the 1st of every month, the new names, and deleting an RC (40), on a throwaway LOCAL
 * database with invented people:
 *   su postgres -c "PGHOST=/var/run/postgresql PGUSER=postgres node tests/db/rc-monthly.test.mjs"
 */
import { execFile, execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const host = process.env.PGHOST || 'localhost';
if (!(host.startsWith('/') || ['localhost', '127.0.0.1', '::1'].includes(host)) || process.env.DATABASE_URL) { console.error('These tests create and drop databases, so they run only on a local server.'); process.exit(2); }
const HERE = dirname(fileURLToPath(import.meta.url)), SB = join(HERE, '../../supabase'), DB = 'lw_rcm_test';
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
const list = files(join(SB, 'proposed')).sort((a, b) => group(a) - group(b)), MINE = list.find((f) => /rc_monthly_and_delete/.test(f));
for (const f of list) if (f !== MINE) psql(DB, ['-f', join(SB, 'proposed', f)]);

const [P1, P2] = sql(`select id from public.finance_partners order by sort limit 2`).split('\n');
const cat = Object.fromEntries(sql(`select name || '=' || id from public.rc_categories`).split('\n').map((x) => x.split('=')));
const FIG = (a, day = null) => sql(`select concat_ws('/', sanctioned::float8, outstanding::float8, pending_recovery::float8, available::float8) from private.rc_figures('${a}'${day ? `, ${day}` : ''})`);
const M0 = `date_trunc('month', current_date)::date`, LAST = `(${M0} - 1)`, BEFORE = `(${M0} - 6)`, NEXT = `(${M0} + interval '1 month')::date`;
const mk = (who, name, limit, o = {}) => as(who, `select public.rc_create_account('${o.partner ?? P1}', '${name}', ${limit}, current_date, p_valid_from => ${o.from ?? 'current_date - 100'}, p_valid_to => ${o.to ?? 'current_date + 300'}, p_facility_ref => ${o.code ? `'${o.code}'` : 'null'}, p_categories => array['${cat.Tractors}']::uuid[])`);
let no = 0;
const use = (acc, amount, day = 'current_date', loan = `LAN-${++no}`) => `select public.rc_record('${acc}', 'utilization', ${amount}, ${day}, p_customer_ref => 'ZZ Customer', p_vehicle_ref => 'MP04ZZ0001', p_product_name => 'ZZ Model', p_invoice_no => '${loan}', p_invoice_date => ${day})`;
const up = (acc, amount, ref, day = 'current_date', submit = true) => `select public.rc_save_settlement(null, '${acc}', ${amount}, ${day}, ${ref ? `'${ref}'` : 'null'}, null, null, ${submit})`;
const step = (id, what, amount = 'null', note = null) => `select public.rc_settlement_step('${id}', '${what}', ${amount}, ${note ? `'${note}'` : 'null'})`;
const fix = (acc, entry, day = 'current_date') => `select public.rc_record('${acc}', 'reversal', null, ${day}, p_remarks => 'wrong', p_parent => '${entry}')`;

// ---------------------------------------------------------------- the file itself
const A = (await mk(1, 'ZZ Axis Tractor', 3000000)).out;
await as(1, use(A, 700000)); await as(1, up(A, 200000, 'AG-0'));
const lines = () => sql(`select md5(string_agg(l::text, E'\\n' order by seq)) from public.rc_ledger l`) + sql(`select md5(string_agg(s::text, E'\\n' order by id)) from public.rc_settlements s`) + sql(`select md5(string_agg(a::text, E'\\n' order by id)) from public.rc_accounts a`);
const before = lines(), figBefore = FIG(A);
psql(DB, ['-f', join(SB, 'proposed', MINE)]);
ok('the file changes no entry, no RC and no figure of this month', lines() === before && FIG(A) === figBefore && figBefore === '3000000/700000/200000/2300000', FIG(A));

// ---------------------------------------------------------------- the example of the owner: 30 lakh, 10 lakh used, 3 lakh entered
const S0 = sql(`select id from public.rc_settlements where reference = 'AG-0'`); await as(1, step(S0, 'reject', 'null', 'start again'));
await as(1, use(A, 300000));
eq('30 lakh, 10 lakh used', FIG(A), '3000000/1000000/0/2000000');
const S1 = (await as(1, up(A, 300000, 'AG-1'))).out;
eq('waiting: the available limit stays', FIG(A), '3000000/1000000/300000/2000000');
ok('owner: available goes up to 23 lakh, the total stays 30 lakh', (await as(1, step(S1, 'confirm_restore'))).ok && FIG(A) === '3000000/700000/0/2300000', FIG(A));

// ---------------------------------------------------------------- the 1st of the next month
eq('on the last day of the month 7 lakh are used', FIG(A, `${NEXT} - 1`), '3000000/700000/0/2300000');
eq('on the 1st the full limit is there again', FIG(A, NEXT), '3000000/0/0/3000000');
eq('the sums since the start stay', sql(`select utilized_total::float8 || '/' || recovered::float8 || '/' || utilization_pct::float8 from private.rc_figures('${A}', ${NEXT})`), '1000000/300000/0');
eq('no entry is removed', sql(`select count(*) from public.rc_ledger where account_id = '${A}'`), '7');

// an RC that was used last month
const B = (await mk(2, 'ZZ HDFC Cars', 1000000, { code: 'DSA-77' })).out;
ok('used completely last month', (await as(2, use(B, 1000000, LAST))).ok && FIG(B, LAST) === '1000000/1000000/0/0', FIG(B, LAST));
eq('this month it is full', FIG(B), '1000000/0/0/1000000');
eq('the list shows the same', (await as(3, `select concat_ws('/', outstanding::float8, available::float8, is_low) from public.rc_overview() where account_id = '${B}'`)).out, '0/1000000/f');
await refused('last month nothing more fits', 2, use(B, 1, BEFORE), /^Not enough RC limit in \w+ \d{4}\. Available: ₹0\. This entry: ₹1\. Short by ₹1\./);
ok('this month the whole limit fits once more', (await as(3, use(B, 1000000))).ok && FIG(B) === '1000000/1000000/0/0', FIG(B));
await refused('and not a rupee more', 3, use(B, 0.01), /^Not enough RC limit\. Available: ₹0/);
await refused('the same loan account number twice', 3, use(A, 1, 'current_date', 'lan-1'), /Loan account number lan-1 is already recorded in this RC \(RC-\d+\)/);

// ---------------------------------------------------------------- entries that arrive late
const C = (await mk(1, 'ZZ Late', 1000000)).out;
await as(2, use(C, 600000, BEFORE)); await as(2, use(C, 100000));
const SL = (await as(2, up(C, 200000, 'AG-L', LAST))).out;
eq('waiting from last month does not count now', FIG(C) + ' ' + FIG(C, LAST), '1000000/100000/0/900000 1000000/600000/200000/400000');
ok('confirmed late: it counts in its own month, never above the limit of this month', (await as(3, step(SL, 'confirm_restore'))).ok && FIG(C) === '1000000/100000/0/900000' && FIG(C, LAST) === '1000000/400000/0/600000', FIG(C) + FIG(C, LAST));
await refused('more than was used that month', 2, up(C, 400001, 'AG-M', LAST), /more than the amount that is used in \w+ \d{4} \(₹4,00,000\)/);
await refused('more than is used this month', 2, up(C, 100001, 'AG-M'), /more than the amount that is used \(₹1,00,000\)/);
const old = sql(`select id from public.rc_ledger where account_id = '${C}' and kind = 'utilization' and amount = 600000`);
await refused('a correction cannot be older than the entry', 1, fix(C, old, `${BEFORE} - 1`), /cannot be before the entry itself/);
await refused('a correction that leaves more paid back than used', 1, fix(C, old), /More is settled/);
const rest = sql(`select id from public.rc_ledger where account_id = '${C}' and kind = 'confirmed_recovery'`);
ok('taking last month back changes only last month', (await as(1, fix(C, rest))).ok && FIG(C) === '1000000/100000/0/900000' && FIG(C, LAST) === '1000000/600000/0/400000', FIG(C) + FIG(C, LAST));
ok('correcting an old use as well', (await as(1, fix(C, old))).ok && FIG(C) === '1000000/100000/0/900000' && FIG(C, LAST) === '1000000/0/0/1000000', FIG(C) + FIG(C, LAST));
const race = await Promise.all([1, 2, 3, 1, 2, 3].map((w) => as(w, use(C, 300000))));
ok('six people at once: three fit, never below zero', race.filter((x) => x.ok).length === 3 && FIG(C) === '1000000/1000000/0/0', FIG(C));
ok('amounts held back stay held back in the next month', (() => { sql(`update public.rc_accounts set held_amount = 50000 where id = '${A}'`); const f = FIG(A, NEXT); sql(`update public.rc_accounts set held_amount = 0 where id = '${A}'`); return f === '3000000/0/0/2950000'; })());
ok('raising the limit: the next month starts with the new limit', (await as(2, `select public.rc_record('${A}', 'limit_enhancement', 500000, current_date, p_remarks => 'more')`)).ok && FIG(A, NEXT) === '3500000/0/0/3500000', FIG(A, NEXT));

// ---------------------------------------------------------------- names and numbers
const n1 = (await as(1, up(A, 1000, 'AG-1'))).ok;
ok('the same agreement number again with another amount', n1);
await refused('exactly the same entry twice', 1, up(A, 1000, 'ag-1'), /^This is already recorded \(ST-\d+\)/);
await refused('the agreement number is needed', 1, up(A, 1000, null), /Enter the agreement number/);
ok('one DSA code on two RCs', (await mk(1, 'ZZ HDFC Tractor', 500000, { code: 'DSA-77' })).ok);
await refused('the same RC twice', 1, `select public.rc_create_account('${P1}', 'zz hdfc tractor', 5, current_date, p_facility_ref => 'dsa-77')`, /This RC is already there/);
ok('the messages use the new names', sql(`select count(*) from public.notifications where title ~ '^(Limit used|Utilization of limit to confirm|Limit available again|New RC added)'`) > 5 && sql(`select count(*) from public.notifications where title ~ 'settlement' and created_at > (select min(created_at) from public.notifications where title like 'Limit used%')`) === '0');

// ---------------------------------------------------------------- the notice on the 1st
const X = (await mk(1, 'ZZ Ended', 1000, { to: 'current_date + 1' })).out, note = () => sql(`select count(*) from public.notifications where title like 'RC limit renewed%'`);
sql(`select private.rc_month_notice((${NEXT}))`);
eq('one notice each for the owner and both managers, none for others', sql(`select string_agg(recipient_role || '', ',' order by recipient_role::text) from public.notifications where title like 'RC limit renewed%'`), 'manager,manager,owner');
ok('it names the RCs with the amount and leaves out an expired one', sql(`select body from public.notifications where title like 'RC limit renewed%' limit 1`).includes('ZZ HDFC Cars ₹10,00,000') && (!sql(`select body from public.notifications where title like 'RC limit renewed%' limit 1`).includes('ZZ Ended') || sql(`select ${NEXT} <= current_date + 1`) === 't'));
const n0 = note(); sql('select private.rc_daily_checks()'); ok('the daily check sends it only on the 1st', (note() !== n0) === (sql('select extract(day from current_date) = 1') === 't') || sql('select extract(day from current_date) = 1') === 't');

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
eq('who may bring it back sees it with the reason', (await as(1, `select account_name || '|' || reason || '|' || sanctioned::float8 from public.rc_deleted_accounts()`)).out, 'ZZ Axis Tractor|entered by mistake|3500000');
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
ok('undone: the entries stay, everything ever used counts again', lines() === now && FIG(B) === '1000000/2000000/0/-1000000', FIG(B));
psql(DB, ['-f', join(SB, 'proposed', MINE)]); eq('applied once more', FIG(B), '1000000/1000000/0/0');

console.log(`${n - bad} of ${n} monthly RC checks passed.`); process.exit(bad ? 1 : 0);
