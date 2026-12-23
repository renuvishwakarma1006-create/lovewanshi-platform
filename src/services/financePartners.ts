// Banking & finance partners — Supabase data layer (migration 20261223000009_finance_partners.sql).
// The public reads only public.finance_directory(), which returns verified, published information.
import { supabase } from '@/lib/supabase';
import { errMessage as baseErr } from '@/services/serviceCentre';

export { useAsync } from '@/services/serviceCentre';

// ---------------------------------------------------------------- constants
export const FIN_CATEGORIES = [
  { id: 'tractor', label: 'Tractors', hi: 'ट्रैक्टर' },
  { id: 'car', label: 'Cars & four-wheelers', hi: 'कार और चार-पहिया' },
  { id: 'harvester', label: 'Harvesters', hi: 'हार्वेस्टर' },
  { id: 'jcb', label: 'JCB & construction equipment', hi: 'जेसीबी और निर्माण उपकरण' },
  { id: 'pickup', label: 'Pickups', hi: 'पिकअप' },
  { id: 'matador', label: 'Matador & commercial vehicles', hi: 'मेटाडोर और कमर्शियल वाहन' },
  { id: 'commercial', label: 'Other eligible commercial vehicles', hi: 'अन्य कमर्शियल वाहन' },
] as const;
export type FinCategory = (typeof FIN_CATEGORIES)[number]['id'];
export const PRODUCT_CATEGORIES: { id: string; label: string }[] = [
  ...FIN_CATEGORIES.map((c) => ({ id: c.id as string, label: c.label })),
  { id: 'two-wheeler', label: 'Two-wheelers' }, { id: 'three-wheeler', label: 'Three-wheelers' }, { id: 'gold', label: 'Gold loan' },
  { id: 'business', label: 'Business / MSME' }, { id: 'loan-against-vehicle', label: 'Loan against vehicle' }, { id: 'other', label: 'Other' },
];
export const catLabel = (id: string) => PRODUCT_CATEGORIES.find((c) => c.id === id)?.label ?? id;
/** inventory vehicle category → finance category */
export const inventoryToFin = (c: string): FinCategory => (['tractor', 'car', 'harvester', 'jcb', 'pickup', 'matador'].includes(c) ? (c as FinCategory) : 'commercial');

export const COMPANY_TYPES: { id: string; label: string; short: string }[] = [
  { id: 'private_bank', label: 'Private sector bank', short: 'Bank' }, { id: 'public_bank', label: 'Public sector bank', short: 'Bank' },
  { id: 'small_finance_bank', label: 'Small finance bank', short: 'Bank' }, { id: 'nbfc', label: 'NBFC', short: 'NBFC' },
  { id: 'finance_company', label: 'Finance company', short: 'Finance company' }, { id: 'unverified', label: 'To be verified', short: 'To be verified' },
];
export const typeLabel = (t: string) => COMPANY_TYPES.find((x) => x.id === t)?.label ?? t;
export const isBankType = (t: string) => ['private_bank', 'public_bank', 'small_finance_bank'].includes(t);

export const VERIFICATION_STEPS = [
  { id: 'unverified', label: 'Unverified' }, { id: 'information_pending', label: 'Information pending' }, { id: 'official_verified', label: 'Official information verified' },
  { id: 'partnership_confirmed', label: 'Partnership confirmed' }, { id: 'published', label: 'Published' },
] as const;
export type VerificationStatus = (typeof VERIFICATION_STEPS)[number]['id'];

export const ENQUIRY_STATUSES = [
  { id: 'new', label: 'New', tone: 'blue' }, { id: 'under-review', label: 'Under Review', tone: 'gold' }, { id: 'assigned', label: 'Assigned', tone: 'navy' },
  { id: 'contacted', label: 'Contacted', tone: 'navy' }, { id: 'documents-pending', label: 'Documents Pending', tone: 'amber' }, { id: 'submitted-to-lender', label: 'Submitted to Lender', tone: 'violet' },
  { id: 'lender-review', label: 'Under Lender Review', tone: 'violet' }, { id: 'approved', label: 'Approved by Lender', tone: 'green' }, { id: 'rejected', label: 'Rejected by Lender', tone: 'red' },
  { id: 'disbursed', label: 'Disbursed', tone: 'teal' }, { id: 'closed', label: 'Closed', tone: 'gray' },
] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number]['id'];
export const enquiryStatusLabel = (s: string) => ENQUIRY_STATUSES.find((x) => x.id === s)?.label ?? s;
export const enquiryTone = (s: string) => (ENQUIRY_STATUSES.find((x) => x.id === s)?.tone ?? 'gray') as 'blue' | 'gold' | 'navy' | 'amber' | 'violet' | 'green' | 'red' | 'teal' | 'gray';
export const PARTNER_STATUSES: EnquiryStatus[] = ['documents-pending', 'lender-review', 'approved', 'rejected', 'disbursed'];
export const OPEN_ENQUIRY: EnquiryStatus[] = ['new', 'under-review', 'assigned', 'contacted', 'documents-pending', 'submitted-to-lender', 'lender-review', 'approved'];
export const EMPLOYMENT_TYPES = [
  { id: 'farmer', label: 'Farmer / agriculture' }, { id: 'salaried', label: 'Salaried' }, { id: 'self-employed', label: 'Self-employed professional' },
  { id: 'business', label: 'Business owner' }, { id: 'transporter', label: 'Transporter / fleet owner' }, { id: 'contractor', label: 'Contractor' }, { id: 'other', label: 'Other' },
];
export const INDIAN_STATES = ['Madhya Pradesh', 'Maharashtra', 'Chhattisgarh', 'Gujarat', 'Rajasthan', 'Uttar Pradesh', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Goa',
  'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Sikkim', 'Tamil Nadu', 'Telangana',
  'Tripura', 'Uttarakhand', 'West Bengal', 'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Puducherry', 'Chandigarh', 'Other'];

export const DISCLAIMER = 'LOVEWANSHI ENTERPRISES AND AUTO DEALER facilitates finance enquiries and customer assistance through its listed banking and financial partners. Loan approval, interest rates, eligibility, loan amount, tenure, fees and other conditions are determined independently by the respective lender. Displayed information is indicative and subject to confirmation from the lender. Submission of an enquiry does not constitute loan approval or a lending commitment.';
export const GENERAL_DOCUMENTS = ['Identity proof', 'Address proof', 'PAN', 'Bank statements', 'Income or business proof', 'Vehicle quotation', 'Vehicle documents (for used vehicles)', 'Other lender-specific documents'];

// ---------------------------------------------------------------- public directory
export interface DirectoryProduct {
  id: string; product_name: string; vehicle_category: string; new_or_used: 'new' | 'used' | 'both' | 'na'; product_description: string | null; eligibility: string | null;
  interest_rate_min: number | null; interest_rate_max: number | null; interest_rate_type: string | null; loan_amount_min: number | null; loan_amount_max: number | null;
  max_funding_pct: number | null; min_tenure_months: number | null; maximum_tenure_months: number | null; processing_fee_pct: number | null; processing_fee_amount: number | null;
  documentation_charges: number | null; foreclosure_terms: string | null; other_charges: string | null; official_product_url: string | null;
  available_through_lovewanshi: boolean; last_verified_at: string | null;
}
export interface DirectoryPartner {
  id: string; slug: string; display_name: string; legal_name: string | null; company_type: string; logo_url: string | null; official_website: string | null;
  official_contact_url: string | null; customer_support_url: string | null; info_verified: boolean; official_partner: boolean; description: string | null;
  eligibility: { customer_categories?: string; business?: string; age?: string; credit?: string; locations?: string } | null; last_verified_at: string | null;
  categories: FinCategory[]; products: DirectoryProduct[]; documents: { document_name: string; notes: string | null }[];
}
let dirPromise: Promise<DirectoryPartner[]> | null = null;
export function loadDirectory(force = false): Promise<DirectoryPartner[]> {
  if (!dirPromise || force) {
    dirPromise = (async () => {
      const { data, error } = await supabase.rpc('finance_directory', { p_slug: null });
      if (error) throw error;
      return (data ?? []) as DirectoryPartner[];
    })();
    dirPromise.catch(() => { dirPromise = null; });
  }
  return dirPromise;
}
export const invalidateDirectory = () => { dirPromise = null; };
/** Partners the owner has confirmed and enabled for this vehicle category. */
export const partnersForCategory = (list: DirectoryPartner[], cat: FinCategory) => list.filter((p) => p.categories.includes(cat));
export const initials = (name: string) => name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
export const rateText = (p: Pick<DirectoryProduct, 'interest_rate_min' | 'interest_rate_max'>) =>
  p.interest_rate_min === null && p.interest_rate_max === null ? null
    : p.interest_rate_min !== null && p.interest_rate_max !== null && p.interest_rate_min !== p.interest_rate_max ? `${+p.interest_rate_min}% – ${+p.interest_rate_max}% p.a.`
      : `${+(p.interest_rate_min ?? p.interest_rate_max)!}% p.a.`;
export const money = (n: number | null | undefined) => (n === null || n === undefined ? null : `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`);
export const tenureText = (min: number | null, max: number | null) => (max === null ? null : min ? `${min}–${max} months` : `Up to ${max} months`);

export function errMessage(e: unknown) {
  const m = (e as { message?: string })?.message ?? '';
  if (/finance_partners_slug_key/.test(m)) return 'Another partner already uses this web address (slug).';
  if (/official_product_url is not null and last_verified_at/.test(m) || /finance_partner_products_check3/.test(m)) return 'A product can be marked verified only with its official product URL and the verification date.';
  if (/official_website_check|official_contact_url_check|customer_support_url_check|official_product_url_check/.test(m)) return 'Web addresses must start with https://';
  if (/enabled or owner_confirmed|vehicle_categories_check/.test(m)) return 'A category can be shown on vehicle pages only after you confirm it is available through LOVEWANSHI.';
  return baseErr(e);
}

// ---------------------------------------------------------------- enquiries
export interface EnquiryInput {
  name: string; phone: string; email?: string; city: string; state: string; vehicle_category: FinCategory; vehicle_condition: 'new' | 'used'; vehicle_id?: string;
  vehicle_description: string; vehicle_price: number; loan_amount: number; partner_ids: string[]; recommend_partners: boolean; employment_type: string; requirements?: string; consent: boolean;
}
export async function submitEnquiry(e: EnquiryInput): Promise<string> {
  const { data, error } = await supabase.rpc('submit_finance_enquiry', { p: e });
  if (error) throw error;
  return data as string;
}

export interface Enquiry {
  id: string; ref: string; customer_id: string; employee_id: string | null; name: string; phone: string; email: string | null; city: string; state: string;
  vehicle_category: FinCategory; vehicle_condition: 'new' | 'used'; vehicle_id: string | null; vehicle_description: string; vehicle_price: number; loan_amount: number;
  recommend_partners: boolean; employment_type: string; requirements: string | null; consent: boolean; consent_text: string; consent_at: string; status: EnquiryStatus;
  created_at: string; updated_at: string;
}
export interface Assignment { id: string; enquiry_id: string; partner_id: string; active: boolean; lender_reference: string | null; note: string | null; assigned_by: string | null; assigned_at: string; withdrawn_at: string | null }
export interface HistoryRow { id: string; enquiry_id: string; from_status: EnquiryStatus | null; to_status: EnquiryStatus | null; note: string | null; partner_id: string | null; actor: string | null; actor_role: string | null; visible_to_customer: boolean; created_at: string }
export interface EnquiryDoc { id: string; enquiry_id: string; label: string; note: string | null; status: 'requested' | 'uploaded' | 'accepted' | 'rejected'; storage_path: string | null; file_name: string | null; requested_by: string | null; uploaded_at: string | null; reviewed_by: string | null; created_at: string }
export interface PartnerRow {
  id: string; slug: string; display_name: string; legal_name: string; short_name: string | null; aliases: string[]; company_type: string; logo_url: string | null; logo_authorized: boolean;
  description: string | null; official_website: string | null; official_contact_url: string | null; customer_support_url: string | null; identity_confirmed: boolean;
  verification_status: VerificationStatus; partnership_status: 'not_confirmed' | 'confirmed' | 'ended'; public_visibility: boolean; last_verified_at: string | null;
  eligibility_customer_categories: string | null; eligibility_business: string | null; eligibility_age: string | null; eligibility_credit: string | null; eligibility_locations: string | null;
  internal_notes: string | null; sort: number; created_at: string; updated_at: string;
}
const num = <T extends object>(r: T, keys: (keyof T)[]) => { const o = { ...r }; keys.forEach((k) => { if (o[k] !== null && o[k] !== undefined) (o as Record<string, unknown>)[k as string] = Number(o[k]); }); return o; };

export async function fetchEnquiryBoard() {
  const [e, a, p, emp] = await Promise.all([
    supabase.from('finance_enquiries').select('*').order('created_at', { ascending: false }).limit(3000),
    supabase.from('finance_enquiry_assignments').select('*'),
    supabase.from('finance_partners').select('id, display_name, slug').order('sort'),
    supabase.from('employees').select('id, name, code, status, manager_id').order('name'),
  ]);
  if (e.error) throw e.error;
  return {
    enquiries: (e.data as Enquiry[]).map((x) => num(x, ['vehicle_price', 'loan_amount'])),
    assignments: (a.data ?? []) as Assignment[],
    partners: (p.data ?? []) as { id: string; display_name: string; slug: string }[],
    employees: (emp.data ?? []) as { id: string; name: string; code: string; status: string; manager_id: string | null }[],
  };
}
export async function fetchEnquiry(id: string) {
  const [e, pref, a, h, d] = await Promise.all([
    supabase.from('finance_enquiries').select('*').eq('id', id).maybeSingle(),
    supabase.from('finance_enquiry_preferences').select('partner_id').eq('enquiry_id', id),
    supabase.from('finance_enquiry_assignments').select('*').eq('enquiry_id', id).order('assigned_at'),
    supabase.from('finance_enquiry_status_history').select('*').eq('enquiry_id', id).order('created_at'),
    supabase.from('finance_enquiry_documents').select('*').eq('enquiry_id', id).order('created_at'),
  ]);
  if (e.error) throw e.error;
  if (!e.data) throw new Error('This enquiry was not found, or you do not have access to it.');
  return {
    enquiry: num(e.data as Enquiry, ['vehicle_price', 'loan_amount']), preferences: (pref.data ?? []).map((x) => x.partner_id as string),
    assignments: (a.data ?? []) as Assignment[], history: (h.data ?? []) as HistoryRow[], documents: (d.data ?? []) as EnquiryDoc[],
  };
}
const rpc = async (fn: string, args: Record<string, unknown>) => { const { data, error } = await supabase.rpc(fn, args); if (error) throw error; return data; };
export const setEnquiryStatus = (id: string, status: EnquiryStatus, note?: string) => rpc('set_finance_enquiry_status', { p_enquiry: id, p_status: status, p_note: note || null });
export const assignEnquiry = (id: string, partner: string, note?: string) => rpc('assign_finance_enquiry', { p_enquiry: id, p_partner: partner, p_note: note || null });
export const withdrawAssignment = (id: string, partner: string, note?: string) => rpc('withdraw_finance_assignment', { p_enquiry: id, p_partner: partner, p_note: note || null });
export const addEnquiryNote = (id: string, note: string, visible: boolean) => rpc('add_finance_enquiry_note', { p_enquiry: id, p_note: note, p_visible: visible });
export async function setEnquiryEmployee(id: string, employeeId: string | null) { const { error } = await supabase.from('finance_enquiries').update({ employee_id: employeeId }).eq('id', id); if (error) throw error; }
export async function setLenderReference(assignmentId: string, ref: string) { const { error } = await supabase.from('finance_enquiry_assignments').update({ lender_reference: ref || null }).eq('id', assignmentId); if (error) throw error; }
export async function requestDocument(enquiryId: string, label: string, note: string, requestedBy: string) {
  const { error } = await supabase.from('finance_enquiry_documents').insert({ enquiry_id: enquiryId, label, note: note || null, requested_by: requestedBy });
  if (error) throw error;
}
export async function reviewDocument(id: string, status: 'accepted' | 'rejected', note?: string) {
  const { error } = await supabase.from('finance_enquiry_documents').update({ status, note: note || null }).eq('id', id);
  if (error) throw error;
}
export async function uploadDocument(doc: EnquiryDoc, file: File) {
  if (!/^(application\/pdf|image\/(jpeg|png|webp))$/.test(file.type)) throw new Error('Upload a PDF, JPG, PNG or WebP file');
  if (file.size > 10 * 1024 * 1024) throw new Error('Files must be 10 MB or smaller');
  const ext = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${doc.enquiry_id}/${doc.id}/${crypto.randomUUID()}.${ext}`;
  const up = await supabase.storage.from('finance-documents').upload(path, file, { contentType: file.type });
  if (up.error) throw up.error;
  await rpc('attach_finance_document', { p_document: doc.id, p_path: path, p_file_name: file.name.slice(0, 150) });
}
export async function documentUrl(path: string) {
  const { data, error } = await supabase.storage.from('finance-documents').createSignedUrl(path, 60 * 10);
  if (error) throw error;
  return data.signedUrl;
}

// ---------------------------------------------------------------- owner: partners
export interface ProductRow {
  id: string; partner_id: string; product_name: string; vehicle_category: string; new_or_used: string; product_description: string | null; eligibility: string | null;
  interest_rate_min: number | null; interest_rate_max: number | null; interest_rate_type: string | null; loan_amount_min: number | null; loan_amount_max: number | null;
  max_funding_pct: number | null; min_tenure_months: number | null; maximum_tenure_months: number | null; processing_fee_pct: number | null; processing_fee_amount: number | null;
  documentation_charges: number | null; foreclosure_terms: string | null; other_charges: string | null; official_product_url: string | null; source_note: string | null;
  official_status: 'pending' | 'verified' | 'not_offered'; lovewanshi_status: 'pending' | 'confirmed' | 'not_available'; public_visible: boolean; last_verified_at: string | null; verified_by: string | null; sort: number;
}
export interface CategoryRow { partner_id: string; vehicle_category: FinCategory; advertised: boolean; owner_confirmed: boolean; enabled: boolean; notes: string | null; confirmed_at: string | null; confirmed_by: string | null }
export interface DocRow { id: string; partner_id: string; product_id: string | null; document_name: string; notes: string | null; official_verified: boolean; sort: number }
export interface ContactRow { id: string; partner_id: string; name: string; designation: string | null; branch: string | null; phone: string | null; email: string | null; is_primary: boolean; notes: string | null }
export interface MemberRow { id: string; partner_id: string; profile_id: string; member_role: 'partner_admin' | 'partner_staff'; active: boolean; added_by: string | null; created_at: string; profile?: { full_name: string | null; email: string | null } }
export interface MemberRequest { id: string; partner_id: string; name: string; email: string; member_role: string; status: string; requested_by: string | null; created_at: string }
export interface VerificationRow { id: string; partner_id: string; from_status: string | null; to_status: string; note: string | null; evidence_url: string | null; actor: string | null; created_at: string }

export async function fetchPartners(): Promise<PartnerRow[]> {
  const { data, error } = await supabase.from('finance_partners').select('*').order('sort').order('display_name');
  if (error) throw error;
  return data as PartnerRow[];
}
export async function fetchPartnerBundle(id: string) {
  const [p, pr, c, d, ct, m, v, rq] = await Promise.all([
    supabase.from('finance_partners').select('*').eq('id', id).maybeSingle(),
    supabase.from('finance_partner_products').select('*').eq('partner_id', id).order('sort'),
    supabase.from('finance_partner_vehicle_categories').select('*').eq('partner_id', id),
    supabase.from('finance_partner_documents').select('*').eq('partner_id', id).order('sort'),
    supabase.from('finance_partner_contacts').select('*').eq('partner_id', id).order('is_primary', { ascending: false }),
    supabase.from('finance_partner_members').select('*, profile:profiles(full_name, email)').eq('partner_id', id).order('created_at'),
    supabase.from('finance_partner_verifications').select('*').eq('partner_id', id).order('created_at', { ascending: false }),
    supabase.from('finance_partner_member_requests').select('*').eq('partner_id', id).order('created_at', { ascending: false }),
  ]);
  if (p.error) throw p.error;
  if (!p.data) throw new Error('Partner not found');
  const numKeys: (keyof ProductRow)[] = ['interest_rate_min', 'interest_rate_max', 'loan_amount_min', 'loan_amount_max', 'max_funding_pct', 'processing_fee_pct', 'processing_fee_amount', 'documentation_charges'];
  return {
    partner: p.data as PartnerRow, products: ((pr.data ?? []) as ProductRow[]).map((x) => num(x, numKeys)), categories: (c.data ?? []) as CategoryRow[],
    documents: (d.data ?? []) as DocRow[], contacts: (ct.data ?? []) as ContactRow[], members: (m.data ?? []) as MemberRow[],
    verifications: (v.data ?? []) as VerificationRow[], requests: (rq.data ?? []) as MemberRequest[],
  };
}
type Writable = 'finance_partners' | 'finance_partner_products' | 'finance_partner_documents' | 'finance_partner_contacts';
export async function save(table: Writable, row: Record<string, unknown>) {
  const { id, ...rest } = row as { id?: string } & Record<string, unknown>;
  const r = id ? await supabase.from(table).update(rest).eq('id', id).select().single() : await supabase.from(table).insert(rest).select().single();
  if (r.error) throw r.error;
  invalidateDirectory();
  return r.data as Record<string, unknown>;
}
export async function remove(table: Writable, id: string) { const { error } = await supabase.from(table).delete().eq('id', id); if (error) throw error; invalidateDirectory(); }
export async function saveCategory(row: Omit<CategoryRow, 'confirmed_at' | 'confirmed_by'> & { confirmed_by?: string }) {
  const { error } = await supabase.from('finance_partner_vehicle_categories').upsert({ ...row, confirmed_at: row.owner_confirmed ? new Date().toISOString() : null, updated_at: new Date().toISOString() });
  if (error) throw error;
  invalidateDirectory();
}
export const setVerification = (id: string, status: VerificationStatus, note: string, evidence: string) => rpc('set_partner_verification', { p_partner: id, p_status: status, p_note: note || null, p_evidence_url: evidence || null }).then((x) => { invalidateDirectory(); return x; });
export const linkMember = (partner: string, email: string, role: string) => rpc('link_partner_member', { p_partner: partner, p_email: email, p_role: role });
export const setMember = (member: string, role: string, active: boolean) => rpc('set_partner_member', { p_member: member, p_role: role, p_active: active });
export const requestMember = (name: string, email: string, role: string) => rpc('request_partner_member', { p_name: name, p_email: email, p_role: role });
export const declineMemberRequest = (id: string) => rpc('decline_partner_member_request', { p_request: id });
export async function uploadLogo(file: File) {
  if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) throw new Error('Use a PNG, JPG, WebP or SVG logo');
  if (file.size > 2 * 1024 * 1024) throw new Error('Logos must be 2 MB or smaller');
  const ext = file.type === 'image/svg+xml' ? 'svg' : file.type.split('/')[1].replace('jpeg', 'jpg');
  const path = `partner-logos/${crypto.randomUUID()}.${ext}`;
  // catalog-media accepts jpg/png/webp only; svg is rejected there with a clear message
  const { error } = await supabase.storage.from('catalog-media').upload(path, file, { contentType: file.type });
  if (error) throw new Error(/mime/i.test(error.message) ? 'Use a PNG, JPG or WebP logo' : error.message);
  return supabase.storage.from('catalog-media').getPublicUrl(path).data.publicUrl;
}

// ---------------------------------------------------------------- RC limits
export interface RcSummary { account_id: string; partner_id: string; partner_name: string; account_name: string; account_number_last4: string | null; status: string; valid_from: string | null; valid_to: string | null; sanctioned_limit: number; utilized: number; available: number; pending_drawdowns: number; receivables: number; overdue: number; pending_settlements: number }
export interface RcTx { id: string; account_id: string; kind: 'drawdown' | 'repayment'; parent_id: string | null; amount: number; reference: string | null; enquiry_id: string | null; value_date: string; due_date: string | null; status: 'pending' | 'approved' | 'rejected'; requested_by: string | null; requested_by_name: string | null; requested_side: 'dealer' | 'partner'; decided_by_name: string | null; decided_at: string | null; note: string | null; created_at: string }
export interface RcSettlement { id: string; account_id: string; drawdown_id: string; amount: number; requested_side: 'dealer' | 'partner'; requested_by: string | null; requested_by_name: string | null; status: string; decided_by_name: string | null; decided_at: string | null; note: string | null; decision_note: string | null; created_at: string }
export interface AuditRow { id: number; table_name: string; row_id: string | null; partner_id: string | null; action: string; actor_name: string | null; old_data: Record<string, unknown> | null; new_data: Record<string, unknown> | null; created_at: string }
export async function fetchRc() {
  const [s, t, r] = await Promise.all([
    supabase.rpc('rc_summary'),
    supabase.from('rc_transactions').select('*').order('created_at', { ascending: false }).limit(2000),
    supabase.from('rc_settlement_requests').select('*').order('created_at', { ascending: false }).limit(1000),
  ]);
  if (s.error) throw s.error;
  const n = (x: number | string) => Number(x);
  return {
    accounts: (s.data as RcSummary[]).map((a) => ({ ...a, sanctioned_limit: n(a.sanctioned_limit), utilized: n(a.utilized), available: n(a.available), pending_drawdowns: n(a.pending_drawdowns), receivables: n(a.receivables), overdue: n(a.overdue), pending_settlements: n(a.pending_settlements) })),
    transactions: ((t.data ?? []) as RcTx[]).map((x) => ({ ...x, amount: n(x.amount) })),
    settlements: ((r.data ?? []) as RcSettlement[]).map((x) => ({ ...x, amount: n(x.amount) })),
  };
}
/** Outstanding on each approved drawdown = amount − approved repayments against it. */
export const outstanding = (tx: RcTx[], drawdown: RcTx) => drawdown.amount - tx.filter((t) => t.parent_id === drawdown.id && t.status === 'approved').reduce((a, t) => a + t.amount, 0);
export const rcSaveAccount = (a: { id?: string; partner_id: string; name: string; last4: string; limit: number; from: string | null; to: string | null; status: string; notes: string | null }) =>
  rpc('rc_save_account', { p_id: a.id ?? null, p_partner: a.partner_id, p_name: a.name, p_last4: a.last4, p_limit: a.limit, p_from: a.from, p_to: a.to, p_status: a.status, p_notes: a.notes });
export const rcRequestDrawdown = (account: string, amount: number, reference: string, due: string | null, note: string) => rpc('rc_request_drawdown', { p_account: account, p_amount: amount, p_reference: reference, p_due: due, p_enquiry: null, p_note: note });
export const rcDecideDrawdown = (tx: string, approve: boolean, note: string) => rpc('rc_decide_drawdown', { p_tx: tx, p_approve: approve, p_note: note || null });
export const rcRequestSettlement = (drawdown: string, amount: number, note: string) => rpc('rc_request_settlement', { p_drawdown: drawdown, p_amount: amount, p_note: note || null });
export const rcDecideSettlement = (req: string, approve: boolean, note: string) => rpc('rc_decide_settlement', { p_request: req, p_approve: approve, p_note: note || null });
export async function fetchAudit(limit = 300): Promise<AuditRow[]> {
  const { data, error } = await supabase.from('finance_audit_log').select('*').order('created_at', { ascending: false }).limit(limit);
  if (error) throw error;
  return data as AuditRow[];
}
export async function fetchMyMembership() {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  const { data } = await supabase.from('finance_partner_members').select('*').eq('profile_id', u.user.id).maybeSingle();
  return data as MemberRow | null;
}
