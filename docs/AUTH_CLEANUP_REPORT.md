# Authentication upgrade: database audit and cleanup report

Date: 24 Dec 2026 · Supabase project `hmvigwwbphxphrhbyjxn`

## 1. What was inspected

- **Tables (57):** columns, foreign keys, indexes, triggers and RLS policies for every table in `public`. RLS is on for every table.
- **Functions:** all functions in `public` and `private`, with how many triggers, other functions and policies use each one.
- **Storage:** 4 buckets — `avatars` (public), `catalog-media` (public), `booking-photos` (private), `finance-documents` (private). They held 0 objects.
- **Auth:** `auth.users` 0, `auth.identities` 0, `auth.sessions` 0, `public.profiles` 0.
- **Business data:**
  - 32 vehicles, 13 finance partners, 50 partner products, 45 service catalogue items.
  - Customers, enquiries and reviews: 0.
  - Employees and managers: 0 before this upgrade.
- **App dependencies:** each table and RPC was searched for in the frontend (`src/`) and the Edge Functions.

## 2. Findings

| Area | Finding |
|---|---|
| Duplicate auth tables | **None.** Supabase Auth (`auth.users`) is the only identity store. `public.profiles` is the only profile and role table. |
| Duplicate role systems | **None.** There is one `app_role` enum on `profiles.role`. Staff IDs were missing, so `profiles.staff_code` was added rather than a new table. |
| Unused login columns | **None** in the database. `profiles.phone_verified` is kept: it protects verified numbers and links customer records. |
| Demo auth data | **None** in the database (0 users). The frontend's browser-only demo mode was later removed entirely (24 Dec 2026). |
| Legacy finance tables (`finance_applications`, `finance_documents`, `finance_notes`, `finance_status_history`) | **Still used** by the live app (`src/services/live.ts`, `AppStore.tsx`). Kept. |
| `service_track_attempts` (RLS on, no policies) | Intentional. Only security-definer functions write to it, for rate limiting. Kept. |
| `public.rls_auto_enable()` (advisor warning) | Supabase's own event-trigger function. A call through the API has no effect, but the permission is still open (see `docs/FINAL_PRODUCTION_READINESS_REPORT.md`, section 3). |

## 3. Changes (version-controlled migrations)

### `20261224000010_staff_authentication.sql`

**Reused:**
- `auth.users` with Supabase password hashing.
- `public.profiles` for roles and account links.
- `public.managers` and `public.employees` (manager-to-employee assignment).
- The existing RLS helpers and the profile guard trigger.

**Added:**
- `profiles.staff_code`: unique, format-checked, permanent.
- `profiles.is_active`.
- A partial unique index allowing only one owner.
- `managers.code`, plus a format check on `employees.code`.
- The fixed slots `MGR-001` and `EMP-001…EMP-007` (records only, no logins).
- `staff_login_attempts`, for login rate limiting. RLS is on and there are no policies, so only the Edge Function can use it.
- `private.is_owner_or_manager()`.
- `private.assign_owner(email)`: one-time, SQL-editor-only.
- `public.staff_revoke_sessions(uuid)`: service role only.
- Guard triggers on `employees` and `managers`.

**Changed:**
- Every RLS helper now requires `is_active`.
- The profile guard also protects `staff_code` and `is_active`, and blocks self role changes and self-deactivation.
- New-user trigger: the internal staff sign-in addresses are reserved.

**Policies replaced, not removed** (same tables, now owner-or-manager, as agreed):
- vehicles
- service catalogue tables
- spare parts tables
- finance-partner information tables and catalogue images
- business reports (read-only for managers)

Publishing, verification and portal access for finance partners stay owner-only, enforced by a guard trigger.

**Policies removed:**

| Policy | Reason |
|---|---|
| `owner or team manager inserts employees` | Replaced by `owner inserts employees`. Only the owner creates staff. |
| `managers update stock` on `spare_parts` | Redundant: the new manager policies cover it. |
| `owner inserts / updates / deletes` on the catalogue and partner tables | Replaced by the `owner or manager …` policies above. |

### `20261224000011_staff_account_status_sync.sql`

`profiles.is_active` is the one switch for each account. Turning it off:
- blocks sign-in (`banned_until`)
- deletes all sessions and refresh tokens
- keeps `employees.status` in step, in both directions

## 4. Removed from the frontend

Phone-OTP and Google sign-in were removed from the login, sign-up, recovery and profile pages, together with their now-unused helpers in `authKit.tsx`:
- `CountrySelect`, `OtpInput`, `GoogleButton`, `OrDivider`
- phone formatting helpers
- the provider-settings loader

The brief asked for email and password only for customers.

## 5. Nothing destructive

- No table was dropped.
- No customer or business record was deleted.
- No column was removed.

The only changes were added columns, added objects and replaced policies, all recorded in the migration files above. When the changes were made, the database held no user, profile or customer rows, so there was no personal data to back up. The previous policy definitions remain in earlier migrations (`20261219000002_security_and_rpcs.sql`, `20261223000008_service_centre.sql`, `20261223000009_finance_partners.sql`) and can be restored from there.

## 6. Fixes found by end-to-end testing (24 Dec 2026)

- `20261224000012_staff_signin_address_fix.sql`: the reserved-address check in the new-user trigger also blocked the owner's `staff-admin` function, because Supabase Auth stores app_metadata after inserting the user. The check was removed. Staff sign-in addresses now contain a random part, so they cannot be guessed or pre-registered, and nobody can verify an address on that internal domain.
- `20261224000013_staff_auth_summary.sql`: one service-role-only call returns all staff sign-in details, so the Staff accounts list no longer looks up each account separately.
- Frontend:
  - **Logout:** clears the saved session immediately and ends it on the server, so a reload straight after logging out cannot restore it.
  - **Reset links:** a link that lands on any page now opens "Choose a new password".
  - **Staff accounts rows:** update as soon as an action succeeds.

All temporary test accounts (`OWN-901`, `MGR-901`, `EMP-901`, `EMP-902` and two customers on the reserved `.test` domain) were removed afterwards, along with their sessions, tokens, customers, follow-ups, activity-log rows and login-attempt rows. The database returned to its pre-test state, and the nine permanent IDs were never used.
