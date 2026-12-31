# Security, December 2026

**Live since 29 December 2026**, approved by the owner. Tested before with invented people on a local copy.

## Website (no database change)

| Change | Where |
|---|---|
| The content security policy is enforced on every page; it only reported before. Other websites cannot show ours inside a frame | `vercel.json`, checked by `tests/seo.test.mjs` |
| Camera, microphone, location and payment functions of the browser are switched off for the website | `vercel.json` |
| Dashboards log out by themselves: after 1 hour without use on a computer, 12 hours on a phone, with a question one minute before. Customers stay signed in | `src/lib/idle.ts`, `src/components/IdleGuard.tsx` |
| Owner page **Security**: two-step login, sign-ins of the last 30 days, wrong passwords, paused Staff IDs, "Lost phone" | `src/pages/owner/Security.tsx` |
| Owner page **My profile**: change the password (at least 10 characters), log out of all devices | `src/pages/shared/LiveAccount.tsx` |
| Managers and employees can switch on two-step login in **My profile** | same file |
| Links that open the login page lead only to pages of this website afterwards | `src/pages/auth/live/authKit.tsx` |
| The RC statement prints without a script in the new window | `src/components/rc/RcScreens.tsx` |

## Edge Functions

| Function | Change |
|---|---|
| `staff-auth` | Counts wrong passwords by the address the platform sees. When they cannot be counted, nobody signs in. Answers only our own website |
| `staff-admin` | New route `reset-two-step` for a lost phone (owner only, written to the activity log). Answers only our own website |
| `whatsapp` | Incoming messages are saved only with a valid signature from Meta, so the App Secret is needed before WhatsApp is used. Deactivated staff are refused |

`SITE_ORIGINS` (optional function setting) replaces the list of allowed website addresses, separated by commas.

## Database: `20261229000033_security_hardening.sql`

1. Visitors keep "read" on the 12 catalogue tables; every other table right of visitors is removed. Signed-in people lose only rights that no access rule used. New tables start closed.
2. Nobody adds rows by hand to the unused table `finance_applications`.
3. Taking back a change of the sanctioned RC limit needs the "manage limits" right (point M3 of the readiness report).
4. `security_overview()` for the page Security, and a message to the owner after 5 wrong passwords.
5. The limit per internet connection for website forms is on: 30 requests an hour, 120 a day.
6. Sign-in history of staff is kept for 180 days.

No customer, enquiry, sale, finance or RC row changes. Undo: `supabase/proposed/rollback/20261229000033_security_hardening.sql`.

## Second full check, 31 December 2026

Database file `20261231000044_close_unused_doors.sql`: visitors run only the four helper functions the public pages need, a new function is closed until a file opens it, and the list of the public photo folder is only for the owner and managers. `tests/db/security.test.mjs` fails when a function is opened by accident. The website tests also check the packages for known weaknesses, on every change and every Monday.

## Order

1. Database file 33. 2. The three functions. 3. The website. Each step also works while the next one is still missing.

## Decided to leave as it is

- **L4** An employee may save an enquiry for a customer of a colleague: the office needs this for walk-in customers.
- **L5** All staff see service feedback and spare-part requests. **L6** Managers may remove vehicles and catalogue entries. Both can be limited if the owner wishes.
- **L10** Missing indexes have no effect on security.

## Only the owner can do

1. Switch on two-step login: Owner → Security → Set up. Add a second phone.
2. A strong password of their own for every staff member.
3. Optional: Cloudflare Turnstile keys for the bot check on the forms.
