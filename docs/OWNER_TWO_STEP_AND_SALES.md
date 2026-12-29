# Two-step login for the owner, and the sales list

**Status, 28 December 2026:** live. Both database files are applied, `staff-admin` and `whatsapp` are updated, and the website is published. The table below is kept as a record of what each part needed.

## 1. What each part needs

| Part | Needs | Until then |
|---|---|---|
| Two-step login on the website (Settings → Two-step login, and the code page) | Publishing the website. TOTP must be on in Supabase → Authentication → Multi-Factor (it is by default) | Password only, as today |
| The database insists on the code | `supabase/proposed/20261228000028_owner_two_step.sql` | The website asks for the code, but someone technical with the password could still reach the data directly |
| Staff and WhatsApp administration insist on the code | Deploying `staff-admin` and `whatsapp` | Same as above |
| Sales list | `supabase/proposed/20261228000029_sales_list.sql` | The menu shows no Sales page, and "Record a sale" adds to the monthly total as today |

The parts can go live in any order. Two-step login should be switched on by the owner **after** all of the first three are live.

## 2. Two-step login

- It uses an authenticator app. No SMS, no cost.
- Only accounts that set it up are affected. Applying the files locks nobody out.
- `private.second_step_ok()` is added to nine existing helper functions (`is_owner`, `is_staff`, `my_profile_role`, …). Every rule for staff data already asks these helpers, so no rule changes.
- **Lost phone:** use the second phone. If both are lost, remove the entry under Supabase → Authentication → Users → the owner → Multi-Factor, then log in with the password and set it up again. Whoever can open the Supabase dashboard can do this, so protect that account too.
- When the phone used for the current login is removed, the website asks for a code from the other phone.

## 3. Sales list

- New table `public.sales`. Only the owner can read it; managers, employees, finance partners, customers and visitors cannot. (Since 29 December 2026 file `…31` lets managers see and record sales of the own team, and employees their own; see `OFFICE_FEATURES.md`, section 6.)
- Nobody can write to it directly. `save_sale()` and `cancel_sale()` check the values and are owner-only.
- Saving a sale also adds it to `business_monthly` and marks the vehicle as sold, in one step. A corrected price or date, or a cancellation, corrects the month too.
- Sales are never deleted, only cancelled with a reason.
- Sales made before exist only as monthly totals. They can be typed in with "already in the monthly figures" ticked, so they are not counted twice.
- "Received so far" is one amount per sale, not a list of single payments.

## 4. Undoing it

`supabase/proposed/rollback/` has one file for each. The one for the sales list stops while the list contains sales.

## 5. Tests

- `npm run test:db`: sections 8 and 9, plus rollback and second application.
- `npm run test:staff`: the two Edge Functions with and without the code.
- Local copy of Supabase (Postgres 17, Auth and REST in their official images, invented accounts): set-up, wrong code, second phone, second device, password-only access, new password, removing phones, and the whole sales page in a browser. Also with the two files rolled back, which is the live database's state today.
