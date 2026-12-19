/**
 * Demo dataset — every record here is FICTIONAL and generated for the Phase 1
 * frontend demo. Names, numbers and amounts are illustrative only.
 */
import type {
  ActivityLog, AppNotification, Bank, Customer, DailyActivity, Employee, Enquiry, EnquiryStatus, EnquiryType,
  FinanceApplication, FinanceStatus, FollowUp, GoldLead, Interaction, LeadSource, Manager, MonthlyMetrics, Review,
  ServiceRequest, VehicleCategory,
} from '@/types';
import { daysAgo, daysAhead, lastMonths, now, toInputDate } from '@/lib/date';

/** A timestamp n days ago that is never later than the demo clock (records can't be created in the future). */
const past = (n: number, h = 10, m = 0) => {
  const iso = daysAgo(n, h, m);
  return new Date(iso) > now() ? daysAgo(n, 8, m % 30) : iso;
};
import { makeRng } from '@/lib/rng';
import { LOCATIONS, VEHICLES, vehicleName } from './catalog';

const rng = makeRng(20261221);

export const BUSINESS = {
  name: 'LOVEWANSHI',
  full: 'Lovewanshi Enterprises and Auto Dealer',
  tagline: 'Enterprises & Auto Dealer',
  address: 'Main Road, Bawdikheda, Madhya Pradesh, India',
  phone: '+91 90000 12345',
  whatsapp: '919000012345',
  email: 'hello@lovewanshi.demo',
  hours: 'Mon – Sat, 9:00 AM – 7:30 PM · Sun, 10:00 AM – 2:00 PM',
};

export const OWNER = { id: 'owner', name: 'Proprietor (Demo)', phone: '+91 90000 12345', email: 'owner@lovewanshi.demo' };

export const MANAGERS: Manager[] = [
  { id: 'm1', name: 'Vikram Singh Thakur', phone: '+91 94250 31872', email: 'vikram@lovewanshi.demo', location: 'Bawdikheda', joinedAt: past(1460), hue: 215, designation: 'Showroom Manager' },
  { id: 'm2', name: 'Pooja Raghuvanshi', phone: '+91 98931 44620', email: 'pooja@lovewanshi.demo', location: 'Betul', joinedAt: past(980), hue: 330, designation: 'Branch Manager' },
  { id: 'm3', name: 'Anil Patel', phone: '+91 97529 80314', email: 'anil@lovewanshi.demo', location: 'Chhindwara', joinedAt: past(720), hue: 160, designation: 'Branch Manager' },
  { id: 'm4', name: 'Suresh Yadav', phone: '+91 99266 17509', email: 'suresh@lovewanshi.demo', location: 'Harda', joinedAt: past(540), hue: 30, designation: 'Field Sales Manager' },
];

const EMP_SEED: [string, string, string, number][] = [
  ['Amit Verma', 'm1', 'Bawdikheda', 1.25], ['Neha Chouhan', 'm1', 'Bawdikheda', 1.05], ['Rohit Sahu', 'm1', 'Amla', 0.85],
  ['Kavita Malviya', 'm2', 'Betul', 1.15], ['Deepak Rathore', 'm2', 'Multai', 0.95], ['Sunil Dhurve', 'm2', 'Betul', 0.7],
  ['Priya Pawar', 'm3', 'Chhindwara', 1.1], ['Manoj Kushwaha', 'm3', 'Pandhurna', 0.9], ['Arjun Uikey', 'm3', 'Chhindwara', 0.8],
  ['Sneha Soni', 'm4', 'Harda', 1.0], ['Rahul Gour', 'm4', 'Itarsi', 0.9], ['Kiran Lodhi', 'm4', 'Narmadapuram', 0.75],
];

const MONTHS = lastMonths(6);

function metricsFor(factor: number, idx: number): MonthlyMetrics[] {
  return MONTHS.map((month, mi) => {
    const season = 1 + (mi >= 3 ? 0.12 * (mi - 2) : 0); // rabi / wedding season uplift
    const totalCalls = Math.round((180 + rng.int(-25, 30)) * factor * season);
    const successfulCalls = Math.round(totalCalls * (0.62 + rng.next() * 0.14));
    const newEnquiries = Math.round((24 + rng.int(-5, 8)) * factor * season);
    const enquiriesHandled = Math.round(newEnquiries * (0.85 + rng.next() * 0.25));
    const enquiriesConverted = Math.max(1, Math.round(enquiriesHandled * (0.16 + 0.1 * (factor - 0.7) + rng.next() * 0.06)));
    return {
      month,
      totalCalls,
      successfulCalls,
      unansweredCalls: totalCalls - successfulCalls,
      newEnquiries,
      enquiriesHandled,
      enquiriesConverted,
      pendingCases: Math.max(0, enquiriesHandled - enquiriesConverted - rng.int(6, 14)),
      followUpsCompleted: Math.round((40 + rng.int(-6, 12)) * factor * season),
      financeLeads: Math.round((6 + rng.int(-2, 4)) * factor + (idx % 3 === 0 ? 2 : 0)),
      serviceLeads: Math.round((5 + rng.int(-2, 3)) * factor),
    };
  });
}

const phone = () => `+91 ${rng.pick(['9', '8', '7'])}${rng.int(1000, 9999)} ${rng.int(10000, 99999)}`;

export const EMPLOYEES: Employee[] = EMP_SEED.map(([name, managerId, location, f], i) => ({
  id: `e${i + 1}`,
  code: `LWE-${101 + i}`,
  name,
  managerId,
  location,
  phone: phone(),
  email: `${name.split(' ')[0].toLowerCase()}@lovewanshi.demo`,
  status: i === 5 ? 'on-leave' : 'active',
  joinedAt: past(200 + i * 61),
  hue: (i * 47) % 360,
  designation: f > 1.05 ? 'Senior Sales Executive' : 'Sales Executive',
  metrics: metricsFor(f, i),
}));

export const BANKS: Bank[] = [
  { id: 'b1', name: 'State Bank of India', short: 'SBI', branch: 'Betul Main Branch', contactPerson: 'R. K. Deshmukh', phone: '+91 75412 23001', color: '#1f5fb5', rate: '8.85% – 10.5%', products: ['Tractor loan', 'Car loan', 'Gold loan'] },
  { id: 'b2', name: 'Bank of Baroda', short: 'BOB', branch: 'Multai Branch', contactPerson: 'Meena Jaiswal', phone: '+91 75422 30442', color: '#e1601d', rate: '9.15% – 11%', products: ['Tractor loan', 'Car loan', 'Commercial vehicle'] },
  { id: 'b3', name: 'HDFC Bank', short: 'HDFC', branch: 'Chhindwara Branch', contactPerson: 'Abhishek Jain', phone: '+91 71622 44110', color: '#16367a', rate: '9.4% – 12%', products: ['Car loan', 'Commercial vehicle', 'Gold loan'] },
  { id: 'b4', name: 'Mahindra Finance', short: 'MMFSL', branch: 'Betul Office', contactPerson: 'Sanjay Kumbhare', phone: '+91 75412 26780', color: '#c8262c', rate: '10.5% – 14%', products: ['Tractor loan', 'Harvester loan', 'Construction equipment'] },
  { id: 'b5', name: 'Punjab National Bank', short: 'PNB', branch: 'Harda Branch', contactPerson: 'Gurpreet Kaur', phone: '+91 75772 22015', color: '#a3122a', rate: '8.95% – 10.75%', products: ['Tractor loan', 'Kisan credit', 'Gold loan'] },
  { id: 'b6', name: 'Muthoot Finance', short: 'Muthoot', branch: 'Betul Branch', contactPerson: 'Thomas Varghese', phone: '+91 75412 29900', color: '#c08a10', rate: 'from 9.9% p.a.', products: ['Gold loan'] },
];

const CUST_NAMES = [
  'Ram Sharma', 'Mohan Lal Patel', 'Sita Devi Yadav', 'Gopal Raghuvanshi', 'Rakesh Dhakad', 'Santosh Mehra', 'Laxmi Narayan Sahu',
  'Dinesh Kirar', 'Shyam Bihari Pandey', 'Ramesh Chandra Gupta', 'Bhagwan Das Lodhi', 'Kamla Bai Uikey', 'Pradeep Thakur', 'Mukesh Jat',
  'Harish Nagar', 'Anita Parmar', 'Jitendra Malviya', 'Prakash Bhalavi', 'Sunita Rajput', 'Vijay Kushwaha', 'Narendra Panse',
  'Rajendra Dhurve', 'Mahendra Sahu', 'Ajay Barde', 'Om Prakash Gaur', 'Ravi Chouksey', 'Shivam Tiwari', 'Ganesh Pawar', 'Kailash Dongre',
  'Vinod Patidar', 'Lalit Soni', 'Deepika Mishra', 'Ashok Rathore', 'Bhupendra Verma', 'Hemraj Mandloi', 'Chandan Yadav',
  'Rekha Ahirwar', 'Sachin Gadhwal', 'Tulsiram Kawde', 'Neelesh Saraf',
];

const SOURCES: LeadSource[] = ['website', 'walk-in', 'phone', 'whatsapp', 'referral', 'facebook'];
const SOURCE_W = [0.3, 0.22, 0.17, 0.16, 0.1, 0.05];
const weighted = <T,>(items: T[], w: number[]) => {
  const r = rng.next();
  let acc = 0;
  for (let i = 0; i < items.length; i++) { acc += w[i]; if (r <= acc) return items[i]; }
  return items[items.length - 1];
};
const CAT_W: [VehicleCategory, number][] = [['tractor', 0.36], ['car', 0.22], ['pickup', 0.14], ['jcb', 0.1], ['harvester', 0.1], ['matador', 0.08]];
const pickCat = () => weighted(CAT_W.map((c) => c[0]), CAT_W.map((c) => c[1]));

export const CUSTOMERS: Customer[] = CUST_NAMES.map((name, i) => {
  const emp = i === 0 ? EMPLOYEES[0] : rng.pick(EMPLOYEES);
  return {
    id: `c${i + 1}`,
    name,
    phone: i === 0 ? '+91 98260 41537' : phone(),
    email: i % 3 === 0 ? `${name.split(' ')[0].toLowerCase()}.${i}@example.com` : undefined,
    location: i === 0 ? 'Bawdikheda' : rng.pick(LOCATIONS),
    joinedAt: past(i === 0 ? 34 : rng.int(5, 200)),
    source: i === 0 ? 'walk-in' : weighted(SOURCES, SOURCE_W),
    status: i === 0 ? 'active' : rng.pick(['lead', 'active', 'customer', 'customer', 'active', 'inactive'] as const),
    employeeId: emp.id,
    interest: i === 0 ? 'tractor' : pickCat(),
  };
});
export const DEMO_CUSTOMER_ID = 'c2'; // Mohan Lal Patel is the demo customer login
export const DEMO_EMPLOYEE_ID = 'e1'; // Amit Verma
export const DEMO_MANAGER_ID = 'm1'; // Vikram Singh Thakur
export const DEMO_BANK_ID = 'b1'; // SBI

const empById = (id: string) => EMPLOYEES.find((e) => e.id === id)!;
const vehiclesOf = (c: VehicleCategory) => VEHICLES.filter((v) => v.category === c);

const ENQ_MSG: Record<EnquiryType, string[]> = {
  purchase: ['Looking to buy before sowing season.', 'Want best on-road price and exchange offer.', 'Need delivery within 2 weeks.', 'Comparing with another dealer, please share final price.'],
  sell: ['Want to sell my old vehicle, need valuation.', 'Exchange my old tractor against a new one.'],
  finance: ['Need loan for 80% of the vehicle value.', 'Can I get finance on Kisan Credit Card?', 'Want low down payment EMI option.'],
  service: ['Engine overheating, need inspection.', 'Periodic service due.'],
  gold: ['Need gold loan for crop expenses.'],
  general: ['Please call me back with details.', 'Visiting showroom on Sunday.'],
};

function statusForAge(age: number): EnquiryStatus {
  if (age < 3) return weighted(['new', 'contacted', 'negotiation'] as EnquiryStatus[], [0.55, 0.3, 0.15]);
  if (age < 20) return weighted(['contacted', 'negotiation', 'pending', 'converted', 'lost'] as EnquiryStatus[], [0.2, 0.3, 0.25, 0.18, 0.07]);
  return weighted(['pending', 'converted', 'lost', 'negotiation'] as EnquiryStatus[], [0.15, 0.55, 0.2, 0.1]);
}

const enquiries: Enquiry[] = [];
// The scripted Ram Sharma enquiry
const ram = CUSTOMERS[0];
const ramTractor = VEHICLES.find((v) => v.model === '575 DI XP Plus')!;
enquiries.push({
  id: 'ENQ-1001', customerId: ram.id, customerName: ram.name, phone: ram.phone, vehicleId: ramTractor.id, category: 'tractor', type: 'purchase',
  source: 'walk-in', status: 'negotiation', managerId: 'm1', employeeId: 'e1', location: 'Bawdikheda', createdAt: past(12, 11, 20),
  budget: 650000, quotedPrice: 650000, message: 'Interested in Mahindra 575 DI XP Plus. Wants finance and exchange of old tractor.',
});
for (let i = 0; i < 118; i++) {
  const age = Math.floor(Math.pow(rng.next(), 1.6) * 175);
  const cust = rng.pick(CUSTOMERS.slice(1));
  const emp = rng.chance(0.25) ? EMPLOYEES[0] : empById(cust.employeeId);
  const type = weighted(['purchase', 'finance', 'sell', 'service', 'gold', 'general'] as EnquiryType[], [0.55, 0.15, 0.08, 0.1, 0.06, 0.06]);
  const cat = pickCat();
  const v = rng.pick(vehiclesOf(cat));
  const status = statusForAge(age);
  const vehicleRelated = type === 'purchase' || type === 'finance' || type === 'sell';
  enquiries.push({
    id: `ENQ-${1002 + i}`,
    customerId: cust.id,
    customerName: cust.name,
    phone: cust.phone,
    vehicleId: vehicleRelated ? v.id : undefined,
    category: type === 'gold' || type === 'general' ? 'other' : cat,
    type,
    source: weighted(SOURCES, SOURCE_W),
    status,
    managerId: emp.managerId,
    employeeId: emp.id,
    location: cust.location,
    createdAt: past(age, rng.int(9, 18), rng.pick([0, 15, 30, 45])),
    budget: vehicleRelated ? Math.round((v.price * (0.85 + rng.next() * 0.15)) / 5000) * 5000 : undefined,
    quotedPrice: vehicleRelated && status !== 'new' ? Math.round((v.price * (0.93 + rng.next() * 0.06)) / 5000) * 5000 : undefined,
    message: rng.pick(ENQ_MSG[type]),
  });
}
export const ENQUIRIES = enquiries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

// ---------- Follow-ups ----------
const ramNotes = [
  { id: 'n1', text: 'Customer visited showroom. Discussed tractor pricing for Mahindra 575 DI XP Plus. Listed price ₹7,35,000.', by: 'e1', at: past(12, 11, 40) },
  { id: 'n2', text: 'Customer asked about finance — wants 80% loan through SBI. Shared EMI options for 5 years.', by: 'e1', at: past(9, 16, 10) },
  { id: 'n3', text: 'Offered exchange value ₹1,10,000 for his old Swaraj 735. Quoted final price ₹6,50,000 after exchange & festive discount.', by: 'e1', at: past(5, 12, 5), amount: 650000 },
  { id: 'n4', text: 'Customer requested a callback on Monday after discussing with family. Wants decision on free implements (cultivator).', by: 'e1', at: past(3, 17, 30) },
];

const followUps: FollowUp[] = [
  {
    id: 'FU-1', customerId: ram.id, enquiryId: 'ENQ-1001', customerName: ram.name, phone: ram.phone, requirement: 'Tractor purchase — Mahindra 575 DI XP Plus',
    quotedPrice: 650000, employeeId: 'e1', dueAt: daysAgo(0, 11, 0), nextAction: 'Call to confirm booking & finance documents', status: 'scheduled', priority: 'high', notes: ramNotes,
  },
];
const FU_REQ = ['Used Swift VXi purchase', 'JCB 3DX finance', 'Bolero Pik-Up booking', 'Harvester for wheat season', 'Exchange valuation — old tractor', 'Scorpio-N test drive', 'Tractor service reminder', 'Gold loan referral', 'Creta SX price negotiation', 'Force Traveller for school route'];
const FU_ACT = ['Share final on-road quotation', 'Confirm test drive slot', 'Collect KYC documents', 'Follow up on bank approval', 'Invite for showroom visit', 'Confirm down payment'];
const fuSlots: [string, number, number, number][] = [
  // employee, dayOffset (neg = ahead), hour, min
  ['e1', 0, 14, 30], ['e1', 1, 16, 0], ['e1', 2, 12, 0], ['e1', -1, 10, 30], ['e1', -2, 15, 0], ['e1', -4, 11, 30],
  ['e2', 0, 12, 0], ['e2', -1, 17, 0], ['e3', 1, 11, 0], ['e4', 0, 15, 30], ['e4', -3, 10, 0], ['e5', 0, 13, 0], ['e7', 2, 10, 0],
  ['e7', -1, 12, 30], ['e8', 0, 16, 30], ['e10', -2, 11, 0], ['e11', 1, 14, 0], ['e12', 0, 18, 0],
];
fuSlots.forEach(([eid, off, h, m], i) => {
  const pool = CUSTOMERS.filter((c) => c.employeeId === eid);
  const c = pool.length ? pool[i % pool.length] : CUSTOMERS[(i + 3) % CUSTOMERS.length];
  const cc = c.id === ram.id ? CUSTOMERS[1 + i] : c;
  const q = rng.chance(0.7) ? rng.int(5, 30) * 50000 : undefined;
  followUps.push({
    id: `FU-${i + 2}`,
    customerId: cc.id,
    customerName: cc.name,
    phone: cc.phone,
    requirement: FU_REQ[i % FU_REQ.length],
    quotedPrice: q,
    employeeId: eid,
    dueAt: daysAgo(off, h, m),
    nextAction: FU_ACT[i % FU_ACT.length],
    status: off > 3 ? 'completed' : 'scheduled',
    priority: rng.pick(['high', 'medium', 'medium', 'low'] as const),
    notes: [
      { id: `n${i}a`, text: `Customer enquired about ${FU_REQ[i % FU_REQ.length].toLowerCase()}. Shared brochure on WhatsApp.`, by: eid, at: past(off + rng.int(4, 9), 11, 0) },
      ...(q ? [{ id: `n${i}b`, text: `Quoted ${'₹' + q.toLocaleString('en-IN')}. Customer asked for time to arrange down payment.`, by: eid, at: past(off + rng.int(1, 3), 15, 20), amount: q }] : []),
    ],
  });
});
// a couple of completed ones for history
followUps.push(
  { id: 'FU-90', customerId: 'c5', customerName: CUSTOMERS[4].name, phone: CUSTOMERS[4].phone, requirement: 'Sonalika DI 745 delivery', quotedPrice: 545000, employeeId: 'e1', dueAt: past(4, 11, 0), nextAction: 'Delivery handover', status: 'completed', priority: 'medium', notes: [{ id: 'n90', text: 'Delivered tractor. Customer happy.', by: 'e1', at: past(4, 12, 0) }] },
  { id: 'FU-91', customerId: 'c9', customerName: CUSTOMERS[8].name, phone: CUSTOMERS[8].phone, requirement: 'Ertiga CNG quotation', quotedPrice: 1150000, employeeId: 'e1', dueAt: past(6, 16, 0), nextAction: 'Send revised quote', status: 'completed', priority: 'low', notes: [{ id: 'n91', text: 'Revised quote shared.', by: 'e1', at: past(6, 16, 20) }] },
);
export const FOLLOWUPS = followUps;

// ---------- Interactions (timeline) ----------
export const INTERACTIONS: Interaction[] = [
  { id: 'i1', customerId: ram.id, type: 'enquiry', text: 'Walk-in enquiry for Mahindra 575 DI XP Plus', by: 'Amit Verma', at: past(12, 11, 20) },
  { id: 'i2', customerId: ram.id, type: 'visit', text: 'Showroom visit — test drive taken, discussed tractor pricing', by: 'Amit Verma', at: past(12, 11, 40) },
  { id: 'i3', customerId: ram.id, type: 'call', text: 'Customer asked about finance. Shared SBI tractor loan EMI options', by: 'Amit Verma', at: past(9, 16, 10) },
  { id: 'i4', customerId: ram.id, type: 'whatsapp', text: 'Sent brochure, finance checklist and exchange valuation form', by: 'Amit Verma', at: past(8, 10, 5) },
  { id: 'i5', customerId: ram.id, type: 'quote', text: 'Quoted ₹6,50,000 after exchange (₹1,10,000) & festive discount', by: 'Amit Verma', at: past(5, 12, 5), amount: 650000 },
  { id: 'i6', customerId: ram.id, type: 'call', text: 'Customer requested a callback on Monday after family discussion', by: 'Amit Verma', at: past(3, 17, 30) },
  { id: 'i7', customerId: ram.id, type: 'reminder', text: 'Reminder set: Monday 11:00 AM — confirm booking', by: 'Amit Verma', at: past(3, 17, 32) },
];
CUSTOMERS.slice(1).forEach((c, i) => {
  const e = empById(c.employeeId).name;
  INTERACTIONS.push(
    { id: `ix${i}a`, customerId: c.id, type: 'enquiry', text: `Enquiry received via ${c.source}`, by: 'System', at: c.joinedAt },
    { id: `ix${i}b`, customerId: c.id, type: 'call', text: 'Introductory call, requirement captured', by: e, at: past(Math.max(0, Math.round((now().getTime() - new Date(c.joinedAt).getTime()) / 864e5) - 1), 12, 0) },
  );
});

// ---------- Finance applications ----------
const FIN_STATUSES: FinanceStatus[] = ['submitted', 'under-review', 'documents-required', 'approved', 'rejected', 'completed'];
const FLOW: FinanceStatus[] = ['submitted', 'under-review', 'documents-required', 'approved', 'completed'];
const DOCS = ['Aadhaar card', 'PAN card', 'Bank statement (6 months)', 'Income proof / Land records (Khasra-B1)', 'Passport photographs', 'Vehicle quotation'];
const EMPLOYMENT = ['Farmer — 12 acres (wheat, soybean)', 'Farmer — 6 acres + dairy', 'Transport business owner', 'Government teacher', 'Kirana shop owner', 'Contractor — civil works', 'Self-employed — tent house'];

export const FINANCE_APPS: FinanceApplication[] = Array.from({ length: 30 }, (_, i) => {
  const c = i === 0 ? CUSTOMERS[0] : i === 1 ? CUSTOMERS[1] : rng.pick(CUSTOMERS.slice(2));
  const cat = i === 0 ? 'tractor' : i === 1 ? 'car' : pickCat();
  const v = i === 0 ? ramTractor : i === 1 ? VEHICLES.find((x) => x.model === 'Swift VXi')! : rng.pick(vehiclesOf(cat));
  const bank = i === 0 ? BANKS[0] : i < 12 && i % 2 === 0 ? BANKS[0] : rng.pick(BANKS.slice(0, 5));
  const status = i === 0 ? 'under-review' : i === 1 ? 'documents-required' : rng.pick(FIN_STATUSES);
  const age = i === 0 ? 4 : rng.int(1, 120);
  const stepIdx = status === 'rejected' ? 2 : FLOW.indexOf(status);
  const history = FLOW.slice(0, stepIdx + 1).map((s, k) => ({ status: s, at: past(Math.max(0, age - k * 3), 11 + k), by: k === 0 ? 'Website' : bank.contactPerson, note: s === 'documents-required' ? 'Please upload last 6 months bank statement.' : undefined }));
  if (status === 'rejected') history.push({ status: 'rejected', at: past(Math.max(0, age - 9), 15), by: bank.contactPerson, note: 'CIBIL score below policy threshold.' });
  const docsDone = status === 'submitted' ? 2 : status === 'under-review' ? 4 : status === 'documents-required' ? 3 : 6;
  return {
    id: `FIN-${2401 + i}`,
    customerId: c.id,
    customerName: c.name,
    phone: c.phone,
    location: c.location,
    vehicleCategory: v.category,
    vehicleName: vehicleName(v),
    vehiclePrice: i === 0 ? 650000 : v.price,
    loanAmount: i === 0 ? 520000 : Math.round((v.price * (0.6 + rng.next() * 0.25)) / 10000) * 10000,
    bankId: bank.id,
    employment: EMPLOYMENT[i % EMPLOYMENT.length],
    status,
    appliedAt: past(age, 12),
    employeeId: i === 0 ? 'e1' : c.employeeId,
    documents: DOCS.map((name, k) => ({ name, status: k < docsDone ? (k < docsDone - 1 ? 'verified' : 'received') : 'pending' })),
    history,
    notes: [{ by: empById(c.employeeId).name, text: 'Customer documents collected at showroom and forwarded to bank.', at: past(Math.max(0, age - 1), 14) }],
  };
});

// ---------- Service requests ----------
const SERVICE_REQ = ['Periodic service (250 hrs)', 'Engine overheating', 'Hydraulic lift not working', 'Clutch plate replacement', 'Brake adjustment', 'AC not cooling', 'Wheel alignment & balancing', 'Oil change + filter', 'Battery replacement', 'Gearbox noise'];
const SV_STATUS: ServiceRequest['status'][] = ['requested', 'scheduled', 'in-progress', 'completed', 'completed', 'cancelled'];
export const SERVICE_REQUESTS: ServiceRequest[] = Array.from({ length: 18 }, (_, i) => {
  const c = i === 0 ? CUSTOMERS[1] : rng.pick(CUSTOMERS);
  const cat = pickCat();
  const v = rng.pick(vehiclesOf(cat));
  const age = rng.int(0, 60);
  return {
    id: `SRV-${3101 + i}`,
    customerId: c.id,
    customerName: c.name,
    phone: c.phone,
    vehicleType: cat,
    brand: v.brand,
    model: v.model,
    requirement: SERVICE_REQ[i % SERVICE_REQ.length],
    preferredDate: toInputDate(daysAhead(rng.int(-age, 5))),
    location: c.location,
    notes: i % 3 === 0 ? 'Pickup from village requested.' : '',
    status: i === 0 ? 'completed' : age < 4 ? rng.pick(['requested', 'scheduled'] as const) : rng.pick(SV_STATUS),
    createdAt: past(age, 10),
    employeeId: c.employeeId,
    estimate: rng.int(8, 60) * 250,
  };
});

// ---------- Gold loan leads ----------
const GOLD_ST: GoldLead['status'][] = ['new', 'contacted', 'referred', 'disbursed', 'closed'];
export const GOLD_LEADS: GoldLead[] = Array.from({ length: 16 }, (_, i) => {
  const c = rng.pick(CUSTOMERS);
  const grams = rng.int(8, 120);
  return {
    id: `GLD-${4101 + i}`,
    customerId: c.id,
    name: c.name,
    phone: c.phone,
    goldGrams: grams,
    loanAmount: Math.round((grams * 5400) / 1000) * 1000,
    bankId: rng.pick([BANKS[5], BANKS[0], BANKS[2], BANKS[4]]).id,
    location: c.location,
    status: i < 3 ? 'new' : rng.pick(GOLD_ST),
    createdAt: past(i < 3 ? i : rng.int(2, 90), 13),
    employeeId: c.employeeId,
    notes: i % 4 === 0 ? 'Needs funds for crop inputs before rabi sowing.' : undefined,
  };
});

// ---------- Reviews ----------
export const REVIEWS: Review[] = [
  { id: 'r1', name: 'Gopal Raghuvanshi', location: 'Betul', rating: 5, text: 'Bought a Swaraj 744 FE from Lovewanshi. Transparent pricing, quick SBI loan approval and the delivery was done on the promised date. Highly recommended for farmers.', topic: 'purchase', date: past(6), status: 'approved', response: 'Thank you Gopal ji! Wishing you a great rabi season.' },
  { id: 'r2', name: 'Sunita Rajput', location: 'Multai', rating: 5, text: 'Excellent service centre. My Bolero was serviced the same day and they even picked it up from our village.', topic: 'service', date: past(11), status: 'approved' },
  { id: 'r3', name: 'Mukesh Jat', location: 'Harda', rating: 4, text: 'Got a good deal on a used JCB 3DX. Documentation was handled properly. Waiting time at the bank could be faster.', topic: 'purchase', date: past(15), status: 'approved' },
  { id: 'r4', name: 'Ramesh Chandra Gupta', location: 'Chhindwara', rating: 5, text: 'Finance team guided me through the whole process. I got 85% funding on my pickup. Very honest people.', topic: 'finance', date: past(19), status: 'approved', response: 'We are glad we could help, Ramesh ji.' },
  { id: 'r5', name: 'Kamla Bai Uikey', location: 'Amla', rating: 5, text: 'They helped me get a gold loan quickly when I needed money for my daughter’s admission. Polite and respectful staff.', topic: 'gold', date: past(24), status: 'approved' },
  { id: 'r6', name: 'Pradeep Thakur', location: 'Itarsi', rating: 4, text: 'Good collection of new tractors. Test drive experience was smooth. Would like more evening slots on weekends.', topic: 'purchase', date: past(31), status: 'approved' },
  { id: 'r7', name: 'Harish Nagar', location: 'Narmadapuram', rating: 5, text: 'Purchased a Preet 987 harvester. Delivery, training and first service — everything was perfect.', topic: 'purchase', date: past(40), status: 'approved' },
  { id: 'r8', name: 'Anita Parmar', location: 'Sarni', rating: 3, text: 'Car was good but the RC transfer took longer than I expected.', topic: 'purchase', date: past(44), status: 'approved', response: 'Sorry for the delay Anita ji — we have since added a dedicated RTO coordinator.' },
  { id: 'r9', name: 'Vinod Patidar', location: 'Harda', rating: 5, text: 'Best dealer in the region for Mahindra tractors. Fair exchange value for my old tractor.', topic: 'purchase', date: past(2), status: 'pending' },
  { id: 'r10', name: 'Lalit Soni', location: 'Betul', rating: 2, text: 'Called twice for a service appointment but no callback.', topic: 'service', date: past(1), status: 'pending' },
  { id: 'r11', name: 'Anonymous', location: '—', rating: 1, text: 'Spam text with a promotional link removed by moderation.', topic: 'general', date: past(9), status: 'hidden' },
  { id: 'r12', name: 'Shivam Tiwari', location: 'Pandhurna', rating: 5, text: 'Force Traveller for our school route delivered with complete permits. Great after-sales support.', topic: 'purchase', date: past(52), status: 'approved' },
];

// ---------- Notifications ----------
export const NOTIFICATIONS: AppNotification[] = [
  // employee (Amit)
  { id: 'nt1', role: 'employee', userId: 'e1', title: 'Callback today at 11:00 AM', body: 'Call Ram Sharma — Mahindra 575 DI XP Plus, quoted ₹6,50,000.', kind: 'callback', at: past(0, 9, 0), read: false, link: '/app/employee/follow-ups' },
  { id: 'nt2', role: 'employee', userId: 'e1', title: 'New enquiry assigned', body: 'ENQ-1003 assigned to you by Vikram Singh Thakur.', kind: 'enquiry', at: past(0, 8, 45), read: false, link: '/app/employee/enquiries' },
  { id: 'nt3', role: 'employee', userId: 'e1', title: 'Follow-up overdue', body: 'A scheduled follow-up from yesterday is still open.', kind: 'overdue', at: past(1, 18, 0), read: false, link: '/app/employee/follow-ups' },
  { id: 'nt4', role: 'employee', userId: 'e1', title: 'Message from manager', body: 'Vikram: Please push JCB finance leads this week — bank has a special rate.', kind: 'message', at: past(1, 10, 15), read: true },
  // manager (Vikram)
  { id: 'nt10', role: 'manager', userId: 'm1', title: 'New case received', body: 'Walk-in enquiry for John Deere 5050 D at Bawdikheda.', kind: 'enquiry', at: past(0, 9, 10), read: false, link: '/app/manager/cases' },
  { id: 'nt11', role: 'manager', userId: 'm1', title: 'Employee activity', body: 'Amit Verma logged 3 negotiation notes today.', kind: 'activity', at: past(0, 8, 30), read: false },
  { id: 'nt12', role: 'manager', userId: 'm1', title: 'Pending cases need attention', body: '6 cases in your team have had no update for 5+ days.', kind: 'alert', at: past(1, 17, 0), read: true, link: '/app/manager/cases' },
  // owner
  { id: 'nt20', role: 'owner', title: 'New enquiries today', body: '4 new enquiries from website and WhatsApp.', kind: 'enquiry', at: past(0, 9, 15), read: false, link: '/app/owner/enquiries' },
  { id: 'nt21', role: 'owner', title: 'New finance lead', body: 'FIN-2401 · Ram Sharma · ₹5,20,000 tractor loan sent to SBI.', kind: 'finance', at: past(0, 8, 50), read: false, link: '/app/owner/finance' },
  { id: 'nt22', role: 'owner', title: 'Manager activity', body: 'Pooja Raghuvanshi reassigned 3 cases at Betul branch.', kind: 'activity', at: past(1, 16, 30), read: false },
  { id: 'nt23', role: 'owner', title: 'Performance alert', body: 'Sunil Dhurve’s call connect rate dropped below 60% this month.', kind: 'alert', at: past(1, 11, 0), read: true, link: '/app/owner/employees' },
  { id: 'nt24', role: 'owner', title: 'New customer feedback', body: 'Lalit Soni left a 2-star review — awaiting moderation.', kind: 'feedback', at: past(1, 9, 40), read: false, link: '/app/owner/reviews' },
  // bank (SBI)
  { id: 'nt30', role: 'bank', userId: 'b1', title: 'New finance application', body: 'FIN-2401 · Ram Sharma · Tractor loan ₹5,20,000.', kind: 'finance', at: past(0, 8, 50), read: false, link: '/app/bank/applications/FIN-2401' },
  { id: 'nt31', role: 'bank', userId: 'b1', title: 'Application updated', body: 'Dealer uploaded additional documents for FIN-2403.', kind: 'document', at: past(1, 15, 20), read: false, link: '/app/bank/applications' },
  { id: 'nt32', role: 'bank', userId: 'b1', title: 'Document request acknowledged', body: 'Customer will submit land records by Wednesday.', kind: 'document', at: past(2, 12, 0), read: true },
  // customer (Mohan Lal Patel)
  { id: 'nt40', role: 'customer', userId: 'c2', title: 'Finance application update', body: 'HDFC Bank needs your 6-month bank statement.', kind: 'finance', at: past(0, 9, 5), read: false, link: '/app/customer/finance' },
  { id: 'nt41', role: 'customer', userId: 'c2', title: 'Service completed', body: 'Your vehicle service SRV-3101 is complete. Share your feedback!', kind: 'service', at: past(2, 17, 0), read: false, link: '/app/customer/reviews' },
  { id: 'nt42', role: 'customer', userId: 'c2', title: 'Price drop on a saved vehicle', body: 'Maruti Suzuki Swift VXi is now ₹5,45,000.', kind: 'alert', at: past(3, 10, 0), read: true, link: '/vehicle/v011' },
];

// ---------- Activity log ----------
export const ACTIVITY: ActivityLog[] = [
  { id: 'a1', actor: 'Amit Verma', role: 'employee', action: 'added negotiation note for', target: 'Ram Sharma', at: past(3, 17, 30) },
  { id: 'a2', actor: 'Vikram Singh Thakur', role: 'manager', action: 'assigned enquiry ENQ-1003 to', target: 'Amit Verma', at: past(0, 8, 45) },
  { id: 'a3', actor: 'System', role: 'system', action: 'received website enquiry from', target: 'Shivam Tiwari', at: past(0, 8, 20) },
  { id: 'a4', actor: 'SBI (R. K. Deshmukh)', role: 'bank', action: 'moved FIN-2401 to Under review for', target: 'Ram Sharma', at: past(1, 15, 0) },
  { id: 'a5', actor: 'Kavita Malviya', role: 'employee', action: 'marked enquiry converted for', target: 'Mahendra Sahu', at: past(1, 13, 10) },
  { id: 'a6', actor: 'Pooja Raghuvanshi', role: 'manager', action: 'reassigned 3 cases to', target: 'Deepak Rathore', at: past(1, 16, 30) },
  { id: 'a7', actor: 'Proprietor (Demo)', role: 'owner', action: 'approved review from', target: 'Gopal Raghuvanshi', at: past(2, 10, 0) },
  { id: 'a8', actor: 'Priya Pawar', role: 'employee', action: 'created service request for', target: 'Ravi Chouksey', at: past(2, 12, 40) },
  { id: 'a9', actor: 'Proprietor (Demo)', role: 'owner', action: 'added vehicle', target: 'Mahindra 575 DI XP Plus', at: past(3, 9, 30) },
  { id: 'a10', actor: 'Sneha Soni', role: 'employee', action: 'referred gold loan lead for', target: 'Kailash Dongre', at: past(3, 14, 15) },
  { id: 'a11', actor: 'HDFC (Abhishek Jain)', role: 'bank', action: 'requested documents for', target: 'Mohan Lal Patel', at: past(0, 9, 5) },
  { id: 'a12', actor: 'Anil Patel', role: 'manager', action: 'approved discount ₹15,000 for', target: 'Rakesh Dhakad', at: past(4, 11, 50) },
];

// ---------- Daily activity (demo records — no real call tracking) ----------
export const DAILY_ACTIVITY: DailyActivity[] = EMPLOYEES.flatMap((e, ei) =>
  Array.from({ length: 14 }, (_, d) => {
    const f = Number(EMP_SEED[ei][3]);
    const calls = d === 0 ? Math.round(4 * f) : Math.round((7 + rng.int(-2, 4)) * f);
    return {
      date: past(d),
      employeeId: e.id,
      calls,
      connected: Math.round(calls * (0.6 + rng.next() * 0.2)),
      enquiries: rng.int(0, 3),
      followUps: rng.int(1, 5),
      visits: rng.int(0, 2),
    };
  }),
);

// ---------- Business performance (monthly, demo) ----------
export const MONTHLY_BUSINESS = MONTHS.map((m, i) => ({
  month: m,
  revenue: [1.42, 1.18, 1.36, 1.71, 2.05, 2.38][i] * 1e7,
  unitsSold: [21, 17, 20, 26, 31, 36][i],
}));
