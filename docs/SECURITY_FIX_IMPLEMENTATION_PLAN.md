# Security fixes: implementation plan

**Status:** prepared on the `seo-enterprise` branch on 27 December 2026. **Nothing is applied, merged or deployed.** Every step needs the owner's approval.

**Related:** exact database changes in [DATABASE_MIGRATION_REVIEW.md](DATABASE_MIGRATION_REVIEW.md) · test results in [SECURITY_FIX_TEST_REPORT.md](SECURITY_FIX_TEST_REPORT.md)

## 1. Overview

| # | Priority | Change | Prepared as | Tested locally |
|---|---|---|---|---|
| 1 | Critical | Customer data ownership | Migration `…20`, WhatsApp function | Yes |
| 2 | High | Notification security | Migration `…21`, dashboard code | Yes |
| 3 | High | Public form abuse | Migration `…22`, new `form-pass` function, form code | Yes. Cloudflare was mocked |
| 4 | High | RC amounts | Migration `…23` | Yes |
| 5 | High | Backups | Checklist (section 7) | Not applicable |
| 6 | – | `rls_auto_enable()` | Migration `…24` | Yes |
| 7 | – | `sharp` 0.34.5 → 0.35.6 | Patch file | Yes, in a separate copy |
| 8 | – | Gold-loan consent | Migrations `…25` and `…26`, form code | Yes |

Migration files are in `supabase/proposed/` and rollbacks in `supabase/proposed/rollback/`. They are deliberately **not** in `supabase/migrations/`, so no tool applies them by itself.

**Effect on production data today** (read-only count, 27 December 2026): 2 customers, 1 enquiry, 1 finance enquiry, 7 notifications, 0 gold leads, 0 bookings, 0 RC accounts, 0 accounts linked to a customer record, 0 shared mobile numbers. **No existing row would change.**

## 2. Order of release

**Status, 29 December 2026:** steps 1 and 3 to 6 are done; step 2 was not needed. `…26` was applied without waiting for a first gold-loan enquiry: there was none, and the live website was seen to send the consent in the form the database asks for. Steps 7 and 8 are open: the bot check and the connection limit only count for now ("monitor").

**Open point after `…20`:** a customer who signs up with a number the office already has starts with a new, empty record. The owner joins the two with `customer_link_candidates()` and `confirm_customer_link()`. On 29 December 2026 no account was waiting for it. A page for the owner is built and waits for approval: [CUSTOMER_LOGINS.md](CUSTOMER_LOGINS.md).

| Step | What | Who |
|---|---|---|
| 1 | Take and check a private, encrypted copy of the database. A free way: [FREE_BACKUP_GUIDE.md](FREE_BACKUP_GUIDE.md) | Owner |
| 2 | Optional: try everything on a separate, empty Supabase test project. No longer required, because the connection limit now starts by counting only (section 5) | Developer, with approval |
| 3 | Release the website. It works with today's database and with the new one | Developer, with approval |
| 4 | Apply migration `…20`, then deploy the updated `whatsapp` function straight away | Developer, with approval |
| 5 | Apply `…21`, `…22`, `…23`, `…24`, `…25`, `…27`, one at a time, with a short check after each. Then deploy the updated `staff-auth` function | Developer, with approval |
| 6 | Apply `…26` when a gold-loan enquiry from the live site shows its consent | Developer, with approval |
| 7 | Create the Cloudflare keys, deploy `form-pass`, watch in "monitor" mode, then set "require" | Owner and developer |
| 8 | After about a week, look at `form_protection_status()`. If the requests come from many different connections, turn on the connection limit with `set_form_ip_limit('on')` | Owner and developer |

- **Dependencies:** `…20` before `…22` before `…25` before `…26`. The others are independent.
- **Rollback order:** the reverse.
- Move each file to `supabase/migrations/` when it is applied, so the folder keeps matching production.
- This repository is public, so apply the approved fixes soon after approval.

## 3. Fix 1 (Critical): customer data ownership

**Existing problem.** Customer records are grouped by mobile number, and the number on an account is not proof of who the person is. Customers can also change more fields of their own record than they need.

**Proposed correction.**
- Each customer record can have one owner account: `customers.account_id`, the signed-in Supabase user ID. Only that account sees the record and everything attached to it.
- A signed-in customer always gets their **own** record. It is never matched by mobile number, not even a verified one.
- Requests sent without signing in stay in staff records, which are still grouped by number for staff.
- Customers can change only their name, email and location. Mobile number, assigned employee, status, source, owner account and joining date are protected.
- An older record is attached to an account only when the **owner** confirms the person and writes how they checked. Uncertain records go to a review list. Nothing is assigned automatically.

**Files and objects.** Migration `…20`; `supabase/functions/whatsapp/index.ts` (one lookup).

**Existing records.** None changed. The review list would be empty today.

**RLS and permissions.** No policy is changed. The existing customer policies all use one helper function, which now checks the account ID. Owner, manager, employee and bank access stay the same.

**Testing.** 62 checks: other customers' enquiries and loan requests, protected fields, staff scopes, the review process and account deletion.

**What customers and staff will notice.**
- A person who used the site without signing in and later makes an account does not see the earlier requests until the owner confirms the link.
- One person can have two customer records: one from staff, one from their account.
- Confirming a link has no screen yet; it is a database function. If the account already has its own record, the function refuses, and the two records must be reviewed together.
- An email typed in a form without signing in stays with that request. It no longer fills the staff customer record, so later automatic emails for that customer need an email added by staff.

**Rollback.** Script provided. It stops without changes if a mobile number is used by two records by then. Undoing it brings the old matching back, so a forward fix is better.

**Manual action.** Deploy the updated `whatsapp` function together with this migration.

## 4. Fix 2 (High): notification security

**Existing problem.** The database lets people change more of a notification than "read", and links are not checked.

**Proposed correction.**
- Through the website, the only possible change is marking **your own** notification as read. Nobody can edit text, recipient or link.
- The owner can message anyone. A manager can message the owner and employees of their own team, which is what the screens offer today.
- Links must be a dashboard page (`/app/…`) and must match the recipient's role. External, malformed and script-type links are refused.
- The rule is checked in three places: when sending, by the table itself (this also covers automation), and by the dashboard before it opens a link.

**Files and objects.** Migration `…21`; `src/lib/links.ts` (new), `DashboardLayout.tsx`, `Ops.tsx`.

**Existing records.** None changed. All 7 live notifications already follow the rule.

**RLS and permissions.** Two write policies become **stricter**, and column rights are limited. The reading policy is unchanged.

**Testing.** 85 database checks, 22 link checks and browser checks for messages and "Mark all as read".

**Rollback.** Script provided. It brings the wider rights back.

**Manual action.** None.

## 5. Fix 3 (High): public form abuse

**Existing problem.** The public forms have no limit and no bot check, and each request can start automatic messages.

**Proposed correction.**

| Protection | Starting value |
|---|---|
| Per mobile number | 6 an hour, 15 a day |
| Per email address | 5 a day |
| Per signed-in account | 10 an hour |
| Per internet connection | **Starts by counting only.** Once turned on: 30 an hour, 120 a day. Wide, because many mobile customers share one address |
| Reviews without an account | 20 an hour for all visitors together, while the connection limit is only counting |
| Same request again within 30 minutes | Returns the first reference; nothing new is created |
| Automatic messages started by forms | Budget of 60 requests an hour, 300 a day |
| Wrong booking-tracking attempts | 8 an hour per booking and per number, 30 per connection |

- **Above the message budget** requests are still saved and shown to staff, but no email, WhatsApp or n8n run starts. The owner gets one alert. Held-back messages are not sent later.
- **Bot check:** Cloudflare Turnstile. It is off until its keys exist. The database starts in "monitor" mode, where the check is recorded but not required. The owner can later set "require".
- **Error messages** are the same for everyone and name no person, number or limit.
- **Privacy:** the counters hold only scrambled values (salted hashes), kept for 8 days.
- Signed-in staff are not limited. An old, unused finance function is closed to the public.

**Files and objects.** Migration `…22`; new `supabase/functions/form-pass`; `src/lib/formPass.ts` (new), `live.ts`, `financePartners.ts`, `serviceCentre.ts`, `Privacy.tsx`.

**Existing records.** None changed.

**RLS and permissions.** No policy is changed. The new tables are private and cannot be read through the website.

**Testing.** 51 database checks with mocked submissions, 22 checks of the bot-check service and 10 browser checks with a mocked Cloudflare.

**Why the connection limit starts by counting only.** It relies on the visitor address that Supabase passes on. If that were one shared address, all visitors would share one limit. This cannot be proven locally. While it only counts, it cannot block anybody, so no paid test project is needed first. The real counts then show whether it can be turned on.

**Known limits.**
- Someone who types another person's number can use up that number's hourly limit. The message then asks the customer to call.
- A flood can use up the message budget, so real customers would get no automatic message for a while. Their requests are still saved.
- Photo uploads for service bookings have their own limits (migration `…27`).

**Rollback.** Script provided. Undo `…26` and `…25` first. To switch off only the bot check, the owner can set it to "off"; no rollback is needed.

**Manual actions.**
1. In Cloudflare, create a free Turnstile widget (type "Managed") for `www.lovewanshienterprises.com` and `lovewanshienterprises.com`. No DNS change is needed.
2. Put the **site key** in Vercel as `VITE_TURNSTILE_SITE_KEY`, Production only, then redeploy.
3. Put the **secret key** in Supabase → Edge Functions → Secrets as `TURNSTILE_SECRET_KEY`. Never put it in Vercel, the code or a chat.
4. Deploy `form-pass`. Set "require" after about a week without problems.

## 6. Fix 4 (High): RC amounts

**Existing problem.** The RC functions do not refuse every invalid number when they are called directly, and an invalid value would make the balances meaningless.

**Proposed correction.**
- Amounts must be real numbers, not negative, with at most 2 decimals and at most ₹99,99,99,99,999.99. Zero is still allowed only where it makes sense, such as a new limit of 0.
- Dates must be real dates from 2000 to 2100.
- Both the functions and the tables check this. An invalid request saves nothing.
- The calculations are unchanged.
- A renewal remembers the validity date it replaces. Reversing the renewal brings that date back (M4).

**Files and objects.** Migration `…23`: 3 functions and 2 tables.

**Existing records.** There are none. Do this **before** entering real RC figures.

**RLS and permissions.** Unchanged.

**Testing.** 111 checks: invalid direct calls, unchanged balances, and exact figures for utilisation, settlement, recovery, reversal, limit changes and renewal.

**Rollback.** Script provided. It brings the weaker checks back.

**Manual action.** None. Who may reverse a limit change (M3 in the readiness report) is still the owner's decision.

## 7. Fix 5 (High): backups

**Existing problem.** The project is on the Free plan, which has no automatic backups.

**Proposed correction.** Upgrade to Pro **and** keep an independent copy. The subscription has not been changed.

**Files, records, RLS.** Nothing is affected.

### Plan and backup check

- [ ] Look at the current price on [supabase.com/pricing](https://supabase.com/pricing). Pro was listed from $25 a month.
- [ ] Owner upgrades the organisation in Supabase → Organisation → Billing.
- [ ] Keep the spend cap on, unless there is a reason not to.
- [ ] Next day: open Database → Backups and check that a backup is listed.
- [ ] Turn on two-step sign-in for every Supabase, GitHub, Vercel and n8n account.

What the plan covers, from [Supabase's backup page](https://supabase.com/docs/guides/platform/backups):

| Point | Fact |
|---|---|
| Pro | Daily backups, last 7 days |
| Point-in-time recovery | Extra, about $100 a month for 7 days. Not needed at today's volume; look again when real RC entries are recorded daily |
| Uploaded files | **Not included.** Restoring does not bring deleted files back |
| During a restore | The project cannot be reached |
| If the project is deleted | Its backups are deleted too. This is why an independent copy matters |

### Independent encrypted export

- [ ] Once a week, and before every database change.
- [ ] Follow Supabase's [backup with the CLI](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) guide. It makes three files: roles, schema and data.
- [ ] Type the database password only on your own computer. Never put it in a chat, an email or this repository.
- [ ] Encrypt the files straight away, for example with `gpg --symmetric --cipher-algo AES256`, then delete the unencrypted ones.
- [ ] Keep the encryption password in a password manager, away from the files.
- [ ] Store one copy on an external drive and one in a private cloud folder.
- [ ] Download the files from Storage too (6 vehicle photos today).
- [ ] Never put an export in GitHub. This repository is public.

### How long to keep exports

| Copy | Keep |
|---|---|
| Weekly | 8 weeks |
| Monthly | 12 months |
| Before a database change | 90 days |
| Financial year end | As your accountant advises |

Exports hold customers' personal details. Delete old ones on time.

### Restore test

- [ ] Every 3 months, and once soon after the upgrade.
- [ ] Restore into a **new, separate** test project, never over production.
- [ ] Switch automations off there first, so no real message is sent.
- [ ] Compare the number of customers, enquiries, finance enquiries and RC entries, and the RC balances.
- [ ] Test one sign-in per role with test accounts.
- [ ] Write down the date, the time it took and any problem. Then delete the test project.

### What must be set up again after a restore

Edge Functions and their secrets, sign-in settings and email templates, uploaded files and scheduled jobs all need checking.

### Who does what

| Task | Responsible | Substitute |
|---|---|---|
| Billing and plan | Owner | To be named by the owner |
| Weekly export | To be named by the owner | To be named |
| Decision to restore | Owner only | To be named |
| Carrying out a restore | Developer | To be named |
| Telling customers and staff | Owner or a manager | To be named |

**In an emergency:** stop the automations, write down the time of the problem, make an export of the current state, restore into a new project, compare, and only then decide about production.

**Rollback.** The plan can be changed back in Billing. **Manual action.** All of the above.

## 8. `rls_auto_enable()`

**Existing problem.** Visitors and signed-in users hold a right to run this internal function. They do not need it.

**Proposed correction.** Remove that right. The function, its automatic trigger and the rights of the database owner and service role stay.

**Files and objects.** Migration `…24`; one function's rights.

**Existing records, RLS.** Not affected. New tables are still protected automatically.

**Testing.** 10 checks: calls by a visitor and every kind of account are refused, and a new table is still protected.

**Rollback.** Script provided. **Manual action.** None.

## 8a. Smaller points from the readiness report

| Point | Change on this branch |
|---|---|
| M5 activity log | Migration `…27`: the database fills in name, role and time |
| M6 booking photos | Migration `…27`: 6 per booking folder; at most 100 a day that belong to no booking |
| M7 staff sign-in | `staff-auth`: strangers cannot keep a staff member out of the address they normally use. All earlier limits stay |
| M8 browser security rules | `vercel.json`: a small set is active. The full set only reports for now |
| M11 sign-in page | The promise of price-drop alerts is replaced by "Save the vehicles you like" |
| L7 partner staff | Migration `…27`: only accounts with a confirmed email can be linked |
| L8 error text | Technical database text is replaced by a general sentence, on the screens and in `whatsapp` |
| L11 Reports | No sideways scrolling on a phone |

Not changed, because they need a decision or are not needed yet: M3, L4, L5, L6, L9, L10. The error text of the `automation` function is seen only by the owner's own n8n.

## 9. `sharp` 0.34.5 → 0.35.6

**Existing problem.** The installed version has [known weaknesses](https://github.com/advisories/GHSA-f88m-g3jw-g9cj) in its image libraries. The real risk here is low: it runs only while the site is built, on your own photos.

**Correction.** Version 0.35.6. Only `package.json` and `package-lock.json` change. **It is applied on this branch** (27 December 2026).

| Check | Result |
|---|---|
| Exact version installed | 0.35.6 |
| Production build | Passes. The finished website is **identical, file for file** |
| Vehicle photos during the build | 12 copies from 6 photos, 0 failed |
| Repository pictures, old against new | 48 of 48 copies identical |
| Rotated, transparent, small, AVIF and grey pictures, unreadable file | Same result as before |
| SEO tests on that build | 409 of 409 |
| Known weaknesses in the project (`npm audit`) | 1 high → **0** |
| Node.js needed | 20.9 or newer. The tests use 22 |

**Existing records, RLS.** Not affected.

**Rollback.** Go back to the earlier `package.json` and `package-lock.json`.

**Manual action.** Check that Vercel → Settings → Node.js Version is 20.x (20.9 or newer) or higher before the release. Vercel currently offers 22, 24 and 26.

## 10. Gold-loan consent

**Existing problem.** The gold-loan form asks for consent, but only the browser checks it, and it is not stored.

**Proposed correction.**
- The database stores the consent, the sentence shown, the server's time and the privacy-policy version.
- Without consent, the request is refused by the server.
- Consent details cannot be edited afterwards.
- Step 1 (`…25`) adds this next to today's function. Step 2 (`…26`) removes the old function once the new website is live.

**Files and objects.** Migrations `…25` and `…26`; `src/lib/privacy.ts` (new), `Forms.tsx`, `live.ts`, `Privacy.tsx`.

**Existing records.** There are none. Any older enquiry would stay "not recorded"; nothing is filled in.

**RLS and permissions.** No policy is changed.

**Testing.** 20 database checks and browser checks with both the old and the new database.

**Rollback.** Scripts provided. Stored consent is kept as evidence.

**Manual actions.**
- Confirm the privacy-policy date **27 December 2026** (the last change of the page).
- When the policy text changes later, change the date in the code and add it to the database list first.
- Someone using the Hindi site sees the sentence in Hindi. The English sentence is stored with the note "(shown in Hindi)".
- The earlier idea of allowing only confirmed lenders in this function is **not** included. It needs a separate decision.

## 11. Decisions needed from the owner

1. Approve or refuse each fix.
2. Decide who may reverse an RC limit change: today anyone with the "verify" right (M3).
3. Confirm the privacy-policy date.
4. Confirm the starting limits in section 5.
5. Decide on Supabase Pro or the free backup, and name the people in section 7.
