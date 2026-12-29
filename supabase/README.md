# Database (Supabase / Postgres)

Supabase project: **lovewanshi-platform** (`hmvigwwbphxphrhbyjxn`). Every migration in `migrations/` is applied there, in file-name order. Each file starts with a comment explaining what it changes.

`proposed/` holds changes prepared for the owner's approval. The first lines of each file say whether it is **applied** or not. See [docs/DATABASE_MIGRATION_REVIEW.md](../docs/DATABASE_MIGRATION_REVIEW.md).

There is no demo data. The database holds the vehicle listings (32 starter examples loaded at launch, to be replaced with real stock), the finance-partner directory, the service catalogue, the `settings` row and the nine fixed staff slots (`MGR-001` and `EMP-001` … `EMP-007`, plus `OWN-001` for the owner), with no accounts until they are activated.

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
- stop repeats and unusually many requests (`private.form_gate`)
- find the customer, or create a new one assigned to the least-busy active employee at that location. A signed-in customer uses the record of their own account; a visitor uses the office record with that mobile number
- notify the owner, the employee and the manager
- write the activity log

The functions:

- `submit_enquiry(p_name, p_phone, p_type, p_message, p_vehicle_id?, p_location?, p_budget?)` → `'ENQ-…'`
- `submit_finance_enquiry(p)` → the enquiry reference
- `submit_service_request(p_name, p_phone, p_vehicle_type, p_brand, p_model, p_requirement, p_preferred_date, p_location?, p_notes?)` → `'SRV-…'`
- `submit_gold_lead(p_name, p_phone, p_gold_grams, p_loan_amount, p_bank_id, p_location, p_consent, p_consent_text, p_privacy_version)` → `'GLD-…'`
- `submit_review(p_name, p_location, p_rating, p_text, p_topic?)` → review id (saved as pending)

Signed-in staff use one more function: `update_finance_status(p_application_id, p_status, p_note?)`. Only the owner or the assigned bank can call it. Each status change adds a history row and notifies the customer.

## Accounts

Every new account gets a `profiles` row with the `customer` role (trigger `private.handle_new_user`). Customers sign up with email and password.

Staff accounts use fixed Staff IDs: `OWN-001`, `MGR-001` and `EMP-001` … `EMP-007`.
- The manager and employee records already exist with these codes. They have no login until the owner activates them in **Owner → Staff accounts**.
- That page calls the owner-only `staff-admin` Edge Function, which creates the Supabase Auth user with the password the owner typed and links it to the record.
- Staff log in at `/staff-login` through the `staff-auth` Edge Function.

To make the owner account, the owner signs up on the website with their own email and password, then runs:

```sql
select private.assign_owner('owner@example.com');
```

Do not set roles by hand with `update profiles …`. Use Staff accounts, so the Staff ID, the account link and the account status stay consistent.
