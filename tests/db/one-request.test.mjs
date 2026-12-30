/**
 * One request for all lists (39): my_data() gives every person exactly the rows that the single tables give, on a throwaway
 * LOCAL database with invented people:
 *   su postgres -c "PGHOST=/var/run/postgresql PGUSER=postgres node tests/db/one-request.test.mjs"
 */
import { execFile, execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const host = process.env.PGHOST || 'localhost';
if (!(host.startsWith('/') || ['localhost', '127.0.0.1', '::1'].includes(host)) || process.env.DATABASE_URL) { console.error('These tests create and drop databases, so they run only on a local server.'); process.exit(2); }
const HERE = dirname(fileURLToPath(import.meta.url)), SB = join(HERE, '../../supabase'), DB = 'lw_one_test';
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
const list = files(join(SB, 'proposed')).sort((a, b) => group(a) - group(b));
for (const f of list) psql(DB, ['-f', join(SB, 'proposed', f)]);


const cust = 'd0000000-0000-0000-0000-000000000001', emp = 'b0000000-0000-0000-0000-000000000001';
sql(`insert into public.follow_ups (id, customer_id, employee_id, requirement, due_at, next_action) values ('90000000-0000-0000-0000-000000000001', '${cust}', '${emp}', 'ZZ', now(), 'call');
  insert into public.negotiation_notes (follow_up_id, employee_id, text) values ('90000000-0000-0000-0000-000000000001', '${emp}', 'ZZ'); insert into public.activity_logs (actor, actor_role, action, target) values ('ZZ', 'owner', 'zz', 'zz');
  insert into public.interactions (customer_id, type, text, by_name) values ('${cust}', 'call', 'ZZ', 'ZZ'); insert into public.saved_vehicles (customer_id, vehicle_id) select '${cust}', id from public.vehicles limit 1`);
// the same questions as src/services/live.ts asks when it goes table by table
const LISTS = { customers: '*', managers: '*', employees: '*', employee_monthly_metrics: '*', enquiries: '*', follow_ups: '*', negotiation_notes: '*', interactions: '*', finance_applications: '*', finance_documents: '*', finance_status_history: '*',
  finance_notes: '*', gold_leads: '*', notifications: '*', activity_logs: '*', employee_daily_activity: '*', business_monthly: '*', saved_vehicles: 'vehicle_id', finance_enquiries: 'id, ref, customer_id, employee_id, status, loan_amount, created_at',
  finance_enquiry_assignments: 'enquiry_id, partner_id, active' };
const NAMES = ['', 'owner', 'manager 1', 'manager 2', 'employee 1', 'employee 2', 'finance partner 1', 'finance partner 2', 'customer 8', 'customer 9'];
const seen = {};
for (let who = 1; who <= 9; who++) {
  const r = await as(who, `select md5(coalesce(string_agg(k || v, '|' order by k), '')) || '#' || (select sum(json_array_length(value)) from json_each(public.my_data())) from (select key k, (select coalesce(string_agg(x::text, ',' order by x::text), '') from json_array_elements(value) x) v from json_each(public.my_data()) where key <> 'service_bookings') s`);
  const single = await as(who, `select md5(string_agg(k || v, '|' order by k)) from (${Object.entries(LISTS).map(([t, c]) => `select '${t}' k, (select coalesce(string_agg(row_to_json(x)::text, ',' order by row_to_json(x)::text), '') from (select ${c} from public.${t}) x) v`).join(' union all ')}) s`);
  ok(`${NAMES[who]}: the same rows as from the single tables`, r.ok && single.ok && r.out.split('#')[0] === single.out, `${r.out || r.err} | ${single.out || single.err}`); seen[who] = Number(r.out.split('#')[1]);
}
ok('the owner sees more than anybody else, a customer without a record nearly nothing', [2, 3, 4, 5, 6, 7, 8, 9].every((x) => seen[x] < seen[1]) && seen[9] < 5, JSON.stringify(seen));
eq('21 lists', (await as(1, 'select count(*) from json_each(public.my_data())')).out, '21');
const s = sql('select slug from public.service_categories where published order by sort limit 1');
ok('service bookings carry the kind of vehicle', (await as('anon', `select public.submit_service_booking('${JSON.stringify({ name: 'Ramesh Test', phone: '9100000099', category: s, brand_name: 'Mahindra', model_name: '575', service_summary: 'Oil change', preferred_date: new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10), problem: 'x' })}')`)).ok
  && !!(await as(1, `select public.my_data() -> 'service_bookings' -> 0 -> 'category' ->> 'vehicle_category'`)).out);
await refused('visitors cannot call it', 'anon', 'select public.my_data()', /permission denied/);
eq('it runs with the rights of the caller', sql(`select prosecdef from pg_proc where proname = 'my_data'`), 'f');
sql(`update public.profiles set is_active = false where id = '${uid(4)}'`);
eq('a switched-off employee gets no customers', (await as(4, `select json_array_length(public.my_data() -> 'customers')`)).out, (await as(4, 'select count(*) from public.customers')).out);
psql(DB, ['-f', join(SB, 'proposed/rollback', list.find((x) => /_one_request\.sql$/.test(x)))]);
eq('the way back removes it', sql(`select count(*) from pg_proc where proname = 'my_data'`), '0');
console.log(`${n - bad} of ${n} one-request checks passed.`); process.exit(bad ? 1 : 0);
