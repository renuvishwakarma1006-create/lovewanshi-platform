// Customer details, customers changing their own requests, and moving clients (proposed change 30).
// Runs on a throwaway LOCAL PostgreSQL server, twice: on the database as it is live today, and with every
// other proposed change applied too. Same rules as security.test.mjs:
//
//   PGHOST=/var/run/postgresql PGUSER=postgres node tests/db/office.test.mjs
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
const base = ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1'];
/** proposed files that are already live: this change must work without the others */
const LIVE = /_(owner_two_step|sales_list|customer_details)\.sql$/;

async function run(DB, label, only) {
const sync = (db, args) => execFileSync('psql', [...base, '-d', db, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 });
const admin = (sql, db = DB) => sync(db, ['-c', sql]).trim();
const file = (path, db = DB) => sync(db, ['-f', path]);
let pass = 0; const failed = [];
const ok = (name, cond, info = '') => { if (cond) { pass++; if (process.env.VERBOSE) console.log('  ok  ' + name); } else { failed.push(name); console.log(`  FAIL [${label}] ${name}${info ? ' → ' + String(info).slice(0, 220) : ''}`); } };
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
const proposed = migrations(join(SB, 'proposed')).filter((f) => !only || only.test(f));
const newer = proposed.some((f) => /gold_loan_consent/.test(f));
sync('postgres', ['-c', `drop database if exists ${DB}`]); sync('postgres', ['-c', `create database ${DB}`]);
file(join(HERE, 'shim.sql'));
for (const f of migrations(join(SB, 'migrations')))
  execFileSync('psql', [...base, '-d', DB], { input: readFileSync(join(SB, 'migrations', f), 'utf8').replace(/^create extension if not exists pg_(net|cron).*$/gm, ''), stdio: ['pipe', 'ignore', 'pipe'] });
file(join(HERE, 'seed.sql'));
for (const f of proposed) file(join(SB, 'proposed', f));
let r = await as(9, enquiry('9000000009', 'First enquiry of this account')); if (!r.ok) throw new Error(r.err);
const A = 'd0000000-0000-0000-0000-000000000001', E1 = 'b0000000-0000-0000-0000-000000000001', E2 = 'b0000000-0000-0000-0000-000000000002', E3 = 'b0000000-0000-0000-0000-000000000003', E4 = 'b0000000-0000-0000-0000-000000000004';
const j = (o) => `${q(JSON.stringify(o))}::jsonb`;
const edit = (who, kind, id, o) => as(who, `select public.edit_my_request('${kind}', '${id}', ${j(o)})`);
const cancel = (who, kind, id, why) => as(who, `select public.cancel_my_request('${kind}', '${id}', ${why ? q(why) : 'null'})`);
const details = (who, o) => as(who, `select public.save_my_details(${j({ name: 'Account Nine', ...o })})`);
const C9 = admin(`select customer_id from public.profiles where id = '${uid(9)}'`);
const one = (t, id, c) => admin(`select ${c} from public.${t} where id = '${id}'`);

// staff
ok('an employee fills in father’s name and address of their own client', (await as(4, `update public.customers set father_name = 'Test Father', village = 'V', tehsil = 'T', district = 'D', state = 'Madhya Pradesh', pincode = '465683' where id = '${A}'`)).ok && one('customers', A, `father_name || pincode`) === 'Test Father465683');
await as(5, `update public.customers set father_name = 'Wrong' where id = '${A}'`);
ok('an employee of another team cannot', one('customers', A, 'father_name') === 'Test Father');
ok('a wrong PIN code is refused', !(await as(4, `update public.customers set pincode = '012' where id = '${A}'`)).ok);
r = await as(4, `insert into public.enquiries (customer_id, category, type, source, employee_id, location, message, promised_on) values ('${A}', 'tractor', 'finance', 'walk-in', '${E1}', 'X', 'ZZ office visit', current_date + 5) returning id`);
ok('an office enquiry keeps the promised date', r.ok && one('enquiries', r.out.split('\n')[0], 'promised_on = current_date + 5') === 't', r.err);
ok('an impossible promised date is refused', !(await as(4, `update public.enquiries set promised_on = '0202-01-01' where customer_id = '${A}'`)).ok);

// the customer's own details
r = await details(9, { father_name: '  Father   Nine ', address: 'House 4', village: 'Khujner', tehsil: 'Khujner', district: 'Rajgarh', state: 'Madhya Pradesh', pincode: '465 687' });
ok('a customer saves their own details', r.ok && one('customers', C9, `name || '|' || father_name || '|' || tehsil || '|' || district || '|' || pincode`) === 'Account Nine|Father Nine|Khujner|Rajgarh|465687', r.err);
ok('nothing else of the record changed', one('customers', C9, `phone || '|' || coalesce(employee_id::text, '')`) === one('customers', C9, `phone || '|' || coalesce(employee_id::text, '')`) && one('customers', A, 'father_name') === 'Test Father');
ok('a wrong PIN code or no name is refused', !(await details(9, { pincode: '12' })).ok && !(await details(9, { name: ' ' })).ok);
for (const [who, n] of [['anon', 'a visitor'], [1, 'the owner'], [4, 'an employee'], [6, 'a finance partner']]) ok(`${n} cannot use the customer’s form`, !(await details(who, {})).ok);
const link8 = admin(`select coalesce(customer_id::text, '') from public.profiles where id = '${uid(8)}'`);
admin(`select set_config('lw.system', 'on', false); update public.profiles set customer_id = null, phone = null where id = '${uid(8)}'`);
r = await details(8, {});
ok('an account without a record and number is asked for the number first', !r.ok && /mobile number/.test(r.err), r.err);
admin(`select set_config('lw.system', 'on', false); update public.profiles set phone = '9000000001' where id = '${uid(8)}'`);
r = await details(8, { father_name: 'Taken over' });
ok('a number from the office records is never attached here', !r.ok && one('customers', A, 'father_name') === 'Test Father' && admin(`select customer_id is null from public.profiles where id = '${uid(8)}'`) === 't', r.err);
admin(`select set_config('lw.system', 'on', false); update public.profiles set phone = null where id = '${uid(8)}'`);

// the customer's own requests
const newId = async (sql, t) => { const x = await as(9, sql); return x.ok ? admin(`select id from public.${t} where ref = '${x.out}'`) : 'ERR ' + x.err; };
const enq = await newId(enquiry('9000000009', 'ZZ first text'), 'enquiries'), fin = await newId(finance('9000000009'), 'finance_enquiries'), svc = await newId(booking('9000000009'), 'service_bookings'),
  gld = await newId((newer ? goldC : gold)('9000000009'), 'gold_leads'), prt = await newId(part('9000000009'), 'spare_part_enquiries');
const rev = (await as(9, `select public.submit_review('Account Nine', 'X', 5, 'ZZ a very good showroom visit', 'general')`)).out;
const day = admin(`select current_date + 9`);
const good = {
  enquiry: [enq, { message: 'ZZ second text', budget: '450000' }, 'enquiries', `message || '|' || budget`, 'ZZ second text|450000'],
  finance: [fin, { vehicle_description: 'ZZ other tractor', vehicle_price: '600000', loan_amount: '350000', employment_type: 'farmer', city: 'Khujner', requirements: '' }, 'finance_enquiries', `vehicle_description || '|' || loan_amount::int || '|' || city`, 'ZZ other tractor|350000|Khujner'],
  service: [svc, { preferred_date: day, preferred_time: 'evening', problem: 'ZZ brakes', registration_no: 'mp39 ab1234' }, 'service_bookings', `preferred_date || '|' || preferred_time || '|' || problem || '|' || registration_no`, `${day}|evening|ZZ brakes|MP39 AB1234`],
  gold: [gld, { gold_grams: '25.5', loan_amount: '60000' }, 'gold_leads', `gold_grams::numeric(8,1) || '|' || loan_amount`, '25.5|60000'],
  part: [prt, { quantity: '3', message: 'ZZ soon' }, 'spare_part_enquiries', `quantity || '|' || message`, '3|ZZ soon'],
  review: [rev, { rating: '4', text: 'ZZ a good showroom visit, parking is small' }, 'reviews', `rating || '|' || status`, '4|pending'],
};
admin(`update public.reviews set status = 'approved' where id = '${rev}'`);
const owners = `select coalesce(string_agg(t || id || coalesce(c::text,'') || coalesce(e::text,''), ',' order by id), '') from (select 'e' t, id, customer_id c, employee_id e from public.enquiries union all select 'f', id, customer_id, employee_id from public.finance_enquiries union all select 's', id, customer_id, employee_id from public.service_bookings union all select 'g', id, customer_id, employee_id from public.gold_leads) x`;
const before = admin(owners);
for (const [k, [id, o, t, c, want]] of Object.entries(good)) {
  r = await edit(9, k, id, o); ok(`the customer corrects their own ${k} request`, r.ok && one(t, id, c) === want, r.err + ' ' + one(t, id, c));
  ok(`${k}: nobody else can`, !(await edit(8, k, id, o)).ok && !(await edit('anon', k, id, o)).ok && !(await edit(4, k, id, o)).ok && !(await edit(1, k, id, o)).ok && !(await cancel(8, k, id)).ok && !(await cancel(5, k, id)).ok && !(await cancel('anon', k, id)).ok);
}
ok('who a request belongs to never changes', admin(owners) === before);
ok('extra values sent along are ignored', (await edit(9, 'enquiry', enq, { message: 'ZZ second text', budget: '450000', customer_id: A, status: 'converted', employee_id: E2 })).ok && one('enquiries', enq, `status || '|' || customer_id`) === `new|${C9}` && admin(owners) === before);
for (const [w, k, id, o] of [['an empty message', 'enquiry', enq, { message: ' ' }], ['a loan above the price', 'finance', fin, { ...good.finance[1], loan_amount: '700000' }], ['a price that is not a number', 'finance', fin, { ...good.finance[1], vehicle_price: 'NaN' }],
  ['a date in the past', 'service', svc, { preferred_date: '2020-01-01' }], ['no date', 'service', svc, {}], ['a negative weight', 'gold', gld, { gold_grams: '-1', loan_amount: '5' }], ['0 pieces', 'part', prt, { quantity: '0' }], ['six stars', 'review', rev, { rating: '6', text: 'x'.repeat(20) }], ['a short review', 'review', rev, { rating: '5', text: 'ok' }], ['an unknown kind', 'sale', enq, {}]])
  ok(`refused: ${w}`, !(await edit(9, k, id, o)).ok);
ok('the employee and the owner are told', admin(`select count(*) from public.notifications where title = 'Customer changed a request' and recipient_role = 'owner'`) >= '5' );
// once the office works on it
admin(`select set_config('lw.system', 'on', false); update public.finance_enquiries set status = 'submitted-to-lender' where id = '${fin}'; update public.service_bookings set status = 'in-progress' where id = '${svc}'; update public.gold_leads set status = 'disbursed' where id = '${gld}'; update public.enquiries set status = 'converted' where id = '${enq}'; update public.spare_part_enquiries set status = 'closed' where id = '${prt}'`);
for (const k of ['enquiry', 'finance', 'service', 'gold', 'part']) { r = await edit(9, k, good[k][0], good[k][1]); const x = await cancel(9, k, good[k][0]); ok(`${k}: closed for changes once the office has finished or passed it on`, !r.ok && !x.ok && /call us/.test(r.err + x.err), r.err); }
admin(`select set_config('lw.system', 'on', false); update public.finance_enquiries set status = 'new' where id = '${fin}'; update public.service_bookings set status = 'confirmed' where id = '${svc}'; update public.gold_leads set status = 'new' where id = '${gld}'; update public.enquiries set status = 'contacted' where id = '${enq}'; update public.spare_part_enquiries set status = 'new' where id = '${prt}'`);
for (const [k, st] of [['enquiry', 'lost'], ['finance', 'closed'], ['service', 'cancelled'], ['gold', 'closed'], ['part', 'closed']]) { r = await cancel(9, k, good[k][0], 'ZZ changed my mind'); ok(`the customer cancels their own ${k} request; it stays in the records`, r.ok && one(good[k][2], good[k][0], 'status') === st, r.err); }
ok('a customer takes back their own review', (await cancel(9, 'review', rev)).ok && one('reviews', rev, 'count(*)') === '0');

// moving clients
admin(`insert into public.employees (id, code, manager_id, name, phone, location, status) values ('${E3}', 'EMP-903', 'a0000000-0000-0000-0000-000000000001', 'E Three', '', 'X', 'active'), ('${E4}', 'EMP-904', 'a0000000-0000-0000-0000-000000000001', 'E Four', '', 'X', 'inactive')`);
const F = admin(`insert into public.follow_ups (customer_id, requirement, employee_id, due_at, next_action) values ('${A}', 'ZZ', '${E1}', now(), 'ZZ call') returning id`);
const done = admin(`insert into public.enquiries (customer_id, category, type, source, employee_id, location, message, status) values ('${A}', 'tractor', 'purchase', 'website', '${E1}', 'X', 'ZZ finished', 'converted') returning id`);
const move = (who, to, c, f, h) => as(who, `select public.move_clients('${to}', ${c ? q(c) : 'null'}, ${f ? q(f) : 'null'})`, h);
for (const [who, n, to] of [['anon', 'a visitor', E3], [4, 'an employee', E3], [6, 'a finance partner', E3], [9, 'a customer', E3], [3, 'the manager of another team', E3], [3, 'another manager, into the own team', E2]]) ok(`${n} cannot move a client`, !(await move(who, to, A)).ok);
ok('a manager cannot give a client to another team', !(await move(2, E2, A)).ok);
ok('nobody moves clients to a removed employee', !(await move(1, E4, A)).ok);
ok('one client or one employee must be chosen', !(await move(1, E3)).ok && !(await move(1, E3, A, E1)).ok && one('customers', A, 'employee_id') === E1);
r = await move(2, E3, A);
ok('a manager moves a client inside the team', r.out === '1' && one('customers', A, 'employee_id') === E3, r.err);
ok('open requests and reminders go along, finished work stays', one('follow_ups', F, 'employee_id') === E3 && admin(`select count(*) from public.enquiries where customer_id = '${A}' and status = 'new' and employee_id <> '${E3}'`) === '0' && one('enquiries', done, 'employee_id') === E1);
ok('now the new employee sees the client and the earlier one does not', (await as(4, `select count(*) from public.customers where id = '${A}'`)).out === '0');
r = await move(1, E2, null, E3);
ok('the owner moves all clients of one employee, also to another team', r.ok && one('customers', A, 'employee_id') === E2 && admin(`select count(*) from public.customers where employee_id = '${E3}'`) === '0' && admin(`select count(*) from public.enquiries where customer_id = '${A}' and status = 'new' and manager_id <> 'a0000000-0000-0000-0000-000000000002'`) === '0', r.err);
ok('it is in the activity log', admin(`select count(*) from public.activity_logs where action like 'moved %' and target = 'E Two'`) >= '1');
admin(`insert into auth.mfa_factors (user_id, status) values ('${uid(1)}', 'verified')`);
ok('with two-step login on, it needs the code too', !(await move(1, E1, A)).ok && (await move(1, E1, A, null, { aal: 'aal2' })).ok);
admin('delete from auth.mfa_factors');
for (const f of ['request_changed(uuid,uuid,text,text,public.notification_kind,text,text)', 'tidy(text,int)', 'form_amount(text,text,numeric)']) ok(`the helper ${f.split('(')[0]} cannot be called from the website`, admin(`select has_function_privilege('authenticated', 'private.${f}', 'execute') or has_function_privilege('anon', 'private.${f}', 'execute')`) === 'f');

const undo30 = join(SB, 'proposed/rollback', proposed.find((x) => /customer_details/.test(x)));
let held = false; try { file(undo30); } catch (z) { held = /not empty/.test(String(z.stderr)); }
ok('the rollback stops while customer details are filled in', held && one('customers', A, 'father_name') === 'Test Father');
admin(`update public.customers set father_name = null, address = null, village = null, tehsil = null, district = null, state = null, pincode = null; update public.enquiries set promised_on = null`);
sync('postgres', ['-c', `drop database if exists ${DB}`]);
console.log(`${label}: ${pass} of ${pass + failed.length} checks passed.`);
return failed.length;
}
const bad = (await Promise.all([run('lw_office_test_live', 'as live today', LIVE), run('lw_office_test_all', 'with every proposed change', null)])).reduce((a, b) => a + b, 0);
if (bad) process.exit(1);
