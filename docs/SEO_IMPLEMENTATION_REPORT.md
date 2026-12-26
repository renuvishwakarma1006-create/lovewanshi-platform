# SEO implementation report

- **Branch:** `seo-enterprise`. Not merged into `main`.
- **Production:** nothing on the live website has changed.
- **Findings and baseline:** see `docs/COMPLETE_SEO_AUDIT.md`.

---

## Stage B: Technical SEO (completed 26 December 2026, awaiting approval)

### 1. What was fixed

| # | Audit finding | What changed | How it was verified |
|---|---|---|---|
| H1 | Deleted or unknown vehicles were indexable "soft 404s" | **`middleware.js`** (Vercel Routing Middleware, runs only on `/vehicle/*` and `/hi/vehicle/*`) checks the vehicle in the database before the page is served. Details are below the table | `tests/seo.test.mjs`: 9 checks, including a fake database for the sold, available, database-down and no-page cases |
| H2 | Account pages were indexable with the home title | `/recover`, `/reset-password`, `/verify`, `/welcome` and `/auth/callback` have their own HTML files with `noindex` and no canonical. Every sign-in, account and dashboard address (`/login`, `/signup`, `/staff-login`, `/app/*`, `/auth/*` …) also sends an `X-Robots-Tag: noindex, nofollow` header. `robots.txt` no longer blocks `/login` and `/signup`, so crawlers can read the noindex. `/app/` stays blocked | 11 addresses tested for header + no canonical |
| H3 | Hindi canonical conflicted in the raw HTML | Hindi pages moved to **their own addresses**: `/hi`, `/hi/finance`, `/hi/vehicle/…` and so on. Details are below the table | 7 page pairs × 4 checks, plus 4 redirect checks, plus browser tests of switching and navigation |
| H4 | The raw HTML had no page content | Every public page's HTML contains a short plain-HTML summary inside `<div id="root">` (details below the table). Visitors see the full page as before | Checked on 14 pages. Screenshot of the page with JavaScript off reviewed |
| C1 | Vehicle page CLS was 0.642 | The cause was measured with a layout-shift trace: while the stock was loading, the page was only 200 px tall, so the footer jumped when the vehicle arrived. The loading placeholder now has the same shape as the page | Lighthouse: CLS **1.125 → 0.000** (same-server comparison) |
| H9 | Finance and Inventory loaded slowly on mobile | See the performance list below the table | Lighthouse medians below |
| C2 | No tracking at all | **GA4 event tracking prepared, but OFF** until a Measurement ID is supplied. Details are below the table | Browser test with a test ID (`G-TEST12345`); external call blocked, events read from `dataLayer` |
| M4 | 404 page canonical pointed to `/404` and carried business data | Pages hidden from Google get no canonical. Addresses without their own file (dashboards, 404s) use a plain shell `dist/app.html` with no business data | SEO test |
| M5 | `/service/track` was in the sitemap | Marked noindex. The sitemap function leaves it out in the new format | SEO test |

**H1: vehicle status codes from the middleware**

| Vehicle state | Answer |
|---|---|
| Available or reserved | Normal page, unchanged |
| **Sold** | **410 Gone** + `noindex`. People still see the page, which shows "sold" |
| **Deleted, unknown or invalid address** | **404 Not Found** + `noindex`. People see the app's new "This vehicle is no longer available" page, with links to available stock and Contact |
| Database slow or down (2.5 s timeout) | Normal page. It fails open, so a real vehicle can never be hidden by mistake |

- **No vehicle is redirected to the home page.**
- A **301** needs a genuine replacement. The database has no "replaced by" link today, so none is issued. Stage D can add one if the owner wants to point a sold listing at the same model re-listed.
- In the browser, a missing vehicle's page also sets `noindex`.

**H3: Hindi addresses**

- Each language's page has a **self-referencing canonical**: `/finance` → `/finance`, `/hi/finance` → `/hi/finance`.
- Both pages carry the **same hreflang trio**: `en`, `hi`, `x-default` = English.
- Each page has `<html lang>` set correctly, and Hindi titles and descriptions are in the raw HTML.
- **Old `?lang=hi` links move permanently** (308) to `/hi/…`. This only applies to website pages; `/login?lang=hi` is untouched.
- Choosing Hindi moves the visitor to the `/hi/…` address. Choosing English moves them back. A visitor who chose Hindi and clicks a link lands on the Hindi address.
- One layout is used for both languages, so switching doesn't reload the header or footer.

**H4: the page summary in the raw HTML**

- It contains: a breadcrumb, the H1, the description, vehicle facts where relevant (price, year, condition, location, fuel, power, status), a factual business description, the address, phone (`tel:`), WhatsApp, email, opening hours, and links to the main sections. It exists in English and Hindi.
- **React replaces it** the moment the app starts.
- Replacing content is not counted as a layout shift: CLS stayed 0.

**H9: performance changes**

- The home banner (94 KB) used to be preloaded on **every** page. It is now preloaded on the home page only.
- Each page preloads **its own** main image: the Finance photo, the first vehicle photo on Inventory, the vehicle's photo on a vehicle page.
- The hidden right-hand banner photo in page headers (100 KB) used to download on phones although it isn't shown there. It is now a `<picture>`, so phones don't download it. Desktops no longer download the phone-only Finance photo.
- Finance phone photo: 146 KB → 102 KB (same size, high-quality WebP).
- Logo mark: 37 KB → 19 KB copy, sharp up to 50 px tall on 3× screens.
- The first two vehicle photos on Inventory load immediately with high priority. The others stay lazy, and category pictures are now lazy.

**C2: what GA4 tracking measures once it is switched on**

| Event | When it is sent |
|---|---|
| `page_view` | Every public page, sent once, with the page's own title and the language |
| `phone_click` | A visitor taps a phone link |
| `whatsapp_click` | A visitor taps a WhatsApp link |
| `generate_lead` | A form is sent successfully. Includes `form_type`: vehicle_enquiry, finance_enquiry, finance_application, service_request, service_booking or gold_loan, and the vehicle category where there is one |
| `review_submitted` | A review is sent (counted separately, not as a lead) |

**Never sent:** name, phone, email, message, amounts or reference numbers. The browser test confirmed none of these appear.

Other privacy safeguards:
- Not loaded on `/app/*`, sign-in or account pages.
- IP anonymised. Google Signals and ad personalisation are off.
- Page queries are dropped except the vehicle-category filter.
- The Privacy page shows a "Website statistics" paragraph **only when analytics is on**.

### 2. Files changed

| File | Change |
|---|---|
| `middleware.js` (new) | Vehicle 404/410 decision at the server |
| `vercel.json` | `?lang=hi` → `/hi/…` permanent redirects. Fallback rewrite → `/app.html`. `X-Robots-Tag` on private addresses. Sitemap proxy uses `?hi=path` |
| `scripts/seo-build.mjs` | English + Hindi HTML files, page summary, per-page preloads, `app.html`, noindex utility pages, optional Search Console tag |
| `scripts/verify-build.mjs` | The build now also stops if a page lacks its own canonical, its language, its summary, or has the wrong robots rule, or if `app.html` or the fallback rule is missing |
| `src/lib/seo.ts` | `/hi` helpers. Self-referencing canonical per language. No canonical on noindex pages |
| `src/lib/seo-routes.json` | Opening hours (as shown on the Contact page). Hindi address parts. Utility pages (noindex). `/service/track` noindex |
| `src/lib/track.ts` (new) | GA4 (off without an ID), privacy rules |
| `src/App.tsx` | One route tree for `/…` and `/hi/…`. Language/address sync. Page-view reporting |
| `src/i18n/I18nProvider.tsx`, `src/components/site/LanguageSwitch.tsx` | Hindi from the address. The switch moves between addresses |
| `src/components/site/Navbar.tsx`, `SiteLayout.tsx` | Treat `/hi/…` like the English page (menu highlight, home layout). `<picture>` for the header banner |
| `src/pages/site/VehicleDetail.tsx` | Same-shape loading placeholder (CLS). "No longer available" state with noindex |
| `src/components/site/VehicleArt.tsx`, `VehicleCard.tsx`, `src/pages/site/Inventory.tsx` | Priority loading for the first photos. Lazy category pictures with dimensions |
| `src/components/site/FinanceHero.tsx`, `Logo.tsx` | `<picture>` with reserved size for the Finance photo. Smaller logo file |
| `src/services/live.ts`, `financePartners.ts`, `serviceCentre.ts` | Count a successful form as an anonymous lead (no change to what is sent to the database) |
| `src/pages/site/Privacy.tsx` | Statistics paragraph, shown only when GA4 is on |
| `supabase/functions/sitemap/index.ts` | `?hi=path` lists `/hi/…` addresses and leaves out `/service/track`. **Without the parameter the output is unchanged.** Not deployed yet |
| `public/robots.txt` | Blocks `/app/` only. The sitemap line is unchanged |
| `public/brand/lw-mark-sm.webp` (new), `public/images/finance-hero-mobile.webp` | Lighter images |
| `tests/vercel-local.mjs` (new) | Serves the build the way Vercel does: middleware, redirects with query conditions, files, rewrites, headers, gzip. Uses the same route matcher as Vercel (path-to-regexp 6) |
| `tests/seo.test.mjs` (new) | 72 technical SEO checks |
| `.github/workflows/website-tests.yml`, `package.json` | SEO checks added to the automatic tests. New scripts `serve:vercel` and `test:seo`. Dependency `@vercel/functions` (middleware) and dev dependency `path-to-regexp` (emulator) |

### 3. Performance: before and after

**Method:**
- Lighthouse 12, mobile, simulated slow 4G and a 4× slower CPU.
- 3 runs per page, medians.
- **Both versions were served by the same local Vercel-like server:** the current live code (`main`) and this branch. Vehicle data and photos come from the live database in both.
- The PageSpeed Insights API quota was used up that day.

| Page | Performance | LCP | CLS | TBT | FCP |
|---|---|---|---|---|---|
| `/` before → after | 85 → **88** | 3.9 s → **3.5 s** | 0 → 0 | 90 → 98 ms | 2.3 → **2.0 s** |
| `/finance` | 83 → **86** | 3.3 s → 3.5 s | 0.001 → 0.001 | 264 → **180 ms** | 2.6 → **2.1 s** |
| `/inventory` | 72 → **79** | 5.7 s → **4.8 s** | 0.040 → **0.028** | 176 → **158 ms** | 2.5 → **2.1 s** |
| `/vehicle/…` | 43 → **91** | 11.3 s → **3.1 s** | 1.125 → **0.000** | 190 → **89 ms** | 2.7 → **2.0 s** |

Measured on the live website during the audit, for reference:

| Page | Performance | LCP | CLS |
|---|---|---|---|
| `/` | 88 | 3.1 s | 0 |
| `/finance` | 77 | 5.4 s | 0 |
| `/inventory` | 73 | 6.0 s | 0.028 |
| `/vehicle/…` | 54 | 5.6 s | 0.642 |

**SEO, Best practices and Accessibility** scores are unchanged: 100, 100, 96–100.

**Honest notes:**
- **CLS target (< 0.1) is met on every page.**
- **LCP target (≤ 2.5 s on simulated slow 4G) is not yet met** on any page (3.1–4.8 s). Lighthouse shows 76–85% of LCP is "render delay": the app's JavaScript has to start and read the stock before the main image can be drawn. Closing that gap needs deeper work, planned for Stage G:
  - pre-rendering the main content at build time
  - smaller vehicle photos generated on upload. Supabase's on-the-fly image resizing is not available on the current plan: it returned HTTP 403
- Real visitors on 4G or Wi-Fi are usually faster than this simulation. Chrome field data (CrUX) for the domain will appear once it has enough visitors.
- **Finance LCP** is about the same locally (3.3 → 3.5 s, within run-to-run variation). On the live site it was 5.4 s, mostly because the 94 KB home banner competed with it. That banner is no longer preloaded on Finance.

### 4. Tests

| Test | Result |
|---|---|
| `npm run build` (TypeScript check, SEO pages, extended safety check) | ✅ passed: 40 pages in English and Hindi, 19 fixed page files checked |
| `tests/seo.test.mjs` on the build via `tests/vercel-local.mjs` | ✅ **72/72** |
| `tests/smoke.mjs` (30 checks: public pages, customer login form, dashboards redirect to sign-in when logged out, no page errors) on the build | ✅ **30/30** |
| Same smoke test on the dev server (as GitHub runs it) | ✅ **30/30** |
| Form submission in a browser: Contact enquiry with the database call intercepted, so nothing was saved and no automation emails were sent | ✅ success panel and reference shown. The request to `submit_enquiry` still carries the customer's details unchanged |
| GA4 with a test ID: events and personal-data check | ✅ `page_view` once with the correct title, `generate_lead`, `phone_click`, `whatsapp_click`. No name, phone, message or reference in any event |
| Language: switch EN ↔ हिं on a website page and on a sign-in page, navigate while in Hindi, browser Back | ✅ addresses, `<html lang>` and canonicals all correct |
| Visual comparison before/after: Finance and Inventory (phone), Finance and Contact (desktop) | ✅ identical |
| GitHub Actions on this branch (build + smoke + SEO), run 51967830217 | ✅ all steps passed |
| Vercel preview build of this branch (commit `f726c31`) | ✅ "Deployment has completed": Vercel built the site **including `middleware.js`** without errors. This is a preview, not production |

**Not tested, and why:**
- **Signing in to dashboards:** this needs staff passwords, which I do not use. The dashboards' code was not changed except the language switch, which was tested on sign-in pages. The sign-in guards were tested.
- **Real form submissions:** these would create real enquiries and send live automation emails to staff.
- **The middleware on Vercel itself:** I have no access to the Vercel project. The branch preview built successfully, but every page there is behind Vercel's login (Vercel Authentication answers 302 to sign-in), so its answers could not be read from here. It was tested with the local emulator using Vercel's own route matcher and Vercel's official helper (`@vercel/functions`). If middleware ever fails on Vercel, it is written to pass requests through unchanged.

### 5. Remaining problems

1. **LCP is still above 2.5 s** in Lighthouse's slow-4G simulation (see the notes above). This is planned for Stage G.
2. **Unknown non-vehicle addresses** (for example `/some-typo`) still answer 200, with `noindex` set by the page. Google accepts this for single-page apps. A true 404 for every unknown address is possible with the same middleware but needs a maintained list of valid addresses. It is deferred to avoid ever 404-ing a real page.
3. **Vehicle data quality:** the one listing shows as "2025 MAHINDRA 605 NOVO 4WILL 2025", and its page heading is "2025". The brand field appears to hold the model and the model field holds the year. Please correct it in Owner → Vehicles: Brand `Mahindra`, Model `605 Novo 4WD` (or the exact model). The new page titles avoid repeating the year where they can.
4. **Finance partner pages** still say "Vehicle Finance Partner" while no partnership is confirmed in the database (audit H7). The wording fix is planned for Stage E.
5. **The sitemap function must be deployed when this goes live,** so the sitemap lists `/hi/…` addresses. Until then, old `?lang=hi` entries redirect permanently to the right page, which is harmless.

### 6. Information needed from you

1. **Opening hours:** the business data and page summaries use the Contact page's hours: Mon–Sat 9:00 AM–7:30 PM, Sun 10:00 AM–2:00 PM. The footer shows only Mon–Sat. Please confirm the correct hours.
2. **Google Analytics 4,** when you want tracking:
   1. Create a GA4 property at analytics.google.com.
   2. Copy its **Measurement ID** (`G-…`).
   3. Add it in Vercel → lovewanshi-platform → Settings → Environment Variables as `VITE_GA4_ID` (Production).
   4. Redeploy.

   I need only the ID, which is not secret, never a password.
3. **Google Search Console:** use a **Domain** property with the TXT record in Hostinger DNS (no code needed). An HTML-tag code also works: put it in the Vercel variable `GOOGLE_SITE_VERIFICATION`.
4. **Optional, to test the preview before going live:** open `https://lovewanshi-platform-git-seo-enterprise-shrishti-creation-point.vercel.app/vehicle/00000000-0000-0000-0000-000000000000` while signed in to Vercel. It should show "This vehicle is no longer available", and the browser's network tab should show status 404.
5. **Approval to go live.** Merging `seo-enterprise` into `main` deploys this to production, and the sitemap function must be deployed at the same moment. I will not do either without your approval.
