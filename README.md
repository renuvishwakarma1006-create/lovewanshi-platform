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

### Live mode

- Customers sign up with email and password. A confirmation email is sent. Mobile OTP and Google sign-in work once those providers are switched on in Supabase (see below).
- Every new account starts as a **customer**. To make the first owner, sign up on the site, then run this in the Supabase SQL editor:
  ```sql
  update public.profiles set role = 'owner' where email = 'you@example.com';
  ```
  Then sign out and back in. Staff and bank accounts are linked the same way; `supabase/README.md` has the steps.
- Website forms (enquiry, finance, service, gold loan, review) call database functions. These create the customer, assign an employee and notify the team.

### Supabase settings to finish in the dashboard

- **Authentication → URL Configuration**: set **Site URL** to the Vercel address (for example `https://lovewanshi-platform.vercel.app`). Add it under **Redirect URLs** as well, so confirmation and password-reset links open the live site.
- **Authentication → Providers → Phone**: connect an SMS provider (Twilio, MessageBird, Vonage or Textlocal) to turn on mobile OTP login.
- **Authentication → Providers → Google**: add a Google OAuth client to turn on "Continue with Google".
- The vehicle listings and bank partners in the database are **starter samples**. Edit or remove them in Owner → Vehicles. Bank contact details are blank, and the contact phone and email in Owner → Settings are placeholders.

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
  - the SMS provider and Google OAuth (Supabase dashboard settings)
  - the WhatsApp Cloud API
  - call tracking: employee call counts are read from `employee_daily_activity` and `employee_monthly_metrics`, which nothing fills yet

## Design reference

The reference video is a premium real-estate landing page. This build follows its layout patterns and applies the Lovewanshi navy and gold identity:

- a bold uppercase headline that appears with a blur-in animation
- a hero image with a tabbed search panel (Buy / Sell / Finance)
- a stats row, two- and three-column listing cards, and a partner logo marquee
- a testimonial carousel, service cards with dark caption bars, and an FAQ accordion
- an image CTA banner, a footer with a large wordmark, and a back-to-top button
