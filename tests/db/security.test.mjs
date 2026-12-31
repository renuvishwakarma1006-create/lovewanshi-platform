// Database access tests on a throwaway LOCAL PostgreSQL server (never the real project).
// Builds a database from supabase/migrations, adds invented people, applies supabase/proposed on top
// and checks who can do what. Then it runs every rollback and applies everything again.
//
//   PGHOST=/var/run/postgresql PGUSER=postgres npm run test:db
//
// Nothing is sent anywhere: the network function of the test database only writes down what would be sent.
import { execFile, execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SB = join(HERE, '../../supabase');
const host = process.env.PGHOST || 'localhost';
if (!(host.startsWith('/') || ['localhost', '127.0.0.1', '::1'].includes(host)) || process.env.DATABASE_URL) {
  console.error('These tests create and drop databases, so they run only on a local server.'); process.exit(2);
}
const DB = 'lw_security_test';
const base = ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1'];
const sync = (db, args) => execFileSync('psql', [...base, '-d', db, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 });
const admin = (sql, db = DB) => sync(db, ['-c', sql]).trim();
const file = (path, db = DB) => sync(db, ['-f', path]);

let pass = 0; const failed = [];
const ok = (name, cond, info = '') => { if (cond) { pass++; if (process.env.VERBOSE) console.log('  ok  ' + name); } else { failed.push(name); console.log(`  FAIL ${name}${info ? ' → ' + String(info).slice(0, 220) : ''}`); } };
const section = (t) => console.log('\n' + t);

/** Runs SQL the way the website's API does. who: 'anon', 'service' or an account number 1..9. */
const uid = (n) => `c0000000-0000-0000-0000-00000000000${n}`;
let ipSeq = 0;
const nextIp = () => `198.51.${100 + Math.floor(++ipSeq / 250)}.${1 + (ipSeq % 250)}`;
function prefix(who, headers = {}) {
  const h = { 'cf-connecting-ip': headers.ip ?? nextIp(), ...(headers.pass ? { 'x-form-pass': headers.pass } : {}) };
  const role = who === 'anon' ? 'anon' : who === 'service' ? 'service_role' : 'authenticated';
  return `select set_config('request.jwt.claims', '${JSON.stringify({ aal: headers.aal ?? 'aal1' })}', false), set_config('request.jwt.claim.sub', '${typeof who === 'number' ? uid(who) : ''}', false), set_config('request.headers', '${JSON.stringify(h)}', false); set role ${role};`;
}
function as(who, sql, headers) {
  return new Promise((res) => execFile('psql', [...base, '-d', DB, '-c', prefix(who, headers), '-c', sql], { encoding: 'utf8' }, (e, out, err) => {
    res({ ok: !e, out: out.split('\n').slice(1).join('\n').trim(), err: (err || '').split('\n').filter((l) => /ERROR/.test(l)).join(' ').replace(/^ERROR:\s*/, '') });
  }));
}
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const enquiry = (phone, msg = 'Please call me about a tractor', name = 'Ramesh Test') => `select public.submit_enquiry(${q(name)}, ${q(phone)}, 'purchase', ${q(msg)})`;
const finance = (phone, o = {}) => `select public.submit_finance_enquiry(${q(JSON.stringify({ name: 'Ramesh Test', phone, city: 'Pachore', state: 'Madhya Pradesh', vehicle_category: 'tractor', vehicle_condition: 'used', vehicle_description: 'Test tractor', vehicle_price: 500000, loan_amount: 300000, partner_ids: [], recommend_partners: true, employment_type: 'farmer', consent: true, ...o }))})`;
const booking = (phone, o = {}) => `select public.submit_service_booking(${q(JSON.stringify({ name: 'Ramesh Test', phone, category: admin('select slug from public.service_categories where published order by sort limit 1'), brand_name: 'Mahindra', model_name: '575', service_summary: 'Oil change', preferred_date: new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10), problem: 'x', ...o }))})`;
const gold = (phone, g = 20, l = 50000) => `select public.submit_gold_lead('Ramesh Test', ${q(phone)}, ${q(g)}::numeric, ${l}, null::uuid, 'X')`;
const part = (phone, o = {}) => `select public.request_spare_part(${q(JSON.stringify({ name: 'Ramesh Test', phone, part_name: 'Air filter', quantity: 1, ...o }))})`;
const CONSENT = 'I agree to be contacted by LOVEWANSHI ENTERPRISES AND AUTO DEALER about this enquiry.';
const goldC = (phone, c = 'true', text = CONSENT, v = '2026-12-27', g = 20, l = 50000) => `select public.submit_gold_lead('Ramesh Test', ${q(phone)}, ${q(g)}::numeric, ${l}, null::uuid, 'X', ${c}::boolean, ${text === null ? 'null' : q(text)}, ${v === null ? 'null' : q(v)})`;

const migrations = (d) => readdirSync(d).filter((f) => f.endsWith('.sql')).sort();
/** the order of release: 28 to 31 first, then the four independent files, then the customer ownership files */
const FIRST = /_(owner_two_step|sales_list|customer_details|sales_by_staff)\.sql$/, SECOND = /_(notification_security|rc_amount_validation|rls_auto_enable_execute|smaller_rules)\.sql$/;
const allFiles = migrations(join(SB, 'proposed'));
const group = (f) => (FIRST.test(f) ? 0 : SECOND.test(f) ? 1 : 2);
const proposed = [0, 1, 2].flatMap((n) => allFiles.filter((f) => group(f) === n));
const OWNERSHIP = allFiles.find((f) => /customer_ownership/.test(f)), FORMS = allFiles.find((f) => /public_form_protection/.test(f));
const SNAP = `select md5(string_agg(t, '|' order by t)) from (
  select 'c' || id || name || phone || coalesce(email,'') || status || coalesce(employee_id::text,'') || joined_at t from public.customers union all
  select 'e' || id || ref || customer_id || coalesce(employee_id::text,'') || status || message from public.enquiries union all
  select 'f' || id || ref || customer_id || coalesce(profile_id::text,'') || name || phone || status || vehicle_price || loan_amount from public.finance_enquiries union all
  select 'g' || id || ref || customer_id || gold_grams || loan_amount || status from public.gold_leads union all
  select 'n' || id || recipient_role || coalesce(recipient_id::text,'') || title || body || coalesce(link,'') || read from public.notifications union all
  select 'l' || id || kind || amount || coalesce(limit_before::text,'') || coalesce(limit_after::text,'') from public.rc_ledger union all
  select 'a' || id || sanctioned_limit || coalesce(valid_to::text,'') || status from public.rc_accounts) x`;
const POLICIES = `select tablename || '|' || policyname || '|' || cmd || '|' || roles::text || '|' || regexp_replace(coalesce(qual,'') || '|' || coalesce(with_check,''), '\\s+', ' ', 'g') from pg_policies order by 1`;
const FIG = (a) => `select sanctioned || '/' || outstanding || '/' || available || '/' || recovered || '/' || trim_scale(pending_recovery) from private.rc_figures('${a}')`;

// ================================================================= build
section('Building the test database');
sync('postgres', ['-c', `drop database if exists ${DB}`]); sync('postgres', ['-c', `create database ${DB}`]);
sync('postgres', ['-c', `alter database ${DB} set timezone to 'Asia/Kolkata'`]); // current_date is the date in India, like in the RC rules
file(join(HERE, 'shim.sql'));
for (const f of migrations(join(SB, 'migrations')))
  execFileSync('psql', [...base, '-d', DB], { input: readFileSync(join(SB, 'migrations', f), 'utf8').replace(/^create extension if not exists pg_(net|cron).*$/gm, ''), stdio: ['pipe', 'ignore', 'pipe'] });
file(join(HERE, 'seed.sql'));
// a small RC history made with the functions as they are today
const P1 = admin('select id from public.finance_partners order by sort limit 1'), P2 = admin('select id from public.finance_partners order by sort offset 1 limit 1');
const RC = (await as(1, `select public.rc_create_account('${P1}', 'ZZ TEST RC', 1000000, current_date - 5)`)).out;
const RC2 = (await as(1, `select public.rc_create_account('${P2}', 'ZZ TEST RC 2', 500000, current_date - 5)`)).out;
await as(1, `select public.rc_set_access('${P1}', 'a0000000-0000-0000-0000-000000000001', null, true, true, true, true)`);
await as(1, `select public.rc_record('${RC}', 'utilization', 200000, current_date - 4)`);
const figBefore = admin(FIG(RC));
const rowsBefore = admin(SNAP), polBefore = admin(POLICIES).split('\n');
const schemaDump = () => admin(`select string_agg(x, E'\\n' order by x) from (
  select 'fn ' || n.nspname || '.' || p.oid::regprocedure::text || ' ' || md5(pg_get_functiondef(p.oid)) || ' ' || coalesce((select string_agg(u::text, ',' order by u::text) from unnest(coalesce(p.proacl, acldefault('f', p.proowner))) u), '') x from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','private') and p.prokind = 'f'
  union all select 'col ' || table_schema || '.' || table_name || '.' || column_name || ' ' || data_type || ' ' || is_nullable from information_schema.columns where table_schema in ('public','private')
  union all select 'con ' || conrelid::regclass || ' ' || conname || ' ' || regexp_replace(pg_get_constraintdef(oid), '\\s+', ' ', 'g') from pg_constraint where connamespace::regnamespace::text in ('public','private')
  union all select 'idx ' || indexdef from pg_indexes where schemaname in ('public','private')
  union all select 'trg ' || pg_get_triggerdef(oid) from pg_trigger where not tgisinternal
  union all select 'grt ' || c.oid::regclass || ' ' || coalesce((select string_agg(u::text, ',' order by u::text) from unnest(c.relacl) u), '') from pg_class c where relnamespace::regnamespace::text in ('public','private') and relkind in ('r','v')
  union all select 'job ' || name from cron.job) s`);
const schemaBefore = schemaDump();
for (const f of proposed) file(join(SB, 'proposed', f));
console.log(`  ${admin('show server_version')}; ${migrations(join(SB, 'migrations')).length} migrations + ${proposed.length} proposed`);

section('Existing data and rules');
ok('no existing customer, enquiry, finance, gold, notification or RC row changed', admin(SNAP) === rowsBefore);
const polAfter = admin(POLICIES).split('\n');
const changedPol = polAfter.filter((p) => !polBefore.includes(p)).map((p) => p.split('|').slice(0, 2).join('|'));
ok('only the two notification write policies, the booking photo upload and the four team rules of managers and the two rules of the RC files and the two rules that hide a deleted RC and the list of the public photo folder are different, the new tables have seventeen, the sales list has two new, the old finance table has one less, and everybody may delete the own notifications', polAfter.length === polBefore.length + 19 && changedPol.sort().join() === 'deleted_enquiries|deleted enquiries: owner and the managers of the team,employees|owner or team manager updates employees,enquiries|enquiries visible by scope,enquiries|staff update enquiries in scope,enquiry_details|enquiry details: own staff and the customer,finance_partner_services|partner services: owner and managers add,finance_partner_services|partner services: owner and managers change,finance_partner_services|partner services: owner and managers delete,finance_partner_services|partner services: owner and managers see,gallery_photos|gallery: everybody sees published photos,gallery_photos|gallery: owner and managers add,gallery_photos|gallery: owner and managers change,gallery_photos|gallery: owner and managers delete,gallery_photos|gallery: owner and managers see all,managers|managers visible to owner, self and own team,notifications|delete own notifications,notifications|mark own notifications read,notifications|owner and managers send messages,objects|booking photos: upload,objects|catalog media: owner and managers list,objects|rc documents: read,objects|rc documents: upload,rc_account_notes|rc notes: own staff with access,rc_accounts|rc accounts: viewers read,rc_categories|rc categories: staff and finance partners read,rc_documents|rc documents list: viewers read,rc_ledger|rc ledger: viewers read,rc_products|rc products: staff and finance partners read,rc_settlement_events|rc settlement steps: viewers read,rc_settlements|rc settlements: viewers read, drafts only own staff,sales|sales: owner reads,sales|sales: staff read the own team', changedPol.join());
ok('the limit per connection of the website forms is on', admin('select ip_limit from private.form_guard') === 'on');
ok('row level security is on for every public table', admin(`select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`) === '0');

// ================================================================= 1. customer ownership
section('1. Customer data ownership');
const seen = async (who) => (await as(who, `select (select count(*) from public.customers) || '/' || (select count(*) from public.enquiries) || '/' || (select count(*) from public.finance_enquiries) || '/' || (select count(*) from public.gold_leads) || '/' || (select count(*) from public.service_bookings) || '/' || (select count(*) from public.interactions)`)).out;
ok('an earlier unconfirmed link gives no access', (await seen(8)) === '0/0/0/0/0/0', await seen(8));
ok('the earlier link is kept for the owner to review', admin(`select count(*) from private.customer_link_review`) === '1');
ok('an account without requests sees nothing', (await seen(9)) === '0/0/0/0/0/0');

let r = await as(9, enquiry('9000000002', 'I want to buy a tractor'));
ok('a signed-in customer can send an enquiry', r.ok && /^ENQ-/.test(r.out), r.err); const ref9 = r.out;
ok('the account sees exactly its own enquiry', (await as(9, 'select string_agg(ref, \',\') from public.enquiries')).out === ref9, (await as(9, 'select string_agg(ref, \',\') from public.enquiries')).out);
ok('the account sees no loan request, gold lead or booking of anyone else', (await seen(9)) === '1/1/0/0/0/1', await seen(9));
r = await as(9, finance('9000000002')); const fin9 = r.out;
ok('the account sees exactly its own loan request', r.ok && (await as(9, 'select string_agg(ref, \',\') from public.finance_enquiries')).out === fin9, r.err);
ok('the account cannot open an older loan request by its ID', (await as(9, `select count(*) from public.finance_enquiries where customer_id = 'd0000000-0000-0000-0000-000000000002'`)).out === '0');
ok('the older customer record is not taken over', admin(`select coalesce(account_id::text, 'none') from public.customers where id = 'd0000000-0000-0000-0000-000000000002'`) === 'none');
ok('the older record keeps its own requests', admin(`select count(*) from public.enquiries where customer_id = 'd0000000-0000-0000-0000-000000000002'`) === '1');

r = await as(8, enquiry('9111111111', 'First request from account eight'));
await as('anon', enquiry('9111111111', 'Later request without signing in', 'Someone Else'));
await as('anon', finance('9111111111', { name: 'Someone Else' }));
ok('a later request without sign-in never appears in an account', (await seen(8)) === '1/1/0/0/0/1', await seen(8));
ok('it is saved in a separate staff record', admin(`select count(*) from public.customers where phone = '9111111111'`) === '2');
ok('two requests without sign-in from one number share one staff record', admin(`select count(distinct customer_id) from (select customer_id from public.enquiries e join public.customers c on c.id = e.customer_id and not c.is_account and c.phone = '9111111111' union all select customer_id from public.finance_enquiries f join public.customers c on c.id = f.customer_id and not c.is_account and c.phone = '9111111111') x`) === '1');
const bk = await as(8, booking('9111111111')); const bkRef = bk.out;
ok('a signed-in booking belongs to the account', bk.ok && (await as(8, 'select string_agg(ref, \',\') from public.service_bookings')).out === bkRef, bk.err);
ok('another account cannot see that booking', (await as(9, 'select count(*) from public.service_bookings')).out === '0');
ok('another account cannot track it without the number', !/"status"/.test((await as(9, `select public.track_service_booking('${bkRef}')`)).out));
ok('the owner of the booking tracks it without typing the number', /"status"/.test((await as(8, `select public.track_service_booking('${bkRef}')`)).out));
ok('a visitor sees no customer table at all', !(await as('anon', 'select * from public.customers')).out);

const own9 = admin(`select id from public.customers where account_id = '${uid(9)}'`);
for (const [what, set] of [['mobile number', `phone = '9000000009'`], ['assigned employee', `employee_id = 'b0000000-0000-0000-0000-000000000002'`], ['status', `status = 'purchased'`], ['source', `source = 'referral'`],
  ['owner account', `account_id = '${uid(8)}'`], ['record type', 'is_account = false'], ['joining date', `joined_at = now() - interval '1 year'`], ['record ID', 'id = gen_random_uuid()']]) {
  r = await as(9, `update public.customers set ${set} where id = '${own9}'`);
  ok(`a customer cannot change: ${what}`, !r.ok, r.out);
}
r = await as(9, `update public.customers set name = 'Account Nine', email = 'nine@test.invalid', location = 'Pachore' where id = '${own9}' returning name`);
ok('a customer can correct their own name, email and location', r.out === 'Account Nine', r.err);
r = await as(9, `update public.customers set name = 'x' where id = 'd0000000-0000-0000-0000-000000000002' returning id`);
ok('a customer cannot change another record', r.out === '' && admin(`select name from public.customers where id = 'd0000000-0000-0000-0000-000000000002'`) === 'Cust B');
for (const [what, sql] of [['customer link', `customer_id = 'd0000000-0000-0000-0000-000000000002'`], ['role', `role = 'owner'`], ['phone verification', 'phone_verified = true'], ['email verification', 'email_verified = false'], ['account status', 'is_active = false']])
  ok(`a customer cannot change the profile field: ${what}`, !(await as(9, `update public.profiles set ${sql} where id = '${uid(9)}'`)).ok);
r = await as(9, `update public.profiles set phone = '9000000001' where id = '${uid(9)}'`);
ok('typing another number in the profile gives no access', (await seen(9)) === '1/1/1/0/0/1', await seen(9));
admin(`update auth.users set phone = '919000000001', phone_confirmed_at = now() where id = '${uid(9)}'`);
ok('even a verified number does not open an older record by itself', (await seen(9)) === '1/1/1/0/0/1' && admin(`select account_id is null from public.customers where id = 'd0000000-0000-0000-0000-000000000001'`) === 't', await seen(9));

r = await as(1, 'select count(*) from public.customer_link_candidates()');
ok('the owner gets the list of possible matches', Number(r.out) >= 2, r.out || r.err);
for (const w of [2, 4, 6, 8, 'anon']) ok(`only the owner sees that list (${w})`, !(await as(w, 'select * from public.customer_link_candidates()')).ok);
admin(`insert into auth.users (id, email, email_confirmed_at) values ('c0000000-0000-0000-0000-000000000010', 'u10@test.invalid', now())`);
const link = (how, account = 'c0000000-0000-0000-0000-000000000010') => `select public.confirm_customer_link('${account}', 'd0000000-0000-0000-0000-000000000002', ${q(how)})`;
for (const w of [2, 4, 6, 9, 'anon']) ok(`only the owner can confirm a link (${w})`, !(await as(w, link('Checked the ID card in the shop'))).ok);
ok('the owner must write how the person was checked', !(await as(1, link('ok'))).ok);
r = await as(1, link('Checked the ID card in the shop'));
ok('the owner can confirm a link', r.ok, r.err);
admin(`insert into auth.users (id, email, email_confirmed_at) values ('c0000000-0000-0000-0000-000000000012', 'u12@test.invalid', now())`);
r = await as(1, link('Checked the ID card in the shop', 'c0000000-0000-0000-0000-000000000012'));
ok('a record that belongs to an account cannot be given to another one', !r.ok && /cannot be linked/.test(r.err), r.err);
ok('an account with its own record is not merged silently', /already has its own/.test((await as(1, link('Checked the ID card in the shop', uid(9)))).err));
ok('the confirmed account now sees its older requests', admin(`begin; set local role authenticated; select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000010', true); select count(*) from public.enquiries; rollback;`).split('\n').pop() === '1');
ok('the confirmation is written in the activity log', admin(`select count(*) from public.activity_logs where action like 'confirmed the customer account link%'`) === '1');

ok('staff can still add a customer', (await as(4, `insert into public.customers (name, phone, employee_id) values ('Walk In', '9222222222', 'b0000000-0000-0000-0000-000000000001')`)).ok);
ok('staff cannot create a record that belongs to an account', !(await as(4, `insert into public.customers (name, phone, account_id, is_account) values ('X Y', '9222222223', '${uid(9)}', true)`)).ok);
ok('two staff records cannot share a number (as today)', !(await as(4, `insert into public.customers (name, phone) values ('Walk In Two', '9222222222')`)).ok);
ok('an employee can update the status of their own customer', (await as(4, `update public.customers set status = 'active' where phone = '9222222222' returning 1`)).out === '1');
ok('an employee of another team cannot', (await as(5, `update public.customers set status = 'lead' where phone = '9222222222' returning 1`)).out === '');
ok('a manager sees the team’s customers only', (await as(2, `select bool_and(employee_id = 'b0000000-0000-0000-0000-000000000001') from public.customers`)).out === 't');
ok('the owner sees every customer', (await as(1, 'select count(*) from public.customers')).out === admin('select count(*) from public.customers'));
r = await as('anon', finance('9000000001', { email: 'other@test.invalid' }));
ok('an email typed without sign-in is kept with that request only', r.ok && admin(`select coalesce(email, 'none') from public.customers where id = 'd0000000-0000-0000-0000-000000000001'`) === 'none' && admin(`select email from public.finance_enquiries where ref = ${q(r.out)}`) === 'other@test.invalid', r.err);
admin(`insert into auth.users (id, email, email_confirmed_at) values ('c0000000-0000-0000-0000-000000000011', 'u11@test.invalid', now())`);
admin(`begin; set local role authenticated; select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000011', true); ${enquiry('9333333331')}; commit;`);
admin(`delete from auth.users where id = 'c0000000-0000-0000-0000-000000000011'`);
ok('deleting an account keeps its requests for staff', admin(`select count(*) from public.enquiries e join public.customers c on c.id = e.customer_id where c.phone = '9333333331' and c.account_id is null and c.is_account`) === '1');
ok('a customer can save a vehicle and get notifications under the own record', (await as(8, `select private.my_recipient_id() = private.my_customer_id()`)).out === 't');

// ================================================================= 2. notifications
section('2. Notifications');
const n8 = admin(`select id from public.customers where account_id = '${uid(8)}'`);
admin(`insert into public.notifications (recipient_role, recipient_id, title, body, kind, link) values ('customer', '${n8}', 'For eight', 'x', 'finance', '/app/customer/finance'), ('customer', '${own9}', 'For nine', 'x', 'finance', null)`);
const note = (t) => admin(`select id from public.notifications where title = ${q(t)} limit 1`);
ok('a customer reads own notifications', (await as(8, `select count(*) from public.notifications where title = 'For eight'`)).out === '1');
ok('a customer does not see another customer’s notification', (await as(8, `select count(*) from public.notifications where title = 'For nine'`)).out === '0');
ok('a customer marks an own notification as read', (await as(8, `update public.notifications set read = true where id = '${note('For eight')}' returning 1`)).out === '1');
ok('not another customer’s', (await as(8, `update public.notifications set read = true where id = '${note('For nine')}' returning 1`)).out === '' && admin(`select read from public.notifications where id = '${note('For nine')}'`) === 'f');
ok('not one that is addressed to every customer', (await as(8, `update public.notifications set read = true where id = '${note('For every customer')}' returning 1`)).out === '' && admin(`select read from public.notifications where id = '${note('For every customer')}'`) === 'f');
for (const col of [`title = 'x'`, `body = 'x'`, `link = '/app/customer/finance'`, `link = null`, `recipient_id = '${own9}'`, `recipient_role = 'owner'`, `kind = 'alert'`, `created_at = now()`, `read = false`])
  for (const w of [8, 1, 2, 4]) {
    const id = { 8: note('For eight'), 1: note('Owner note'), 2: note('Owner note'), 4: note('Employee note') }[w];
    r = await as(w, `update public.notifications set ${col} where id = '${id}' returning 1`);
    ok(`account ${w} cannot change a notification: ${col.split(' ')[0]}`, !r.ok || r.out === '', r.out);
  }
ok('a notification of somebody else cannot be deleted, nor one that is addressed to every customer', (await as(8, `delete from public.notifications where title in ('For nine', 'For every customer', 'Owner note') returning 1`)).out === '' && admin(`select count(*) from public.notifications where title in ('For nine', 'For every customer', 'Owner note')`) === '3');
ok('staff can still mark their own as read', (await as(4, `update public.notifications set read = true where title = 'Employee note' returning 1`)).out === '1' && (await as(1, `update public.notifications set read = true where title = 'Owner note' returning 1`)).out === '1');
const send = (role, id, linkTo, title = 'Hello') => `insert into public.notifications (recipient_role, recipient_id, title, body, kind, link) values ('${role}', ${id ? q(id) : 'null'}, ${q(title)}, 'x', 'message', ${linkTo === null ? 'null' : q(linkTo)})`;
const E1 = 'b0000000-0000-0000-0000-000000000001', E2 = 'b0000000-0000-0000-0000-000000000002', M1 = 'a0000000-0000-0000-0000-000000000001';
ok('a manager can message an employee of the own team', (await as(2, send('employee', E1, null))).ok);
ok('a manager can send the “enquiry assigned” message', (await as(2, send('employee', E1, '/app/employee/enquiries'))).ok);
ok('a manager can write to the owner', (await as(2, send('owner', null, '/app/owner/reports'))).ok);
ok('a manager cannot message another team', !(await as(2, send('employee', E2, null))).ok);
ok('a manager cannot message every employee, a customer or a bank', !(await as(2, send('employee', null, null))).ok && !(await as(2, send('customer', n8, null))).ok && !(await as(2, send('bank', P1, null))).ok);
ok('the owner can message a manager, an employee and a customer', (await as(1, send('manager', M1, null))).ok && (await as(1, send('employee', E2, null))).ok && (await as(1, send('customer', n8, '/app/customer/finance'))).ok);
for (const w of [4, 6, 8, 'anon']) ok(`account ${w} cannot send notifications`, !(await as(w, send('owner', null, null))).ok);
const badLinks = ['https://example.com', 'http://example.com', '//example.com', '/\\example.com', 'javascript:void(0)', ' javascript:void(0)', 'JaVaScRiPt:void(0)', 'data:text/html,x', 'vbscript:x', 'file:///x', 'mailto:x@test.invalid',
  '/app/owner/../../login', '/app/owner//x', '/login', '/', '', '/app', '/app/admin/x', '/application/owner', '/app/owner/x?next=https://example.com', '/app/owner/x#y', '/app/owner/%2e%2e', '/app/owner/x y', '/app/owner/enquiries\n//example.com', '/app/owner@example.com', '\t/app/owner/enquiries', '/app/owner/' + 'a'.repeat(200)];
for (const l of badLinks) {
  r = await as(1, send('owner', null, l)); const r2 = await as(2, send('owner', null, l));
  ok(`link refused: ${JSON.stringify(l).slice(0, 44)}`, !r.ok && !r2.ok, r.out);
}
ok('a link into another role’s dashboard is refused', !(await as(2, send('employee', E1, '/app/owner/reports'))).ok);
let tableOk = true; for (const l of badLinks) { try { sync(DB, ['-c', `insert into public.notifications (recipient_role, title, body, kind, link) values ('owner', 'direct', 'x', 'alert', ${q(l)})`]); tableOk = false; } catch { /* refused */ } }
ok('the table refuses the same links from any writer', tableOk);
admin(`select private.notify('owner', null, 'Server note', 'x', 'alert', 'https://example.com')`);
ok('a server notification with a wrong link is kept, without the link', admin(`select coalesce(link, 'none') from public.notifications where title = 'Server note'`) === 'none');
ok('every link used by the database code is accepted', admin(`select bool_and(private.dashboard_link_ok(l)) from unnest(array['/app/bank/applications/${uid(1)}','/app/bank/enquiries','/app/bank/rc/${uid(1)}','/app/customer/service','/app/employee/finance-leads/${uid(1)}','/app/employee/follow-ups','/app/manager/cases','/app/manager/rc','/app/owner/automation','/app/owner/banks?tab=rc','/app/owner/finance/enquiries/${uid(1)}','/app/owner/service-centre?tab=feedback','/app/owner/service-centre/bookings/${uid(1)}']) l`) === 't');
admin(`select public.automation_claim('test', '[]')`);
admin(`update public.automation_settings set mode = 'live'`);
admin(`select public.automation_claim('test', jsonb_build_array(jsonb_build_object('channel','in_app','recipient_role','employee','recipient_id','${E1}','title','From n8n','body','x','link','/app/employee/follow-ups','kind','alert','dedupe_key','t1')))`);
ok('automation notifications still arrive with their link', admin(`select link from public.notifications where title = 'From n8n'`) === '/app/employee/follow-ups');

// ================================================================= 3. forms
section('3. Public forms');
admin(`update private.form_guard set ip_limit = 'monitor'`); // both ways are tested below, first without the limit per connection
const count = (t) => Number(admin(`select count(*) from public.${t}`));
const forms = { enquiries: enquiry, finance_enquiries: finance, service_bookings: booking, spare_part_enquiries: part, gold_leads: goldC };
let k = 0;
for (const [t, f] of Object.entries(forms)) {
  const phone = `94000000${String(++k).padStart(2, '0')}`, ip = nextIp(), before = count(t), ev = admin('select count(*) from public.automation_events'), no = count('notifications');
  const a = await as('anon', f(phone), { ip }), ev1 = admin('select count(*) from public.automation_events'), no1 = count('notifications');
  const b = await as('anon', f(phone), { ip });
  ok(`${t}: a visitor can send the form`, a.ok && count(t) === before + 1, a.err);
  ok(`${t}: the same request again gives the same reference and nothing new`, b.out === a.out && count(t) === before + 1 && admin('select count(*) from public.automation_events') === ev1 && count('notifications') === no1, b.out + b.err);
  ok(`${t}: staff are notified once`, no1 > no && Number(ev1) >= Number(ev));
}
{
  const ip = nextIp(), before = count('enquiries');
  const all = await Promise.all(Array.from({ length: 12 }, () => as('anon', enquiry('9400000050', 'Twelve taps at once'), { ip })));
  ok('twelve identical requests at the same moment save one enquiry', count('enquiries') === before + 1 && new Set(all.map((x) => x.out)).size === 1, count('enquiries') - before);
}
const flood = async (n, make, who = 'anon') => { const out = []; for (let i = 0; i < n; i++) { const [sql, h] = make(i); out.push(await as(who, sql, h)); } return out; };
let f = await flood(9, (i) => [enquiry('9400000060', `Different message ${i}`), { ip: nextIp() }]);
ok('one number: 6 requests an hour, then a pause', f.filter((x) => x.ok).length === 6, f.filter((x) => x.ok).length);
const MSG = /Too many requests in a short time\. Please try again later or call us\./;
ok('the message names no number, person or limit', f.slice(6).every((x) => MSG.test(x.err)), f[8].err);
f = await flood(8, (i) => [finance(`94000001${String(i).padStart(2, '0')}`, { email: 'same@test.invalid' }), { ip: nextIp() }]);
ok('one email address: 5 requests a day', f.filter((x) => x.ok).length === 5 && MSG.test(f[7].err), f.filter((x) => x.ok).length);
// the connection limit starts by counting only: if the server passed one address for everybody, nobody would be blocked
admin('truncate private.form_submissions');
const same = nextIp();
f = await flood(34, (i) => [enquiry(`94000007${String(i).padStart(2, '0')}`), { ip: same }]);
ok('at the start one shared address blocks nobody', f.every((x) => x.ok), f.find((x) => !x.ok)?.err);
f = await flood(33, (i) => [`select public.track_service_booking('SRV-77${i}', '90000002${String(i).padStart(2, '0')}')`, { ip: same }]);
ok('nor does it block booking tracking', /No booking matches/.test(f[32].out), f[32].out);
f = await flood(22, (i) => [`select public.submit_review('Ramesh', 'X', 5, 'Another long enough review text number ${i}')`, { ip: same }]);
ok('reviews without an account have one common limit meanwhile: 20 an hour', f.filter((x) => x.ok).length === 20 && MSG.test(f[21].err), f.filter((x) => x.ok).length);
ok('other forms are not affected by it', (await as('anon', enquiry('9400000799'), { ip: same })).ok);
{
  await as('anon', enquiry('9400000798'));
  const st = JSON.parse((await as(1, 'select public.form_protection_status()')).out);
  ok('the owner sees how many different connections there are', st.ip_limit === 'monitor' && st.connections_8d === 2 && st.busiest_connection_8d === 55 && st.requests_8d === 56 && st.requests_without_connection_8d === 0, JSON.stringify(st));
}
ok('only the owner can turn the connection limit on', !(await as(2, `select public.set_form_ip_limit('on')`)).ok && !(await as(8, `select public.set_form_ip_limit('on')`)).ok && !(await as('anon', `select public.set_form_ip_limit('on')`)).ok && !(await as(1, `select public.set_form_ip_limit('x')`)).ok);
ok('the owner can turn it on', (await as(1, `select public.set_form_ip_limit('on')`)).ok);
admin('truncate private.form_submissions');
const shared = nextIp();
f = await flood(34, (i) => [enquiry(`94000002${String(i).padStart(2, '0')}`), { ip: shared }]);
ok('one connection: 30 requests an hour (many customers can share one)', f.filter((x) => x.ok).length === 30, f.filter((x) => x.ok).length);
ok('other visitors are not affected', (await as('anon', enquiry('9400000301'))).ok);
f = await flood(12, (i) => [enquiry('9111111111', `Account message ${i}`), { ip: nextIp() }], 8);
ok('one account: the limit also applies after signing in', f.some((x) => MSG.test(x.err)));
f = await flood(9, (i) => [booking('9400000400', { name: `Walk In ${i}`, problem: `n${i}`, source: 'walk-in' }), {}], 1);
ok('signed-in staff can enter any number of walk-in bookings', f.every((x) => x.ok), f.find((x) => !x.ok)?.err);
f = await flood(8, (i) => [`select public.submit_review('Ramesh', 'X', 5, 'A long enough review text number ${i}')`, { ip: shared }]);
ok('reviews count towards the same connection limit', f.every((x) => MSG.test(x.err)));
r = await as('anon', `select public.submit_review('Ramesh', 'X', 5, 'A long enough review text for the site')`);
ok('a normal review is still accepted', r.ok, r.err);
{ // messages budget
  admin('update private.form_guard set messages_hour = (select count(*) + 3 from private.form_submissions)');
  const p0 = Number(admin(`select count(*) from public.automation_events where status = 'pending'`)), e0 = count('enquiries');
  f = await flood(10, (i) => [enquiry(`94000005${String(i).padStart(2, '0')}`), { ip: nextIp() }]);
  ok('above the message budget every enquiry is still saved', f.every((x) => x.ok) && count('enquiries') === e0 + 10, f.find((x) => !x.ok)?.err);
  ok('but only the budget starts automatic messages', Number(admin(`select count(*) from public.automation_events where status = 'pending'`)) - p0 === 3, Number(admin(`select count(*) from public.automation_events where status = 'pending'`)) - p0);
  ok('the owner is told once', admin(`select count(*) from public.notifications where title = 'Unusually many website requests'`) === '1');
  ok('held-back messages are never sent later by themselves', admin(`select count(*) from public.automation_take_events(1000) where last_error like 'Held back%'`) === '0');
  admin('update private.form_guard set messages_hour = 60, messages_day = 300'); admin(`update public.automation_events set status = 'sent' where status = 'pending'`);
}
// bot check
admin('truncate private.form_submissions');
ok('monitor mode: a request without a pass is accepted', (await as('anon', enquiry('9400000601'))).ok);
ok('only the owner can change the bot check', !(await as(2, `select public.set_form_bot_check('require')`)).ok && !(await as(8, `select public.set_form_bot_check('off')`)).ok && !(await as('anon', `select public.set_form_bot_check('off')`)).ok);
ok('the owner can', (await as(1, `select public.set_form_bot_check('require')`)).ok);
r = await as('anon', enquiry('9400000602'));
ok('require mode: without a pass the request is refused politely', !r.ok && /We could not confirm this request/.test(r.err), r.err);
ok('visitors and customers cannot issue a pass themselves', !(await as('anon', `select public.issue_form_pass('vehicle_enquiry')`)).ok && !(await as(8, `select public.issue_form_pass('vehicle_enquiry')`)).ok);
const passFor = async (form) => (await as('service', `select public.issue_form_pass('${form}')`)).out;
let ps = await passFor('vehicle_enquiry');
ok('a verified visitor can send', (await as('anon', enquiry('9400000603'), { pass: ps })).ok);
ok('a pass works once', !(await as('anon', enquiry('9400000604'), { pass: ps })).ok);
ok('a pass works only for its own form', !(await as('anon', part('9400000605'), { pass: await passFor('vehicle_enquiry') })).ok);
ps = await passFor('vehicle_enquiry'); admin(`update private.form_passes set created_at = now() - interval '11 minutes' where used_at is null`);
ok('a pass ends after 10 minutes', !(await as('anon', enquiry('9400000606'), { pass: ps })).ok);
ok('an invented pass is refused', !(await as('anon', enquiry('9400000607'), { pass: 'a'.repeat(48) })).ok);
ps = await passFor('vehicle_enquiry'); await as('anon', enquiry('12345'), { pass: ps });
ok('a mistake in the form does not use up the pass', (await as('anon', enquiry('9400000608'), { pass: ps })).ok);
ok('staff do not need a pass', (await as(4, enquiry('9400000609'))).ok);
await as(1, `select public.set_form_bot_check('monitor')`);
ok('the stored counters contain no number, email or address', admin(`select count(*) from private.form_submissions s where s::text ~ '94000006|test.invalid|198\\.51'`) === '0');
ok('nobody can read the counters through the website', !(await as('anon', 'select * from private.form_submissions')).ok && !(await as(1, 'select * from private.form_submissions')).ok);
ok('the owner sees totals only', /requests_24h/.test((await as(1, 'select public.form_protection_status()')).out) && !(await as(2, 'select public.form_protection_status()')).ok);
ok('the unused old finance function is closed', !(await as('anon', `select public.submit_finance_application('A B', '9400000610', 'tractor', 'x', 100000, 50000, null, 'x')`)).ok);
// tracking
{
  const ip = nextIp(), good = `select public.track_service_booking('${bkRef}', '9111111111')`;
  ok('a visitor tracks a booking with reference and number', /"status"/.test((await as('anon', good)).out));
  f = await flood(10, () => [`select public.track_service_booking('${bkRef}', '9000000077')`, { ip: nextIp() }]);
  ok('wrong attempts for one booking are counted and stopped', /Too many attempts/.test(f[9].out) && /No booking matches/.test(f[0].out), f[9].out);
  ok('the signed-in owner of the booking is not locked out', /"status"/.test((await as(8, `select public.track_service_booking('${bkRef}')`)).out));
  f = await flood(10, (i) => [`select public.track_service_booking('SRV-99${i}0', '9000000078')`, { ip: nextIp() }]);
  ok('wrong attempts for one number are counted across references', /Too many attempts/.test(f[9].out), f[9].out);
  f = await flood(33, (i) => [`select public.track_service_booking('SRV-88${i}', '90000001${String(i).padStart(2, '0')}')`, { ip }]);
  ok('wrong attempts from one connection are counted', /Too many attempts/.test(f[32].out), f[32].out);
  ok('an empty number never matches', !/"status"/.test((await as('anon', `select public.track_service_booking('${bkRef}', '')`)).out));
}

// ================================================================= 4. RC
section('4. RC amounts');
const rec = (kind, amount, o = {}) => `select public.rc_record('${o.acc ?? RC}', '${kind}', ${amount}, ${o.date ?? 'current_date'}, ${o.ref ?? 'null'}, null, null, ${o.remarks ?? `'test'`}, null, ${o.parent ? q(o.parent) : 'null'}, ${o.to ?? 'null'}, ${o.reason ?? 'null'}, ${o.key ? q(o.key) : 'null'})`;
await as(1, `select public.rc_set_access('${P1}', 'a0000000-0000-0000-0000-000000000002', null, false)`); // the owner closed this partner for the second manager
ok('figures after the update are the same as before', admin(FIG(RC)) === figBefore && figBefore === '1000000.00/200000.00/800000.00/0/0', admin(FIG(RC)));
const ledger = () => admin('select count(*) from public.rc_ledger') + ' ' + admin(FIG(RC)) + ' ' + admin(`select coalesce(valid_to::text, '-') || low_limit_pct from public.rc_accounts where id = '${RC}'`);
const state = ledger();
const pend = (await as(2, rec('pending_recovery', 1000))).out; const state2 = ledger();
const BAD = [`'NaN'::numeric`, `'Infinity'::numeric`, `'-Infinity'::numeric`, '-1', '-0.01', '0.001', '100000000000', '1e30', 'null'];
for (const kind of ['utilization', 'pending_recovery', 'confirmed_recovery', 'limit_enhancement', 'limit_reduction', 'limit_renewal'])
  for (const b of BAD) {
    let refused = true;
    for (const w of [1, 2]) refused &&= !(await as(w, rec(kind, b, { to: 'current_date + 300', reason: w === 1 ? `'exception'` : 'null' }))).ok;
    ok(`${kind}: ${b} is refused`, refused && ledger() === state2, ledger());
  }
for (const b of BAD.slice(0, 8)) for (const kind of ['reversal', 'confirmed_recovery']) ok(`${kind} of an entry with amount ${b} is refused`, !(await as(1, rec(kind, b, { parent: pend }))).ok && ledger() === state2);
for (const kind of ['utilization', 'limit_enhancement', 'limit_reduction', 'pending_recovery']) ok(`${kind}: zero is refused`, !(await as(1, rec(kind, '0'))).ok);
for (const b of [...BAD]) ok(`a new RC account with limit ${b} is refused`, !(await as(1, `select public.rc_create_account('${P1}', 'ZZ TEST BAD', ${b}, current_date)`)).ok);
for (const b of [`'NaN'`, `'Infinity'`, '-1', '101']) ok(`alert level ${b} is refused`, !(await as(1, `select public.rc_create_account('${P1}', 'ZZ TEST BAD', 1000, current_date, p_low_pct => ${b})`)).ok && !(await as(1, `select public.rc_update_account('${RC}', 'ZZ TEST RC', null, null, null, null, ${b}, 'active')`)).ok);
for (const d of [`'infinity'`, `'-infinity'`, `'0001-01-01'`, `'9999-01-01'`]) ok(`date ${d} is refused`, !(await as(1, rec('utilization', 10, { date: d }))).ok && !(await as(1, rec('limit_renewal', 1000000, { to: d }))).ok && ledger() === state2);
let direct = true;
for (const b of [`'NaN'`, '-5', '100000000000']) for (const s of [`insert into public.rc_ledger (account_id, partner_id, kind, amount, txn_date, created_by_name) values ('${RC}', '${P1}', 'utilization', ${b}, current_date, 'x')`, `select set_config('lw.rc', 'on', false); update public.rc_accounts set sanctioned_limit = ${b} where id = '${RC}'`]) { try { sync(DB, ['-c', s]); direct = false; } catch { /* refused */ } }
ok('the tables refuse such amounts from any writer', direct && ledger() === state2);
ok('nobody can write the ledger directly', !(await as(1, `insert into public.rc_ledger (account_id, partner_id, kind, amount, txn_date, created_by_name) values ('${RC}', '${P1}', 'utilization', 5, current_date, 'x')`)).ok);
for (const w of [3, 4, 6, 7, 8, 'anon']) ok(`account ${w} cannot record RC entries`, !(await as(w, rec('utilization', 10))).ok && ledger() === state2);
const step = async (name, who, sql, expect) => { const x = await as(who, sql); ok(name, x.ok && admin(FIG(RC)) === expect, x.err || admin(FIG(RC))); return x.out; };
await step('settlement: the owner confirms the pending recovery', 1, rec('confirmed_recovery', 'null', { parent: pend }), '1000000.00/199000.00/801000.00/1000.00/0');
const util = await step('utilisation with paise', 2, rec('utilization', '0.05'), '1000000.00/199000.05/800999.95/1000.00/0');
await step('reversal restores the availability', 2, rec('reversal', 'null', { parent: util }), '1000000.00/199000.00/801000.00/1000.00/0');
await step('limit increase', 2, rec('limit_enhancement', '500000'), '1500000.00/199000.00/1301000.00/1000.00/0');
await step('limit reduction', 2, rec('limit_reduction', '300000.50'), '1199999.50/199000.00/1000999.50/1000.00/0');
await step('renewal', 1, rec('limit_renewal', '1200000', { to: 'current_date + 365' }), '1200000.00/199000.00/1001000.00/1000.00/0');
// a renewal reversed by mistake or on purpose: the earlier validity date comes back with the amount
{
  const val = () => admin(`select coalesce(valid_to::text, 'none') from public.rc_accounts where id = '${RC}'`), v0 = val();
  const again = await step('a second renewal', 1, rec('limit_renewal', '1300000', { to: 'current_date + 700' }), '1300000.00/199000.00/1101000.00/1000.00/0');
  ok('the second renewal sets its own date', val() !== v0);
  await step('reversing it restores the amount', 1, rec('reversal', 'null', { parent: again }), '1200000.00/199000.00/1001000.00/1000.00/0');
  ok('and the earlier validity date', val() === v0, val() + ' ' + v0);
  const inc = await step('a limit increase', 1, rec('limit_enhancement', '1'), '1200001.00/199000.00/1001001.00/1000.00/0');
  await step('reversing another limit change', 1, rec('reversal', 'null', { parent: inc }), '1200000.00/199000.00/1001000.00/1000.00/0');
  ok('leaves the validity date alone', val() === v0, val());
  const open = (await as(1, `select public.rc_create_account('${P1}', 'ZZ TEST RC 3', 1000, current_date)`)).out;
  const first = (await as(1, rec('limit_renewal', '2000', { acc: open, to: 'current_date + 30' }))).out;
  ok('an account without an end date gets it back too', (await as(1, rec('reversal', 'null', { acc: open, parent: first }))).ok && admin(`select sanctioned_limit || '/' || coalesce(valid_to::text, 'none') from public.rc_accounts where id = '${open}'`) === '1000.00/none');
}
const rcv = await step('recovery without a pending entry', 1, rec('confirmed_recovery', '99000'), '1200000.00/100000.00/1100000.00/100000.00/0');
await step('reversal of a recovery', 1, rec('reversal', '99000', { parent: rcv }), '1200000.00/199000.00/1001000.00/1000.00/0');
ok('more than the available limit is refused, also with a reason of the owner', !(await as(2, rec('utilization', '1001000.01'))).ok && !(await as(1, rec('utilization', '1001000.01', { reason: `'exception'` }))).ok && (await as(2, rec('utilization', '1000995.00', { ref: `'full'` }))).ok);
const KEY = 'f0000000-0000-0000-0000-000000000001', bef = admin('select count(*) from public.rc_ledger');
const two = await Promise.all([as(1, rec('utilization', '5', { key: KEY })), as(1, rec('utilization', '5', { key: KEY }))]);
ok('a form sent twice at the same moment records one entry', two[0].out === two[1].out && Number(admin('select count(*) from public.rc_ledger')) === Number(bef) + 1, two.map((x) => x.err || x.out).join(' '));
ok('a finance partner still sees only its own account', (await as(6, 'select string_agg(account_name, \',\' order by account_name) from public.rc_overview()')).out === 'ZZ TEST RC,ZZ TEST RC 3' && (await as(7, 'select string_agg(account_name, \',\') from public.rc_overview()')).out === 'ZZ TEST RC 2');

// ================================================================= 5. rls_auto_enable
section('5. rls_auto_enable()');
for (const w of ['anon', 'authenticated']) ok(`${w} has no right to run it`, admin(`select has_function_privilege('${w}', 'public.rls_auto_enable()', 'execute')`) === 'f');
for (const w of ['anon', 8, 6, 4, 2, 1]) { r = await as(w, 'select public.rls_auto_enable()'); ok(`a call by ${w} is refused for missing permission`, !r.ok && /permission denied/.test(r.err), r.err); }
ok('the service role and the database owner keep the right', admin(`select has_function_privilege('service_role', 'public.rls_auto_enable()', 'execute') and has_function_privilege('postgres', 'public.rls_auto_enable()', 'execute')`) === 't');
admin('create table public.zz_test_new (id int)');
ok('new tables are still protected automatically', admin(`select relrowsecurity from pg_class where oid = 'public.zz_test_new'::regclass`) === 't');
admin('drop table public.zz_test_new');

// ================================================================= 6. gold-loan consent
section('6. Gold-loan consent');
const g0 = count('gold_leads');
for (const [name, sql] of [['no consent', goldC('9500000001', 'false')], ['empty consent', goldC('9500000001', 'null')], ['no consent sentence', goldC('9500000001', 'true', null)], ['a very short sentence', goldC('9500000001', 'true', 'ok')],
  ['a sentence that is too long', goldC('9500000001', 'true', 'x'.repeat(1001))], ['no policy version', goldC('9500000001', 'true', CONSENT, null)], ['an unknown policy version', goldC('9500000001', 'true', CONSENT, '2020-01-01')],
  ['an amount of gold that is not a number', goldC('9500000001', 'true', CONSENT, '2026-12-27', 'NaN')], ['a negative loan amount', goldC('9500000001', 'true', CONSENT, '2026-12-27', 20, -1)], ['the old function', gold('9500000001')]])
  ok(`refused: ${name}`, !(await as('anon', sql)).ok);
ok('nothing was saved by the refused requests', count('gold_leads') === g0);
r = await as('anon', goldC('9500000002'));
const gl = r.ok ? admin(`select consent || '|' || (consent_text = ${q(CONSENT)}) || '|' || (consent_at > now() - interval '1 minute') || '|' || privacy_version from public.gold_leads where ref = ${q(r.out)}`) : '';
ok('consent, sentence, server time and policy version are stored', gl === 'true|true|true|2026-12-27', gl || r.err);
ok('older leads stay “not recorded”', admin(`select count(*) from public.gold_leads where consent is null and consent_at is null`) === '2');
ok('staff see the consent of their own leads', (await as(1, `select count(*) from public.gold_leads where consent`)).out === admin('select count(*) from public.gold_leads where consent'));
for (const c of [`consent = false`, `consent_text = 'x'`, `consent_at = now()`, `privacy_version = 'x'`]) ok(`nobody can edit it later: ${c.split(' ')[0]}`, !(await as(1, `update public.gold_leads set ${c} where ref = ${q(r.out)}`)).ok);
ok('staff can still move a lead forward', (await as(1, `update public.gold_leads set status = 'contacted' where ref = ${q(r.out)} returning 1`)).out === '1');
ok('visitors cannot read gold leads', !(await as('anon', 'select * from public.gold_leads')).out);

// ================================================================= 7. smaller rules
section('7. Activity log, booking photos, partner staff');
{
  const last = () => admin(`select actor || '|' || actor_role || '|' || (created_at > now() - interval '1 minute') || '|' || action from public.activity_logs order by ctid desc limit 1`);
  for (const [who, want] of [[4, 'employee'], [6, 'bank'], [1, 'owner']]) {
    const name = admin(`select full_name from public.profiles where id = '${uid(who)}'`);
    r = await as(who, `insert into public.activity_logs (actor, actor_role, action, target, created_at) values ('Someone Else', 'owner', 'made a test entry', 'x', '2020-01-01')`);
    ok(`activity log: ${want} entries carry the real name, role and time`, r.ok && last() === `${name}|${want}|true|made a test entry`, r.err || last());
  }
  ok('customers and visitors still cannot write to it', !(await as(8, `insert into public.activity_logs (actor, actor_role, action, target) values ('x', 'x', 'x', 'x')`)).ok && !(await as('anon', `insert into public.activity_logs (actor, actor_role, action, target) values ('x', 'x', 'x', 'x')`)).ok);
  const put = (n) => `insert into storage.objects (bucket_id, name) values ('booking-photos', '${n}')`, id = (i) => `uploads/00000000-0000-0000-0000-${String(i).padStart(12, '0')}`;
  f = []; for (let i = 1; i <= 8; i++) f.push(await as('anon', put(`${id(1)}/photo-${i}.jpg`)));
  ok('booking photos: 6 in one folder', f.filter((x) => x.ok).length === 6, f.filter((x) => x.ok).length + (f[0].err || ''));
  ok('another booking can still add photos', (await as(8, put(`${id(2)}/photo-1.jpg`))).ok);
  ok('other places and names are refused', !(await as('anon', put('uploads/x/photo-1.jpg'))).ok && !(await as('anon', put('photo.jpg'))).ok && !(await as('anon', put(`${id(3)}/a/b.jpg`))).ok);
  admin(`insert into storage.objects (bucket_id, name) select 'booking-photos', 'uploads/11111111-0000-0000-0000-' || lpad(n::text, 12, '0') || '/photo-1.jpg' from generate_series(1, 93) n`);
  ok('100 photos a day without a booking, then a pause', !(await as('anon', put(`${id(4)}/photo-1.jpg`))).ok);
  await as(1, booking('9400000901', { photos: Array.from({ length: 6 }, (_, i) => `${id(1)}/photo-${i + 1}.jpg`), source: 'walk-in' }));
  ok('photos that belong to a booking do not count', (await as('anon', put(`${id(4)}/photo-1.jpg`))).ok);
  const link = (n) => `select public.link_partner_member('${P2}', 'u${n}@test.invalid')`;
  admin(`update auth.users set email_confirmed_at = null where id = '${uid(9)}'`);
  r = await as(1, link(9)); ok('partner staff: an unconfirmed email is refused', !r.ok && /not confirmed yet/.test(r.err) && admin(`select role from public.profiles where id = '${uid(9)}'`) === 'customer', r.err);
  ok('only the owner links partner staff', !(await as(2, link(9))).ok);
  ok('a confirmed one is linked as before', (await as(1, link(7))).ok);
  admin(`update auth.users set email_confirmed_at = now() where id = '${uid(9)}'`);
}

// ================================================================= 8. two-step login
section('8. Two-step login of the owner');
{
  const owner = (sql, aal) => as(1, sql, { aal });
  const see = async (aal) => (await owner(`select (select count(*) from public.customers) || '/' || (select count(*) from public.enquiries) || '/' || (select count(*) from public.gold_leads) || '/' || (select count(*) from public.business_monthly)`, aal)).out;
  admin(`insert into public.business_monthly values ('2026-01-01', 100000, 2) on conflict do nothing`);
  const full = await see('aal1');
  ok('without two-step login the owner works as before', /^[1-9]/.test(full) && (await owner('select private.is_owner()', 'aal1')).out === 't', full);
  admin(`insert into auth.mfa_factors (user_id, status) values ('${uid(1)}', 'unverified')`);
  ok('an unfinished set-up changes nothing', (await see('aal1')) === full);
  admin(`update auth.mfa_factors set status = 'verified' where user_id = '${uid(1)}'`);
  ok('with the password alone the owner sees no business data', (await see('aal1')) === '0/0/0/0', await see('aal1'));
  ok('after the code everything is there again', (await see('aal2')) === full, await see('aal2'));
  for (const fn of ['is_owner()', 'is_staff()', 'is_owner_or_manager()', `can_see_employee('b0000000-0000-0000-0000-000000000001')`]) {
    ok(`${fn.split('(')[0]}: no before the code, yes after it`, (await owner(`select private.${fn}`, 'aal1')).out === 'f' && (await owner(`select private.${fn}`, 'aal2')).out === 't');
  }
  ok('the role is not given before the code', (await owner(`select coalesce(private.my_profile_role()::text, 'none')`, 'aal1')).out === 'none' && (await owner('select private.my_profile_role()', 'aal2')).out === 'owner');
  for (const [what, sql] of [['add a vehicle', `insert into public.vehicles (brand, model, category, condition, year, price, location) values ('ZZ', 'TEST', 'tractor', 'used', 2020, 1000, 'X')`],
    ['change an enquiry', `do $$ declare n int; begin update public.enquiries set status = 'lost'; get diagnostics n = row_count; if n = 0 then raise exception 'nothing changed'; end if; end $$`],
    ['record an RC amount', `select public.rc_record('${RC}', 'utilization', 1, current_date)`], ['link partner staff', `select public.link_partner_member('${P2}', 'u7@test.invalid')`],
    ['change settings', `do $$ declare n int; begin update public.settings set phone = 'x'; get diagnostics n = row_count; if n = 0 then raise exception 'nothing changed'; end if; end $$`]]) ok(`before the code it is refused: ${what}`, !(await owner(sql, 'aal1')).ok);
  ok('a made-up level is refused', (await see('aal3')) === '0/0/0/0' && (await see('')) === '0/0/0/0');
  ok('other accounts are not affected', (await as(2, 'select private.is_owner_or_manager()')).out === 't' && (await as(4, 'select private.is_staff()')).out === 't' && (await as(6, `select private.my_bank_id() is not null`)).out === 't');
  ok('an account cannot read the list of set-ups', !(await as(4, 'select count(*) from auth.mfa_factors')).ok);
  // the same rule holds for any staff or partner account that has it
  admin(`insert into auth.mfa_factors (user_id, status) select ('c0000000-0000-0000-0000-00000000000' || n)::uuid, 'verified' from unnest(array[2, 4, 6]) n`);
  for (const [n, fn] of [[2, 'my_manager_id()'], [4, 'my_employee_id()'], [6, 'my_bank_id()']]) ok(`${fn}: only after the code`, (await as(n, `select private.${fn} is null`)).out === 't' && (await as(n, `select private.${fn} is null`, { aal: 'aal2' })).out === 'f');
  ok('is_partner_admin: only after the code', (await as(6, `select private.is_partner_admin('${P1}')`)).out === 'f' && (await as(6, `select private.is_partner_admin('${P1}')`, { aal: 'aal2' })).out === 't');
  admin('delete from auth.mfa_factors');
  ok('after switching it off the password is enough again', (await see('aal1')) === full);
}

// ================================================================= 9. sales list
section('9. Sales list');
{
  const id = (n) => `e0000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
  const V1 = admin(`insert into public.vehicles (brand, model, category, condition, year, price, location, status) values ('ZZ', 'TEST 1', 'tractor', 'used', 2020, 500000, 'X', 'available') returning id`);
  const save = (who, n, o = {}, isNew = true) => as(who, `select public.save_sale('${id(n)}', ${q(JSON.stringify({ sale_date: '2026-03-10', title: 'ZZ TEST 1', price: 500000, received: 200000, payment_type: 'cash', ...o }))}::jsonb, ${isNew})`);
  const cancel = (who, n, reason = 'Entered by mistake', back = true) => as(who, `select public.cancel_sale('${id(n)}', ${q(reason)}, ${back})`);
  const month = (m) => admin(`select coalesce((select revenue || '/' || units_sold from public.business_monthly where month = '${m}-01'), 'none')`);
  const row = (n, c) => admin(`select ${c} from public.sales where id = '${id(n)}'`);
  admin(`insert into public.business_monthly values ('2026-03-01', 1000000, 3) on conflict (month) do update set revenue = 1000000, units_sold = 3`);
  r = await save(1, 1, { vehicle_id: V1, customer_id: 'd0000000-0000-0000-0000-000000000002', employee_id: 'b0000000-0000-0000-0000-000000000001', notes: ' Balance after harvest ' });
  ok('the owner records a sale', r.ok && /^SAL-\d+$/.test(r.out), r.err); const ref = r.out;
  ok('all details are kept', row(1, `sale_date || '|' || title || '|' || buyer_name || '|' || price || '|' || received || '|' || payment_type || '|' || notes || '|' || (created_by = '${uid(1)}')`) === '2026-03-10|ZZ TEST 1|Cust B|500000|200000|cash|Balance after harvest|true', row(1, 'notes'));
  ok('the month’s total grows by this sale', month('2026-03') === '1500000/4', month('2026-03'));
  ok('the vehicle is marked as sold', admin(`select status from public.vehicles where id = '${V1}'`) === 'sold');
  ok('it is in the activity log', admin(`select count(*) from public.activity_logs where action = 'recorded the sale of' and target like '%${ref}%' and actor = 'Owner Test'`) === '1');
  r = await save(1, 1, { price: 999999 });
  ok('the same save sent twice records one sale', r.out === ref && month('2026-03') === '1500000/4' && row(1, 'price') === '500000', r.err);
  const both = await Promise.all([1, 2, 3, 4].map(() => save(1, 2, { title: 'ZZ at once', price: 100000, received: 0 })));
  ok('also when they arrive at the same moment', new Set(both.map((x) => x.out)).size === 1 && both.every((x) => x.ok) && month('2026-03') === '1600000/5', both.map((x) => x.err).join() + month('2026-03'));
  await Promise.all([11, 12, 13, 14, 15, 16].map((n) => save(1, n, { title: 'ZZ many', price: 10000, received: 0 })));
  ok('six different sales at the same moment are all counted', month('2026-03') === '1660000/11', month('2026-03'));

  r = await save(1, 1, { price: 450000, received: 450000 }, false);
  ok('a correction changes the sale and the total', r.ok && row(1, `price || '/' || received`) === '450000/450000' && month('2026-03') === '1610000/11', r.err + month('2026-03'));
  r = await save(1, 1, { sale_date: '2026-02-05', price: 450000, received: 450000 }, false);
  ok('a corrected date moves it to the other month', month('2026-03') === '1160000/10' && month('2026-02') === '450000/1', month('2026-03') + ' ' + month('2026-02'));
  ok('a correction does not touch vehicle or totals setting', row(1, `vehicle_id || '|' || in_totals`) === `${V1}|true`);
  r = await save(1, 3, { title: 'ZZ older sale', in_totals: false });
  ok('an older sale can be listed without counting it again', r.ok && month('2026-03') === '1160000/10', r.err);
  await save(1, 3, { title: 'ZZ older sale', price: 700000 }, false);
  ok('correcting that one leaves the totals alone', month('2026-03') === '1160000/10');

  ok('a cancellation needs a reason', !(await cancel(1, 1, ' ')).ok);
  r = await cancel(1, 1);
  ok('a cancelled sale leaves the total but stays in the list', r.ok && month('2026-02') === '0/0' && row(1, `status || '|' || cancel_reason`) === 'cancelled|Entered by mistake', r.err);
  ok('its vehicle is offered again', admin(`select status from public.vehicles where id = '${V1}'`) === 'available');
  await cancel(1, 1); ok('cancelling twice counts once', month('2026-02') === '0/0');
  ok('a cancelled sale cannot be changed', !(await save(1, 1, {}, false)).ok);
  admin(`update public.business_monthly set revenue = 5000, units_sold = 0 where month = '2026-03-01'`);
  await cancel(1, 2); ok('a total never goes below zero', month('2026-03') === '0/0', month('2026-03'));

  for (const [what, o] of [['no price', { price: null }], ['a price of 0', { price: 0 }], ['a negative price', { price: -5 }], ['a price that is too large', { price: 10000000000 }], ['a price that is not a number', { price: 'NaN' }],
    ['more received than the price', { received: 500001 }], ['a negative amount received', { received: -1 }], ['a date in the future', { sale_date: '2099-01-01' }], ['no date', { sale_date: null }], ['a very old date', { sale_date: '1990-01-01' }],
    ['no title', { title: ' ' }], ['a title that is too long', { title: 'x'.repeat(161) }], ['an unknown payment type', { payment_type: 'gold' }], ['an unknown customer', { customer_id: id(99) }], ['notes that are too long', { notes: 'x'.repeat(1001) }]])
    ok(`refused: ${what}`, !(await save(1, 50, o)).ok);
  ok('nothing was saved or counted by the refused ones', row(50, 'count(*)') === '0' && month('2026-03') === '0/0');
  ok('a correction of a sale that does not exist is refused', !(await save(1, 51, {}, false)).ok);

  await save(1, 64, { title: 'ZZ team', employee_id: 'b0000000-0000-0000-0000-000000000001', in_totals: false });
  const all = admin('select count(*) from public.sales');
  ok('the owner sees the whole list', (await as(1, 'select count(*) from public.sales')).out === all);
  for (const [who, name] of [[6, 'a finance partner'], [8, 'a customer']]) {
    ok(`${name} sees no sale`, (await as(who, 'select count(*) from public.sales')).out === '0');
    ok(`${name} cannot record or cancel one`, !(await save(who, 60)).ok && !(await cancel(who, 3)).ok);
  }
  // what the team may do with sales is tested in office.test.mjs
  for (const [who, name, n] of [[2, 'the manager of the seller', '1'], [4, 'the seller', '1'], [3, 'another manager', '0'], [5, 'another employee', '0']]) {
    ok(`${name} sees ${n} of the sales`, (await as(who, 'select count(*) from public.sales')).out === n);
    ok(`${name} cannot cancel or correct one of the owner’s`, !(await cancel(who, 3)).ok && !(await save(who, 3, {}, false)).ok);
  }
  ok('a visitor has no access at all', !(await as('anon', 'select count(*) from public.sales')).ok && !(await save('anon', 61)).ok && !(await cancel('anon', 3)).ok);
  ok('even the owner cannot write past the checks', !(await as(1, `insert into public.sales (id, sale_date, title, price) values ('${id(70)}', '2026-01-01', 'x y', 1)`)).ok && !(await as(1, `update public.sales set price = 1`)).ok && !(await as(1, 'delete from public.sales')).ok);
  ok('nobody can call the totals helper', !(await as(1, `select private.sale_month_add('2026-01-01', 1, 1)`)).ok);
  admin(`insert into auth.mfa_factors (user_id, status) values ('${uid(1)}', 'verified')`);
  ok('with two-step login on, the list needs the code too', (await as(1, 'select count(*) from public.sales')).out === '0' && !(await save(1, 62)).ok && (await as(1, 'select count(*) from public.sales', { aal: 'aal2' })).out === all);
  admin('delete from auth.mfa_factors');

  await save(1, 80, { vehicle_id: V1, customer_id: 'd0000000-0000-0000-0000-000000000001', title: 'ZZ kept' });
  admin(`delete from public.vehicles where id = '${V1}'`);
  ok('removing the vehicle later keeps the sale', row(80, `title || '|' || coalesce(vehicle_id::text, 'none')`) === 'ZZ kept|none');
  let kept = false; try { file(join(SB, 'proposed/rollback', proposed.find((x) => /sales_list/.test(x)))); } catch (z) { kept = /not empty/.test(String(z.stderr)); }
  ok('the rollback stops while the list contains sales', kept && admin('select count(*) from public.sales') === String(Number(all) + 1));
  admin('delete from public.sales');
}

// ================================================================= 10. security file 33
{
  section('10. Table rights, RC limit corrections, sign-in history');
  const PUBLIC = 'gallery_photos,reviews,service_catalog,service_catalog_models,service_categories,service_packages,settings,spare_part_categories,spare_part_compatibility,spare_parts,vehicle_brands,vehicle_models,vehicles';
  const rights = (who, right) => admin(`select coalesce(string_agg(c.relname, ',' order by c.relname), '') from pg_class c where relnamespace = 'public'::regnamespace and relkind = 'r' and has_table_privilege('${who}', c.oid, '${right}')`);
  // file 44: a new function is closed until somebody opens it on purpose, so a forgotten one makes this list longer and the test red
  const open44 = (s) => admin(`select coalesce(string_agg(p.proname, ',' order by p.proname), '') from pg_proc p where p.pronamespace = '${s}'::regnamespace and has_function_privilege('anon', p.oid, 'execute')`);
  ok('of the helper functions a visitor can run only four', open44('private') === 'booking_photo_ok,is_owner,is_staff,my_customer_id', open44('private'));
  ok('no helper function is open to everybody', admin(`select coalesce(string_agg(p.oid::regprocedure::text, ','), '') from pg_proc p where p.pronamespace = 'private'::regnamespace and exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where a.grantee = 0) and p.prorettype <> 'event_trigger'::regtype`) === '');
  admin('create function public.zz_new() returns int language sql as $f$ select 1 $f$; create function private.zz_new() returns int language sql as $f$ select 1 $f$');
  ok('a function made tomorrow is closed for visitors', !(await as('anon', 'select public.zz_new()')).ok && !(await as('anon', 'select private.zz_new()')).ok && (await as(1, 'select private.zz_new()')).ok); admin('drop function public.zz_new(); drop function private.zz_new()');
  admin(`insert into storage.objects (bucket_id, name) values ('catalog-media', 'vehicles/zz/a.webp')`); const files44 = (w) => as(w, `select count(*) from storage.objects where bucket_id = 'catalog-media'`).then((r) => r.out);
  ok('the list of the photo folder is only for the owner and managers', (await files44('anon')) === '0' && (await files44(8)) === '0' && (await files44(4)) === '0' && (await files44(6)) === '0' && (await files44(1)) === '1' && (await files44(2)) === '1', await files44('anon') + await files44(4) + await files44(1)); admin(`delete from storage.objects where name = 'vehicles/zz/a.webp'`);
  ok('a visitor can read the 13 catalogue tables and nothing else', rights('anon', 'select') === PUBLIC, rights('anon', 'select'));
  ok('a visitor can write to no table', ['insert', 'update', 'delete', 'truncate', 'trigger', 'references'].every((x) => rights('anon', x) === ''));
  ok('nobody signed in can empty a table', rights('authenticated', 'truncate') === '');
  const loose = admin(`select string_agg(c.relname || ' ' || p.cmd, ', ') from pg_class c cross join (values ('insert', 'a'), ('update', 'w'), ('delete', 'd'), ('select', 'r')) p(cmd, l)
    where relnamespace = 'public'::regnamespace and relkind = 'r' and has_table_privilege('authenticated', c.oid, p.cmd)
    and not exists (select 1 from pg_policy q where q.polrelid = c.oid and q.polcmd::text in (p.l, '*') and 'authenticated'::regrole = any (q.polroles))`);
  ok('no right is left that no access rule uses', loose === '', loose);
  // a new function in the public schema can be called by everyone unless its file says otherwise: this list must be changed on purpose
  const open = admin(`select string_agg(p.proname, ',' order by p.proname) from pg_proc p where pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')`);
  ok('visitors can call exactly the 12 functions of the website', open === 'finance_directory,request_spare_part,respond_service_quotation,service_testimonials,submit_enquiry,submit_finance_enquiry,submit_gold_lead,submit_review,submit_service_booking,submit_service_feedback,submit_service_request,track_service_booking', open);
  admin('create table public.zz_new (id int)');
  ok('a new table is closed to visitors', !(await as('anon', 'select * from public.zz_new')).ok); admin('drop table public.zz_new');
  ok('the website still reads the catalogue', (await as('anon', 'select count(*) from public.settings')).ok && (await as('anon', 'select count(*) from public.vehicles')).ok && (await as('anon', enquiry('9000000333'))).ok);
  for (const [who, name] of [[1, 'the owner'], [2, 'a manager'], [4, 'an employee']])
    ok(`${name} adds nothing to the old finance table by hand`, !(await as(who, `insert into public.finance_applications (customer_id, bank_id, vehicle_category, vehicle_name, vehicle_price, loan_amount) select id, null, 'tractor', 'x', 1, 1 from public.customers limit 1`)).ok);

  // RC: manager 2 keeps "verify" and loses "manage limits"
  await as(1, `select public.rc_set_access('${P1}', 'a0000000-0000-0000-0000-000000000001', null, true, true, true, false)`);
  await as(1, `select public.rc_record('${RC}', 'limit_enhancement', 2000, current_date, p_remarks => 'ZZ test')`); // room for the tests below
  const up = await as(1, `select public.rc_record('${RC}', 'limit_enhancement', 5000, current_date, p_remarks => 'ZZ test')`);
  const use = await as(1, `select public.rc_record('${RC}', 'utilization', 1000, current_date)`);
  const undoOf = (id) => `select public.rc_record('${RC}', 'reversal', null, current_date, p_remarks => 'ZZ test', p_parent => '${id}')`;
  const before = admin(FIG(RC)); let z = await as(2, undoOf(up.out));
  ok('"verify" alone does not take back a limit change', up.ok && !z.ok && /manage limits/.test(z.err) && admin(FIG(RC)) === before, up.err || z.err || z.out);
  z = await as(2, undoOf(use.out)); ok('it still corrects a utilisation', z.ok, z.err);
  await as(1, `select public.rc_set_access('${P1}', 'a0000000-0000-0000-0000-000000000001', null, true, true, true, true)`);
  z = await as(2, undoOf(up.out)); ok('with "manage limits" it works', z.ok, z.err);

  // sign-in history
  const wrong = (code, n) => { for (let i = 0; i < n; i++) admin(`insert into public.staff_login_attempts (staff_code, ip_hash, kind, ok) values ('${code}', 'h', 'login', false)`); };
  const told = () => admin(`select count(*) from public.notifications where recipient_role = 'owner' and title like 'Wrong passwords for Staff ID %'`);
  const code = admin(`select staff_code from public.profiles where id = '${uid(4)}'`);
  wrong(code, 4); ok('four wrong passwords: no message yet', told() === '0');
  wrong(code, 1); ok('the fifth tells the owner', told() === '1');
  wrong(code, 3); wrong('EMP-999', 6); ok('one message is enough, and unknown IDs are ignored', told() === '1');
  ok('staff cannot read that message', (await as(4, `select count(*) from public.notifications where title like 'Wrong passwords%'`)).out === '0');
  z = await as(1, 'select public.security_overview()'); const o = z.ok ? JSON.parse(z.out) : {}; const me = o.staff?.find((x) => x.code === code);
  ok('the owner sees the wrong passwords and the pause', me?.wrong_day === 8 && me.paused === true && me.two_step === false && o.recent.length === 14, z.err || JSON.stringify(me));
  ok('no connection or key is part of the answer', !/ip|hash|secret|email/.test(Object.keys({ ...o.recent?.[0], ...me }).join()));
  for (const [who, name] of [[2, 'a manager'], [4, 'an employee'], [6, 'a bank user'], [9, 'a customer'], ['anon', 'a visitor']]) ok(`${name} cannot open the security page`, !(await as(who, 'select public.security_overview()')).ok);
  admin(`insert into auth.mfa_factors (user_id, status) values ('${uid(1)}', 'verified')`);
  ok('with two-step login on, the owner needs the code for it', !(await as(1, 'select public.security_overview()')).ok && (await as(1, 'select public.security_overview()', { aal: 'aal2' })).ok);
  admin('delete from auth.mfa_factors'); admin('delete from public.staff_login_attempts');
  // website forms: many requests from one connection, each with another number
  admin(`update private.form_guard set ip_limit = 'on'`);
  const from = { ip: '192.0.2.133' }; let good = 0, last; for (let i = 0; i < 31; i++) { last = await as('anon', enquiry(`90000${String(44000 + i)}`, `Request ${i}`), from); if (last.ok) good++; }
  ok('one connection: 30 requests an hour, then a pause', good === 30 && /Too many/.test(last.err), `${good} ${last.err}`);
  ok('other visitors are not affected', (await as('anon', enquiry('9000045999'))).ok);
}

// ================================================================= 11. two managers, one team
{
  section('11. Two managers, one team');
  const M1 = 'a0000000-0000-0000-0000-000000000001', M2 = 'a0000000-0000-0000-0000-000000000002', E1 = 'b0000000-0000-0000-0000-000000000001', E2 = 'b0000000-0000-0000-0000-000000000002';
  const TABLES = ['employees', 'customers', 'enquiries', 'follow_ups', 'call_logs', 'sales', 'interactions', 'service_bookings', 'finance_enquiries', 'gold_leads', 'managers', 'rc_accounts', 'rc_ledger', 'profiles', 'notifications'];
  // the IDs each person sees, table by table
  const view = async (who, tables = TABLES) => { const o = {}; for (const t of tables) { const r = await as(who, `select coalesce(string_agg(id::text, ',' order by id::text), '') from public.${t}`); o[t] = r.ok ? r.out : 'refused'; } return o; };
  const set = (lead, id = M2, who = 1) => as(who, `with u as (update public.managers set team_with = ${lead ? q(lead) : 'null'} where id = '${id}' returning id) select count(*) from u`);
  await as('anon', enquiry('9000033101', 'For the first team')); await as('anon', enquiry('9000033102', 'For the second team'));
  admin(`update public.customers set employee_id = '${E1}' where phone = '9000033101'; update public.customers set employee_id = '${E2}' where phone = '9000033102';
    update public.enquiries e set employee_id = c.employee_id, manager_id = x.manager_id from public.customers c join public.employees x on x.id = c.employee_id where c.id = e.customer_id and c.phone in ('9000033101', '9000033102')`);
  const others = [1, 4, 5, 6, 8, 9, 'anon']; const before = {}; for (const w of [...others, 2, 3]) before[w] = await view(w);
  const own = (v, t) => new Set(v[t].split(',').filter(Boolean));
  ok('at first each manager sees only the own team', before[2].employees !== before[3].employees && !own(before[3], 'employees').has(E1) && !own(before[2], 'employees').has(E2));
  ok('a manager cannot join a team by hand', (await set(M1, M2, 3)).out === '0' && (await set(M2, M1, 2)).out !== '1' && admin('select count(team_with) from public.managers') === '0');
  ok('an employee, a bank user or a customer neither', (await set(M1, M2, 4)).out !== '1' && (await set(M1, M2, 6)).out !== '1' && (await set(M1, M2, 9)).out !== '1');
  let r = await set(M1); ok('the owner puts two managers in one team', r.out === '1', r.err);
  const two = await view(2), three = await view(3);
  for (const t of ['employees', 'customers', 'enquiries', 'follow_ups', 'call_logs', 'sales', 'interactions', 'service_bookings', 'finance_enquiries', 'gold_leads', 'managers'])
    ok(`${t}: both managers see the same, and all of both teams`, two[t] === three[t] && [...own(before[2], t), ...own(before[3], t)].every((x) => own(two, t).has(x)), `${two[t].length} ${three[t].length}`);
  ok('RC accounts are not shared by this', three.rc_accounts === before[3].rc_accounts && three.rc_ledger === before[3].rc_ledger && two.rc_accounts === before[2].rc_accounts);
  let same = true; for (const w of others) { const v = await view(w); for (const t of TABLES) if (v[t] !== before[w][t]) { same = false; console.log('   ', w, t); } }
  ok('nobody else sees more or less', same);
  const C1 = admin(`select id from public.customers where phone = '9000033101'`), Q1 = admin(`select id from public.enquiries where customer_id = '${C1}'`);
  ok('the second manager works with an enquiry of the first team', (await as(3, `with u as (update public.enquiries set status = 'contacted' where id = '${Q1}' returning id) select count(*) from u`)).out === '1');
  r = await as(3, `select public.move_clients('${E2}', '${C1}', null)`); ok('and moves a client within the shared team', r.ok && admin(`select employee_id from public.customers where id = '${C1}'`) === E2, r.err);
  ok('but still cannot change staff IDs or managers of employees', !(await as(3, `update public.employees set manager_id = '${M2}' where id = '${E1}'`)).ok && !(await as(3, `update public.employees set code = 'EMP-999' where id = '${E1}'`)).ok);
  admin(`insert into public.managers (id, name, phone, location, code) values ('a0000000-0000-0000-0000-000000000009', 'Third', '', 'X', 'MGR-909')`);
  ok('a third manager is not in the team', admin(`select private.same_team('${M1}', 'a0000000-0000-0000-0000-000000000009') or private.same_team('a0000000-0000-0000-0000-000000000009', '${M2}') or private.same_team(null, '${M1}')`) === 'f');
  ok('no chains and no team with oneself', !(await set(M2, 'a0000000-0000-0000-0000-000000000009')).ok && !(await set('a0000000-0000-0000-0000-000000000009', M1)).ok && !(await set(M1, M1)).ok);
  admin(`delete from public.managers where id = 'a0000000-0000-0000-0000-000000000009'`);
  // notifications
  const got = (m, like) => admin(`select count(*) from public.notifications where recipient_role = 'manager' and recipient_id = '${m}' and title like '${like}'`);
  admin(`select private.notify('manager', '${M1}', 'ZZ case', 'x', 'enquiry', '/app/manager/cases')`); ok('a new case is announced to both, once each', got(M1, 'ZZ case') === '1' && got(M2, 'ZZ case') === '1');
  admin(`select private.notify('manager', '${M2}', 'ZZ late', 'x', 'overdue', null)`); ok('also the other way round', got(M1, 'ZZ late') === '1' && got(M2, 'ZZ late') === '1');
  admin(`select private.notify('manager', '${M1}', 'ZZ rc', 'x', 'finance', '/app/manager/rc')`); ok('RC messages stay with the manager who has the right', got(M2, 'ZZ rc') === '0');
  await as(1, `insert into public.notifications (recipient_role, recipient_id, title, body, kind) values ('manager', '${M1}', 'ZZ personal', 'x', 'message')`); ok('a personal message from the owner stays personal', got(M1, 'ZZ personal') === '1' && got(M2, 'ZZ personal') === '0');
  const ids = JSON.parse(admin('select public.automation_daily_report()')).recipients.managers.map((m) => [...m.employee_ids].sort().join()); ok('the daily report covers the same team for both', ids.filter((x) => x.includes(E1) && x.includes(E2)).length === 2 && new Set(ids.filter(Boolean)).size === 1, JSON.stringify(ids));
  admin(`insert into auth.mfa_factors (user_id, status) values ('${uid(3)}', 'verified')`);
  ok('two-step login still comes first', (await as(3, 'select count(*) from public.employees')).out === '0' && (await as(3, 'select count(*) from public.employees', { aal: 'aal2' })).out === String(own(two, 'employees').size)); admin('delete from auth.mfa_factors');
  admin(`update public.profiles set is_active = false where id = '${uid(3)}'`); ok('a deactivated manager sees nothing', (await as(3, 'select count(*) from public.customers')).out === '0'); admin(`update public.profiles set is_active = true where id = '${uid(3)}'`);
  r = await set(null); const back = await view(3, ['employees']); ok('separated again, each sees the own team', r.out === '1' && back.employees === before[3].employees);
  await set(M1); // the rollback below starts from a shared team
}

// ================================================================= 12. rollback
{
  section('12. Rollback and second application');
  const snap = admin(SNAP); const undo = [...proposed].reverse();
  let refusedOrder = false; try { file(join(SB, 'proposed/rollback', FORMS)); } catch { refusedOrder = true; }
  ok('a rollback in the wrong order stops without changes', refusedOrder);
  let e = ''; for (const x of undo.slice(0, undo.indexOf(OWNERSHIP))) try { file(join(SB, 'proposed/rollback', x)); } catch (z) { e += x + ' ' + String(z.stderr).slice(0, 200); }
  ok('rollbacks run in reverse order', e === '', e);
  let stopped = false; try { file(join(SB, 'proposed/rollback', OWNERSHIP)); } catch (z) { stopped = /more than one customer record/.test(String(z.stderr)); }
  ok('the ownership rollback stops when it would mix two people’s records', stopped);
  ok('no customer, enquiry, lead, notification or RC row was changed by the rollbacks', admin(SNAP) === snap);
  // remove the test duplicates and try again
  admin(`delete from public.customers c where is_account and exists (select 1 from public.customers d where d.phone = c.phone and d.id <> c.id)`);
  e = ''; for (const x of undo.slice(undo.indexOf(OWNERSHIP))) try { file(join(SB, 'proposed/rollback', x)); } catch (z) { e += x + ' ' + String(z.stderr).slice(0, 300); }
  ok('without duplicates it runs', e === '', e);
  const kept = /customer_link_review|customer_ownership_backup|guard_gold_consent|gold_leads_consent|gold_leads\.(consent|privacy)/;
  const a = schemaBefore.split('\n'), b = schemaDump().split('\n').filter((l) => !kept.test(l));
  const diff = [...a.filter((l) => !b.includes(l)).map((l) => '- ' + l), ...b.filter((l) => !a.includes(l)).map((l) => '+ ' + l)];
  ok('afterwards functions, rights, columns, checks, indexes and triggers equal the original', diff.length === 0, diff.slice(0, 4).join('\n'));
  ok('and so do the access policies', admin(POLICIES).split('\n').join() === polBefore.join());
  e = ''; for (const x of proposed) try { file(join(SB, 'proposed', x)); } catch (z) { e += x + ' ' + String(z.stderr).slice(0, 200); }
  ok('all changes can be applied again', e === '', e);
}

sync('postgres', ['-c', `drop database if exists ${DB}`]);
console.log(`\n${pass} of ${pass + failed.length} database checks passed.`);
if (failed.length) process.exit(1);
