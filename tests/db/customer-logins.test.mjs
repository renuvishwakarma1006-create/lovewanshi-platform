// Joining a customer login with the office record (32), "not the same person", and taking a decision back.
// Runs on a throwaway LOCAL PostgreSQL server with every other proposed file applied. Same rules as security.test.mjs:
//
//   PGHOST=/var/run/postgresql PGUSER=postgres node tests/db/customer-logins.test.mjs
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), SB = join(HERE, '../../supabase');
const host = process.env.PGHOST || 'localhost';
if (!(host.startsWith('/') || ['localhost', '127.0.0.1', '::1'].includes(host)) || process.env.DATABASE_URL) {
  console.error('These tests create and drop databases, so they run only on a local server.'); process.exit(2);
}
const DB = 'lw_logins_test', base = ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1'];
const sync = (db, args) => execFileSync('psql', [...base, '-d', db, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 });
const admin = (sql) => sync(DB, ['-c', sql]).trim();
const file = (path) => sync(DB, ['-f', path]);
let pass = 0; const failed = [];
const ok = (name, cond, info = '') => { if (cond) { pass++; if (process.env.VERBOSE) console.log('  ok  ' + name); } else { failed.push(name); console.log(`  FAIL ${name}${info ? ' → ' + String(info).slice(0, 300) : ''}`); } };
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const uid = (n) => `c0000000-0000-0000-0000-0000000000${String(n).padStart(2, '0')}`;
let ip = 0;
/** Runs SQL the way the website's API does. who: 'anon' or an account number. */
function as(who, sql) {
  const role = who === 'anon' ? 'anon' : 'authenticated';
  const pre = `select set_config('request.jwt.claims', '{"aal":"aal1"}', false), set_config('request.jwt.claim.sub', '${who === 'anon' ? '' : uid(who)}', false), set_config('request.headers', '{"cf-connecting-ip":"198.51.100.${1 + (ip++ % 250)}"}', false); set role ${role};`;
  try { return { ok: true, out: sync(DB, ['-c', pre, '-c', sql]).split('\n').slice(1).join('\n').trim(), err: '' }; }
  catch (e) { return { ok: false, out: '', err: String(e.stderr).split('\n').filter((l) => /ERROR/.test(l)).join(' ') }; }
}
const must = (r) => { if (!r.ok) throw new Error(r.err); return r.out; };

// ---- the database, in the order of release
const list = (d) => readdirSync(d).filter((f) => f.endsWith('.sql')).sort();
const FIRST = /_(owner_two_step|sales_list|customer_details|sales_by_staff)\.sql$/, SECOND = /_(notification_security|rc_amount_validation|rls_auto_enable_execute|smaller_rules)\.sql$/;
const all = list(join(SB, 'proposed')), group = (f) => (FIRST.test(f) ? 0 : SECOND.test(f) ? 1 : 2);
const files = [0, 1, 2].flatMap((n) => all.filter((f) => group(f) === n)), MINE = all.find((f) => /customer_logins/.test(f));
sync('postgres', ['-c', `drop database if exists ${DB}`]); sync('postgres', ['-c', `create database ${DB}`]); sync('postgres', ['-c', `alter database ${DB} set timezone to 'Asia/Kolkata'`]); // current_date is the date in India
file(join(HERE, 'shim.sql'));
for (const f of list(join(SB, 'migrations')))
  execFileSync('psql', [...base, '-d', DB], { input: readFileSync(join(SB, 'migrations', f), 'utf8').replace(/^create extension if not exists pg_(net|cron).*$/gm, ''), stdio: ['pipe', 'ignore', 'pipe'] });
file(join(HERE, 'seed.sql'));
for (const f of files) if (f !== MINE) file(join(SB, 'proposed', f));

/** every business row with the customer it belongs to; times of the last change are left out, because a moved row is "touched" */
const TABLES = admin(`select string_agg(c.conrelid::regclass::text, ',' order by 1) from pg_constraint c where contype = 'f' and confrelid = 'public.customers'::regclass and connamespace = 'public'::regnamespace and conrelid <> 'public.saved_vehicles'::regclass`).split(',');
const rows = () => admin([...new Set(TABLES)].map((t) => `select '${t} ' || (to_jsonb(x) - 'updated_at')::text from ${t} x`).concat(`select 'saved ' || customer_id || vehicle_id from public.saved_vehicles`, `select 'customer ' || to_jsonb(x)::text from public.customers x`, `select 'note ' || to_jsonb(x)::text from public.notifications x`).join(' union all ') + ' order by 1').split('\n');
const minus = (a, b) => a.filter((x) => !b.includes(x));
const schema = () => admin(`select md5(string_agg(x, '|' order by x)) from (select p.oid::regprocedure::text || md5(pg_get_functiondef(p.oid)) || coalesce(p.proacl::text, '') x from pg_proc p where pronamespace::regnamespace::text in ('public','private') and prokind = 'f'
  union all select conrelid::regclass || conname || pg_get_constraintdef(oid) from pg_constraint where connamespace::regnamespace::text in ('public','private') union all select indexdef from pg_indexes where schemaname in ('public','private')
  union all select tablename || policyname || coalesce(qual, '') || coalesce(with_check, '') from pg_policies union all select table_schema || table_name || column_name from information_schema.columns where table_schema in ('public','private')) s`);

const before = schema(), rowsBefore = rows();
file(join(SB, 'proposed', MINE));
ok('applying the file changes no row', minus(rows(), rowsBefore).length === 0 && minus(rowsBefore, rows()).length === 0);

// ---- people: numbers and names are invented
const E1 = 'b0000000-0000-0000-0000-000000000001', E2 = 'b0000000-0000-0000-0000-000000000002';
const login = (n, phone, email = `zz${n}@test.invalid`) => admin(`insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values ('${uid(n)}', '${email}', now(), '${JSON.stringify({ full_name: `ZZ Login ${n}`, phone })}')`);
const office = (phone, o = {}) => admin(`insert into public.customers (name, phone, employee_id, joined_at, source, status, village, email) values (${q(o.name ?? 'ZZ Office')}, '${phone}', ${o.emp === null ? 'null' : q(o.emp ?? E1)}, now() - interval '${o.days ?? 90} days', 'walk-in', '${o.status ?? 'lead'}', ${o.village ? q(o.village) : 'null'}, ${o.email ? q(o.email) : 'null'}) returning id`);
const enquiry = (phone, msg, name = 'ZZ Person') => `select public.submit_enquiry(${q(name)}, ${q(phone)}, 'purchase', ${q(msg)})`;
const finance = (phone, o = {}) => `select public.submit_finance_enquiry(${q(JSON.stringify({ name: 'ZZ Person', phone, city: 'Pachore', state: 'Madhya Pradesh', vehicle_category: 'tractor', vehicle_condition: 'used', vehicle_description: 'Test tractor', vehicle_price: 500000, loan_amount: 300000, recommend_partners: true, employment_type: 'farmer', consent: true, ...o }))}::jsonb)`;
const booking = (phone) => `select public.submit_service_booking(${q(JSON.stringify({ name: 'ZZ Person', phone, category: admin('select slug from public.service_categories where published order by sort limit 1'), brand_name: 'Mahindra', model_name: '575', service_summary: 'Oil change', preferred_date: admin(`select (current_date + 3)::text`) }))}::jsonb)`;
const CHECKED = 'Called the office number and they knew the login email';
const join2 = (who, n, c, how = CHECKED) => as(who, `select public.join_customer_login('${uid(n)}', '${c}', ${q(how)})`);
const differ = (who, n, c) => as(who, `select public.mark_customer_login_different('${uid(n)}', '${c}')`);
const undo = (who, id) => as(who, `select public.undo_customer_login('${id}')`);
const page = () => JSON.parse(must(as(1, 'select public.customer_login_list()')));
const waiting = (n) => page().waiting.filter((w) => w.login.id === uid(n));
const last = (n) => admin(`select id from private.customer_login_decisions where profile_id = '${uid(n)}' order by decided_at desc limit 1`);
const own = (n) => admin(`select coalesce((select id::text from public.customers where account_id = '${uid(n)}'), 'none')`);
const refs = (n) => must(as(n, `select coalesce(string_agg(ref, ',' order by ref), '') from (select ref from public.enquiries union all select ref from public.finance_enquiries union all select ref from public.service_bookings) x`)).split(',').filter(Boolean);

// ================================================================= A. the login has no record of its own
{
  const O = office('9700000021', { village: 'ZZ Village' });
  const oldRef = must(as('anon', enquiry('9700000021', 'Asked in the shop')));
  must(as(4, `insert into public.interactions (customer_id, type, text, by_name) values ('${O}', 'note', 'ZZ team note', 'ZZ') returning 1`));
  login(21, '9700000021');
  let w = waiting(21);
  ok('a login with a number of the office is on the list', w.length === 1 && w[0].office.id === O && w[0].same_phone && !w[0].same_email && w[0].own === null, JSON.stringify(w));
  ok('the list shows how many requests and notes the office record has', w[0]?.office.requests === 1 && w[0].office.notes === 2 && w[0].office.address === 'ZZ Village', JSON.stringify(w[0]?.office));
  ok('the login sees nothing before the owner decides', refs(21).length === 0);
  for (const who of [2, 4, 6, 8, 21, 'anon']) {
    ok(`only the owner sees the list (${who})`, !as(who, 'select public.customer_login_list()').ok);
    ok(`only the owner can join (${who})`, !join2(who, 21, O).ok);
    ok(`only the owner can say "not the same person" (${who})`, !differ(who, 21, O).ok);
  }
  ok('nobody reads the decisions through the API', !as(1, 'select * from private.customer_login_decisions').ok && !as(4, `select private.merge_customers('${O}', '${O}')`).ok);
  ok('the owner must write how it was checked', /how you checked/.test(join2(1, 21, O, 'ok').err));
  const b4 = rows();
  let r = join2(1, 21, O);
  ok('the owner joins the login and the office record', r.ok && own(21) === O, r.err);
  ok('the customer now sees the earlier request', refs(21).join() === oldRef, refs(21).join());
  ok('and the team notes of that record, as the page says', must(as(21, `select count(*) from public.interactions where text = 'ZZ team note'`)) === '1');
  ok('the customer is told in the account', must(as(21, `select count(*) from public.notifications where title = 'Your earlier records are in your account'`)) === '1');
  ok('the pair leaves the list and is shown as decided', waiting(21).length === 0 && page().decided.some((d) => d.decision === 'joined' && d.how === CHECKED && d.login.email === 'zz21@test.invalid' && !d.two_records));
  ok('the activity log says who did it and how it was checked', admin(`select count(*) from public.activity_logs where action like 'joined the customer login%' and target like '%${CHECKED}%' and actor_role = 'owner'`) === '1');
  ok('the same record cannot go to a second login', (login(22, '9700000021'), !join2(1, 22, O).ok) && waiting(22).length === 0);
  for (const who of [2, 4, 21, 'anon']) ok(`only the owner can take it back (${who})`, !undo(who, last(21)).ok);
  r = undo(1, last(21));
  ok('taking it back works, and the customer sees nothing at once', r.ok && refs(21).length === 0 && own(21) === 'none', r.err);
  const d1 = minus(b4, rows()), d2 = minus(rows(), b4);
  ok('everything is as before, plus two notes and one message', d1.length === 0 && d2.length === 3 + 1 && d2.filter((x) => /ZZ Login 22/.test(x)).length === 1, [...d1, '+', ...d2].join('\n'));
  ok('it cannot be taken back twice', /already taken back/.test(undo(1, last(21)).err));
  ok('the pair is on the list again', waiting(21).length === 1 && waiting(22).length === 1);

  // one family, one number
  r = differ(1, 22, O);
  ok('"not the same person" takes only that pair off the list', r.ok && waiting(22).length === 0 && waiting(21).length === 1, r.err);
  ok('pressing it twice makes no second entry', differ(1, 22, O).ok && admin(`select count(*) from private.customer_login_decisions where profile_id = '${uid(22)}'`) === '1');
  ok('it can be taken back too', undo(1, last(22)).ok && waiting(22).length === 1);
}

// ================================================================= B. the login already sent something: two records become one
{
  const O = office('9700000031', { days: 200, emp: E1, village: 'ZZ Village' });
  const r1 = must(as('anon', enquiry('9700000031', 'Old request in the shop'))), r2 = must(as('anon', finance('9700000031')));
  must(as(1, `select public.save_sale(gen_random_uuid(), '${JSON.stringify({ sale_date: admin('select current_date::text'), customer_id: O, title: 'ZZ tractor', price: 100, received: 100, payment_type: 'cash', employee_id: E1, in_totals: false })}'::jsonb, true)`));
  login(31, '9700000031');
  const r3 = must(as(31, enquiry('9700000031', 'New request from the login'))), r4 = must(as(31, booking('9700000031')));
  const A = own(31);
  admin(`update public.customers set employee_id = '${E2}' where id = '${A}'; update public.enquiries set employee_id = '${E2}' where customer_id = '${A}'; update public.service_bookings set employee_id = '${E2}' where customer_id = '${A}'`);
  const V = [1, 2].map((n) => admin(`insert into public.vehicles (brand, model, category, condition, year, price, location) values ('ZZ', 'Test ${n}', 'tractor', 'used', 2020, 100, 'X') returning id`));
  admin(`insert into public.saved_vehicles (customer_id, vehicle_id) values ('${A}', '${V[0]}'), ('${A}', '${V[1]}'), ('${O}', '${V[1]}')`);
  admin(`update public.customers set email = 'zz31@test.invalid', father_name = 'ZZ Father', village = 'Other Village' where id = '${A}'`);
  admin(`insert into public.notifications (recipient_role, recipient_id, title, body, kind) values ('customer', '${A}', 'ZZ message', 'x', 'message')`);
  ok('before joining the login sees only its own two requests', refs(31).join() === [r3, r4].sort().join(), refs(31).join());
  const w = waiting(31);
  ok('the list shows both records', w.length === 1 && w[0].own?.id === A && w[0].own.requests === 2 && w[0].office.requests === 2 && w[0].office.sales === 1, JSON.stringify(w));
  const count0 = Number(admin('select count(*) from public.customers')), b4 = rows();
  let r = join2(1, 31, O);
  ok('two records become one, and the older one stays', r.ok && own(31) === O && admin(`select count(*) from public.customers`) === String(count0 - 1) && admin(`select count(*) from public.customers where id = '${A}'`) === '0', r.err);
  ok('the customer sees all four requests', refs(31).join() === [r1, r2, r3, r4].sort().join(), refs(31).join());
  ok('no request, sale, note, message or saved vehicle is lost', minus(b4, rows()).filter((x) => /^customer /.test(x)).length === 2 && [...new Set(TABLES)].filter((t) => t !== 'public.interactions' && t !== 'interactions').every((t) => rows().filter((x) => x.startsWith(t + ' ')).length === b4.filter((x) => x.startsWith(t + ' ')).length)
    && admin(`select count(*) from public.saved_vehicles where customer_id = '${O}'`) === '2' && must(as(31, `select count(*) from public.notifications where title = 'ZZ message'`)) === '1');
  ok('empty fields are filled, filled ones are not overwritten', admin(`select email || '|' || father_name || '|' || village || '|' || name from public.customers where id = '${O}'`) === 'zz31@test.invalid|ZZ Father|ZZ Village|ZZ Office');
  ok('one employee looks after everything that is open', admin(`select count(distinct employee_id) || '|' || min(employee_id::text) from (select employee_id from public.enquiries where customer_id = '${O}' union all select employee_id from public.service_bookings where customer_id = '${O}' union all select employee_id from public.customers where id = '${O}') x`) === `1|${E1}`);
  ok('that employee can see the client', must(as(4, `select count(*) from public.customers where id = '${O}'`)) === '1');

  // the office adds the same number again while the two are joined; the customer sends one more loan request
  const r5 = must(as('anon', enquiry('9700000031', 'Request without sign-in'))), N = admin(`select id from public.customers where phone = '9700000031' and not is_account`);
  const r6 = must(as(31, finance('9700000031', { loan_amount: 250000 })));
  ok('a later office record is a new pair on the list', N !== O && waiting(31).length === 1 && waiting(31)[0].office.id === N);
  ok('the customer does not see it yet', !refs(31).includes(r5) && refs(31).includes(r6));
  admin(`update public.customers set father_name = 'ZZ Corrected' where id = '${O}'`);

  r = undo(1, last(31));
  ok('taking it back gives the login its own record again', r.ok && own(31) === A && refs(31).join() === [r3, r4, r6].sort().join(), r.err + refs(31).join());
  ok('the office record has its own requests, and the later office record is part of it', admin(`select string_agg(ref, ',' order by ref) from (select ref from public.enquiries where customer_id = '${O}' union all select ref from public.finance_enquiries where customer_id = '${O}') x`) === [r1, r2, r5].sort().join() && admin(`select count(*) from public.customers where phone = '9700000031'`) === '2');
  ok('filled-in fields are empty again, but a later correction stays', admin(`select coalesce(email, 'none') || '|' || father_name from public.customers where id = '${O}'`) === 'none|ZZ Corrected');
  ok('the login’s own details came back', admin(`select email || '|' || father_name || '|' || village || '|' || is_account from public.customers where id = '${A}'`) === 'zz31@test.invalid|ZZ Father|Other Village|true');
  ok('saved vehicles are as before', admin(`select (select count(*) from public.saved_vehicles where customer_id = '${A}') || '/' || (select count(*) from public.saved_vehicles where customer_id = '${O}')`) === '2/1');
  ok('its messages are back in the login', must(as(31, `select count(*) from public.notifications where title = 'ZZ message'`)) === '1');
  ok('the sale stays with the office record', admin(`select count(*) from public.sales where customer_id = '${O}'`) === '1');
}

// ================================================================= C. joined before; the office record is the newer one; two joins in a row
{
  const O = office('9700000041', { days: 50 });
  login(41, '9700000041');
  must(join2(1, 41, O)); const first = last(41);
  const rN = must(as('anon', enquiry('9700000041', 'Walked in again'))), N = admin(`select id from public.customers where phone = '9700000041' and not is_account`);
  const O2 = office('9700000042', { days: 900, name: 'ZZ Older', email: 'ZZ41@test.invalid' });
  ok('the same email is found too, with another number', waiting(41).length === 2 && waiting(41).some((w) => w.office.id === O2 && w.same_email && !w.same_phone));
  must(join2(1, 41, N));
  ok('a newer office record goes into the login’s record', own(41) === O && refs(41).includes(rN) && admin(`select count(*) from public.customers where id = '${N}'`) === '0');
  let r = join2(1, 41, O2);
  ok('after an earlier join the login keeps its record, even when the other is older', r.ok && own(41) === O && admin(`select joined_at < now() - interval '800 days' from public.customers where id = '${O}'`) === 't', r.err);
  ok('another number is written in the note', admin(`select count(*) from public.interactions where customer_id = '${O}' and text like '%9700000042%9700000041%'`) === '1');
  ok('the first join cannot be taken back before the later ones', /later one back first/.test(undo(1, first).err));
  const third = last(41);
  ok('taking the last one back brings that office record again', undo(1, third).ok && admin(`select is_account || '|' || name || '|' || phone from public.customers where id = '${O2}'`) === 'false|ZZ Older|9700000042' && own(41) === O);
  ok('then the second', undo(1, last(41) === third ? admin(`select id from private.customer_login_decisions where profile_id = '${uid(41)}' and undone_at is null order by decided_at desc limit 1`) : last(41)).ok && admin(`select is_account from public.customers where id = '${N}'`) === 'f' && !refs(41).includes(rN));
  r = undo(1, first);
  ok('then the first; the two office records with one number become one', r.ok && own(41) === 'none' && refs(41).length === 0 && admin(`select string_agg(id::text, ',') from public.customers where phone = '9700000041'`) === O && admin(`select customer_id from public.enquiries where ref = '${rN}'`) === O, r.err);
}

// ================================================================= D. other cases
{
  const O = office('9700000051'); login(51, '9700000051');
  admin(`update public.profiles set is_active = false where id = '${uid(51)}'`);
  ok('a switched-off login is not on the list and cannot be joined', waiting(51).length === 0 && !join2(1, 51, O).ok);
  ok('a staff account cannot be joined with a customer record', !as(1, `select public.join_customer_login('${uid(4)}', '${O}', ${q(CHECKED)})`).ok);
  ok('a record that does not exist is refused', !join2(1, 21, uid(99)).ok);
  admin(`insert into auth.mfa_factors (user_id, status) values ('${uid(1)}', 'verified')`);
  ok('with two-step login the owner needs the code here too', !as(1, 'select public.customer_login_list()').ok);
  admin('delete from auth.mfa_factors');
  const O6 = office('9700000061'); login(61, '9700000061'); must(join2(1, 61, O6));
  const old = join(SB, 'proposed/rollback', MINE);
  let stop = ''; try { file(old); } catch (z) { stop = String(z.stderr); }
  ok('the rollback stops while a pair is joined', /Take them back/.test(stop), stop);
  admin(`delete from auth.users where id = '${uid(61)}'`);
  ok('deleting the login keeps the office record and forgets the decision', admin(`select account_id is null and is_account from public.customers where id = '${O6}'`) === 't' && admin(`select count(*) from private.customer_login_decisions where profile_id = '${uid(61)}'`) === '0');
  file(old);
  ok('after the rollback the database is as before', schema() === before);
  file(join(SB, 'proposed', MINE));
  ok('and the file can be applied again', page().waiting.length > 0);
}

sync('postgres', ['-c', `drop database if exists ${DB}`]);
console.log(`${pass} of ${pass + failed.length} customer login checks passed.`);
if (failed.length) process.exit(1);
