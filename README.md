# Lovewanshi Enterprises & Auto Dealer

The website, CRM and business-management platform for **Lovewanshi Enterprises and Auto Dealer** (Bawdikheda, Madhya Pradesh).

The website and every dashboard read and write the Supabase database, and every login is a real Supabase Auth account. There is no demo or sample-data mode. (The 32 vehicle listings loaded on 18–19 Dec 2026 were starter examples; replace them with real stock in Owner → Vehicles.)

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build into dist/
```

### Live mode — sign-in and accounts

There is one authentication system (Supabase Auth) and one role table (`public.profiles`). Roles are always read from the database; nothing the browser sends decides a role.

**Customers** — `/login` and `/signup`, email and password only.
- Sign-up: full name, email, password, confirm password. A verification link is emailed; the account becomes usable once the email is verified. Every new account is a **customer** (set by the database trigger), and no role can be chosen.
- Log-in: email, password, show/hide, "Keep me signed in", **Forgot password?** (reset link to `/reset-password`).
- The public website works without logging in. Login is needed only for the customer dashboard and other protected pages.

**Staff** — `/staff-login`, with a **Staff ID** and password.

| Staff ID | Role | Opens |
|---|---|---|
| `OWN-001` | owner | `/app/owner` |
| `MGR-001` | manager | `/app/manager` |
| `EMP-001` … `EMP-007` | employee | `/app/employee` |

- The `staff-auth` Edge Function looks up the Staff ID on the server and asks Supabase Auth to check the password. Unknown IDs and wrong passwords get the same message. After 5 failed attempts for an ID, or 20 from one network address, logins are refused for 15 minutes.
- The owner manages manager and employee accounts in **Owner → Staff accounts** (`/app/owner/staff`) through the `staff-admin` Edge Function: activate an ID and type its password, set a new password, edit the name and mobile number, deactivate, reactivate.
- **Teams.** Owner → Managers → *Add manager* makes the next Staff ID and asks for the team: their own (with employees chosen in the same form) or the same team as another manager. Managers add employees (the next `EMP-` ID is made automatically), set new passwords for them and remove them in **My team**; `staff-admin` allows this only for the own team. The owner and the managers of the team get a notification.
  - Passwords go straight to Supabase Auth, which hashes them. They are never stored in our tables, listed, logged or retrievable.
  - Setting a new password signs the person out on every device.
  - Deactivating an account blocks sign-in, ends all its sessions and switches off every database permission at once.
- A manager who forgets their password asks the owner for a new one; an employee asks their manager or the owner. If the owner gave them a recovery email, "Forgot password?" on the staff login also sends a reset link.

**Making the owner account (OWN-001), once.** The owner signs up at `/signup` with their own email and a password they choose, verifies the email, then runs this in the Supabase SQL editor:

```sql
select private.assign_owner('owner@example.com');
```

The function refuses if an owner already exists. Only one owner account is allowed. The owner then logs in at `/staff-login` with `OWN-001` (or at `/login` with their email).

**My profile** lets people edit their name, date of birth, contact mobile and photo, and log out of all devices. Customers and the owner can also change their email (confirmed by link) and password. For managers and employees, the owner manages sign-in details.

Database rules (migrations `…0010_staff_authentication.sql`, `…0011_staff_account_status_sync.sql`):
- `profiles.staff_code` (unique and permanent) and `profiles.is_active`.
- Every RLS helper (`is_owner`, `is_staff`, `my_*_id`, `can_see_employee`, …) requires an active account.
- Only the owner can change roles, Staff IDs, account status, account links or manager assignments. Nobody can change their own role or deactivate themselves.
- The `@staff.lovewanshi.internal` sign-in addresses contain a random part, so they cannot be guessed or registered in advance; nobody can verify an address on that domain.
- The full audit is in `docs/AUTH_CLEANUP_REPORT.md`.

Website forms (enquiry, finance, service, gold loan, review) call database functions. These create the customer, assign an employee and notify the team.

### Supabase settings to finish in the dashboard

These settings can only be changed in the Supabase dashboard (project `hmvigwwbphxphrhbyjxn`):

1. **Authentication → URL Configuration**
   - **Site URL:** `https://www.lovewanshienterprises.com` (custom domain; the old `https://lovewanshi-platform.vercel.app` keeps working)
   - **Redirect URLs:** add `https://www.lovewanshienterprises.com/auth/callback`, `https://www.lovewanshienterprises.com/reset-password`, `https://lovewanshi-platform.vercel.app/auth/callback` and `https://lovewanshi-platform.vercel.app/reset-password`. For local testing, also add `http://localhost:5173/**`.
2. **Authentication → Emails → SMTP:** connect your own email sender (e.g. Resend, Brevo, Zoho, Amazon SES). Supabase's built-in sender only delivers to project team members and a few emails per hour, so customers won't receive verification or reset emails without this.
3. **Authentication → Providers → Email:** keep "Confirm email" **on**.
4. **Authentication → Providers:** leave **Phone** and **Google** switched **off**. The site no longer uses them.
5. **Authentication → Policies / Passwords:**
   - Set the minimum length to 8. The site enforces 8 for customers and 10 for staff.
   - Turn on leaked-password protection if your plan has it.

### RC limit management

Owner → **RC Limits** (also in the manager and employee menus, and the bank portal). Migration `…0015_rc_limit_management.sql`.

**Who can do what** (enforced by database functions and row-level security, never by the screen alone):

| Role | Can do |
|---|---|
| Owner | Everything. Approves over-limit exceptions (a reason is required). Gives managers and employees access in **Access & permissions** |
| Manager | Only the finance partners the owner assigned. Each manager has separate rights to **record** (utilisation and recovery received), **verify** (confirm recoveries, corrections) and **manage limits** (add accounts, enhance, reduce, renew) |
| LOVEWANSHI employee | View only, for the partners the owner shared with them |
| Finance-company employee | View only, for their own company. Linked through Finance Partners → Team |

**Figures** (exact decimal arithmetic in the database):
- Outstanding = utilisation − confirmed recoveries
- Available = sanctioned − outstanding
- Utilisation % = outstanding ÷ sanctioned × 100
- A recovery received stays **pending** and does not increase the available limit until someone else verifies it.

**Ledger** (`rc_ledger`):
- Append-only: nothing is edited or deleted; mistakes are fixed with a **reversal** entry.
- Every entry has an ID (RC-000001…), date, reference, customer and vehicle references, remarks, an optional private document (`rc-documents` bucket), and who created and verified it.
- Every change also goes to the permanent audit log.
- Writes lock the account, so simultaneous entries can never exceed the limit.
- A submitted form carries a one-time key, so double-clicking saves once.

**Notifications** go to the owner, the assigned managers and the bank for: low limit, recovery waiting for verification, confirmed recovery, limit changes, status changes, and expiry (30 days, 7 days and on expiry, checked daily at 9:00 IST by `pg_cron`).

**Reports:** monthly or date-range statements and a summary. **Excel** downloads real `.xlsx` files; **PDF / print** opens a print-ready statement (choose "Save as PDF").

The earlier two-sided drawdown/settlement approval (`rc_transactions`, `rc_settlement_requests`) is retired. Those tables were empty, are kept read-only, and their functions are locked.

### Service centre & spare parts

**Public pages**

| Page | What it does |
|---|---|
| `/service` | Service centre home: vehicle categories, services, active packages and offers, featured parts, how it works, published testimonials, booking CTA, WhatsApp |
| `/gallery` | Photo gallery: vehicles handed over, proud moments, achievements. Filled at `/app/owner/gallery` and `/app/manager/gallery`; the newest photos also turn on the home page |
| `/service/:category` (`tractors`, `cars`, `harvesters`, `jcb`, `matador`, `pickups`) | Brand and model picker, services grouped by type, packages, compatible parts, and a **price calculator** that shows parts, labour, inspection, package and GST separately |
| `/service/book` | Booking form: name, mobile, email, category, brand, model, registration, services or package, problem, up to 6 photos, preferred date and time. Returns a booking ID such as `SB-7K3M9Q` |
| `/service/track` | Tracking with **booking ID + the booking's mobile number**: status steps, inspection report, parts being replaced, quotation approve/decline, final invoice, feedback. Wrong guesses are rate-limited (8 failed tries per booking per hour) |
| `/parts`, `/parts/:id` | Searchable catalogue (name, part number, brand), filters (part category, fits my vehicle, genuine/aftermarket, part brand, in stock), sorting, and **Request this part** on every part. No online payment |

Signed-in customers also see their bookings and part requests in **My account → Service requests**.

**Staff dashboards**

- **Owner → Service Centre** has these tabs:
  - **Overview**: analytics.
  - **Bookings**: list, assign, change status.
  - **Services & prices**.
  - **Packages**: create, edit, activate, deactivate.
  - **Spare parts & stock**: photos, part numbers, MRP and selling price, stock quantity, compatibility.
  - **Vehicles**: categories, brands, models.
  - **Part requests**: respond with availability and a quotation.
  - **Feedback**: publish or reply.
  - **GST & settings**.
- **Booking detail (job card).** Shows status, assigned employee and estimated completion. Staff add parts (from stock), labour, inspection, package and additional charges with GST per line. They also add inspection reports, internal or customer-visible notes, and create quotations (draft or sent) and the final invoice. The owner or a manager records the payment.
- **Employees** see only the bookings assigned to them, under Service leads. **Managers** see their team's bookings plus unassigned ones, under Service.

**Rules that keep it honest**

- Nothing about prices, brands, models, parts, warranties or packages was invented. The 6 vehicle categories, the listed service types and the 13 part categories are seeded. Every service shows **"Final price after inspection"** until the owner sets its labour charge. The 7 packages start **unpublished** with no price; they cannot be activated until their inclusions are filled in.
- Monthly revenue counts **only payments recorded against invoices**.
- Parts on a job card come out of stock once, when the booking is marked **Completed**.
- Spare-part prices are MRP (tax-inclusive). GST is added to labour, inspection, package and additional charges only when **GST & settings → GST registered** is on.

**Database** (migration `20261223000008_service_centre.sql`)

- **Tables:**
  - `service_categories`
  - `vehicle_brands`
  - `vehicle_models`
  - `service_catalog` (+ `service_catalog_models`)
  - `service_packages`
  - `spare_part_categories`
  - `spare_parts`
  - `spare_part_compatibility`
  - `service_bookings`
  - `service_booking_events`
  - `service_booking_items`
  - `service_inspection_reports`
  - `service_quotations`
  - `spare_part_enquiries`
  - `service_feedback`
  - `service_track_attempts`
- **Replaces `service_requests`.** `service_bookings` replaces the old `service_requests` table, which was empty and is now dropped. The old `submit_service_request` function still works and creates a booking. Older dashboard widgets read bookings in the old shape.
- **Row-level security:**
  - The public reads only published catalogue rows.
  - The owner edits the catalogue; managers may update stock and prices.
  - Bookings and everything under them are visible only to the owner, the assigned employee, that employee's manager, and the booking's own signed-in customer.
  - Quotations and invoices change only through `create_service_quotation` and `update_service_quotation`.
- **Public functions:**
  - `submit_service_booking`
  - `track_service_booking`
  - `respond_service_quotation`
  - `submit_service_feedback`
  - `request_spare_part`
  - `service_testimonials`
- **Storage:**
  - `catalog-media` (public; only the owner uploads) holds part and category photos.
  - `booking-photos` (private; anyone can upload into a fresh `uploads/<uuid>/` folder, and only staff can view) holds customer photos.

**To go live with real information**, the owner:

1. adds brands and models under **Vehicles**;
2. sets labour, inspection and parts-estimate charges under **Services & prices**;
3. completes and activates packages;
4. adds spare parts with real part numbers, prices, stock, warranty and confirmed compatibility, and publishes them;
5. sets GST, if registered, and workshop hours.

No extra environment variables are needed. The site uses the same Supabase URL and publishable key; the service-role key is only used inside the Supabase Edge Function and never in the frontend.

### Banking & finance partners, finance enquiries and RC limits

**Public:** `/finance-partners` (directory: search, bank/NBFC filter, vehicle-category filter) and `/finance-partners/<slug>` (profile: company, financing solutions, eligibility, documents, loan information, last-verified date, apply / callback / contact / official website). Every page carries the lender disclaimer. SEO: per-page title, description, canonical URL, Open Graph and accurate breadcrumb JSON-LD; `public/sitemap.xml` and `robots.txt`. Vehicle pages show “Explore … Finance Options” with **only** partners the owner has confirmed and enabled for that vehicle category.

**One enquiry form** everywhere (finance page, partner pages, vehicle pages, inventory): one or several preferred partners, or “let LOVEWANSHI recommend”; consent is required and stored with its text and time; no identity documents are collected. Each enquiry gets a number like `FE-7K3M9Q`.

**Statuses:** New → Under Review → Assigned → Contacted → Documents Pending → Submitted to Lender → Under Lender Review → Approved / Rejected by Lender → Disbursed → Closed. Every change is recorded. Lender outcomes need an assigned partner and a decision note, disbursal needs a prior approval, and partners can set only lender-side statuses. Nothing is approved automatically.

**Owner → Finance Partners** (`/app/owner/banks`): partner profiles and logos (shown only if marked authorised), company type, official URLs, aliases, eligibility, products with numeric rates/amounts/tenure/fees, vehicle-category matrix (advertised / confirmed via LOVEWANSHI / shown on vehicle pages), lender documents, private contacts, portal staff access, the verification workflow (Unverified → Information pending → Official information verified → Partnership confirmed → Published, each step logged with a note), finance enquiries, RC limits, partner performance and audit history.

**Bank / NBFC portal** (`/app/bank`): dashboard, assigned enquiries (lender reference, status, notes, document requests and review), RC limits, team (admins request colleague access; the owner grants it), reports with CSV export, audit history. A partner sees only its own organisation's assigned enquiries and RC accounts.

**RC limits** (built from the feature list in the brief, as no earlier RC specification existed): RC accounts per partner with a sanctioned limit; LOVEWANSHI requests drawdowns (checked against the available limit including pending requests); the partner's admin approves them; receivables are approved drawdowns not yet settled (overdue past their due date); settlement requests are approved by the other side; nobody approves their own request; every change is in the audit history. Public pages never show RC data. **Confirm these rules with the owner and each lender before real use.**

**What is published and what is not (migration `20261223000009_finance_partners.sql`):**

- `banks` was adapted into `finance_partners` (same ids, so the bank portal and older records keep working); the 6 starter sample banks with invented rates were removed.
- The 13 partners are listed with their display name. Legal name and website appear only for the 9 whose identity came from the brief with an official website (IndoStar's website, and the exact identity of Tiger Finance, Vastu Finance, Dugar Finance and Baid Finance, still need confirmation).
- All 50 products named in the brief are stored as **awaiting verification** and are hidden until the owner marks each one verified with its official product URL and the date checked. No vehicle category is confirmed yet, so vehicle pages show no partners until the owner confirms them.
- The public reads partners only through `finance_directory()`, which strips anything unverified; documents live in the private `finance-documents` bucket (customer uploads on request; visible to the case's staff, the assigned partner and the customer).

### WhatsApp Cloud API

Owner → **Settings → WhatsApp Cloud API** (live site only) connects the business WhatsApp number. No code change or redeploy is needed.

1. In **Meta for Developers** create an app (type *Business*) and add **WhatsApp**. On **WhatsApp → API Setup** copy the **Phone number ID** (and the Business Account ID).
2. In **Meta Business Settings → System users**, create a system user, give it the app and the WhatsApp account, and **generate a permanent token** with `whatsapp_business_messaging` and `whatsapp_business_management`. (The temporary token on API Setup expires after 24 hours.)
3. In the website: paste the Phone number ID, paste the token, press **Save token**, then **Test connection**. Send a test message to your own number (the `hello_world` template works straight away).
4. In **WhatsApp Manager → Message templates**, create and get approved the templates named in Settings → *Message templates* (suggested wording is shown beside each), or type the names of your own approved templates. Then switch **WhatsApp messaging** on and choose which automatic messages to send.
5. Optional, for delivered/read ticks and customer replies: in **Meta → WhatsApp → Configuration**, paste the **Callback URL** and **Verify token** shown in Settings, press *Verify and save*, subscribe to **messages**, and save the **app secret** (App settings → Basic) in Settings. Without the app secret every incoming call is refused, because nobody could tell it from a forged one.

How it works:

- The token and app secret are stored **encrypted in Supabase Vault**. Only the owner can save or remove them, and they are never sent back to any browser (Settings shows only the last 4 characters).
- New enquiries, finance applications (and every finance status change), service bookings and gold loan leads trigger the `whatsapp` Edge Function (`supabase/functions/whatsapp`). It messages the customer and, if set, sends a new-lead alert to the owner number. A WhatsApp failure never blocks the form.
- Each record is messaged at most once per event. Every message, its delivery status and any error are listed under *Recent WhatsApp messages*.
- Template parameters: enquiry and gold `{{1}}` name, `{{2}}` reference; finance `{{1}}` name, `{{2}}` reference, `{{3}}` status; service `{{1}}` name, `{{2}}` reference, `{{3}}` preferred date; owner alert `{{1}}` lead type, `{{2}}` customer name, `{{3}}` phone, `{{4}}` reference.

## Stack

React 18, TypeScript, Vite, Tailwind CSS 3, React Router 7, lucide-react and supabase-js. The charts are SVG components written for this project, and the vehicle images are vector illustrations.

The Supabase URL and publishable key are built into `src/lib/supabase.ts`. The publishable key is designed to be public; row-level security protects the data. To use a different project, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.

## Structure

```
src/
  types/            domain model (mirrors the database tables)
  data/             catalog.ts (vehicle categories and locations)
  store/AppStore    single store; every action writes to Supabase and then refreshes
  services/live.ts  Supabase reads, writes and row → type mapping
  i18n/             English / Hindi dictionary + provider
  lib/              dates, formatting (INR), analytics helpers
  components/
    ui/             design-system primitives (Button, Card, Badge, Modal, Tabs, StatCard…)
    charts/         Line / Bar / HBar / Donut / Sparkline (SVG, hover tooltips, legends)
    site/           Navbar, Footer, VehicleCard, VehicleArt, HeroScene, WhatsApp button
    shared/         validated forms (enquiry, finance, service, gold, review) + review invitation
    dashboard/      role layout + sidebar config, useScope (role data access), modules/*
  pages/
    site/  auth/  owner/  manager/  employee/  bank/  customer/  shared/
```

## Role access

`components/dashboard/useScope.ts` is the only place a dashboard reads data, and it limits each role to its own data:

- An employee sees only the enquiries, customers, follow-ups and leads assigned to them.
- A manager sees only their team's data.
- A bank partner sees only its own applications. Opening another bank's application shows "not available".
- A customer sees only their own records.
- The owner sees everything.

Visiting another role's route shows an **Access restricted** screen. In live mode the database applies the same rules with row-level security, so another role's data never reaches the browser.

## What's still to do

- **Done:** the Supabase database, with schema, row-level security and form RPCs (see `supabase/README.md`), and live mode connecting the website and dashboards to it.
- **To do:**
  - vehicle photo upload: `VehicleArt` already accepts `src`, so photos will replace the illustrations
  - finish the Supabase dashboard settings above (site URL, redirect URLs, custom SMTP)
  - create the owner account (`select private.assign_owner(...)`), then activate MGR-001 and EMP-001…007 from Owner → Staff accounts
  - call tracking: employee call counts are read from `employee_daily_activity` and `employee_monthly_metrics`, which nothing fills yet

## Design reference

The reference video is a premium real-estate landing page. This build follows its layout patterns and applies the Lovewanshi navy and gold identity:

- a bold uppercase headline that appears with a blur-in animation
- a hero image with a tabbed search panel (Buy / Sell / Finance)
- a stats row, two- and three-column listing cards, and a partner logo marquee
- a testimonial carousel, service cards with dark caption bars, and an FAQ accordion
- an image CTA banner, a footer with a large wordmark, and a back-to-top button

## Tests and safety checks

- **Every production build** (local `npm run build` and Vercel's `vite build`) runs three steps; if any fails, the build stops and the live site stays as it was:
  - a TypeScript check
  - the SEO page step
  - `scripts/verify-build.mjs`, which checks page files, titles, script files and the hosting fallback rule
- **`npm run test:smoke`** runs the 30-check browser test of public pages and sign-in guards. Start `npm run dev` first, or set `BASE_URL=https://…` to test a deployment.
- **GitHub Actions** (`.github/workflows/website-tests.yml`) runs the build and the smoke test on every push to `main`.
