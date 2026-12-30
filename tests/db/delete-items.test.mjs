/**
 * Deleting customers, sales, reminders, service bookings and messages, and bringing them back (41), on a throwaway LOCAL
 * database with invented people:
 *   su postgres -c "PGHOST=/var/run/postgresql PGUSER=postgres node tests/db/delete-items.test.mjs"
 */
import { execFile, execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const host = process.env.PGHOST || 'localhost';
if (!(host.startsWith('/') || ['localhost', '127.0.0.1', '::1'].includes(host)) || process.env.DATABASE_URL) { console.error('These tests create and drop databases, so they run only on a local server.'); process.exit(2); }
const HERE = dirname(fileURLToPath(import.meta.url)), SB = join(HERE, '../../supabase'), DB = 'lw_del_test';
const psql = (db, args, o = {}) => execFileSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-d', db, ...args], { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 1 << 26, ...o });
const sql = (s) => psql(DB, ['-c', s]).trim();
let n = 0, bad = 0;
const ok = (t, c, info = '') => { n++; if (!c) bad++; if (!c || process.env.VERBOSE) console.log(c ? 'ok  ' : 'FAIL', t, c ? '' : String(info).slice(0, 700)); };
const eq = (t, got, want) => ok(t, got === want, `got ${got} | wanted ${want}`);
const uid = (i) => `c0000000-0000-0000-0000-00000000000${i}`;
/** one statement as a signed-in person: 1 owner, 2 and 3 managers, 4 and 5 employees, 6 and 7 finance partners, 8 and 9 customers */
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
const list = files(join(SB, 'proposed')).sort((a, b) => group(a) - group(b)), MINE = list.find((f) => /delete_and_bring_back/.test(f));
for (const f of list) if (f !== MINE) psql(DB, ['-f', join(SB, 'proposed', f)]);

// ---------------------------------------------------------------- customer A gets something in every table that belongs to a customer
const A = 'd0000000-0000-0000-0000-000000000001', B = 'd0000000-0000-0000-0000-000000000002', E1 = 'b0000000-0000-0000-0000-000000000001', E2 = 'b0000000-0000-0000-0000-000000000002';
const V = sql(`insert into public.vehicles (brand, model, category, condition, year, price, location) values ('ZZ', 'One', 'tractor', 'used', 2020, 500000, 'X') returning id`);
psql(DB, ['-c', `select set_config('lw.system', 'on', false); update public.customers set account_id = '${uid(8)}', is_account = true where id = '${A}';
do $$ declare e uuid := (select id from public.enquiries where customer_id = '${A}' limit 1); fe uuid := (select id from public.finance_enquiries where customer_id = '${A}' limit 1); f uuid; fa uuid; b uuid; p uuid := (select id from public.finance_partners order by sort limit 1); begin
  insert into public.follow_ups (customer_id, enquiry_id, employee_id, requirement, due_at, next_action) values ('${A}', e, '${E1}', 'Tractor', now() + interval '1 day', 'Call') returning id into f;
  insert into public.negotiation_notes (follow_up_id, employee_id, text) values (f, '${E1}', 'first offer');
  insert into public.call_logs (employee_id, customer_id, enquiry_id, outcome) values ('${E1}', '${A}', e, 'connected');
  insert into public.interactions (customer_id, type, text, by_name) values ('${A}', (enum_range(null::public.interaction_type))[1], 'Called', 'E One');
  insert into public.saved_vehicles (customer_id, vehicle_id) values ('${A}', '${V}');
  insert into public.enquiry_details (id, form, customer_id, village) values (e, 'enquiry', '${A}', 'X');
  insert into public.finance_applications (customer_id, employee_id, bank_id, vehicle_category, vehicle_name, vehicle_price, loan_amount, employment, location) values ('${A}', '${E1}', (select id from public.finance_partners order by sort limit 1), 'tractor', 'T', 500000, 300000, 'farmer', 'X') returning id into fa;
  insert into public.finance_documents (application_id, name) values (fa, 'Aadhaar'); insert into public.finance_notes (application_id, by_name, text) values (fa, 'x', 'note');
  insert into public.finance_status_history (application_id, status, by_name) values (fa, (enum_range(null::public.finance_status))[1], 'x');
  insert into public.finance_enquiry_preferences (enquiry_id, partner_id) values (fe, p) on conflict do nothing; insert into public.finance_enquiry_assignments (enquiry_id, partner_id) values (fe, p); insert into public.finance_enquiry_documents (enquiry_id, label) values (fe, 'PAN card');
  insert into public.service_bookings (customer_id, employee_id, name, phone, category_id, brand_name, model_name, service_summary, preferred_date) values ('${A}', '${E1}', 'Cust A', '9000000001', (select id from public.service_categories limit 1), 'ZZ', 'One', 'Oil change', current_date + 2) returning id into b;
  insert into public.service_booking_items (booking_id, kind, description, unit_price, quantity) values (b, 'labour', 'Work', 500, 2); insert into public.service_inspection_reports (booking_id, findings) values (b, 'fine');
  insert into public.service_quotations (booking_id) values (b); insert into public.service_feedback (booking_id, customer_id, rating) values (b, '${A}', 5);
  insert into public.reviews (customer_id, name, location, rating, text) values ('${A}', 'Cust A', 'X', 5, 'Good service, thank you'); insert into public.spare_part_enquiries (customer_id, part_name, name, phone) values ('${A}', 'Filter', 'Cust A', '9000000001');
  insert into public.whatsapp_messages (customer_id, phone, status) values ('${A}', '9000000001', 'sent');
end $$;`]);
await as(4, `select public.delete_enquiry((select id from public.enquiries where customer_id = '${A}' limit 1), 'Duplicate')`); // a deleted enquiry belongs to the customer too
sql(`insert into public.enquiries (customer_id, category, type, source, employee_id, location, message) values ('${A}', 'car', 'purchase', 'website', '${E1}', 'X', 'Second')`);
sql(`with f as (insert into public.follow_ups (customer_id, enquiry_id, employee_id, requirement, due_at, next_action) values ('${A}', (select id from public.enquiries where customer_id = '${A}'), '${E1}', 'Car', now() + interval '1 day', 'Call') returning id) insert into public.negotiation_notes (follow_up_id, employee_id, text) select id, '${E1}', 'second offer' from f`);
const TABLES = sql(`select string_agg(relname, ',' order by relname) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname not in ('activity_logs', 'notifications', 'deleted_items', 'automation_events')`).split(',');
/** every row of the business, except the lists that are meant to grow */
const all = () => sql(TABLES.map((t) => `select '${t} ' || count(*) || ' ' || coalesce(md5(string_agg((to_jsonb(x) - 'updated_at')::text, '|' order by (to_jsonb(x) - 'updated_at')::text)), '') from public.${t} x`).join(' union all ') + ' order by 1');
const diff = (a, b) => { const x = a.split('\n'), y = b.split('\n'); return x.filter((l, i) => l !== y[i]).concat(y.filter((l, i) => l !== x[i])).join(' || '); };
const before = all(); psql(DB, ['-f', join(SB, 'proposed', MINE)]);
ok('the file changes no row', all() === before, diff(before, all()));

const del = (k, id, av = false) => `select public.delete_item('${k}', '${id}', ${av})`, items = async (who, k) => (await as(who, `select string_agg(label, ' ; ') from public.deleted_items_list('${k}')`)).out;
const back = (k, id) => `select public.restore_item((select id from public.deleted_items_list('${k}') where label like '${id}'))`;
const news = () => sql(`select (select count(*) from public.automation_events) || '/' || (select count(*) from public.whatsapp_messages) || '/' || (select count(*) from public.notifications where title not like '%deleted%')`);

// ---------------------------------------------------------------- customers
for (const w of [4, 5, 6, 7, 8, 9, 3]) await refused(`person ${w} cannot delete customer A`, w, del('customer', A), /not in your list/);
await refused('nor somebody who is not signed in', 'anon', del('customer', A), /permission denied/);
await refused('something that is not there', 1, del('customer', uid(1)), /not in your list/); await refused('something else', 1, del('vehicles', V), /not in your list/);
const holds = (t, c = 'customer_id') => Number(sql(`select count(*) from public.${t} where ${c} = '${A}'`));
const cascade = ['enquiries', 'follow_ups', 'call_logs', 'interactions', 'saved_vehicles', 'enquiry_details', 'finance_applications', 'finance_enquiries', 'gold_leads', 'service_bookings', 'deleted_enquiries'];
ok('customer A has something in every table', cascade.every((t) => holds(t) > 0) && ['reviews', 'spare_part_enquiries', 'whatsapp_messages', 'service_feedback'].every((t) => holds(t) === 1), cascade.map((t) => t + holds(t)));
const n0 = news();
ok('the manager of the team deletes the customer', (await as(2, del('customer', A))).ok);
ok('the customer and all requests are gone from every list', cascade.every((t) => holds(t) === 0) && sql(`select count(*) from public.customers where id = '${A}'`) === '0', cascade.map((t) => t + holds(t)));
eq('a review stays, without the link', sql(`select customer_id is null from public.reviews`), 't');
ok('the login itself stays', sql(`select customer_id is null and is_active and role = 'customer' from public.profiles where id = '${uid(8)}'`) === 't');
eq('who sees it among the deleted: the owner and the managers of that team', (await Promise.all([1, 2, 3, 4, 6, 8].map((w) => items(w, 'customer')))).map((x) => (x ? 1 : 0)).join(''), '110000');
await refused('others cannot bring it back', 3, `select public.restore_item('${sql('select id from public.deleted_items')}')`, /not in your list/);
await refused('the copies cannot be read directly', 1, 'select * from public.deleted_items', /permission denied/);
ok('the owner is told', sql(`select body from public.notifications where title = 'Customer deleted' and recipient_role = 'owner'`).startsWith('Cust A · 9000000001'));
eq('no message about the deleted ones is waiting', sql(`select count(*) from public.automation_events where status = 'pending' and entity_id not in (select id from public.enquiries union select id from public.finance_enquiries union select id from public.gold_leads union select id from public.finance_applications union select id from public.service_bookings)`), '0');
const r1 = await as(1, back('customer', 'Cust A%'));
ok('the owner brings the customer back', r1.ok, r1.err);
const after = all(); ok('exactly as before: every table, every row', after === before, diff(before, after));
ok('nothing is announced as new', news() === n0, `${n0} ${news()}`);
ok('nothing is left among the deleted', sql('select count(*) from public.deleted_items') === '0');
ok('the login has its record again', (await as(8, 'select count(*) from public.customers')).out === '1' && (await as(8, 'select count(*) from public.enquiries')).out === '1');

// a customer who writes again while deleted
await as(1, del('customer', A));
const again = await as(8, `select public.submit_enquiry('Cust A', '9000000001', 'general', 'Hello again', null, null, null)`);
ok('the login can send a new request: it gets a new record', again.ok && sql(`select count(*) from public.customers where account_id = '${uid(8)}'`) === '1', again.err);
const r2 = await as(1, back('customer', 'Cust A%'));
ok('the old one comes back beside it, without the login', r2.ok && sql(`select is_account from public.customers where id = '${A}'`) === 'f' && sql(`select customer_id <> '${A}' from public.profiles where id = '${uid(8)}'`) === 't', r2.err);
await as(1, del('customer', B)); await as('anon', `select public.submit_enquiry('New person', '9000000002', 'general', 'Hello', null, null, null)`);
eq('a new request with the number of a deleted customer is not lost', sql(`select name from public.customers where phone = '9000000002'`), 'New person');
await refused('two customers with one number are not possible', 1, back('customer', 'Cust B%'), /newer customer with this mobile number/);
await as(1, del('customer', sql(`select id from public.customers where phone = '9000000002'`)));
ok('after deleting the newer one the older one comes back', (await as(1, back('customer', 'Cust B%'))).ok && sql(`select name from public.customers where phone = '9000000002'`) === 'Cust B');

// ---------------------------------------------------------------- sales
const S = 'f0000000-0000-0000-0000-000000000001', month = () => sql(`select coalesce((select revenue || '/' || units_sold from public.business_monthly where month = date_trunc('month', current_date)::date), '0/0')`), veh = () => sql(`select status from public.vehicles where id = '${V}'`);
const sell = (id, cust = A) => `select public.save_sale('${id}', jsonb_build_object('sale_date', current_date, 'price', 450000, 'received', 100000, 'customer_id', '${cust}', 'employee_id', '${E1}', 'vehicle_id', '${V}', 'title', 'ZZ One'), true)`;
await as(1, sell(S)); eq('a sale', month() + veh(), '450000/1sold');
await refused('the buyer stays while the sale is there', 1, del('customer', A), /belongs to the sale SAL-\d+\. Delete the sale first/);
for (const w of [3, 4, 5, 6, 8]) await refused(`person ${w} cannot delete the sale`, w, del('sale', S), /not in your list/);
const saleRow = () => sql(`select md5(s::text) from public.sales s where id = '${S}'`), s0 = saleRow();
ok('the manager deletes it: the month is corrected, the vehicle stays sold', (await as(2, del('sale', S))).ok && month() === '0/0' && veh() === 'sold' && !saleRow(), month() + veh());
ok('back exactly as it was', (await as(2, back('sale', 'SAL-%'))).ok && saleRow() === s0 && month() === '450000/1' && veh() === 'sold', month());
ok('deleted, and the vehicle is offered again', (await as(1, del('sale', S, true))).ok && veh() === 'available' && month() === '0/0');
const S2 = 'f0000000-0000-0000-0000-000000000002'; await as(1, sell(S2));
await refused('not back while the vehicle is sold in another sale', 1, back('sale', 'SAL-%'), /already in the sales list as SAL-/);
await as(1, del('sale', S2, true)); ok('back: the vehicle is sold again', (await as(1, `select public.restore_item((select id from public.deleted_items_list('sale') order by deleted_at limit 1))`)).ok && saleRow() === s0 && veh() === 'sold' && month() === '450000/1', month() + veh());
await as(1, `select public.cancel_sale('${S}', 'taken back', false)`); const m1 = month();
ok('a cancelled sale: the month does not change', (await as(1, del('sale', S))).ok && month() === m1 && (await as(1, `select public.restore_item((select id from public.deleted_items_list('sale') order by deleted_at desc limit 1))`)).ok && month() === m1, month());

// ---------------------------------------------------------------- reminders
const F = sql(`select id from public.follow_ups limit 1`), fu = () => sql(`select md5(string_agg(f::text, '')) || (select md5(string_agg(n::text, '')) from public.negotiation_notes n) from public.follow_ups f`), f0 = fu();
for (const w of [3, 5, 6, 8]) await refused(`person ${w} cannot delete the reminder`, w, del('follow_up', F), /not in your list/);
const quiet = sql(`select count(*) from public.notifications where recipient_role = 'owner'`);
ok('the employee deletes the own reminder', (await as(4, del('follow_up', F))).ok && sql('select count(*) from public.follow_ups') === '0' && sql(`select count(*) from public.notifications where recipient_role = 'owner'`) === quiet);
ok('and brings it back with its notes', (await as(4, back('follow_up', 'Cust A%'))).ok && fu() === f0, fu());
await as(2, del('follow_up', F)); sql(`update public.sales set customer_id = null`); await as(1, del('customer', A));
await refused('a reminder waits for its customer', 1, back('follow_up', 'Cust A%'), /Bring back the customer first/);
ok('customer first, then the reminder', (await as(1, back('customer', 'Cust A%'))).ok && (await as(1, back('follow_up', 'Cust A%'))).ok && fu() === f0);
await as(2, del('follow_up', F)); psql(DB, ['-c', `select set_config('lw.system', 'on', false); update public.profiles set role = 'customer', employee_id = null, staff_code = null where employee_id = '${E1}'; delete from public.employees where id = '${E1}'`]);
await refused('the employee has left', 1, back('follow_up', 'Cust A%'), /not in the team any more/);

// ---------------------------------------------------------------- service bookings
const BK = sql(`select id from public.service_bookings limit 1`), bk = () => sql(['service_bookings', 'service_booking_events', 'service_booking_items', 'service_quotations', 'service_inspection_reports', 'service_feedback'].map((t) => `select '${t}' || count(*) || coalesce(md5(string_agg((to_jsonb(x) - 'updated_at')::text, '' order by x.id)), '') from public.${t} x`).join(' union all ')), b0 = bk(), n1 = news();
for (const w of [5, 6, 8]) await refused(`person ${w} cannot delete the booking`, w, del('service_booking', BK), /not in your list/);
ok('a manager deletes a booking nobody looks after', (await as(3, del('service_booking', BK))).ok && sql('select count(*) from public.service_booking_items') === '0');
const r3 = await as(3, back('service_booking', 'SRV-%')); const r4 = r3.ok ? r3 : await as(3, `select public.restore_item((select id from public.deleted_items_list('service_booking')))`);
ok('back with items, papers, reports and steps, without a new message', r4.ok && bk() === b0 && news() === n1, r4.err + diff(b0, bk()) + n1 + news());

// ---------------------------------------------------------------- messages
const own = (r, id) => sql(`insert into public.notifications (recipient_role, recipient_id, title, body, kind) values ('${r}', ${id ? `'${id}'` : 'null'}, 'ZZ', 'x', 'message') returning id`), there = (id) => sql(`select count(*) from public.notifications where id = '${id}'`);
const N = { owner: own('owner'), mgr: own('manager', 'a0000000-0000-0000-0000-000000000001'), emp: own('employee', E2), everyone: own('customer') };
for (const [t, who, id, gone] of [['the owner', 1, N.owner, true], ['a manager', 2, N.mgr, true], ['an employee', 5, N.emp, true]]) {
  await as(who === 1 ? 2 : 1, `delete from public.notifications where id = '${id}'`); const kept = there(id) === '1';
  await as(who, `delete from public.notifications where id = '${id}'`); ok(`${t} deletes only the own messages`, kept && (there(id) === '0') === gone); }
await as(8, `delete from public.notifications where id = '${N.everyone}'`); eq('a message to everybody stays for the others', there(N.everyone), '1');

// ---------------------------------------------------------------- history and undo
ok('each step is in the activity list', ['deleted the customer', 'brought back the customer', 'deleted the sale', 'brought back the sale', 'deleted the reminder', 'brought back the reminder', 'deleted the service booking', 'brought back the service booking'].every((a) => Number(sql(`select count(*) from public.activity_logs where action = '${a}'`)) > 0));
let stop = ''; try { psql(DB, ['-f', join(SB, 'proposed/rollback', MINE)]); } catch (e) { stop = String(e.stderr); } ok('the undo file stops while something is deleted', /Bring them back first/.test(stop), stop);
sql('delete from public.deleted_items'); const last = all(); psql(DB, ['-f', join(SB, 'proposed/rollback', MINE)]); ok('undone without touching a row', all() === last); psql(DB, ['-f', join(SB, 'proposed', MINE)]);

console.log(`${n - bad} of ${n} delete and bring-back checks passed.`); process.exit(bad ? 1 : 0);
