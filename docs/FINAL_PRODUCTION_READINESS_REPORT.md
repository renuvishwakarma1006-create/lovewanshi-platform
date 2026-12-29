# Final production-readiness report (Stage J)

> Update, 29 December 2026: the open points M3, L4, L5, L6 and L9 are answered in `docs/SECURITY_PEAK.md`.

- **Date:** 27 December 2026 · **Branch:** `seo-enterprise` · **Audited commit:** `e258f1a`
- **This was an audit only.** No fix, migration, permission change, deployment, email, real enquiry or account change was made.
- **This repository is public**, so weaknesses are described in general terms here. Exact steps to misuse them are deliberately left out.

## 1. Launch decision

**Not ready yet: one Critical and four High items should be fixed first.** The website itself, its SEO and its everyday functions are ready.

| Area | Result |
|---|---|
| SEO | Ready |
| Public pages, forms, dashboards | Ready: all tested pages and forms work |
| Role separation (owner, manager, employee, bank, customer) | Good, with the exceptions C1 and H1 |
| RC-limit calculations and bank read-only access | Correct. Fix H3 before the first RC account is entered |
| Customer data and abuse protection | **Not ready** (C1, H1, H2) |
| Backups | **Not ready** (H4) |

**Important:** the live website uses the same database and the same dashboard code, so C1 and H1–H4 **exist today**. They were not introduced by this branch, and delaying the merge does not remove them. No sign of misuse was found: no customer account is linked through an unverified number, and no stored notification has an unusual link.

**Recommended order:** fix C1 and H1–H4 → test → merge and deploy → smoke test → Search Console.

### How the findings were tested

- **Live database: read only.** Its 187 access rules, 61 triggers, table checks and columns were compared with the migrations in this repository and are the same. Of 130 functions, 13 differ only in comments or spacing.
- **Misuse tests ran on a local copy** built from those same migrations with made-up people. The copy was deleted afterwards.
- **Browser tests** ran the real website code against that local copy, with a stand-in for sign-in, file storage and Edge Functions.

## 2. Findings

"DB" = needs a database change. "OK" = needs the owner's approval before work starts.

### Critical: must fix before launch

| # | What is wrong | Why it matters | Evidence | Recommended correction | DB | OK |
|---|---|---|---|---|---|---|
| **C1** | Customer records are matched by **mobile number**, but the number on a customer account is never proven to belong to that person. Customers can also change more fields of their own customer record than they need to | A customer account could become attached to someone else's enquiries, including name, contact details and loan request | Reproduced locally in two ways. Live today: 0 accounts affected | (1) Attach history only to the signed-in account or a number confirmed by staff. (2) Let customers change only name, email and location; number, status and assigned employee stay with staff | Yes | Yes |

### High: should fix before launch

| # | What is wrong | Why it matters | Evidence | Recommended correction | DB | OK |
|---|---|---|---|---|---|---|
| **H1** | People who receive a notification can change its **text and link**, not only mark it read. Managers can send any link to any role. The dashboard opens links without checking them | A harmful link could act as the person who presses it, including the owner | Reproduced locally in a browser. Live: 7 notifications, all with normal links | (1) Recipients can change only "read". (2) The database accepts only links inside the website. (3) The dashboard ignores any other link | Yes, plus a small code change | Yes |
| **H2** | Public forms have **no limit and no robot check** | Automations are Live, so fake enquiries could fill the CRM, send emails to strangers and use up the email allowance | Locally, 300 enquiries were accepted in under a second | Limits per mobile number and overall, a cap on confirmation emails, then a robot check such as Cloudflare Turnstile | Yes | Yes |
| **H3** | The RC-limit functions accept a **"not a number" amount** when called directly. The screen refuses it | It would make the used and available figures meaningless and switch off the over-limit check. Only a person with RC recording rights could do it | Reproduced locally. Live: 0 RC accounts, so nothing is affected | Refuse such amounts in the functions and in the tables. Same for gold weight. **Fix before entering real RC figures** | Yes | Yes |
| **H4** | **No automatic backups.** The Supabase project is on the Free plan | A mistake or loss could not be undone. Free projects can also be [paused after a week of low activity](https://supabase.com/kb/faqs/platform/free-project-pausing) | Plan read from Supabase; [backups cover Pro and above](https://supabase.com/docs/guides/platform/backups) | Upgrade to Pro (daily backups, 7 days), or make a regular export and store it privately. Uploaded files are not part of database backups and need their own copy | No | Yes (cost) |

### Medium: recommended improvements

| # | What is wrong and why it matters | Evidence | Recommended correction | DB | OK |
|---|---|---|---|---|---|
| M1 | A form sent without signing in can fill in the **email of an existing customer** who has none. Later emails could go to the wrong person | Reproduced locally | Do not update existing customers from anonymous forms | Yes | Yes |
| M2 | The **wrong-attempt limit on booking tracking does not count**: the note of each wrong try is cancelled with the error. Codes are random, so guessing is still hard | 12 wrong tries, 0 recorded; the right number then still worked | Record the attempt in a way that survives the error | Yes | Yes |
| M3 | A manager with only the RC **"verify"** right can **reverse a sanctioned-limit change**. The README gives verifiers "corrections", so this may be intended | Reproduced locally | Decision: should limit corrections need the "manage limits" right? | Yes | Yes |
| M4 | Reversing an RC **renewal** restores the amount but **not the old expiry date** | Reproduced locally | Restore the previous date too | Yes | Yes |
| M5 | Staff and bank users can write **activity-log** lines under another name, role or date. The separate RC audit trail is not affected | Reproduced locally (employee and bank) | Let the database fill in who and when | Yes | Yes |
| M6 | Booking photos can be uploaded without signing in and without a limit on the number. Type and size (5 MB) are limited, and strangers cannot view them | Policy and local test | Limit per booking; clean up unused photos | Yes | Yes |
| M7 | **Staff sign-in lock:** staff IDs follow a pattern, so an outsider can lock a staff member out for 15 minutes. The per-address limit relies on a value the visitor can influence | Code review of `staff-auth` | Slow down instead of locking; use the address given by the platform | No (function) | Yes |
| M8 | **No Content-Security-Policy.** Sessions are kept in browser storage, so any script problem (such as H1) is more serious | Live response headers | Add one, first in report-only mode | No | Yes |
| M9 | **No second sign-in step** for the owner; leaked-password protection is off | 0 accounts use a second step; Supabase advisor | Strong unique password now; plan two-step sign-in (new screen needed). Leaked-password check needs the Pro plan | No | Yes |
| M10 | The rule for customer passwords (8 characters, mixed) is checked in the browser. **The rule set in Supabase could not be read** | Code review | Owner: Supabase → Authentication → set the minimum to 8 or more | No | Owner step |
| M11 | The sign-in page promises **"price-drop alerts"**, but no such feature exists | No code or database rule sends them | Remove or reword the line (English and Hindi) | No | Yes |
| M12 | `sharp` 0.34.5 has known weaknesses. See section 6 | `npm audit` | Update to 0.35.6 as its own change | No | Yes |
| M13 | **WhatsApp:** if it is switched on without the App Secret, incoming messages are accepted unsigned. It is off today | Code review; live setting | Enter the App Secret first; better, refuse unsigned messages | No (function) | Yes |
| M14 | Gold-loan **consent is not stored** | `docs/PROPOSAL_GOLD_LOAN_CONSENT.md` | Apply the waiting proposal | Yes | Yes |
| M15 | On a **slow phone** the main content appears after 2.5–4.2 s (target 2.5 s) | Section 5 | Load less script on public pages, as a separate project | No | Yes |
| M16 | **Vercel plan is unknown.** The Hobby plan is for [personal, non-commercial use](https://vercel.com/legal/terms) | No access to the Vercel team | Owner: check Settings → Billing; use Pro for the business | No | Owner step |
| M17 | `main` is **not protected** against a mistaken push, and a push to it deploys | GitHub | Turn on branch protection with the tests required | No | Yes |

### Low: optional

| # | Finding | Recommended correction | DB |
|---|---|---|---|
| L1 | **`rls_auto_enable()`** can be called by anyone, without effect. See section 3 | Remove the public permission | Yes |
| L2 | No maximum length for name and place on public forms (500,000 characters were accepted) | Add limits | Yes |
| L3 | An old finance function is still open to the public, although no page uses it, and marks consent by itself | Close it to the public | Yes |
| L4 | An employee can create an enquiry for another team, and attach any customer to an old-style finance application (0 rows today) | Check the team; retire the old table | Yes |
| L5 | All staff can read every service feedback and spare-part request | Limit to the team, if wanted | Yes |
| L6 | Managers can delete service-catalogue entries, although the README says only the owner edits them. They can also delete vehicles | Decide what is intended | Maybe |
| L7 | A bank member can be linked without checking that their email address was confirmed | Check it when linking | Yes |
| L8 | Some staff screens and two Edge Functions show the database's own error text | Show a general message | No |
| L9 | Default table permissions are wider than needed. The access rules and the API still block misuse | Remove unused permissions | Yes |
| L10 | 19 links between tables have no index, and one table has overlapping rules. No effect at today's size | Add when data grows | Yes |
| L11 | Owner → Reports scrolls sideways by 91 px on a phone | Let the table scroll inside its box | No |
| L12 | Vehicle types without stock are marked "noindex" only after the page's script runs. They are not in the sitemap | Mark them at build time | No |
| L13 | 23 page titles are over 65 characters and may be shortened by Google | Shorten over time | No |
| L14 | The old Vercel address still shows a full copy of the site. Inner pages name the www address as the original; after the merge the home page does too | Redirect it in Vercel → Domains | No |
| L15 | Email rule (DMARC) only monitors (`p=none`) | Tighten after some weeks without problems | No (DNS) |
| L16 | Small updates are available for a few packages; none has a known weakness | Routine update later | No |

## 3. `rls_auto_enable()`: direct answers

| Question | Answer |
|---|---|
| Is it still publicly executable? | **Yes**, the permission is still there, for everyone including anonymous visitors |
| Can an anonymous user run it? | They can **call** it, but it does **not run**. The live test returned an error. It works only when the database itself starts it |
| What damage could it cause? | None found. It takes no input, and its only job is to switch row-level security **on** for new tables |
| Safest correction | Remove the public permission and **keep the function**; it is a useful safeguard |
| Migration needed? | Yes, one line (below). Tested locally: new tables are still protected afterwards |

```sql
-- PROPOSAL ONLY, not applied
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
```

Two earlier notes disagreed ("cannot be called" and "can be called by anyone"). The table above replaces both.

## 4. Security: what was confirmed good

**Database**
- Row-level security is on for all 64 public tables. Two tables have no rules on purpose: only the server can use them.
- Anonymous visitors get 0 rows from customers, profiles, enquiries, finance partners and RC data (tested live and locally).
- The service-role key was not found in the website, the repository or its history. No secret was found in the full Git history (Stage I).
- Private file stores (finance documents, RC documents, booking photos) cannot be listed by strangers. Strangers, customers, employees and banks cannot write to the RC, finance-document or catalogue stores.

**Roles** (every table read, changed and deleted directly through the API as 9 different people; all changes undone)

| Role | Result |
|---|---|
| Customer | Own record only; no staff data. The basic details of their assigned employee are visible, as intended. Exceptions: C1, H1 |
| Employee | Own customers and enquiries only. No owner controls |
| Manager | Own team only. Cannot edit another team, change settings, or see WhatsApp or automation settings |
| Bank user | Own company only. **Cannot change any RC figure**, and saw nothing of the second company |
| Everyone | Cannot change their own role. A deactivated employee loses all access at once |

**Finance and RC limits**
- Calculations are right: limit 10,00,000 − used 4,00,000 = available 6,00,000. A recovery waiting for approval does not raise the available amount; a confirmed one does; a reversal restores it.
- Refused: going over the limit, recovering more than is owed, negative amounts, and reversing twice.
- Entries cannot be edited or deleted, even by the owner. Every change writes an audit line.

**Application**
- Script code typed into the public enquiry form was shown as plain text on five owner screens. The RC print page escapes its values.
- **SQL injection:** no database function builds commands from user text.
- **CSRF:** sign-in does not use cookies, so the classic attack does not apply.
- **Files:** type and size are limited in the browser and again by the server.
- **Sign-in:** general error messages, no hint whether an account exists, reset links only to allowed addresses, and all sessions end after a staff password reset.
- **Packages that visitors receive:** 0 known weaknesses.

## 5. SEO, functions and speed

### SEO

| Check | Result |
|---|---|
| Titles and descriptions | All unique, English and Hindi |
| Canonical, Hindi/English pairs, one main heading | Correct on all 62 indexable pages |
| Sitemap (this branch) | 44 addresses, none twice, all open and indexable. The 18 pages with nothing to show are left out |
| Internal links | 64 checked, 0 broken |
| Unknown page or file, deleted vehicle | 404 |
| Sold vehicle / reserved vehicle | 410 / stays online, marked limited availability |
| Sign-in, account, dashboard and tracking pages | "noindex" |
| Structured data | Valid; no ratings or invented facts |
| Removed claims, other domains | None in any built page. One unsupported promise is on the sign-in page (M11) |
| Preferred domain | `https://www.lovewanshienterprises.com/` everywhere; without "www" and "http" both redirect to it |
| Lighthouse SEO, accessibility, best practices | 100 / 100 / 100 on Home, Tractors, Finance and Inventory |

**The live website still has the old version**: unknown addresses answer 200, the home page has no canonical link, and the claims "100% Genuine", "Quick Approval" and "10,000+" are still in its files. The merge corrects this.

### Functions (local copy, made-up people)

| Area | Result |
|---|---|
| Vehicle, finance, gold-loan and service enquiries | ✅ Saved; empty forms or missing consent are refused |
| Registration, login, password recovery | ✅ New accounts are always customers; an unconfirmed email cannot log in |
| Owner (19 pages), manager (11), employee (11), bank (8), customer (9) | ✅ Every page opens on computer and phone, without errors or failed requests. One layout problem (L11) |
| Opening another role's dashboard; opening one after logging out | ✅ Refused |
| RC limit: owner records an amount, bank sees it | ✅ Correct on both screens; the bank has no edit buttons |
| Build, TypeScript, SEO suite, analytics suite, browser suite | ✅ 409/409, 42/42, 38/38 (built site) and 38/38 (development server) |

### Speed (slow phone, middle of 3 runs)

| Page | Main content | Movement (CLS) | Script blocking | Page size |
|---|---|---|---|---|
| Home | 2.47 s | 0.002 | 351 ms | 830 KB |
| Tractors | 4.23 s | 0.000 | 130 ms | 535 KB |
| Finance | 3.97 s | 0.000 | 282 ms | 538 KB |
| Inventory | 4.13 s | 0.002 | 150 ms | 534 KB |

- **On a computer:** 0.6–0.7 s. Start-up scripts and styles: 220 KB in 9 files.
- **Layout:** header at 132 combinations: 0 problems. 24 pages at 12 widths: 0 sideways scrolling. The Call / WhatsApp bar was checked on 3 phones × 10 pages and covers nothing at the page end.
- **INP** (reaction time for real visitors) cannot be measured in a lab. Search Console shows it later.

### Not verified

1. **Real staff, customer and bank accounts.** No password was used, asked for or changed.
2. **The real sign-in service and Edge Functions from start to finish**: a stand-in was used; their code was reviewed.
3. **Real emails.** The live log shows 2 automation events, both sent.
4. **Detailed staff work on every screen**, such as invoices, documents and staff activation. Pages open, but not every button was pressed.
5. **Vercel settings, plan and variables**, and GitHub collaborators, secrets and webhooks: no access.
6. **Real phones.** Phone sizes were simulated.

## 6. `sharp`: recommendation and compatibility

| Item | Result |
|---|---|
| Affected version | Installed **0.34.5** (`^0.34.5`). Affected: up to 0.35.5-rc.1 |
| Fixed version | **0.35.6** |
| Weaknesses | In the image libraries inside it: [libvips](https://github.com/advisories/GHSA-f88m-g3jw-g9cj), [libheif](https://github.com/advisories/GHSA-rgj7-g3m4-5g8c), [librsvg](https://github.com/advisories/GHSA-wq5f-xc86-pv6w) |
| Real risk here | Low. It runs only while the site is built, on your own vehicle photos |
| Node version | Needs 20.9 or newer. The tests use 22. Check Vercel → Settings → Node.js Version |
| Features used by our script | All still exist |
| Trial in a separate folder | 5 vehicle photos × 2 sizes: **identical files**, 0 known weaknesses |

**Recommendation: update**, as one small separate change, then run all tests and look at the preview. `package.json` was not changed.

## 7. Database migrations proposed (none applied)

| Package | Contents | Fixes |
|---|---|---|
| **A. Customer safety** | Record matching, customer-editable fields, notifications, form limits, activity log, length limits, `rls_auto_enable`, old finance function | C1, H1, H2, M1, M2, M5, M6, L1–L3 |
| **B. RC limits** | Valid numbers only, renewal date, limit-correction right | H3, M3, M4 |
| **C. Gold-loan consent** | The existing proposal | M14 |

Each package would be shown as exact SQL, tested on a local copy, and applied only after approval. Without automatic backups, **make an export first**.

## 8. Deployment checklist

### Before the merge
- [ ] C1 and H1–H4 fixed and tested, or consciously accepted by the owner
- [ ] Database export made and stored privately
- [ ] Vercel plan checked, and that new commits still deploy
- [ ] Preview opened with the Vercel login: Home, a vehicle, Finance, Hindi, and `/anything.txt` → "Page not found"
- [ ] Privacy text read by an adviser

### Settings

| Item | State | Action |
|---|---|---|
| Vercel variables | None is required; the public Supabase address and key are built in. Optional: `VITE_GA4_ID`, `GOOGLE_SITE_VERIFICATION` | Add when available. **Never** put a service-role key in Vercel |
| Supabase | Sign-up open, email confirmation on | Site address and redirect list as set earlier; password minimum (M10) |
| Edge Functions | Same as the repository, except `sitemap` (older version live) | Deploy `sitemap` together with the merge |
| Migrations | The branch needs **none** | Packages A–C separately |
| Domain | Works; "www" preferred; secure connection on | None |
| Google Analytics | Off until an ID is set; asks for consent first | `docs/ANALYTICS_SETUP_GUIDE.md` |
| GitHub ↔ Vercel | Connected; preview of `e258f1a` completed | Decide public or private (Stage I, section 6) |

### Deploy
1. Merge `seo-enterprise` into `main` (17 commits before this report, no conflicts). Vercel deploys by itself.
2. Deploy the `sitemap` function straight after.

### Smoke test after deployment (about 10 minutes)
- [ ] Home, Inventory, a vehicle, Finance, Service, Gold loan and Contact, in English and Hindi, on a phone
- [ ] `/nope` and `/anything.txt` answer "not found"
- [ ] `/sitemap.xml` shows only www addresses; `/robots.txt` opens
- [ ] Call and WhatsApp buttons use the right number
- [ ] Owner, one manager, one employee and one customer sign in and out
- [ ] One enquiry marked "ZZ TEST" by the owner arrives, then is removed
- [ ] Owner → Automation shows no errors

### Rollback
1. **Website:** Vercel → Deployments → the last good one → **Instant Rollback**. Then undo the merge on `main`.
2. **Sitemap function:** deploy the previous version from Git (`main` before the merge).
3. **Database:** this branch changes nothing. Packages A–C would each come with undo steps.

### Search Console
1. Add `lovewanshienterprises.com` as a *Domain* property, if not done.
2. Submit `https://www.lovewanshienterprises.com/sitemap.xml`.
3. Ask for indexing of Home, Inventory, Finance and `/hi`.
4. After 1–2 weeks check *Pages* and *Core Web Vitals*. Rising 404/410 numbers for old addresses are expected.

## 9. Open actions for the owner

**Decisions:** fix packages A and B; package C; `sharp` update; Supabase Pro or own exports; who may reverse RC limit changes (M3); repository public or private; merge.

**Checks only you can make:** Vercel plan and Node version; Supabase password minimum; GitHub collaborators and secrets; preview; Search Console; adviser for the privacy text.

**Business facts still missing:** opening hours; district, tehsil and pin code; map pin; towns served; brands or dealerships; village pickup and valuation; which of the 13 listed finance companies are confirmed; Google Business Profile; Analytics ID; "Certified" in the tractor listing; spelling of "Main pachore Road".

**Later improvements from earlier stages:** untranslated Hindi service text; footer "About" goes to Reviews; contrast of step numbers on Service; review pop-up after an enquiry; guide pages.
