# Lovewanshi Enterprises & Auto Dealer — Phase 1 frontend

The website, CRM and business-management platform for **Lovewanshi Enterprises and Auto Dealer** (Bawdikheda, Madhya Pradesh).

**Phase 1 is a frontend demo.** All data is fictional sample data stored in the browser. Authentication, OTP, Google sign-in, bank APIs, WhatsApp and call tracking are simulated and clearly labelled as demo.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build into dist/
```

Demo logins: open `/login` and use **Staff & partner demo access** (Owner, Manager, Employee, Bank Partner, Customer), or log in with any mobile number. The OTP is `123456`.
Inside a dashboard, the **Demo: view as** switcher changes the role. The account menu has **Reset demo data**.

The demo clock is fixed to the upcoming Monday at 9:30 AM, so the scripted follow-up *"Call Ram Sharma today at 11:00 AM."* always appears on that day.

## Stack

React 18, TypeScript, Vite, Tailwind CSS 3, React Router 6 and lucide-react. There are no other runtime dependencies: the charts are SVG components we wrote ourselves, and the vehicle images are vector illustrations.

## Structure

```
src/
  types/            domain model (mirrors the planned Phase 2 tables)
  data/             catalog.ts (vehicles), seed.ts (deterministic fictional CRM data)
  store/AppStore    single frontend store; every mutation is an action (the Phase 2 API seam)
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

Visiting another role's route shows an **Access restricted** screen. In Phase 2 these rules become database row-level security policies.

## Phase 2 hand-off

The Supabase database is built: schema, row-level security and form RPCs are in `supabase/`. See `supabase/README.md`.


- Replace the bodies of the actions in `store/AppStore.tsx` with API calls (for example, Supabase inserts and updates). Load the collections from the server instead of `data/seed.ts`. Components do not need to change.
- Replace `DEMO_NOW` in `lib/date.ts` with `new Date()`.
- `VehicleArt` already accepts `src`, so uploaded vehicle photos render in place of the illustrations.
- Connect the real OTP/SMS provider, Google OAuth, the WhatsApp Cloud API and call tracking at the simulated points in `pages/auth` and `Settings → Integrations`.

## Design reference

The reference video is a premium real-estate landing page. This build follows its layout patterns and applies the Lovewanshi navy and gold identity:

- a bold uppercase headline that appears with a blur-in animation
- a hero image with a tabbed search panel (Buy / Sell / Finance)
- a stats row, two- and three-column listing cards, and a partner logo marquee
- a testimonial carousel, service cards with dark caption bars, and an FAQ accordion
- an image CTA banner, a footer with a large wordmark, and a back-to-top button
