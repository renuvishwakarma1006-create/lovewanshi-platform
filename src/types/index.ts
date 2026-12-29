/**
 * Domain types shared by the whole frontend.
 * Phase 2: these mirror the planned database tables, so API responses can be
 * mapped 1:1 into the store without touching UI components.
 */

export type Role = 'owner' | 'manager' | 'employee' | 'bank' | 'customer';

export type VehicleCategory = 'tractor' | 'car' | 'matador' | 'pickup' | 'jcb' | 'harvester';
export type Condition = 'new' | 'used';

export interface Vehicle {
  id: string;
  brand: string;
  model: string;
  category: VehicleCategory;
  condition: Condition;
  year: number;
  price: number;
  location: string;
  fuel: string;
  power: string;
  transmission: string;
  usage: string; // "1,200 hrs" or "42,000 km"
  owners: number;
  color: string; // paint colour used by the illustration
  specs: Record<string, string>;
  description: string;
  featured: boolean;
  financeAvailable: boolean;
  listedAt: string;
  status: 'available' | 'reserved' | 'sold';
  /** uploaded photos (public URLs); the first is the cover. Empty: the illustration is shown. */
  photos?: string[];
}

export interface Manager {
  id: string;
  name: string;
  phone: string;
  email: string;
  location: string;
  joinedAt: string;
  hue: number;
  designation: string;
  /** permanent Staff ID, e.g. MGR-001 */
  code?: string;
  /** manages the same team as this manager; null: own team only; undefined: the database does not have this yet */
  teamWith?: string | null;
}

export interface MonthlyMetrics {
  month: string; // YYYY-MM
  totalCalls: number;
  successfulCalls: number;
  unansweredCalls: number;
  newEnquiries: number;
  enquiriesHandled: number;
  enquiriesConverted: number;
  pendingCases: number;
  followUpsCompleted: number;
  financeLeads: number;
  serviceLeads: number;
}

/** One finance enquiry, whichever list it is stored in (the current finance enquiries or the older applications), for counts and reports. */
export interface FinanceLead {
  id: string;
  customerId: string;
  employeeId: string;
  partnerIds: string[];
  status: string; // a status id from ENQUIRY_STATUSES (src/services/financePartners.ts)
  loanAmount: number;
  createdAt: string;
}

export interface Employee {
  id: string;
  code: string;
  name: string;
  managerId: string;
  location: string;
  phone: string;
  email: string;
  status: 'active' | 'on-leave' | 'inactive';
  joinedAt: string;
  hue: number;
  designation: string;
  metrics: MonthlyMetrics[];
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  location: string;
  joinedAt: string;
  source: LeadSource;
  status: 'lead' | 'active' | 'customer' | 'inactive';
  employeeId: string;
  interest: VehicleCategory | 'service' | 'gold' | 'finance';
  fatherName?: string;
  /** house number, street or landmark */
  address?: string;
  village?: string;
  tehsil?: string;
  district?: string;
  state?: string;
  pincode?: string;
  /** anything else the team wrote down about the customer */
  otherDetails?: string;
}

export type LeadSource = 'website' | 'walk-in' | 'phone' | 'whatsapp' | 'referral' | 'facebook';
export type EnquiryType = 'purchase' | 'sell' | 'finance' | 'service' | 'gold' | 'general';
export type EnquiryStatus = 'new' | 'contacted' | 'negotiation' | 'pending' | 'converted' | 'lost';

export interface Enquiry {
  id: string;
  customerId: string;
  customerName: string;
  phone: string;
  vehicleId?: string;
  category: VehicleCategory | 'other';
  type: EnquiryType;
  source: LeadSource;
  status: EnquiryStatus;
  managerId: string;
  employeeId: string;
  location: string;
  createdAt: string;
  budget?: number;
  quotedPrice?: number;
  message: string;
  /** the day the customer said they will come, decide or pay (YYYY-MM-DD) */
  promisedOn?: string;
}

export interface NegotiationNote {
  id: string;
  text: string;
  by: string; // employee id
  at: string;
  amount?: number;
}

export interface FollowUp {
  id: string;
  customerId: string;
  enquiryId?: string;
  customerName: string;
  phone: string;
  requirement: string;
  quotedPrice?: number;
  employeeId: string;
  dueAt: string;
  nextAction: string;
  status: 'scheduled' | 'completed' | 'rescheduled';
  priority: 'high' | 'medium' | 'low';
  notes: NegotiationNote[];
}

export type InteractionType = 'call' | 'visit' | 'note' | 'quote' | 'whatsapp' | 'status' | 'reminder' | 'enquiry';
export interface Interaction {
  id: string;
  customerId: string;
  type: InteractionType;
  text: string;
  by: string; // display name
  at: string;
  amount?: number;
}

export interface Bank {
  id: string;
  /** the owner has confirmed a partnership with this lender (only these are named on public pages) */
  official?: boolean;
  name: string;
  short: string;
  branch: string;
  contactPerson: string;
  phone: string;
  color: string;
  rate: string;
  products: string[];
}

export type FinanceStatus = 'submitted' | 'under-review' | 'documents-required' | 'approved' | 'rejected' | 'completed';
export interface FinanceApplication {
  id: string;
  customerId?: string;
  customerName: string;
  phone: string;
  location: string;
  vehicleCategory: VehicleCategory;
  vehicleName: string;
  vehiclePrice: number;
  loanAmount: number;
  bankId: string;
  employment: string;
  status: FinanceStatus;
  appliedAt: string;
  employeeId: string;
  documents: { name: string; status: 'pending' | 'received' | 'verified' }[];
  history: { status: FinanceStatus; at: string; by: string; note?: string }[];
  notes: { by: string; text: string; at: string }[];
  info?: string;
}

export type ServiceStatus = 'requested' | 'scheduled' | 'in-progress' | 'completed' | 'cancelled';
export interface ServiceRequest {
  id: string;
  customerId?: string;
  customerName: string;
  phone: string;
  vehicleType: VehicleCategory;
  brand: string;
  model: string;
  requirement: string;
  preferredDate: string;
  location: string;
  notes: string;
  status: ServiceStatus;
  createdAt: string;
  employeeId: string;
  estimate?: number;
}

export type GoldStatus = 'new' | 'contacted' | 'referred' | 'disbursed' | 'closed';
export interface GoldLead {
  id: string;
  customerId?: string;
  name: string;
  phone: string;
  goldGrams: number;
  loanAmount: number;
  bankId: string;
  location: string;
  status: GoldStatus;
  createdAt: string;
  employeeId: string;
  notes?: string;
}

export interface Review {
  id: string;
  name: string;
  location: string;
  rating: number;
  text: string;
  topic: 'purchase' | 'service' | 'finance' | 'gold' | 'general';
  date: string;
  status: 'pending' | 'approved' | 'hidden';
  response?: string;
  customerId?: string;
}

export interface AppNotification {
  id: string;
  role: Role;
  userId?: string;
  title: string;
  body: string;
  kind: 'enquiry' | 'callback' | 'overdue' | 'message' | 'finance' | 'feedback' | 'alert' | 'activity' | 'document' | 'service';
  at: string;
  read: boolean;
  link?: string;
}

export interface ActivityLog {
  id: string;
  actor: string;
  role: Role | 'system';
  action: string;
  target: string;
  at: string;
}

export interface DailyActivity {
  date: string;
  employeeId: string;
  calls: number;
  connected: number;
  enquiries: number;
  followUps: number;
  visits: number;
}

export interface Session {
  role: Role;
  userId: string;
  name: string;
  phone?: string;
  email?: string;
  method: 'otp' | 'google' | 'email';
  /** Live staff accounts: permanent Staff ID such as OWN-001, MGR-001, EMP-001 */
  staffCode?: string;
  /** Live accounts only */
  avatarUrl?: string;
  dateOfBirth?: string;
  phoneVerified?: boolean;
  emailVerified?: boolean;
  authUserId?: string;
}
