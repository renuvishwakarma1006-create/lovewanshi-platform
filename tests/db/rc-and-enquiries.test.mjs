/**
 * RC limits with products, settlements and shared limits (36), and deleting an enquiry (35), on a throwaway LOCAL
 * database with invented people:
 *   su postgres -c "PGHOST=/var/run/postgresql PGUSER=postgres node tests/db/rc-and-enquiries.test.mjs"
 */
import { execFile, execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const host = process.env.PGHOST || 'localhost';
if (!(host.startsWith('/') || ['localhost', '127.0.0.1', '::1'].includes(host)) || process.env.DATABASE_URL) { console.error('These tests create and drop databases, so they run only on a local server.'); process.exit(2); }
const HERE = dirname(fileURLToPath(import.meta.url)), SB = join(HERE, '../../supabase'), DB = 'lw_rc_test';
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
const list = files(join(SB, 'proposed')).sort((a, b) => group(a) - group(b)), DEL = list.find((f) => /delete_enquiries/.test(f)), MINE = list.find((f) => /rc_facilities/.test(f));
for (const f of list) if (f !== DEL && f !== MINE && !/rc_names_and_delete|delete_and_bring_back|increase_limit_name|rc_without_expiry/.test(f)) psql(DB, ['-f', join(SB, 'proposed', f)]);

const [P1, P2] = sql(`select id from public.finance_partners order by sort limit 2`).split('\n');
const M1 = 'a0000000-0000-0000-0000-000000000001', M2 = 'a0000000-0000-0000-0000-000000000002', E1 = 'b0000000-0000-0000-0000-000000000001';
// an account as it is on the website today: category typed as text, one manager with every right, the other one may only record
const OLD = (await as(1, `select public.rc_create_account('${P1}', 'ZZ Old RC', 3000000, current_date - 30, p_category => 'tractors', p_valid_from => current_date - 30, p_valid_to => current_date + 300)`)).out;
await as(1, `select public.rc_set_access('${P1}', '${M1}', null, true, true, true, true)`); await as(1, `select public.rc_set_access('${P1}', '${M2}', null, true, true, false, false)`);
await as(1, `select public.rc_record('${OLD}', 'utilization', 500000, current_date - 20, 'OLD-1')`);
const PEND = (await as(2, `select public.rc_record('${OLD}', 'pending_recovery', 100000, current_date - 10, 'OLD-UTR')`)).out;
const FIG = (a) => sql(`select concat_ws('/', sanctioned::float8, outstanding::float8, pending_recovery::float8, available::float8) from private.rc_figures('${a}')`);
const lines = () => sql(`select md5(string_agg(concat_ws('|', id, seq, txn_no, kind, amount, txn_date, reference, parent_id, limit_before, limit_after, created_by_name), E'\\n' order by seq)) from public.rc_ledger`);
const before = { fig: FIG(OLD), lines: lines(), third: (await as(3, `select count(*) from public.rc_overview()`)).out, enq: sql(`select md5(string_agg(e::text, '' order by id)) from public.enquiries e`) };
psql(DB, ['-f', join(SB, 'proposed', DEL)]); psql(DB, ['-f', join(SB, 'proposed', MINE)]);
ok('the files change no amount, no ledger entry and no enquiry', FIG(OLD) === before.fig && lines() === before.lines && sql(`select md5(string_agg(e::text, '' order by id)) from public.enquiries e`) === before.enq, FIG(OLD));
eq('a recovery that was waiting becomes a submitted settlement', sql(`select status || amount::float8 || reference from public.rc_settlements where entry_id = '${PEND}'`), 'submitted100000OLD-UTR');
const once = join(SB, 'one-time/20261230_rc_access_and_category.sql'); psql(DB, ['-f', once]); psql(DB, ['-f', once]);
eq('one-time step: the existing account gets its category, no amount moves', sql(`select product_category || cardinality(category_ids) from public.rc_accounts where id = '${OLD}'`) + FIG(OLD), 'Tractors1' + before.fig);

// ------------------------------------------------------------------ who may do what
const cat = Object.fromEntries(sql(`select name || '=' || id from public.rc_categories`).split('\n').map((x) => x.split('=')));
ok('ten categories are there', Object.keys(cat).length === 10 && !!cat['Cars and four-wheelers'] && !!cat['Loading vehicles']);
const rights = async (who) => (await as(who, `select count(*) filter (where can_view) || '/' || count(*) filter (where can_record) || '/' || count(*) filter (where can_verify) || '/' || count(*) filter (where can_manage_limits) from public.rc_my_access()`)).out;
const all = sql('select count(*) from public.finance_partners'), every = [all, all, all, all].join('/');
eq('the owner may do everything for every finance partner', await rights(1), every);
eq('manager 1 may do everything for every finance partner', await rights(2), every);
eq('manager 2 may do everything for every finance partner', await rights(3), every);
eq('an employee sees nothing without access', await rights(4), '0/0/0/0');
eq('finance partner staff see their own company, nothing to change', await rights(6), '1/0/0/0');
eq('a customer sees nothing', await rights(8), '0/0/0/0');
await as(1, `select public.rc_set_access('${P2}', '${M2}', null, true, true, false, false)`);
eq('the owner can take single rights away', (await as(3, `select can_record || '/' || can_verify || '/' || can_manage_limits from public.rc_my_access() where partner_id = '${P2}'`)).out, 'true/false/false');
await as(1, `select public.rc_set_access('${P2}', '${M2}', null, false)`);
eq('and the whole access of one manager to one partner', (await as(3, `select count(*) from public.rc_my_access() where partner_id = '${P2}'`)).out + (await as(2, `select count(*) from public.rc_my_access() where partner_id = '${P2}'`)).out, '01');
await as(1, `select public.rc_set_access('${P2}', '${M2}', null, true, true, true, true)`);
await refused('a manager cannot change access', 2, `select public.rc_set_access('${P2}', '${M2}', null, false)`, /Only the owner/);

// ------------------------------------------------------------------ lists
const NP = (await as(2, `select public.rc_add_partner('ZZ Test Bank')`)).out;
eq('a manager adds a finance partner; it stays hidden and unverified', sql(`select display_name || public_visibility || verification_status || slug from public.finance_partners where id = '${NP}'`), 'ZZ Test Bankfalseunverifiedzz-test-bank');
eq('it is not on the website', (await as('anon', `select (public.finance_directory())::text ilike '%zz-test-bank%'`)).out, 'f');
await refused('the same partner twice', 1, `select public.rc_add_partner(' zz test  bank ')`, /already in the list/);
for (const who of [4, 6, 8]) await refused(`person ${who} cannot add a partner`, who, `select public.rc_add_partner('ZZ X${who}')`, /Only the owner or a manager/);
const DRONE = (await as(2, `select public.rc_save_category(null, 'Drones')`)).out;
ok('a manager adds a category without new code', /^[0-9a-f-]{36}$/.test(DRONE));
await refused('the same category twice', 1, `select public.rc_save_category(null, 'drones')`, /already in the list/);
const T575 = (await as(1, `select public.rc_save_product(null, '${cat.Tractors}', 'Mahindra 575 DI')`)).out, T744 = (await as(3, `select public.rc_save_product(null, '${cat.Tractors}', 'Swaraj 744')`)).out;
await refused('an employee cannot change the lists', 4, `select public.rc_save_category(null, 'ZZ')`, /Only the owner or a manager/);
await refused('nobody writes the lists directly', 1, `insert into public.rc_categories (name) values ('ZZ direct')`, /permission denied/);

// ------------------------------------------------------------------ the example of the brief: Axis Bank, tractors 30 lakh, cars 20 lakh, one shared limit
const mk = (who, name, limit, cats, o = '') => as(who, `select public.rc_create_account('${NP}', '${name}', ${limit}, current_date - 5, p_valid_from => current_date - 5, p_valid_to => current_date + 300, p_categories => array[${cats.map((c) => `'${c}'`).join(',')}]::uuid[]${o})`);
const TR = (await mk(1, 'ZZ Tractor RC', 3000000, [cat.Tractors], `, p_facility_ref => 'AX-1', p_interest => 11.5, p_terms => 'Monthly', p_notes => 'only for us'`)).out;
const CR = (await mk(3, 'ZZ Car RC', 2000000, [cat['Cars and four-wheelers']])).out, SH = (await mk(2, 'ZZ Shared RC', 5000000, [cat.Tractors, cat['JCB machines'], cat.Harvesters])).out;
eq('a new account: everything is available', FIG(TR), '3000000/0/0/3000000');
eq('a shared limit counts once in the total', (await as(1, `select sum(sanctioned)::float8 || '/' || count(*) from public.rc_overview() where partner_id = '${NP}'`)).out, '10000000/3');
eq('details are on the list', (await as(2, `select concat_ws('|', facility_ref, product_category, interest_rate::float8, repayment_terms, internal_notes) from public.rc_overview() where account_id = '${TR}'`)).out, 'AX-1|Tractors|11.5|Monthly|only for us');
await refused('the same reference twice', 1, `select public.rc_create_account('${NP}', 'ZZ Twin', 1000, current_date, p_facility_ref => 'ax-1')`, /already used/);
await refused('an expiry before the start', 1, `select public.rc_create_account('${NP}', 'ZZ Dates', 1000, current_date, p_valid_from => current_date, p_valid_to => current_date - 1)`, /after the start/);
await refused('an employee cannot add an account', 4, `select public.rc_create_account('${NP}', 'ZZ', 1000, current_date)`, /not authorised/);
await refused('finance partner staff cannot add an account', 6, `select public.rc_create_account('${P1}', 'ZZ', 1000, current_date)`, /not authorised/);

const use = (acc, amount, o = {}) => `select public.rc_record('${acc}', 'utilization', ${amount}, ${o.date ?? 'current_date'}, p_category => ${o.cat ? `'${o.cat}'` : 'null'}, p_product => ${o.product ? `'${o.product}'` : 'null'}, p_product_name => ${o.name ? `'${o.name}'` : 'null'},
  p_invoice_no => ${o.inv ? `'${o.inv}'` : 'null'}, p_invoice_date => ${o.invDate ?? 'null'}, p_employee => ${o.emp ? `'${o.emp}'` : 'null'}, p_vehicle_ref => 'CH-1', p_client_key => ${o.key ? `'${o.key}'` : 'null'}, p_exception_reason => ${o.why ? `'${o.why}'` : 'null'}, p_remarks => null)`;
const U1 = (await as(2, use(TR, 500000, { inv: 'INV-1', invDate: 'current_date', product: T575, emp: E1 }))).out;
eq('5 lakh used: 25 lakh available', FIG(TR), '3000000/500000/0/2500000');
eq('the entry keeps what was bought, by whom, and who recorded it', sql(`select concat_ws('|', (select name from public.rc_categories where id = category_id), product_name, invoice_no, invoice_date = current_date, employee_name, created_by_name is not null, created_at > now() - interval '1 hour') from public.rc_ledger where id = '${U1}'`), 'Tractors|Mahindra 575 DI|INV-1|t|E One · EMP-901|t|t');
await refused('a car on the tractor limit', 1, use(TR, 1000, { cat: cat['Cars and four-wheelers'], name: 'Swift' }), /does not cover Cars and four-wheelers. It covers: Tractors/);
await refused('the same invoice twice', 1, use(TR, 1000, { inv: 'inv-1' }), /already recorded/);
await refused('more than available', 1, use(TR, 2500000.01), /Not enough RC limit. Available: ₹25,00,000/);
await refused('more than available, even with a reason of the owner', 1, use(TR, 2500001, { why: 'please' }), /Not enough RC limit/);
await refused('before the limit starts', 2, use(TR, 1000, { date: 'current_date - 9' }), /starts on/);
await refused('an invoice from the future', 1, use(TR, 1000, { inv: 'F', invDate: 'current_date + 1' }), /invoice date/);
await refused('a shared limit asks for the category', 1, use(SH, 1000), /Choose the product category/);
await refused('a product under the wrong category', 1, use(SH, 1000, { cat: cat['JCB machines'], product: T575 }), /another category/);
ok('a shared limit takes each of its categories', (await as(1, use(SH, 1000000, { cat: cat['JCB machines'], name: 'JCB 3DX' }))).ok && (await as(3, use(SH, 500000, { cat: cat.Tractors, name: 'Swaraj' }))).ok && FIG(SH) === '5000000/1500000/0/3500000', FIG(SH));
for (const who of [4, 6, 8]) await refused(`person ${who} cannot record`, who, use(TR, 1), /not authorised|not found/);
await refused('manager without a second step or login: nothing for visitors', 'anon', use(TR, 1), /permission denied/);
const KEY = 'f0000000-0000-0000-0000-0000000000aa', two = await Promise.all([as(1, use(CR, 10, { key: KEY })), as(1, use(CR, 10, { key: KEY })), as(1, use(CR, 10, { key: KEY }))]);
ok('a form sent three times at once is one entry', new Set(two.map((x) => x.out)).size === 1 && FIG(CR) === '2000000/10/0/1999990', FIG(CR));
const LAST = 'f0000000-0000-0000-0000-0000000000ab', FULL = (await mk(1, 'ZZ Small RC', 100, [cat['Spare parts']])).out, last = await Promise.all([1, 2, 3].map(() => as(1, use(FULL, 100, { key: LAST }))));
ok('also when the first one uses the whole limit', last.every((x) => x.ok) && new Set(last.map((x) => x.out)).size === 1 && FIG(FULL) === '100/100/0/0', last.map((x) => x.err).join());
const race = await Promise.all([1, 2, 3, 1, 2, 3].map((w) => as(w, use(CR, 600000))));
ok('six people at once: three fit, the others are refused, never below zero', race.filter((x) => x.ok).length === 3 && FIG(CR) === '2000000/1800010/0/199990', `${race.map((x) => x.ok)} ${FIG(CR)}`);
await refused('the ledger cannot be changed', 1, `update public.rc_ledger set amount = 1 where id = '${U1}'`, /permission denied|cannot be changed/);

// only some products of a category
await as(1, `select public.rc_save_details('${TR}', 'ZZ Tractor RC', null, null, current_date - 5, 10, 'active', null, 'AX-1', array['${cat.Tractors}']::uuid[], array['${T575}']::uuid[], 12, 'Monthly', 'only for us', 0, 0)`);
await refused('a product that is not allowed', 1, use(TR, 1000, { product: T744 }), /covers only: Mahindra 575 DI/);
await refused('a product that is not named', 1, use(TR, 1000, { name: 'something' }), /covers only/);
ok('the allowed product', (await as(1, use(TR, 500000, { product: T575 }))).ok && FIG(TR) === '3000000/1000000/0/2000000', FIG(TR));

// ------------------------------------------------------------------ settlement, as in the brief: 10 lakh used, 3 lakh settled
const save = (acc, amount, ref, submit = true, id = null, key = null) => `select public.rc_save_settlement(${id ? `'${id}'` : 'null'}, '${acc}', ${amount}, current_date, ${ref ? `'${ref}'` : 'null'}, 'paid', null, ${submit}, ${key ? `'${key}'` : 'null'})`;
const step = (id, what, amount = 'null', note = null) => `select public.rc_settlement_step('${id}', '${what}', ${amount}, ${note ? `'${note}'` : 'null'})`;
const st = (id) => sql(`select concat_ws('/', status, verified_amount::float8, restored_amount::float8) from public.rc_settlements where id = '${id}'`);
const S1 = (await as(2, save(TR, 200000, null, false))).out;
ok('a draft changes no figure', st(S1) === 'draft/0/0' && FIG(TR) === '3000000/1000000/0/2000000', FIG(TR));
ok('a draft can be corrected, and needs a reference to be submitted', !(await as(2, save(TR, 300000, null, true, S1))).ok && (await as(2, save(TR, 300000, 'UTR-1', true, S1))).ok && st(S1) === 'submitted/0/0', st(S1));
eq('submitted: 3 lakh pending, still 20 lakh available', FIG(TR), '3000000/1000000/300000/2000000');
await refused('a submitted settlement cannot be changed', 2, save(TR, 1, 'UTR-1', true, S1), /already submitted/);
await refused('nor deleted', 1, `select public.rc_discard_settlement('${S1}')`, /cannot be deleted/);
await refused('the same UTR twice', 1, save(TR, 5, 'utr-1'), /already used for settlement ST-/);
await refused('restoring before the payment is confirmed', 3, step(S1, 'restore'), /Confirm the payment first/);
await refused('the manager who recorded it cannot confirm it', 2, step(S1, 'confirm'), /Another authorised person/);
await refused('nor restore it', 2, step(S1, 'confirm_restore'), /Another authorised person/);
ok('manager 2 starts checking and confirms', (await as(3, step(S1, 'start'))).ok && st(S1) === 'under_verification/0/0' && (await as(3, step(S1, 'confirm'))).ok && st(S1) === 'settled/300000/0', st(S1));
eq('confirmed, not restored: the available limit is still 20 lakh', FIG(TR), '3000000/1000000/300000/2000000');
ok('restored', (await as(3, step(S1, 'restore'))).ok && st(S1) === 'restored/300000/300000', st(S1));
eq('restored: 7 lakh used, 23 lakh available', FIG(TR), '3000000/700000/0/2300000');
await refused('nothing more can be restored', 1, step(S1, 'restore'), /finished/);
eq('every step is kept with the name', sql(`select string_agg(action || ':' || status, ' ' order by id) from public.rc_settlement_events where settlement_id = '${S1}'`), 'submitted:submitted checking:under_verification payment confirmed:settled restored:restored');

const S2 = (await as(1, save(TR, 200000, 'UTR-2'))).out;
ok('a part arrived: partly settled, only that part is restored', (await as(1, step(S2, 'confirm_restore', 150000))).ok && st(S2) === 'partially_settled/150000/150000' && FIG(TR) === '3000000/550000/50000/2450000', st(S2) + FIG(TR));
await refused('not more than was confirmed', 1, step(S2, 'restore', 1), /Confirm the payment first/);
await refused('not more than the settlement', 1, step(S2, 'confirm', 200001), /more than the settlement/);
await refused('not less than is restored already', 1, step(S2, 'confirm', 100000), /already restored/);
ok('the rest never came: closed, only the restored part counts', (await as(2, step(S2, 'reject', 'null', 'rest not received'))).ok && st(S2) === 'restored/150000/150000' && FIG(TR) === '3000000/550000/0/2450000', st(S2) + FIG(TR));
const S3 = (await as(2, save(TR, 550000, 'UTR-3'))).out;
await refused('not more than is still to be settled', 2, save(TR, 1, 'UTR-4'), /still to be settled/);
await refused('a dispute needs a reason', 3, step(S3, 'dispute'), /Enter the reason/);
ok('disputed, then rejected: nothing is restored, and the UTR can be used again', (await as(3, step(S3, 'dispute', 'null', 'not on the statement'))).ok && st(S3) === 'disputed/0/0' && (await as(3, step(S3, 'reject', 'null', 'bounced'))).ok && st(S3) === 'rejected/0/0' && FIG(TR) === '3000000/550000/0/2450000'
  && (await as(1, save(TR, 50000, 'UTR-3'))).ok, st(S3) + FIG(TR));
const S4 = sql(`select id from public.rc_settlements where reference = 'UTR-3' and status = 'submitted'`);
const both = await Promise.all([as(1, step(S4, 'confirm_restore')), as(3, step(S4, 'confirm_restore')), as(1, step(S4, 'confirm_restore'))]);
ok('three people restore at once: it counts once', both.filter((x) => x.ok).length === 1 && FIG(TR) === '3000000/500000/0/2500000', FIG(TR));
const back = sql(`select l.id from public.rc_ledger l join public.rc_settlements s on s.entry_id = l.parent_id where s.id = '${S4}' and l.kind = 'confirmed_recovery'`);
ok('a restoration entered by mistake is corrected with a new entry', (await as(1, `select public.rc_record('${TR}', 'reversal', null, current_date, p_remarks => 'wrong', p_parent => '${back}')`)).ok && st(S4) === 'rejected/50000/0' && FIG(TR) === '3000000/550000/0/2450000', st(S4) + FIG(TR));
await refused('settlements cannot be written directly', 1, `update public.rc_settlements set restored_amount = 1 where id = '${S3}'`, /permission denied/);
let guard = ''; try { sql(`update public.rc_settlements set amount = 1 where id = '${S3}'`); } catch (e) { guard = String(e.stderr); } ok('nor changed behind the back of the rules', /cannot be changed/.test(guard));
guard = ''; try { sql(`delete from public.rc_settlement_events`); } catch (e) { guard = String(e.stderr); } ok('the steps cannot be deleted', /cannot be changed or deleted/.test(guard));

// ------------------------------------------------------------------ the finance partner's own staff (company 1)
const S5 = sql(`select id from public.rc_settlements where entry_id = '${PEND}'`), draft = (await as(3, save(OLD, 1000, null, false))).out;
eq('they see their own accounts and settlements, no drafts, no notes', (await as(6, `select (select count(*) from public.rc_overview()) || '/' || (select count(*) from public.rc_settlements) || '/' || (select count(*) from public.rc_account_notes) || '/' || (select count(*) from public.rc_ledger where partner_id <> '${P1}')`)).out, '1/1/0/0');
ok('a draft and the reasons for holding money back stay inside', !/draft/.test((await as(6, `select coalesce(string_agg(new_data::text, ''), '') from public.finance_audit_log where table_name = 'rc_settlements'`)).out) && (await as(6, `select count(*) from public.finance_audit_log where table_name = 'rc_settlements'`)).ok);
eq('another company sees nothing of it', (await as(7, `select (select count(*) from public.rc_overview()) || '/' || (select count(*) from public.rc_settlements) || '/' || (select count(*) from public.rc_ledger) || '/' || (select count(*) from public.rc_documents)`)).out, '0/0/0/0');
await refused('another company cannot confirm', 7, step(S5, 'confirm'), /not found/);
ok('they confirm the payment', (await as(6, step(S5, 'confirm'))).ok && st(S5) === 'settled/100000/0', st(S5));
await refused('but only the owner or a manager gives the limit free', 6, step(S5, 'restore'), /not authorised/);
await refused('and they cannot reject', 6, step(S5, 'reject', 'null', 'no'), /not authorised/);
await refused('nor save a settlement', 6, save(OLD, 5, 'X'), /not authorised/);
ok('the owner restores it', (await as(1, step(S5, 'restore'))).ok && FIG(OLD) === '3000000/400000/0/2600000', FIG(OLD));
await refused('a manager cannot restore without a settlement that somebody else checks', 2, `select public.rc_record('${TR}', 'confirmed_recovery', 5, current_date)`, /Record a settlement first/);
ok('a draft can be thrown away', (await as(3, `select public.rc_discard_settlement('${draft}')`)).ok && sql(`select count(*) from public.rc_settlements where id = '${draft}'`) === '0');

// ------------------------------------------------------------------ held back, overdraft, status
const det = (acc, over, held, why, o = {}) => `select public.rc_save_details('${acc}', '${o.name ?? 'ZZ Car RC'}', null, null, current_date - 5, 10, '${o.status ?? 'active'}', ${why ? `'${why}'` : 'null'}, null, array['${cat['Cars and four-wheelers']}']::uuid[], '{}', null, null, null, ${over}, ${held})`;
await refused('holding back needs a reason', 2, det(CR, 0, 100000, null), /Enter the reason/);
await refused('not more than is free', 2, det(CR, 0, 199991, 'keep'), /below zero/);
ok('100000 held back lowers what is available', (await as(2, det(CR, 0, 100000, 'keep'))).ok && FIG(CR) === '2000000/1800010/0/99990', FIG(CR));
ok('the reason is in the own activity list, not on the account', sql(`select count(*) from public.activity_logs where target like 'ZZ Car RC%keep'`) === '1' && sql(`select coalesce(notes, '') from public.rc_accounts where id = '${CR}'`) === '');
await refused('and cannot be used', 1, use(CR, 100000), /Not enough RC limit/);
await refused('a manager cannot allow an overdraft', 2, det(CR, 50000, 100000, 'x'), /Only the owner/);
ok('the owner allows an overdraft', (await as(1, det(CR, 50000, 100000, 'agreed with the bank'))).ok);
ok('then exactly that much below zero is possible', (await as(2, use(CR, 149990))).ok && FIG(CR) === '2000000/1950000/0/-50000' && !(await as(1, use(CR, 0.01))).ok, FIG(CR));
await refused('the overdraft cannot be taken away while it is used', 1, det(CR, 0, 100000, 'x'), /below zero/);
await refused('the limit cannot be reduced below what is used', 1, `select public.rc_record('${CR}', 'limit_reduction', 1, current_date, p_remarks => 'x')`, /below zero/);
ok('money that comes in is never refused', (await as(1, save(CR, 100, 'UTR-9'))).ok && (await as(1, step(sql(`select id from public.rc_settlements where reference = 'UTR-9'`), 'confirm_restore'))).ok && FIG(CR) === '2000000/1949900/0/-49900', FIG(CR));
await as(1, det(CR, 50000, 100000, 'stop', { status: 'suspended' }));
await refused('a suspended account cannot be used', 2, use(CR, 1), /suspended/);
await refused('the end date is changed with a renewal', 1, `select public.rc_save_details('${TR}', 'ZZ', null, null, null, 10, 'active', null, null, '{}', '{}', null, null, null, 0, 0, current_date + 5)`, /Renew limit/);

// ------------------------------------------------------------------ documents and messages
ok('a document is added to the right account only', (await as(3, `select public.rc_add_document('${TR}', 'Sanction letter', '${NP}/${TR}/a.pdf')`)).ok && !(await as(3, `select public.rc_add_document('${TR}', 'Wrong', '${NP}/${CR}/a.pdf')`)).ok && !(await as(4, `select public.rc_add_document('${TR}', 'X1', '${NP}/${TR}/b.pdf')`)).ok);
eq('files: owner and managers read and add, the company reads its own, employees and others nothing', (await Promise.all([1, 2, 3, 4, 6, 7, 8].map(async (w) => (await as(w, `select private.rc_file_ok('${P1}/x/y.pdf', false)::int || '' || private.rc_file_ok('${P1}/x/y.pdf', true)::int`)).out))).join(' '), '11 11 11 00 10 00 00');
ok('both managers and the owner are told about an entry', sql(`select count(distinct coalesce(recipient_id::text, recipient_role::text)) from public.notifications where title like 'New utilisation · ZZ Tractor RC' and recipient_role in ('owner','manager')`) === '3');
eq('the RC emails go to both managers', sql(`select jsonb_array_length(private.au_rc_managers('${NP}'))`), '2');
ok('the changes are in the history', Number(sql(`select count(*) from public.finance_audit_log where table_name in ('rc_settlements','rc_accounts','rc_ledger','rc_documents','rc_categories','rc_products')`)) > 30);
for (const t of ['rc_categories', 'rc_products', 'rc_settlements', 'rc_settlement_events', 'rc_documents', 'rc_account_notes', 'deleted_enquiries']) {
  await refused(`${t}: closed for visitors`, 'anon', `select count(*) from public.${t}`, /permission denied/);
  ok(`${t}: nothing for a customer`, (await as(8, `select count(*) from public.${t}`)).out === '0'); }

// ------------------------------------------------------------------ deleting an enquiry (35)
const Q = (await as(1, `select id from public.enquiries order by message limit 1`)).out, CUST = sql(`select customer_id from public.enquiries where id = '${Q}'`); // of E One, team 1
sql(`insert into public.follow_ups (id, customer_id, enquiry_id, employee_id, requirement, due_at, next_action) values ('90000000-0000-0000-0000-000000000001', '${CUST}', '${Q}', '${E1}', 'ZZ', now() + interval '1 day', 'call');
  insert into public.negotiation_notes (follow_up_id, employee_id, text) values ('90000000-0000-0000-0000-000000000001', '${E1}', 'ZZ note'); insert into public.call_logs (employee_id, customer_id, enquiry_id, outcome) values ('${E1}', '${CUST}', '${Q}', 'connected')`);
const full = () => sql(`select md5(concat((select e::text from public.enquiries e where id = '${Q}'), (select string_agg(f::text, '') from public.follow_ups f where enquiry_id = '${Q}'), (select string_agg(x::text, '') from public.negotiation_notes x), (select count(*) from public.call_logs where enquiry_id = '${Q}')))`);
const f0 = full(), ev0 = sql('select count(*) from public.automation_events'), rest0 = sql(`select concat_ws('/', (select count(*) from public.enquiries), (select count(*) from public.customers), (select count(*) from public.call_logs))`);
const del = (why = 'Duplicate') => `select public.delete_enquiry('${Q}', '${why}')`;
for (const who of [5, 3, 6, 8]) await refused(`person ${who} cannot delete an enquiry of another team`, who, del(), /not in your list/);
await refused('visitors cannot', 'anon', del(), /permission denied/);
await refused('a reason is needed', 4, del(''), /Choose why/);
ok('the employee who looks after it deletes it', (await as(4, del())).ok);
eq('it is gone from the list with its reminder; the customer and the call stay', sql(`select concat_ws('/', (select count(*) from public.enquiries), (select count(*) from public.customers), (select count(*) from public.call_logs), (select count(*) from public.follow_ups where requirement = 'ZZ'))`), `${Number(rest0.split('/')[0]) - 1}/${rest0.split('/').slice(1).join('/')}/0`);
eq('the owner and the manager of the team are told once', sql(`select string_agg(recipient_role::text, ',' order by recipient_role) from public.notifications where title like 'Enquiry deleted%'`), 'owner,manager');
ok('who sees the deleted ones: owner and the managers of the team', (await Promise.all([1, 2, 3, 4, 6, 8].map(async (w) => (await as(w, 'select count(*) from public.deleted_enquiries')).out))).join('') === '110000');
await refused('the employee cannot bring it back', 4, `select public.restore_enquiry('${Q}')`, /not in your list/);
await refused('another manager neither', 3, `select public.restore_enquiry('${Q}')`, /not in your list/);
ok('the manager brings it back exactly as it was', (await as(2, `select public.restore_enquiry('${Q}')`)).ok && full() === f0 && sql('select count(*) from public.deleted_enquiries') === '0');
eq('no new-enquiry message goes out for that', sql('select count(*) from public.automation_events'), ev0);
ok('a new enquiry is still announced', (sql(`insert into public.enquiries (customer_id, type, employee_id, location) values ('${CUST}', 'purchase', '${E1}', 'X')`), Number(sql('select count(*) from public.automation_events')) === Number(ev0) + 1));
ok('the owner deletes and brings back', (await as(1, del('Test entry'))).ok && (await as(1, `select public.restore_enquiry('${Q}')`)).ok && full() === f0);
sql(`insert into public.sales (id, sale_date, title, price, received, payment_type, enquiry_id, customer_id) select gen_random_uuid(), current_date, 'ZZ', 5, 5, 'cash', '${Q}', '${CUST}'`);
await refused('an enquiry with a sale stays', 1, del(), /belongs to the sale/);
eq('it is in the activity log', sql(`select count(*) from public.activity_logs where action in ('deleted the enquiry', 'brought back the enquiry')`), '4');

console.log(`${n - bad} of ${n} RC and enquiry checks passed.`); process.exit(bad ? 1 : 0);
