/**
 * Excel downloads. Every list is read fresh from the database, page by page (so none is cut off at 1,000 rows), with names
 * instead of internal numbers. The database gives each person only what they may see: a manager gets the own team.
 */
import { supabase } from '@/lib/supabase';
import { buildWorkbook, downloadBlob, type Cell, type Sheet } from '@/lib/xlsx';
import { now, toInputDate } from '@/lib/date';
import { api } from '@/services/live';
import { SOURCE_LABEL, interestName } from '@/lib/analytics';
import { statusLabel } from '@/services/serviceCentre';
import { enquiryStatusLabel } from '@/services/financePartners';
import { paymentLabel, saleKindLabel, soldViaLabel } from '@/services/sales';
import { title } from '@/lib/format';

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Names = { cust: Map<string, Row>; emp: Map<string, Row>; mgr: Map<string, Row>; veh: Map<string, Row>; bank: Map<string, Row>; /** per enquiry: the next open reminder, and the sale it became */ next: Map<string, Row>; sold: Map<string, Row>; sales: Row[] };
type Col = [head: string, value: (r: Row, n: Names) => Cell, money?: 'money'];
export interface Dataset { id: string; label: string; hint: string; table: string; order: string; team?: boolean; cols: Col[] }

const PAGE = 1000;
async function readAll(table: string, order: string, select = '*'): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = supabase.from(table).select(select).order(order, { ascending: false });
    if (order !== 'month' && order !== 'id') q = q.order('id'); // rows of the same second keep one fixed order between pages
    const { data, error } = await q.range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as unknown as Row[]));
    if (!data || data.length < PAGE) return out;
  }
}

const at = (k: string) => (r: Row): Cell => (r[k] ? new Date(String(r[k]).length === 10 ? `${r[k]}T00:00:00` : r[k]) : null);
const f = (k: string) => (r: Row): Cell => (r[k] === null || r[k] === undefined ? null : typeof r[k] === 'boolean' ? (r[k] ? 'Yes' : 'No') : r[k]);
const num = (k: string) => (r: Row): Cell => (r[k] === null || r[k] === undefined ? null : Number(r[k]));
const word = (k: string) => (r: Row): Cell => (r[k] ? title(interestName(String(r[k]))) : null);
const emp = (r: Row, n: Names): Cell => n.emp.get(r.employee_id)?.name ?? null;
const empCode = (r: Row, n: Names): Cell => n.emp.get(r.employee_id)?.code ?? null;
const cust = (k: string) => (r: Row, n: Names): Cell => n.cust.get(r.customer_id)?.[k] ?? null;
const veh = (r: Row, n: Names): Cell => { const v = n.veh.get(r.vehicle_id); return v ? `${v.brand} ${v.model} ${v.year}` : null; };
const source = (r: Row): Cell => SOURCE_LABEL[r.source as keyof typeof SOURCE_LABEL] ?? r.source;

/** Father's name and full address, the same boxes in every list about a customer. */
const ADDRESS: Col[] = [['Father’s name', cust('father_name')], ['House or landmark', cust('address')], ['Village', cust('village')], ['Tehsil', cust('tehsil')], ['District', cust('district')], ['State', cust('state')], ['PIN code', cust('pincode')]];
const PERSON: Col[] = [['Customer', cust('name')], ['Mobile', cust('phone')], ...ADDRESS];
const mgrOf = (r: Row, n: Names): Cell => n.mgr.get(n.emp.get(r.employee_id)?.manager_id)?.name ?? null;
const staff = (head: string): Col[] => [[head, emp], ['Staff ID', empCode], ['Employee’s mobile', (r, n) => n.emp.get(r.employee_id)?.phone || null], ['Manager', mgrOf]];
const HANDLED = staff('Handled by');

export const DATASETS: Dataset[] = [
  { id: 'customers', label: 'Customers', hint: 'Name, father’s name, full address, mobile and who handles them', table: 'customers', order: 'joined_at', team: true,
    cols: [['Name', f('name')], ['Father’s name', f('father_name')], ['Mobile', f('phone')], ['Email', f('email')], ['House or landmark', f('address')], ['Village', f('village')], ['Tehsil', f('tehsil')], ['District', f('district')], ['State', f('state')], ['PIN code', f('pincode')], ['Other details', f('other_details')],
      ['Branch or town', f('location')], ['Interest', word('interest')], ['Source', source], ['Status', word('status')], ...HANDLED, ['Customer since', at('joined_at')]] },
  { id: 'enquiries', label: 'Enquiries', hint: 'Every request from the website and the office, with promised date, reminder, employee and sale', table: 'enquiries', order: 'created_at', team: true,
    cols: [['Enquiry', f('ref')], ['Received', at('created_at')], ...PERSON, ['Need', word('type')], ['Vehicle type', word('category')], ['Vehicle', veh], ['Message', f('message')], ['Budget', num('budget'), 'money'], ['Quoted price', num('quoted_price'), 'money'],
      ['Promised date', at('promised_on')], ['Next reminder', (r, n) => at('due_at')(n.next.get(r.id) ?? {})], ['What to do', (r, n) => n.next.get(r.id)?.next_action ?? null], ['Location', f('location')], ['Source', source], ['Status', word('status')],
      ['Sold as', (r, n) => n.sold.get(r.id)?.ref ?? null], ['Sold on', (r, n) => at('sale_date')(n.sold.get(r.id) ?? {})], ...HANDLED, ['Other details', cust('other_details')]] },
  { id: 'reminders', label: 'Reminders and follow-ups', hint: 'Who has to be called, when and by whom', table: 'follow_ups', order: 'due_at', team: true,
    cols: [['Due', at('due_at')], ...PERSON, ['Requirement', f('requirement')], ['What to do', f('next_action')], ['Quoted price', num('quoted_price'), 'money'], ['Priority', word('priority')], ['Status', word('status')], ...HANDLED, ['Created', at('created_at')]] },
  { id: 'finance', label: 'Finance enquiries', hint: 'Loan requests with price, amount and status', table: 'finance_enquiries', order: 'created_at', team: true,
    cols: [['Enquiry', f('ref')], ['Received', at('created_at')], ['Name', f('name')], ['Mobile', f('phone')], ...ADDRESS, ['Email', f('email')], ['City on the request', f('city')], ['State on the request', f('state')], ['Vehicle', f('vehicle_description')], ['Vehicle type', word('vehicle_category')], ['Condition', word('vehicle_condition')],
      ['Vehicle price', num('vehicle_price'), 'money'], ['Finance needed', num('loan_amount'), 'money'], ['Employment', word('employment_type')], ['Requirements', f('requirements')], ['Status', (r) => enquiryStatusLabel(r.status)], ...HANDLED] },
  { id: 'finance-old', label: 'Older finance applications', hint: 'Applications from before the new finance pages', table: 'finance_applications', order: 'applied_at', team: true,
    cols: [['Application', f('ref')], ['Applied', at('applied_at')], ...PERSON, ['Vehicle', f('vehicle_name')], ['Vehicle price', num('vehicle_price'), 'money'], ['Loan amount', num('loan_amount'), 'money'], ['Lender', (r, n) => n.bank.get(r.bank_id)?.display_name ?? null], ['Employment', word('employment')], ['Status', word('status')], ...HANDLED] },
  { id: 'service', label: 'Service bookings', hint: 'Vehicle, problem, preferred date and progress', table: 'service_bookings', order: 'created_at', team: true,
    cols: [['Booking', f('ref')], ['Received', at('created_at')], ['Name', f('name')], ['Mobile', f('phone')], ...ADDRESS, ['Brand', f('brand_name')], ['Model', f('model_name')], ['Registration', f('registration_no')], ['Service', f('service_summary')], ['Problem', f('problem')],
      ['Preferred date', at('preferred_date')], ['Preferred time', word('preferred_time')], ['Estimated completion', at('estimated_completion')], ['Completed', at('completed_at')], ['Status', (r) => statusLabel(r.status)], ['Cancelled because', f('cancelled_reason')], ['Source', source], ...HANDLED] },
  { id: 'parts', label: 'Spare part requests', hint: 'Parts customers asked for, and the answers', table: 'spare_part_enquiries', order: 'created_at',
    cols: [['Request', f('ref')], ['Received', at('created_at')], ['Name', f('name')], ['Mobile', f('phone')], ...ADDRESS, ['Part', f('part_name')], ['Part number', f('part_number')], ['Quantity', num('quantity')], ['Brand', f('brand_name')], ['Model', f('model_name')], ['Message', f('message')], ['Status', word('status')], ['Availability', f('availability')], ['Quoted price', num('quoted_price'), 'money'], ['Answer', f('response')], ...HANDLED] },
  { id: 'gold', label: 'Gold loan leads', hint: 'Gold weight, amount and status', table: 'gold_leads', order: 'created_at', team: true,
    cols: [['Lead', f('ref')], ['Received', at('created_at')], ...PERSON, ['Gold (grams)', num('gold_grams')], ['Loan requested', num('loan_amount'), 'money'], ['Lender', (r, n) => n.bank.get(r.bank_id)?.display_name ?? null], ['Location', f('location')], ['Notes', f('notes')], ['Status', word('status')], ...HANDLED] },
  { id: 'sales', label: 'Sales', hint: 'Everything sold, with the buyer’s details, payment, balance and who sold it', table: 'sales', order: 'sale_date', team: true,
    cols: [['Sale', f('ref')], ['Date', at('sale_date')], ['What was sold', f('title')], ['Kind', (r) => saleKindLabel(r.item_kind)], ['Sold through', (r) => soldViaLabel(r.sold_via) || null], ['Buyer', (r, n) => n.cust.get(r.customer_id)?.name ?? r.buyer_name], ['Mobile', cust('phone')], ...ADDRESS,
      ['Price', num('price'), 'money'], ['Received', num('received'), 'money'], ['Balance', (r) => (r.status === 'cancelled' ? null : Number(r.price) - Number(r.received)), 'money'],
      ['Payment', (r) => paymentLabel(r.payment_type)], ['Status', word('status')], ['Cancelled because', f('cancel_reason')], ['Notes', f('notes')], ...staff('Sold by'), ['Other details', cust('other_details')]] },
  { id: 'months', label: 'Monthly sales totals', hint: 'Sales value and vehicles sold per month', table: 'business_monthly', order: 'month',
    cols: [['Month', (r) => String(r.month).slice(0, 7)], ['Sales value', num('revenue'), 'money'], ['Vehicles sold', num('units_sold')]] },
  { id: 'vehicles', label: 'Vehicles', hint: 'The whole stock with prices and status', table: 'vehicles', order: 'listed_at', team: true,
    cols: [['Stock code', f('stock_code')], ['Brand', f('brand')], ['Model', f('model')], ['Type', word('category')], ['Condition', word('condition')], ['Year', num('year')], ['Price', num('price'), 'money'], ['Location', f('location')], ['Fuel', f('fuel')], ['Power', f('power')], ['Usage', f('usage')], ['Status', word('status')], ['Featured', f('featured')], ['Listed', at('listed_at')]] },
  { id: 'employees', label: 'Employees', hint: 'Contact details, manager and number of clients and sales', table: 'employees', order: 'code', team: true,
    cols: [['Staff ID', f('code')], ['Name', f('name')], ['Mobile', f('phone')], ['Email', f('email')], ['Job title', f('designation')], ['Location', f('location')], ['Manager', (r, n) => n.mgr.get(r.manager_id)?.name ?? null], ['Clients', (r, n) => [...n.cust.values()].filter((c) => c.employee_id === r.id).length], ['Sales', (r, n) => n.sales.filter((x) => x.employee_id === r.id).length], ['Sales value', (r, n) => n.sales.reduce((sum, x) => sum + (x.employee_id === r.id ? Number(x.price) : 0), 0), 'money'], ['Status', word('status')], ['Joined', at('joined_at')]] },
  { id: 'managers', label: 'Managers', hint: 'Contact details and location', table: 'managers', order: 'code',
    cols: [['Staff ID', f('code')], ['Name', f('name')], ['Mobile', f('phone')], ['Email', f('email')], ['Job title', f('designation')], ['Location', f('location')], ['Joined', at('joined_at')]] },
  { id: 'calls', label: 'Calls', hint: 'Every logged call and its result', table: 'call_logs', order: 'called_at', team: true,
    cols: [['Time', at('called_at')], ...PERSON, ['Result', (r) => title(String(r.outcome).replace(/_/g, ' '))], ['Note', f('note')], ...HANDLED] },
  { id: 'history', label: 'Customer history', hint: 'Calls, visits, quotes and notes', table: 'interactions', order: 'created_at', team: true,
    cols: [['Time', at('created_at')], ...PERSON, ['Kind', word('type')], ['Text', f('text')], ['Amount', num('amount'), 'money'], ['By', f('by_name')]] },
  { id: 'reviews', label: 'Reviews', hint: 'What customers wrote, also not yet approved', table: 'reviews', order: 'created_at',
    cols: [['Date', at('created_at')], ['Name', f('name')], ['Location', f('location')], ['Stars', num('rating')], ['Review', f('text')], ['About', word('topic')], ['Status', word('status')], ['Your answer', f('response')]] },
  { id: 'lenders', label: 'Finance partners', hint: 'Banks and finance companies in the directory', table: 'finance_partners', order: 'display_name',
    cols: [['Name', f('display_name')], ['Company', f('legal_name')], ['Type', word('company_type')], ['Website', f('official_website')], ['Partnership', word('partnership_status')], ['Shown on the website', f('public_visibility')]] },
  { id: 'activity', label: 'Activity log', hint: 'Who did what, and when', table: 'activity_logs', order: 'created_at',
    cols: [['Time', at('created_at')], ['Who', f('actor')], ['Role', word('actor_role')], ['What', f('action')], ['Record', f('target')]] },
];

const byId = (rows: Row[]) => new Map(rows.map((r) => [r.id as string, r]));
/** Names for the ids in the lists; read once for each download. A list this person may not read is simply empty. */
export async function loadNames(): Promise<Names> {
  const [c, e, m, v, b, r, s] = await Promise.all([['customers', '*'], ['employees', 'id, code, name, phone, manager_id'], ['managers', 'id, name'], ['vehicles', 'id, brand, model, year'], ['finance_partners', 'id, display_name'],
    ['follow_ups', 'id, enquiry_id, due_at, next_action, status'], ['sales', 'id, ref, enquiry_id, employee_id, sale_date, price, status']].map(([t, cols]) => readAll(t, 'id', cols).catch((x) => { if (t === 'customers' || t === 'employees') throw x; return [] as Row[]; })));
  const open = r.filter((x) => x.enquiry_id && x.status !== 'completed').sort((x, y) => String(y.due_at).localeCompare(String(x.due_at))); // the earliest one is written last and stays
  const sales = s.filter((x) => x.status !== 'cancelled');
  return { cust: byId(c), emp: byId(e), mgr: byId(m), veh: byId(v), bank: byId(b), next: new Map(open.map((x) => [x.enquiry_id as string, x])), sold: new Map(sales.filter((x) => x.enquiry_id).map((x) => [x.enquiry_id as string, x])), sales };
}
/** `only`: just these rows (their ids), in this order, for example the ones a page shows after filtering. */
export async function loadSheet(d: Dataset, names: Names, only?: string[]): Promise<Sheet> {
  const all = await readAll(d.table, d.order);
  const found = only && byId(all);
  const rows = found ? only.flatMap((id) => found.get(id) ?? []) : all;
  return { name: d.label, list: true, rows: [d.cols.map((c) => c[0]), ...rows.map((r) => d.cols.map((c) => c[1](r, names)))], moneyCols: d.cols.flatMap((c, i) => (c[2] ? [i] : [])) };
}

/** Makes the Excel file, saves it on this device and notes the download in the activity log. Returns the lists that could not be read. */
export async function downloadExcel(which: Dataset[], name: string, who: { name: string; role: string }, o: { only?: string[]; onStep?: () => void } = {}): Promise<string[]> {
  const missed: string[] = [], sheets: Sheet[] = [];
  const names = await loadNames();
  for (const d of which) {
    try { sheets.push(await loadSheet(d, names, o.only)); } catch (e) { if (which.length === 1) throw e; missed.push(d.label); }
    o.onStep?.();
  }
  if (!sheets.length) throw new Error('Nothing could be read. Please try again.');
  downloadBlob(buildWorkbook(sheets), `lovewanshi-${name}-${toInputDate(now().toISOString())}.xlsx`);
  void api.log(who.name, who.role as 'owner', 'downloaded Excel data:', which.length === 1 ? `${which[0].label}${o.only ? ` (${o.only.length})` : ''}` : 'all lists');
  return missed;
}
