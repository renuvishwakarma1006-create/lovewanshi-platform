// Customer details, customers changing their own requests, moving clients (30), and sales recorded by the team (31).
// Runs on a throwaway LOCAL PostgreSQL server, twice: on the database as it was before the customer
// ownership and form protection files (20, 22, 25, 26), and with every file, as it is live since 29 December 2026. Same rules as security.test.mjs:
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
/** the order of release: FIRST, then the rest of LIVE, then the customer ownership and form protection files */
const FIRST = /_(owner_two_step|sales_list|customer_details|sales_by_staff)\.sql$/;
const LIVE = /_(owner_two_step|sales_list|customer_details|sales_by_staff|notification_security|rc_amount_validation|rls_auto_enable_execute|smaller_rules)\.sql$/;
const group = (f) => (FIRST.test(f) ? 0 : LIVE.test(f) ? 1 : 2);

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
const files = migrations(join(SB, 'proposed')).filter((f) => !only || only.test(f));
const proposed = [0, 1, 2].flatMap((n) => files.filter((f) => group(f) === n));
const newer = proposed.some((f) => /gold_loan_consent/.test(f));
sync('postgres', ['-c', `drop database if exists ${DB}`]); sync('postgres', ['-c', `create database ${DB}`]); sync('postgres', ['-c', `alter database ${DB} set timezone to 'Asia/Kolkata'`]); // current_date is the date in India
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

// sales recorded by the team
{
  const id = (n) => `e0000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
  const B = 'd0000000-0000-0000-0000-000000000002';
  const month = () => admin(`select coalesce((select revenue || '/' || units_sold from public.business_monthly where month = '2026-03-01'), '0/0')`);
  const sale = (who, n, o = {}, isNew = true, h) => as(who, `select public.save_sale('${id(n)}', ${j({ sale_date: '2026-03-10', title: 'ZZ TEST', price: 100000, received: 40000, payment_type: 'cash', ...o })}, ${isNew})`, h);
  const seen = async (who) => (await as(who, 'select count(*) from public.sales')).out;
  const V = admin(`insert into public.vehicles (brand, model, category, condition, year, price, location, status) values ('ZZ', 'SALE', 'tractor', 'used', 2020, 100000, 'X', 'available') returning id`);
  const Q = admin(`insert into public.enquiries (customer_id, category, type, source, employee_id, location, message) values ('${A}', 'tractor', 'purchase', 'website', '${E1}', 'X', 'ZZ wants it') returning id`);
  const notes = () => Number(admin(`select count(*) from public.notifications where recipient_role = 'owner' and title in ('New sale recorded', 'Sale corrected')`));
  const start = month(), [rev0, units0] = start.split('/').map(Number), told = notes();
  r = await sale(4, 1, { vehicle_id: V, customer_id: A, employee_id: E2, sold_via: 'website', enquiry_id: Q, notes: 'ZZ' });
  ok('an employee records an own sale', r.ok && /^SAL-\d+$/.test(r.out), r.err); const ref = r.out;
  ok('it is always in the employee’s own name', one('sales', id(1), 'employee_id') === E1);
  ok('buyer, place and enquiry are kept', one('sales', id(1), `buyer_name || '|' || sold_via || '|' || item_kind || '|' || (enquiry_id = '${Q}') || '|' || (created_by = '${uid(4)}')`) === `${one('customers', A, 'name')}|website|vehicle|true|true`, one('sales', id(1), 'buyer_name'));
  ok('the month’s total and the vehicle follow', month() === `${rev0 + 100000}/${units0 + 1}` && one('vehicles', V, 'status') === 'sold', month());
  ok('the owner is told', notes() === told + 1 && admin(`select count(*) from public.activity_logs where action = 'recorded the sale of' and actor_role = 'employee' and target like '%${ref}%'`) === '1');
  ok('the same save sent twice records one sale', (await sale(4, 1)).out === ref && month() === `${rev0 + 100000}/${units0 + 1}`);
  ok('someone else’s sale number is not answered', !(await sale(5, 1)).ok);
  ok('the employee sees the own sale, another team’s employee does not', await seen(4) === '1' && await seen(5) === '0');
  ok('the manager of the team sees it, the other manager does not', await seen(2) === '1' && await seen(3) === '0');
  ok('finance partners and customers see no sale and record none', await seen(6) === '0' && await seen(8) === '0' && await seen(9) === '0' && !(await sale(6, 2)).ok && !(await sale(9, 2)).ok);
  ok('visitors neither', !(await as('anon', 'select count(*) from public.sales')).ok && !(await sale('anon', 2)).ok);
  r = await sale(1, 2, { vehicle_id: V }); ok('the same vehicle is not sold twice, not even by the owner', !r.ok && r.err.includes(ref), r.err);
  const both = admin(`insert into public.vehicles (brand, model, category, condition, year, price, location, status) values ('ZZ', 'RACE', 'tractor', 'used', 2020, 1, 'X', 'available') returning id`);
  const race = await Promise.all([[4, 21], [5, 22], [1, 23]].map(([w, n]) => sale(w, n, { vehicle_id: both, price: 1000, received: 0 })));
  ok('three people selling one vehicle at the same moment: one sale', race.filter((x) => x.ok).length === 1 && admin(`select count(*) from public.sales where vehicle_id = '${both}'`) === '1', race.map((x) => x.err).join());
  admin(`delete from public.sales where vehicle_id = '${both}'; update public.business_monthly set revenue = ${rev0 + 100000}, units_sold = ${units0 + 1} where month = '2026-03-01'; update public.vehicles set status = 'sold' where id = '${both}'`);
  ok('a vehicle marked as sold can only be entered by the owner', !(await sale(4, 24, { vehicle_id: both })).ok && (await sale(1, 24, { vehicle_id: both, in_totals: false })).ok);
  ok('an employee cannot use a customer of another team', !(await sale(4, 3, { customer_id: B })).ok);
  ok('an employee cannot change a sale', !(await sale(4, 1, { price: 1 }, false)).ok && one('sales', id(1), 'price') === '100000');
  ok('only the owner cancels', !(await as(4, `select public.cancel_sale('${id(1)}', 'ZZ reason', true)`)).ok && !(await as(2, `select public.cancel_sale('${id(1)}', 'ZZ reason', true)`)).ok);
  ok('nobody writes past the checks', !(await as(4, `insert into public.sales (id, sale_date, title, price, employee_id) values ('${id(90)}', '2026-01-01', 'x y', 1, '${E1}')`)).ok && !(await as(2, 'update public.sales set price = 1')).ok);

  ok('a manager must choose an employee of the own team', !(await sale(2, 4)).ok && !(await sale(2, 4, { employee_id: E2 })).ok);
  r = await sale(2, 4, { employee_id: E1, item_kind: 'part', title: 'ZZ filter', price: 500, received: 500, sold_via: 'showroom' });
  ok('a manager records a spare part: it counts in the value, not as a vehicle', r.ok && month() === `${rev0 + 100500}/${units0 + 1}`, r.err + month());
  r = await sale(2, 1, { employee_id: E1, customer_id: A, received: 100000 }, false);
  ok('a manager adds the rest of the payment', r.ok && one('sales', id(1), `received || '|' || sold_via || '|' || (enquiry_id is not null)`) === '100000|website|true' && month() === `${rev0 + 100500}/${units0 + 1}`, r.err);
  ok('the other manager cannot', !(await sale(3, 1, { employee_id: E2 }, false)).ok);
  ok('a manager cannot hand a sale to another team', !(await sale(2, 1, { employee_id: E2 }, false)).ok);
  r = await sale(1, 4, { employee_id: E1, item_kind: 'vehicle', title: 'ZZ filter', price: 500, received: 500 }, false);
  ok('correcting the kind corrects the number of vehicles', r.ok && month() === `${rev0 + 100500}/${units0 + 2}`, r.err + month());
  await sale(1, 4, { employee_id: E1, item_kind: 'part', title: 'ZZ filter', price: 500, received: 500 }, false);
  await as(1, `select public.cancel_sale('${id(4)}', 'ZZ reason', false)`); ok('a cancelled part leaves the value only', month() === `${rev0 + 100000}/${units0 + 1}`, month());
  for (const [what, o] of [['an unknown kind', { item_kind: 'gold' }], ['an unknown place', { sold_via: 'moon' }]]) ok(`refused: ${what}`, !(await sale(1, 5, o)).ok);
  ok('an enquiry of someone else is not linked', (await sale(1, 6, { customer_id: B, enquiry_id: Q, in_totals: false })).ok && one('sales', id(6), 'enquiry_id is null') === 't');
  ok('the website that is live now still records a sale', (await sale(1, 7, { buyer_name: 'ZZ Old', in_totals: false })).ok && one('sales', id(7), `buyer_name || '|' || item_kind || '|' || coalesce(sold_via, 'none')`) === 'ZZ Old|vehicle|none');
  admin(`insert into auth.mfa_factors (user_id, status) values ('${uid(4)}', 'verified')`);
  ok('an employee with two-step login needs the code for sales too', await seen(4) === '0' && !(await sale(4, 8, { in_totals: false })).ok);
  admin('delete from auth.mfa_factors');
  ok('other details of a customer are kept, up to 500 letters', (await as(4, `update public.customers set other_details = 'ZZ second number' where id = '${A}'`)).ok && !(await as(4, `update public.customers set other_details = repeat('x', 501) where id = '${A}'`)).ok);

  const undo31 = join(SB, 'proposed/rollback', proposed.find((x) => /sales_by_staff/.test(x)));
  let stop = false; try { file(undo31); } catch (z) { stop = /not empty/.test(String(z.stderr)); }
  ok('the rollback stops while the new boxes are filled in', stop);
  admin(`update public.sales set sold_via = null, enquiry_id = null, item_kind = 'vehicle'; update public.customers set other_details = null`);
  file(undo31);
  ok('after the rollback only the owner sees and records sales', await seen(4) === '0' && await seen(2) === '0' && Number(await seen(1)) > 3 && !(await sale(4, 9)).ok && (await sale(1, 9, { in_totals: false })).ok);
  file(join(SB, 'proposed', proposed.find((x) => /sales_by_staff/.test(x))));
  ok('and it can be applied again', await seen(4) === '2');
  file(undo31);
}

const undo30 = join(SB, 'proposed/rollback', proposed.find((x) => /customer_details/.test(x)));
let held = false; try { file(undo30); } catch (z) { held = /not empty/.test(String(z.stderr)); }
ok('the rollback stops while customer details are filled in', held && one('customers', A, 'father_name') === 'Test Father');
admin(`update public.customers set father_name = null, address = null, village = null, tehsil = null, district = null, state = null, pincode = null; update public.enquiries set promised_on = null`);
sync('postgres', ['-c', `drop database if exists ${DB}`]);
console.log(`${label}: ${pass} of ${pass + failed.length} checks passed.`);
return failed.length;
}
const bad = (await Promise.all([run('lw_office_test_live', 'before the ownership change', LIVE), run('lw_office_test_all', 'as live today, with every file', null)])).reduce((a, b) => a + b, 0);
if (bad) process.exit(1);
