# Database (Supabase / Postgres)

Supabase project: **lovewanshi-platform** (`hmvigwwbphxphrhbyjxn`). The four migrations below are already applied there. The database holds starter vehicle listings, six bank partners and one `settings` row (`starter_catalog.sql`). There are no customers or staff yet.

| File | What it does |
|---|---|
| `migrations/…0001_core_schema.sql` | 24 tables and enums that mirror `src/types`, plus reference numbers (ENQ-1001, FIN-2401, SRV-3101, GLD-4101, LWE-101) |
| `migrations/…0002_security_and_rpcs.sql` | Row-level security on every table, the role helper functions, the signup trigger, the finance-status trigger and the public form RPCs |
| `migrations/…0003_hardening.sql` | Indexes on foreign keys, one SELECT policy per table, and the finance-status RPC limited to signed-in users |
| `migrations/…0004_bank_sees_applicants.sql` | Lets a bank partner see the applicant and dealer executive on its own applications |
| `starter_catalog.sql` | Sample vehicle listings and bank partners for the live site. It only inserts when the tables are empty. Rebuild it with `npm run db:starter:generate` |
| `seed.sql` | Optional **fictional** demo data, the same records the Phase 1 frontend shows. Do not run it on the live database. |

## Who sees what (row-level security)

| Role | Can see |
|---|---|
| owner | everything |
| manager | their team's employees, customers, enquiries, follow-ups, finance and service records |
| employee | only the records assigned to them |
| bank | only the finance applications sent to that bank, plus the applicant and dealer executive on each one |
| customer | their own enquiries, applications, service requests, reviews and notifications |
| anonymous visitor | vehicles, banks, approved reviews and contact settings; they can submit forms but can't read any CRM data |

Only the owner can change a user's role or account link. A database trigger enforces this.

## Website forms → RPCs

Visitors don't write to tables directly. The forms call these functions, which:

- check the input
- find the customer by mobile number, or create a new one assigned to the least-busy active employee at that location
- notify the owner, the employee and the manager
- write the activity log

The functions:

- `submit_enquiry(p_name, p_phone, p_type, p_message, p_vehicle_id?, p_location?, p_budget?)` → `'ENQ-…'`
- `submit_finance_application(p_name, p_phone, p_vehicle_category, p_vehicle_name, p_vehicle_price, p_loan_amount, p_bank_id, p_employment, p_location?, p_info?)` → `'FIN-…'`
- `submit_service_request(p_name, p_phone, p_vehicle_type, p_brand, p_model, p_requirement, p_preferred_date, p_location?, p_notes?)` → `'SRV-…'`
- `submit_gold_lead(p_name, p_phone, p_gold_grams, p_loan_amount, p_bank_id, p_location?)` → `'GLD-…'`
- `submit_review(p_name, p_location, p_rating, p_text, p_topic?)` → review id (saved as pending)

Signed-in staff use one more function: `update_finance_status(p_application_id, p_status, p_note?)`. Only the owner or the assigned bank can call it. Each status change adds a history row and notifies the customer.

## Accounts

Every new login gets a `profiles` row with the `customer` role. If the phone number matches an existing customer, the profile is linked to that customer automatically.

To make someone the owner, run this in the Supabase SQL editor after they sign up:

```sql
update public.profiles set role = 'owner' where email = 'owner@example.com';  -- or: where phone = '9XXXXXXXXX'
```

Staff accounts work the same way. First create the manager, employee or bank record, then link it to the person's profile, for example:

```sql
update public.profiles set role = 'employee', employee_id = '<employees.id>' where phone = '9XXXXXXXXX';
```

## Demo data (optional, for a separate demo or staging project)

```bash
npm run db:seed:generate   # rebuilds supabase/seed.sql with dates anchored to today (IST)
```

Then paste `supabase/seed.sql` into the SQL editor of a **demo** project. It deletes the CRM tables before inserting. It refuses to run if staff accounts are linked to those records.
