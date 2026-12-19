-- =====================================================================
-- Lovewanshi Enterprises & Auto Dealer — core schema (Phase 2 backend)
-- Mirrors src/types/index.ts so the Phase 1 UI can be wired 1:1.
-- =====================================================================

-- ---------- Enums ----------
create type public.app_role as enum ('owner', 'manager', 'employee', 'bank', 'customer');
create type public.vehicle_category as enum ('tractor', 'car', 'matador', 'pickup', 'jcb', 'harvester');
create type public.vehicle_condition as enum ('new', 'used');
create type public.vehicle_status as enum ('available', 'reserved', 'sold');
create type public.lead_source as enum ('website', 'walk-in', 'phone', 'whatsapp', 'referral', 'facebook');
create type public.enquiry_type as enum ('purchase', 'sell', 'finance', 'service', 'gold', 'general');
create type public.enquiry_status as enum ('new', 'contacted', 'negotiation', 'pending', 'converted', 'lost');
create type public.customer_status as enum ('lead', 'active', 'customer', 'inactive');
create type public.employee_status as enum ('active', 'on-leave', 'inactive');
create type public.follow_up_status as enum ('scheduled', 'completed', 'rescheduled');
create type public.priority_level as enum ('high', 'medium', 'low');
create type public.interaction_type as enum ('call', 'visit', 'note', 'quote', 'whatsapp', 'status', 'reminder', 'enquiry');
create type public.finance_status as enum ('submitted', 'under-review', 'documents-required', 'approved', 'rejected', 'completed');
create type public.document_status as enum ('pending', 'received', 'verified');
create type public.service_status as enum ('requested', 'scheduled', 'in-progress', 'completed', 'cancelled');
create type public.gold_status as enum ('new', 'contacted', 'referred', 'disbursed', 'closed');
create type public.review_status as enum ('pending', 'approved', 'hidden');
create type public.review_topic as enum ('purchase', 'service', 'finance', 'gold', 'general');
create type public.notification_kind as enum ('enquiry', 'callback', 'overdue', 'message', 'finance', 'feedback', 'alert', 'activity', 'document', 'service');

-- Human-readable reference numbers (ENQ-1001, FIN-2401 …)
create sequence public.enquiry_ref_seq start 1001;
create sequence public.finance_ref_seq start 2401;
create sequence public.service_ref_seq start 3101;
create sequence public.gold_ref_seq start 4101;
create sequence public.employee_code_seq start 101;

-- ---------- People & partners ----------
create table public.managers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  email text,
  location text not null,
  designation text not null default 'Branch Manager',
  hue smallint not null default 215,
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('LWE-' || nextval('public.employee_code_seq')),
  manager_id uuid not null references public.managers (id) on delete restrict,
  name text not null,
  phone text not null,
  email text,
  location text not null,
  designation text not null default 'Sales Executive',
  status public.employee_status not null default 'active',
  hue smallint not null default 200,
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index on public.employees (manager_id);

create table public.banks (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  short_name text not null,
  branch text not null,
  contact_person text not null,
  phone text not null,
  color text not null default '#1d2e53',
  rate text not null,
  products text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null unique,               -- normalised: last 10 digits
  email text,
  location text not null default 'Bawdikheda',
  source public.lead_source not null default 'website',
  status public.customer_status not null default 'lead',
  employee_id uuid references public.employees (id) on delete set null,
  interest text not null default 'tractor',  -- vehicle category, or 'service' | 'gold' | 'finance'
  joined_at timestamptz not null default now(),
  constraint customers_phone_format check (phone ~ '^[6-9][0-9]{9}$')
);
create index on public.customers (employee_id);

-- Login accounts (one per auth user). Role links point at the matching record.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null default 'customer',
  full_name text,
  phone text,
  email text,
  manager_id uuid references public.managers (id) on delete set null,
  employee_id uuid references public.employees (id) on delete set null,
  bank_id uuid references public.banks (id) on delete set null,
  customer_id uuid references public.customers (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint profiles_role_link check (
    (role = 'owner')
    or (role = 'manager' and manager_id is not null)
    or (role = 'employee' and employee_id is not null)
    or (role = 'bank' and bank_id is not null)
    or (role = 'customer')
  )
);

-- ---------- Inventory ----------
create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  stock_code text unique,
  brand text not null,
  model text not null,
  category public.vehicle_category not null,
  condition public.vehicle_condition not null,
  year smallint not null check (year between 1980 and 2100),
  price integer not null check (price > 0),
  location text not null,
  fuel text not null default 'Diesel',
  power text,
  transmission text,
  usage text,
  owners smallint not null default 0,
  color text not null default '#c8262c',
  specs jsonb not null default '{}',
  description text not null default '',
  photo_urls text[] not null default '{}',
  featured boolean not null default false,
  finance_available boolean not null default true,
  status public.vehicle_status not null default 'available',
  listed_at timestamptz not null default now()
);
create index on public.vehicles (category, condition, status);

create table public.saved_vehicles (
  customer_id uuid not null references public.customers (id) on delete cascade,
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (customer_id, vehicle_id)
);

-- ---------- CRM ----------
create table public.enquiries (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default ('ENQ-' || nextval('public.enquiry_ref_seq')),
  customer_id uuid not null references public.customers (id) on delete cascade,
  vehicle_id uuid references public.vehicles (id) on delete set null,
  category text not null default 'other',
  type public.enquiry_type not null,
  source public.lead_source not null default 'website',
  status public.enquiry_status not null default 'new',
  manager_id uuid references public.managers (id) on delete set null,
  employee_id uuid references public.employees (id) on delete set null,
  location text not null,
  budget integer,
  quoted_price integer,
  message text not null default '',
  created_at timestamptz not null default now()
);
create index on public.enquiries (employee_id, status);
create index on public.enquiries (manager_id);
create index on public.enquiries (customer_id);
create index on public.enquiries (created_at desc);

create table public.follow_ups (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  enquiry_id uuid references public.enquiries (id) on delete set null,
  employee_id uuid not null references public.employees (id) on delete cascade,
  requirement text not null,
  quoted_price integer,
  due_at timestamptz not null,
  next_action text not null,
  status public.follow_up_status not null default 'scheduled',
  priority public.priority_level not null default 'medium',
  created_at timestamptz not null default now()
);
create index on public.follow_ups (employee_id, due_at);

create table public.negotiation_notes (
  id uuid primary key default gen_random_uuid(),
  follow_up_id uuid not null references public.follow_ups (id) on delete cascade,
  employee_id uuid references public.employees (id) on delete set null,
  text text not null,
  amount integer,
  created_at timestamptz not null default now()
);
create index on public.negotiation_notes (follow_up_id);

create table public.interactions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  type public.interaction_type not null,
  text text not null,
  by_name text not null,
  amount integer,
  created_at timestamptz not null default now()
);
create index on public.interactions (customer_id, created_at desc);

-- ---------- Finance ----------
create table public.finance_applications (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default ('FIN-' || nextval('public.finance_ref_seq')),
  customer_id uuid not null references public.customers (id) on delete cascade,
  bank_id uuid not null references public.banks (id) on delete restrict,
  employee_id uuid references public.employees (id) on delete set null,
  vehicle_category public.vehicle_category not null,
  vehicle_name text not null,
  vehicle_price integer not null check (vehicle_price > 0),
  loan_amount integer not null check (loan_amount > 0),
  employment text not null,
  location text not null,
  info text,
  status public.finance_status not null default 'submitted',
  applied_at timestamptz not null default now(),
  constraint loan_within_price check (loan_amount <= vehicle_price)
);
create index on public.finance_applications (bank_id, status);
create index on public.finance_applications (employee_id);
create index on public.finance_applications (customer_id);

create table public.finance_documents (
  application_id uuid not null references public.finance_applications (id) on delete cascade,
  name text not null,
  status public.document_status not null default 'pending',
  file_path text,
  updated_at timestamptz not null default now(),
  primary key (application_id, name)
);

create table public.finance_status_history (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.finance_applications (id) on delete cascade,
  status public.finance_status not null,
  by_name text not null,
  note text,
  created_at timestamptz not null default now()
);
create index on public.finance_status_history (application_id, created_at);

create table public.finance_notes (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.finance_applications (id) on delete cascade,
  by_name text not null,
  text text not null,
  created_at timestamptz not null default now()
);
create index on public.finance_notes (application_id, created_at);

-- ---------- Service centre & gold loan ----------
create table public.service_requests (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default ('SRV-' || nextval('public.service_ref_seq')),
  customer_id uuid not null references public.customers (id) on delete cascade,
  employee_id uuid references public.employees (id) on delete set null,
  vehicle_type public.vehicle_category not null,
  brand text not null,
  model text not null,
  requirement text not null,
  preferred_date date not null,
  location text not null,
  notes text not null default '',
  estimate integer,
  status public.service_status not null default 'requested',
  created_at timestamptz not null default now()
);
create index on public.service_requests (employee_id, status);

create table public.gold_leads (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default ('GLD-' || nextval('public.gold_ref_seq')),
  customer_id uuid not null references public.customers (id) on delete cascade,
  employee_id uuid references public.employees (id) on delete set null,
  bank_id uuid not null references public.banks (id) on delete restrict,
  gold_grams numeric(8, 2) not null check (gold_grams > 0),
  loan_amount integer not null check (loan_amount > 0),
  location text not null,
  notes text,
  status public.gold_status not null default 'new',
  created_at timestamptz not null default now()
);

-- ---------- Reviews, notifications, audit ----------
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers (id) on delete set null,
  name text not null,
  location text not null,
  rating smallint not null check (rating between 1 and 5),
  text text not null check (char_length(text) >= 15),
  topic public.review_topic not null default 'general',
  status public.review_status not null default 'pending',
  response text,
  created_at timestamptz not null default now()
);
create index on public.reviews (status, created_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_role public.app_role not null,
  recipient_id uuid,   -- manager / employee / bank / customer id; null = everyone with that role
  title text not null,
  body text not null,
  kind public.notification_kind not null,
  link text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.notifications (recipient_role, recipient_id, created_at desc);

create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor text not null,
  actor_role text not null,
  action text not null,
  target text not null,
  created_at timestamptz not null default now()
);
create index on public.activity_logs (created_at desc);

-- ---------- Performance (demo records until call tracking is connected) ----------
create table public.employee_monthly_metrics (
  employee_id uuid not null references public.employees (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  total_calls integer not null default 0,
  successful_calls integer not null default 0,
  unanswered_calls integer not null default 0,
  new_enquiries integer not null default 0,
  enquiries_handled integer not null default 0,
  enquiries_converted integer not null default 0,
  pending_cases integer not null default 0,
  follow_ups_completed integer not null default 0,
  finance_leads integer not null default 0,
  service_leads integer not null default 0,
  primary key (employee_id, month)
);

create table public.employee_daily_activity (
  employee_id uuid not null references public.employees (id) on delete cascade,
  day date not null,
  calls integer not null default 0,
  connected integer not null default 0,
  enquiries integer not null default 0,
  follow_ups integer not null default 0,
  visits integer not null default 0,
  primary key (employee_id, day)
);

create table public.business_monthly (
  month date primary key check (extract(day from month) = 1),
  revenue bigint not null,
  units_sold integer not null
);

create table public.settings (
  id boolean primary key default true check (id),
  business_name text not null default 'Lovewanshi Enterprises and Auto Dealer',
  phone text not null default '',
  whatsapp text not null default '',
  email text not null default '',
  address text not null default 'Main Road, Bawdikheda, Madhya Pradesh, India',
  auto_assign boolean not null default true,
  review_invites boolean not null default true,
  overdue_alerts boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.settings (id) values (true);
