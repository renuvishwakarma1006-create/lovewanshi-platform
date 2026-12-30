/**
 * The one-time change of staff IDs (supabase/one-time/20261229_staff_ids_slide.sql) on a throwaway LOCAL
 * database with invented people: EMP-001 → MGR-002 and everybody else one ID up; then the undo.
 *   su postgres -c "PGHOST=/var/run/postgresql PGUSER=postgres node tests/db/staff-ids.test.mjs"
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), SB = join(HERE, '../../supabase'), DB = 'lw_staff_ids_test';
const psql = (db, args, o = {}) => execFileSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-d', db, ...args], { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 1 << 26, ...o });
const sql = (s) => psql(DB, ['-c', s]).trim();
const tryFile = (f) => { try { psql(DB, ['-f', join(SB, 'one-time', f)]); return ''; } catch (e) { return String(e.stderr); } };
const CHANGE = '20261229_staff_ids_slide.sql', UNDO = '20261229_staff_ids_slide_undo.sql';
let n = 0, bad = 0;
const ok = (t, c, info = '') => { n++; if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', t, c ? '' : String(info).slice(0, 600)); };
/** run one statement as a signed-in person */
const as = (u, s) => { try { return psql(DB, ['-c', `select set_config('request.jwt.claims','{"aal":"aal1"}',false), set_config('request.jwt.claim.sub','${u}',false); set role authenticated;`, '-c', s]).split('\n').slice(1).join('\n').trim(); } catch (e) { return 'ERR ' + String(e.stderr).split('\n')[0]; } };

psql('postgres', ['-c', `drop database if exists ${DB}`]); psql('postgres', ['-c', `create database ${DB}`]); psql('postgres', ['-c', `alter database ${DB} set timezone to 'Asia/Kolkata'`]); // current_date is the date in India
psql(DB, ['-f', join(HERE, 'shim.sql')]);
const files = (d) => readdirSync(d).filter((f) => f.endsWith('.sql')).sort();
for (const f of files(join(SB, 'migrations'))) psql(DB, [], { input: readFileSync(join(SB, 'migrations', f), 'utf8').replace(/^create extension if not exists pg_(net|cron).*$/gm, '') });
psql(DB, ['-f', join(HERE, 'seed.sql')]);
const group = (f) => (/_(owner_two_step|sales_list|customer_details|sales_by_staff)\.sql$/.test(f) ? 0 : /_(notification_security|rc_amount_validation|rls_auto_enable_execute|smaller_rules)\.sql$/.test(f) ? 1 : 2);
for (const f of files(join(SB, 'proposed')).sort((a, b) => group(a) - group(b))) psql(DB, ['-f', join(SB, 'proposed', f)]);

ok('refused while EMP-001 has no account, nothing changed', /not an active employee/.test(tryFile(CHANGE)) && sql(`select count(*) from public.managers where code='MGR-002'`) === '0');

// invented people for EMP-001 … EMP-006; EMP-007 stays an empty ID, as on the live website
const uid = (i) => `e0000000-0000-0000-0000-00000000000${i}`;
sql(`insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data) select ('e0000000-0000-0000-0000-00000000000' || i)::uuid, 'person' || i || '@test.invalid', now(), jsonb_build_object('lw_staff', true, 'staff_code', 'EMP-00' || i) from generate_series(1, 6) i;
  select set_config('lw.system', 'on', false);
  update public.employees set name = 'ZZ Person ' || right(code, 1), phone = '900000004' || right(code, 1), status = 'active' where code between 'EMP-001' and 'EMP-006';
  update public.profiles p set role = 'employee', customer_id = null, is_active = true, staff_code = e.code, employee_id = e.id, full_name = e.name from public.employees e where p.id = ('e0000000-0000-0000-0000-00000000000' || right(e.code, 1))::uuid and e.code between 'EMP-001' and 'EMP-006';
  update public.customers set employee_id = (select id from public.employees where code = 'EMP-001') where name = 'Cust A';
  update public.customers set employee_id = (select id from public.employees where code = 'EMP-003') where name = 'Cust B';
  insert into public.follow_ups (customer_id, requirement, employee_id, due_at, next_action) select c.id, 'ZZ', c.employee_id, now(), 'call' from public.customers c, generate_series(1, 2) where c.name = 'Cust A';
  insert into public.staff_login_attempts (staff_code, ip_hash, kind, ok) select 'EMP-00' || i, 'home of ' || i, 'login', true from generate_series(1, 6) i;
  insert into auth.sessions (user_id) select ('e0000000-0000-0000-0000-00000000000' || i)::uuid from generate_series(1, 6) i;`);

const people = () => sql(`select string_agg(concat_ws(' ', right(p.id::text, 1), p.role, p.staff_code, p.is_active, coalesce(e.code, m.code), coalesce(e.name, m.name), u.raw_app_meta_data->>'staff_code', u.email, u.banned_until is null), E'\n' order by p.id)
  from public.profiles p join auth.users u on u.id = p.id left join public.employees e on e.id = p.employee_id left join public.managers m on m.id = p.manager_id where p.id::text like 'e000%'`);
/** everything that must not move: customers, enquiries, reminders, sales, other staff and accounts, by record and not by staff ID */
const rest = () => sql(`select string_agg(k || ':' || h, ' ' order by k) from (select left(x, 1) k, md5(string_agg(x, '|' order by x)) h from (select 'c' || c::text x from public.customers c union all select 'q' || q::text from public.enquiries q union all select 'f' || f::text from public.follow_ups f union all select 's' || s::text from public.sales s
  union all select 'g' || g::text from public.gold_leads g union all select 'l' || l::text from public.finance_enquiries l union all select 'm' || m::text from public.managers m where code <> 'MGR-002'
  union all select 'e' || e::text from public.employees e where code between 'EMP-900' and 'EMP-999' union all select 'p' || p::text from public.profiles p where p.id::text not like 'e000%' union all select 'n' || (n)::text from public.notifications n) t group by 1) z`);
const teams = () => sql(`select string_agg(e.id::text || e.manager_id::text || e.status || e.phone, ',' order by e.id) from public.employees e where e.name <> 'ZZ Person 1'`);
const p0 = people(), r0 = rest(), t0 = teams();
ok('before: six employees', (p0.match(/ employee EMP-00/g) ?? []).length === 6, p0);
ok('before: EMP-001 sees one customer', as(uid(1), 'select count(*) from public.customers') === '1');

ok('the change runs', tryFile(CHANGE) === '', tryFile(CHANGE));
const p1 = people().split('\n');
ok('person 1 is manager MGR-002 with the same login', p1[0] === '1 manager MGR-002 t MGR-002 ZZ Person 1 MGR-002 person1@test.invalid t', p1[0]);
for (let i = 2; i <= 6; i++) ok(`person ${i}: EMP-00${i} → EMP-00${i - 1}, same login`, p1[i - 1] === `${i} employee EMP-00${i - 1} t EMP-00${i - 1} ZZ Person ${i} EMP-00${i - 1} person${i}@test.invalid t`, p1[i - 1]);
ok('EMP-006 is the empty ID now, EMP-007 is gone', sql(`select string_agg(code || '=' || name || '=' || status, ',') from public.employees where code in ('EMP-006', 'EMP-007') and not exists (select 1 from public.profiles p where p.employee_id = employees.id and p.staff_code <> employees.code)`).includes('EMP-006=EMP-006=inactive') && sql(`select count(*) from public.employees where code = 'EMP-007'`) === '0', sql('select code, name, status from public.employees order by code'));
ok('no customer, enquiry, reminder, sale, other person or message changed', rest() === r0 && r0.split(' ').length >= 8, `${r0}\n${rest()}`);
ok('teams, phones and status of the others are unchanged', teams() === t0);
ok('the sign-in history moved with each person', sql(`select string_agg(staff_code || '<' || right(ip_hash, 1), ',' order by ip_hash) from public.staff_login_attempts where ip_hash like 'home%'`) === 'MGR-002<1,EMP-001<2,EMP-002<3,EMP-003<4,EMP-004<5,EMP-005<6');
ok('only the new manager has to sign in again', sql(`select string_agg(right(user_id::text, 1), '' order by user_id) from auth.sessions where user_id::text like 'e000%'`) === '23456');
ok('the old record of person 1 is closed and hidden from the ID list', /^LWE-\d+\|inactive\|MGR-002$/.test(sql(`select e.code, e.status, m.code from public.employees e join public.managers m on m.id = e.manager_id where e.name = 'ZZ Person 1'`)));
ok('one line in the activity log', sql(`select count(*) from public.activity_logs where action = 'changed staff IDs'`) === '1');
ok('manager: still sees the earlier customer, and only that one', as(uid(1), `select string_agg(name, ',') from public.customers`) === 'Cust A', as(uid(1), `select string_agg(name, ',') from public.customers`));
ok('manager: can finish the open reminders', as(uid(1), `with x as (update public.follow_ups set status = 'completed' where requirement = 'ZZ' returning 1) select count(*) from x`) === '2');
sql(`select set_config('lw.system', 'on', false); update public.follow_ups set status = 'scheduled' where requirement = 'ZZ'`);
ok('manager: cannot become owner', as(uid(1), `update public.profiles set role = 'owner' where id = '${uid(1)}'`).startsWith('ERR') && people().split('\n')[0].startsWith('1 manager'));
ok('person 3 (now EMP-002): still sees the own customer only', as(uid(3), `select string_agg(name, ',') from public.customers`) === 'Cust B');
ok('person 2 (now EMP-001): sees nothing of the earlier EMP-001', as(uid(2), 'select count(*) from public.customers') === '0' && as(uid(2), 'select count(*) from public.follow_ups') === '0');
ok('a second run is refused', /exists already|not exactly/.test(tryFile(CHANGE)));

ok('the undo runs', tryFile(UNDO) === '');
ok('undo: everybody has the first ID again', people() === p0, people());
ok('undo: records and teams as before', rest() === r0 && teams() === t0 && sql(`select count(*) from public.managers where code = 'MGR-002'`) === '0' && sql(`select status from public.employees where code = 'EMP-001'`) === 'active');
ok('undo: a second run is refused', /not made, or was undone/.test(tryFile(UNDO)));
ok('it can be done again after the undo', tryFile(CHANGE) === '' && people().split('\n')[1].startsWith('2 employee EMP-001'));
sql(`update public.employees set manager_id = (select id from public.managers where code = 'MGR-002') where code = 'EMP-003'`);
ok('undo is refused once MGR-002 leads somebody', /MGR-002 is in use/.test(tryFile(UNDO)) && people().split('\n')[0].startsWith('1 manager'));
psql('postgres', ['-c', `drop database ${DB}`]);
console.log(`${n - bad} of ${n} staff ID checks passed.`); process.exit(bad ? 1 : 0);
