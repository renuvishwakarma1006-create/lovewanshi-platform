# Lovewanshi Enterprises & Auto Dealer — Phase 1 frontend

The website, CRM and business-management platform for **Lovewanshi Enterprises and Auto Dealer** (Bawdikheda, Madhya Pradesh).

The site has two modes:

- **Live (default).** The website and all dashboards read and write the Supabase database. Logins are real, using Supabase Auth.
- **Demo.** The original sample data is stored in the browser, with a role switcher for presentations. Open it from the login page ("Explore the demo"), or add `?mode=demo` to any URL. To return to live, add `?mode=live` or use the link on the demo login page.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build into dist/
```

### Live mode — sign-in and accounts

Customers (and staff) sign in on one page, `/login`. The box accepts a **mobile number or an email** and works out which it is:

- **Mobile number** (+91 by default, other country codes selectable) → 6-digit SMS code. New numbers get an account automatically; the person then adds their name on `/welcome`.
- **Email** → password, or **"Email me a one-time code instead"**. Forgot password sends a reset link to `/reset-password`.
- **Continue with Google** → Supabase OAuth, back through `/auth/callback`, then to the page the visitor originally asked for.
- **Keep me signed in** keeps the session in `localStorage`; unticked, it lasts only for the browser tab.

Registration (`/signup`) offers mobile + OTP, email + password (with confirmation email), email + code, or Google. Full name is required; date of birth and a profile photo are optional. An existing email or number is never registered twice: the person is told to log in (or is signed in to the existing account after OTP).

**My profile** (`/app/<role>/profile`) lets a signed-in person edit their name, date of birth and photo, add or change a verified email or mobile (by link or code), set or change a password, connect or disconnect Google, and log out of all devices.

How it is stored (migrations `…0005_customer_accounts.sql`, `…0006_customer_record_on_signup.sql`):

- A `profiles` row is created by a database trigger **only after Supabase Auth has authenticated the person**. New accounts are always role `customer`.
- `phone_verified` / `email_verified` mirror Supabase Auth. A customer CRM record is linked or created only from a **verified** Indian mobile number, so nobody can attach themselves to someone else's records by typing their number.
- Verified email and phone can only change through Supabase verification; roles and account links only by the owner.
- Profile photos go to the public `avatars` storage bucket, in a folder named after the user's id (2 MB, JPG/PNG/WebP).

To make the first owner, sign up on the site, then run this in the Supabase SQL editor:
```sql
update public.profiles set role = 'owner' where email = 'you@example.com';
```
Then sign out and back in. Staff and bank accounts are linked the same way; `supabase/README.md` has the steps.

Website forms (enquiry, finance, service, gold loan, review) call database functions. These create the customer, assign an employee and notify the team.

### Supabase settings to finish in the dashboard

The code is complete; these switches live in the Supabase dashboard (project `hmvigwwbphxphrhbyjxn`). Until a provider is on, its button shows a friendly "not available yet" message instead of failing.

1. **Authentication → URL Configuration** — **Site URL**: the live address (e.g. `https://lovewanshi-platform.vercel.app`). **Redirect URLs**: add `https://<your-site>/auth/callback`, `https://<your-site>/reset-password` and, for local testing, `http://localhost:5173/**`.
2. **Authentication → Emails → SMTP** — connect your own email sender (e.g. Resend, Brevo, Zoho, Amazon SES). Supabase's built-in sender only delivers to project team members and a few emails per hour, so real customers won't receive codes without this.
3. **Authentication → Emails → Templates** — for email codes, put `{{ .Token }}` in the **Magic Link** and **Confirm signup** templates (e.g. "Your Lovewanshi code is {{ .Token }}"). Keep `{{ .ConfirmationURL }}` in Confirm signup so the link also works.
4. **Authentication → Providers → Email** — keep "Confirm email" on; set **Email OTP expiration** to `600` seconds and OTP length to 6 (the site shows a 10-minute timer).
5. **Authentication → Providers → Phone** — enable, pick an SMS provider (MSG91, Twilio, Vonage or Textlocal) and paste its keys. Indian numbers need DLT registration with your provider. Set OTP expiry to `600` and length 6.
6. **Authentication → Providers → Google** — create an OAuth client (type *Web application*) in Google Cloud Console with the authorised redirect URI `https://hmvigwwbphxphrhbyjxn.supabase.co/auth/v1/callback`, then paste the Client ID and Secret here. Google also asks for Privacy Policy and Terms pages on the site.
7. **Authentication → Sign In / Providers → "Allow manual linking"** — turn on so customers can connect Google from My profile.
8. **Authentication → Policies / Passwords** — minimum length 8 (the site already enforces it); turn on leaked-password protection if your plan has it.

### Service centre & spare parts

**Public pages**

| Page | What it does |
|---|---|
| `/service` | Service centre home: vehicle categories, services, active packages and offers, featured parts, how it works, published testimonials, booking CTA, WhatsApp |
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
5. Optional, for delivered/read ticks and customer replies: in **Meta → WhatsApp → Configuration**, paste the **Callback URL** and **Verify token** shown in Settings, press *Verify and save*, subscribe to **messages**, and save the **app secret** (App settings → Basic) in Settings so webhook calls are signature-checked.

How it works:

- The token and app secret are stored **encrypted in Supabase Vault**. Only the owner can save or remove them, and they are never sent back to any browser (Settings shows only the last 4 characters).
- New enquiries, finance applications (and every finance status change), service bookings and gold loan leads trigger the `whatsapp` Edge Function (`supabase/functions/whatsapp`). It messages the customer and, if set, sends a new-lead alert to the owner number. A WhatsApp failure never blocks the form.
- Each record is messaged at most once per event. Every message, its delivery status and any error are listed under *Recent WhatsApp messages*.
- Template parameters: enquiry and gold `{{1}}` name, `{{2}}` reference; finance `{{1}}` name, `{{2}}` reference, `{{3}}` status; service `{{1}}` name, `{{2}}` reference, `{{3}}` preferred date; owner alert `{{1}}` lead type, `{{2}}` customer name, `{{3}}` phone, `{{4}}` reference.

### Demo mode

Use **Staff & partner demo access** on the demo login page, or log in with any mobile number; the OTP is `123456`. Inside a dashboard, the **Demo: view as** switcher changes the role, and the account menu has **Reset demo data**. The demo clock is fixed to the upcoming Monday at 9:30 AM, so the scripted follow-up *"Call Ram Sharma today at 11:00 AM."* always appears on that day.

## Stack

React 18, TypeScript, Vite, Tailwind CSS 3, React Router 7, lucide-react and supabase-js. The charts are SVG components written for this project, and the vehicle images are vector illustrations.

The Supabase URL and publishable key are built into `src/lib/supabase.ts`. The publishable key is designed to be public; row-level security protects the data. To use a different project, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.

## Structure

```
src/
  types/            domain model (mirrors the planned Phase 2 tables)
  data/             catalog.ts (vehicles), seed.ts (deterministic fictional CRM data)
  store/AppStore    single store; in live mode every action writes to Supabase and then refreshes
  services/live.ts  Supabase reads, writes and row → type mapping
  lib/mode.ts       live / demo switch
  i18n/             English / Hindi dictionary + provider
  lib/              dates (demo clock), formatting (INR), analytics helpers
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
  - switch on SMS, Google, custom SMTP and email-code templates in the Supabase dashboard (see the list above)
  - call tracking: employee call counts are read from `employee_daily_activity` and `employee_monthly_metrics`, which nothing fills yet

## Design reference

The reference video is a premium real-estate landing page. This build follows its layout patterns and applies the Lovewanshi navy and gold identity:

- a bold uppercase headline that appears with a blur-in animation
- a hero image with a tabbed search panel (Buy / Sell / Finance)
- a stats row, two- and three-column listing cards, and a partner logo marquee
- a testimonial carousel, service cards with dark caption bars, and an FAQ accordion
- an image CTA banner, a footer with a large wordmark, and a back-to-top button
