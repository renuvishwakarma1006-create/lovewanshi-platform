/**
 * The photo gallery (37) and father's name and address in the enquiry forms (38), on a throwaway LOCAL database with
 * invented people:
 *   su postgres -c "PGHOST=/var/run/postgresql PGUSER=postgres node tests/db/gallery-and-details.test.mjs"
 */
import { execFile, execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const host = process.env.PGHOST || 'localhost';
if (!(host.startsWith('/') || ['localhost', '127.0.0.1', '::1'].includes(host)) || process.env.DATABASE_URL) { console.error('These tests create and drop databases, so they run only on a local server.'); process.exit(2); }
const HERE = dirname(fileURLToPath(import.meta.url)), SB = join(HERE, '../../supabase'), DB = 'lw_gallery_test';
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
for (const f of list) if (!/_(gallery|enquiry_details)\.sql$/.test(f)) psql(DB, ['-f', join(SB, 'proposed', f)]);

const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const ROWS = `select md5(concat((select string_agg(c::text, '' order by id) from public.customers c), (select string_agg(e::text, '' order by id) from public.enquiries e), (select string_agg(g::text, '' order by id) from public.gold_leads g), (select string_agg(f::text, '' order by id) from public.finance_enquiries f)))`;
const r0 = sql(ROWS);
for (const f of ['gallery', 'enquiry_details']) psql(DB, ['-f', join(SB, 'proposed', list.find((x) => x.endsWith(`_${f}.sql`)))]);
eq('the files change no customer and no enquiry', sql(ROWS), r0);

// ------------------------------------------------------------------ father's name and address (38)
const D = { father_name: '  Mohan   Test ', address: 'Near the temple', village: 'Khujner', tehsil: 'Khilchipur', district: 'Rajgarh', pincode: '465 687' };
const enq = (phone, d, msg = 'ZZ test message') => `select public.submit_enquiry('Ramesh Test', '${phone}', 'purchase', ${q(msg)}${d === undefined ? '' : `, p_details => ${d === null ? 'null' : q(typeof d === 'string' ? d : JSON.stringify(d))}`})`;
const person = (phone) => sql(`select concat_ws('|', father_name, address, village, tehsil, district, state, pincode) from public.customers where phone = '${phone}'`);
const kept = (form, table, phone) => sql(`select concat_ws('|', d.father_name, d.address, d.village, d.tehsil, d.district, d.pincode) from public.enquiry_details d join public.${table} x on x.id = d.id join public.customers c on c.id = d.customer_id and c.id = x.customer_id where d.form = '${form}' and c.phone = '${phone}' order by d.created_at desc limit 1`);
const FULL = 'Mohan Test|Near the temple|Khujner|Khilchipur|Rajgarh|465687';
ok('a visitor sends an enquiry with all details', (await as('anon', enq('9100000001', D))).ok);
eq('they are in the new customer record', person('9100000001'), FULL);
eq('and with the enquiry', kept('enquiry', 'enquiries', '9100000001'), FULL);
ok('a second enquiry with the same number and other details', (await as('anon', enq('9100000001', { ...D, father_name: 'Somebody Else', district: 'Bhopal', state: 'Madhya Pradesh' }, 'ZZ second'))).ok);
eq('the customer record keeps what it had, only an empty box is filled', person('9100000001'), FULL.replace('|465687', '|Madhya Pradesh|465687'));
eq('the staff find what was written with that enquiry', kept('enquiry', 'enquiries', '9100000001').split('|')[0], 'Somebody Else');
const n0 = sql('select count(*) from public.enquiry_details');
ok('the forms of an older page keep working (no details)', (await as('anon', enq('9100000002'))).ok && (await as('anon', enq('9100000003', null))).ok && sql('select count(*) from public.enquiry_details') === n0);
for (const [t, d, p] of [['a list', '[]', 4], ['a text', '"x"', 5], ['nothing inside', '{}', 6], ['only blanks', '{"district":"  "}', 7]]) ok(`${t} instead of details: the enquiry is kept, no details`, (await as('anon', enq(`910000000${p}`, d))).ok && sql('select count(*) from public.enquiry_details') === n0);
for (const p of ['12345', '0123456', '012345', 'abcdef', '4656871']) await refused(`PIN code ${p}`, 'anon', enq('9100000008', { ...D, pincode: p }), /6-digit PIN code/);
eq('nothing is stored after a refused form', sql(`select count(*) from public.customers where phone = '9100000008'`), '0');
ok('a very long text is cut', (await as('anon', enq('9100000009', { ...D, address: 'x'.repeat(5000) }))).ok && sql(`select char_length(address) from public.customers where phone = '9100000009'`) === '200');
const own = sql(`select phone from public.customers where id = 'd0000000-0000-0000-0000-000000000001'`);
ok('a customer who is logged in changes the own record', (await as(8, enq(own, D))).ok && person(own).startsWith('Mohan Test|') && (await as(8, enq(own, { ...D, tehsil: 'Biaora' }))).ok && person(own).includes('|Biaora|'), person(own));
const other = sql(`select phone from public.customers where id = 'd0000000-0000-0000-0000-000000000002'`), o0 = sql(`select father_name from public.customers where phone = '${other}'`);
sql(`update public.customers set father_name = 'Known Father' where phone = '${other}'`); await as('anon', enq(other, D));
eq('a stranger who types the number of a known customer changes nothing that is there', sql(`select father_name from public.customers where phone = '${other}'`), 'Known Father');

const CONSENT = 'I agree to be contacted by LOVEWANSHI ENTERPRISES AND AUTO DEALER about this enquiry.';
const gold = (phone, v, d) => `select public.submit_gold_lead('Ramesh Test', '${phone}', 20, 50000, null::uuid, 'X', true, ${q(CONSENT)}, '${v}'${d ? `, ${q(JSON.stringify(d))}` : ''})`;
ok('gold loan with details and the new privacy text', (await as('anon', gold('9100000011', '2026-12-30', D))).ok);
eq('kept with the gold loan request', kept('gold', 'gold_leads', '9100000011'), FULL);
ok('the version before is still accepted (older open page)', (await as('anon', gold('9100000012', '2026-12-29'))).ok);
await refused('an unknown privacy text', 'anon', gold('9100000013', '2027-01-01', D), /./);
const fin = (phone, d) => `select public.submit_finance_enquiry(${q(JSON.stringify({ name: 'Ramesh Test', phone, city: 'Pachore', state: 'Madhya Pradesh', vehicle_category: 'tractor', vehicle_condition: 'used', vehicle_description: 'Test tractor', vehicle_price: 500000, loan_amount: 300000, partner_ids: [], recommend_partners: true, employment_type: 'farmer', consent: true, ...(d ? { details: d } : {}) }))})`;
ok('finance enquiry with details', (await as('anon', fin('9100000021', D))).ok);
eq('kept with the finance enquiry', kept('finance', 'finance_enquiries', '9100000021'), FULL);
ok('finance enquiry without details', (await as('anon', fin('9100000022'))).ok);

const E = 'b0000000-0000-0000-0000-000000000001', C = sql(`select id from public.customers where phone = '9100000001'`);
sql(`update public.customers set employee_id = '${E}' where id = '${C}'`);
const sees = async (w) => (await as(w, `select count(*) from public.enquiry_details where customer_id = '${C}'`)).out;
eq('who reads them: the owner, the manager of the team, the employee; not another team, finance partner staff or another customer', (await Promise.all([1, 2, 4, 5, 6, 7, 8].map(sees))).join(''), '2220000');
ok('the customer reads the own ones only', Number((await as(8, 'select count(*) from public.enquiry_details')).out) === 2);
await refused('visitors read nothing', 'anon', 'select * from public.enquiry_details', /permission denied/);
// a finance partner who works on this customer's case still does not get them
const FE = sql(`select id from public.finance_enquiries where phone = '9100000021'`), P1 = sql(`select partner_id from public.finance_partner_members where profile_id = '${uid(6)}'`);
sql(`insert into public.finance_enquiry_assignments (enquiry_id, partner_id) values ('${FE}', '${P1}') on conflict do nothing`);
eq('finance partner staff do not get them even for their own case', (await as(6, `select count(*) from public.enquiry_details where id = '${FE}'`)).out, '0');
for (const [w, t] of [[1, 'the owner'], [4, 'an employee'], [8, 'a customer'], ['anon', 'a visitor']]) await refused(`${t} cannot write into the table`, w, `insert into public.enquiry_details (id, form, customer_id) values (gen_random_uuid(), 'enquiry', '${C}')`, /permission denied/);
await refused('the helper cannot be called from outside', 'anon', `select private.save_enquiry_details('enquiry', gen_random_uuid(), '${C}', '{}')`, /permission denied/);
ok('two records of one person are joined: the details go along', sql(`select private.move_customer_rows('${C}', 'd0000000-0000-0000-0000-000000000002') is not null`) === 't' && sql(`select count(*) from public.enquiry_details where customer_id = '${C}'`) === '0');

// ------------------------------------------------------------------ gallery (37)
const U = 'https://x.test/storage/v1/object/public/catalog-media/gallery/2026-12/a.webp';
const add = (title, o = {}) => { const r = { kind: 'sale', title, photo_url: U, thumb_url: U, width: 1600, height: 1200, published: true, ...o }; return `insert into public.gallery_photos (${Object.keys(r).join(', ')}) values (${Object.values(r).map(q).join(', ')})`; };
ok('the owner and both managers add photos', (await as(1, add('One'))).ok && (await as(2, add('Two', { kind: 'moment' }))).ok && (await as(3, add('Hidden', { kind: 'achievement', published: false }))).ok);
for (const [w, t] of [[4, 'an employee'], [6, 'finance partner staff'], [8, 'a customer']]) await refused(`${t} cannot add a photo`, w, add('No'), /row-level security/);
await refused('a visitor neither', 'anon', add('No'), /permission denied/);
const see = async (w) => (await as(w, 'select count(*) from public.gallery_photos')).out;
eq('everybody sees the published ones, the owner and the managers all', (await Promise.all(['anon', 8, 4, 6, 1, 2, 3].map(see))).join(''), '2222333');
await as(4, `update public.gallery_photos set title = 'Changed'`); await as(8, `delete from public.gallery_photos`);
eq('nobody else changes or deletes', sql(`select count(*) filter (where title = 'Changed') || '/' || count(*) from public.gallery_photos`), '0/3');
ok('a manager hides, moves and deletes', (await as(2, `update public.gallery_photos set published = false, sort = 5 where title = 'One'`)).ok && (await see('anon')) === '1' && (await as(3, `delete from public.gallery_photos where title = 'One'`)).ok && sql('select count(*) from public.gallery_photos') === '2');
for (const [t, o] of [['a script address', { photo_url: 'javascript:alert(1)' }], ['a picture of another website', { thumb_url: 'https://evil.test/a.webp' }], ['another folder of the store', { photo_url: U.replace('gallery/', 'vehicles/') }], ['an unknown kind', { kind: 'other' }], ['an empty title', { title: ' ' }], ['a date in the year 20026', { happened_on: '20026-01-01' }]]) await refused(t, 1, add('Bad', o), /check constraint/);

// ------------------------------------------------------------------ the way back
const fp = () => sql(`select md5(string_agg(pg_get_functiondef(p.oid) || coalesce(p.proacl::text, ''), '|' order by p.oid::regprocedure::text)) from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.prokind = 'f'`);
const f1 = fp(), c1 = sql(`select md5(string_agg(c::text, '' order by id)) from public.customers c`);
for (const f of ['enquiry_details', 'gallery']) psql(DB, ['-f', join(SB, 'proposed/rollback', list.find((x) => x.endsWith(`_${f}.sql`)))]);
ok('the way back takes both tables away and leaves the customers', sql(`select count(*) from pg_class where relname in ('gallery_photos', 'enquiry_details')`) === '0' && sql(`select md5(string_agg(c::text, '' order by id)) from public.customers c`) === c1);
ok('the forms work as before', (await as('anon', enq('9100000031'))).ok && (await as('anon', gold('9100000032', '2026-12-29'))).ok && (await as('anon', fin('9100000033'))).ok);
for (const f of ['gallery', 'enquiry_details']) psql(DB, ['-f', join(SB, 'proposed', list.find((x) => x.endsWith(`_${f}.sql`)))]);
eq('and the files can be applied again', fp(), f1);

console.log(`${n - bad} of ${n} gallery and enquiry detail checks passed.`); process.exit(bad ? 1 : 0);
