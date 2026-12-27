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

*(Reworked in Stage I. The current list is in `docs/ANALYTICS_SETUP_GUIDE.md`.)*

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

---

## Stage C: On-page and local SEO (completed 26 December 2026, awaiting approval)

### 1. Your additional requirements

| # | Requirement | What was done |
|---|---|---|
| 1 | **Business hours:** do not assume, keep flagged | Hours are **removed** from everything Stage B added: page summaries and search data. They return only when `hoursConfirmed` is set to `true` in `src/lib/seo-routes.json` (a test checks this). The existing Contact page and footer still show their two different versions, unchanged. The conflict is flagged in `LOCAL_SEO_STRATEGY.md` §2 |
| 2 | **Tractor listing "2025"** | Investigated; see §2 below. **Frontend fixed. Database not changed: a correction is proposed for your approval** |
| 3 | **On-page SEO** | Every public page has a new unique title and description (English + Hindi), keyword-led headings where the old ones were slogans, breadcrumb data, and structured data. Details in §3 |
| 4 | **Local SEO** | Bawdikheda is in the titles and headings where the service happens. Business data is limited to verified facts. Towns are **not** used until confirmed. Google Business Profile plan written. See `docs/LOCAL_SEO_STRATEGY.md` |
| 5 | **Keyword strategy** | `docs/KEYWORD_STRATEGY.md`: 16 clusters covering all the topics you listed, the target page for each, and words we avoid. No invented search volumes |
| 6 | **Finance companies** | No lender is called a partner unless confirmed; none is confirmed today. Details in §4 |
| 7 | **Unknown addresses → 404** | Done. The server now answers **404** for every address the website does not have. Details in §5 |
| 8 | **Testing** | All passed; see §7 |

### 2. Tractor listing: investigation and proposed correction

**What is stored in the database** (table `vehicles`, id `903f48f3-b882-4096-9e15-09eaefca7848`):

| Field | Stored value | What it should hold |
|---|---|---|
| `brand` | `MAHINDRA 605 NOVO 4WILL` | Manufacturer only |
| `model` | `2025` | Model name |
| `year` | `2025` | Model year ✅ |
| `description` | `Certified pre-owned MAHINDRA 605 NOVO 4WILL 2025 available at Bawdikheda.` | Neutral text, written automatically |

**Why the heading showed "2025":**
- The page heading displayed **only the `model` field**, and the model field contains the year.
- The data was typed into the wrong boxes. The Owner → Vehicles form had no examples or hints for Brand and Model.

**Fixed in code (no data changed):**
- The vehicle heading now shows **brand + model**. Titles no longer repeat the year when the model text already contains it.
- The Owner → Vehicles form now has hints and examples: Brand "e.g. Mahindra"; Model "e.g. 605 Novo (the year has its own box)". This prevents the mix-up in future.
- The automatic description used to say "Certified pre-owned …" for every used vehicle. That is an unverified claim. It now says "Used … (year) available at …" for new saves. Old text is shown neutrally on the website and in search data.

**Proposed database correction.** I have **not** applied it; I need your OK and one fact from you:

| Field | Now | Proposed |
|---|---|---|
| `brand` | MAHINDRA 605 NOVO 4WILL | **Mahindra** |
| `model` | 2025 | **605 NOVO 4WILL** (as you typed it). If "4WILL" means four-wheel drive, the usual spelling is "605 NOVO 4WD". **Please tell me which is correct** |
| `year` | 2025 | 2025 (unchanged) |
| `description` | Certified pre-owned … | "Used Mahindra 605 NOVO 4WILL (2025) available at Bawdikheda." |

- Manufacturer "Mahindra" comes from your own text; the 605 NOVO is a Mahindra model. Nothing is invented.
- Alternatively, you can make the change yourself in **Owner → Vehicles → Edit** on that tractor.

### 3. On-page SEO

**Titles and descriptions** (`src/lib/seo-routes.json`, the single source for the app, the build and the tests):
- New keyword-led titles for all 11 public pages, in English and Hindi.
- **Short brand suffix** "| Lovewanshi" instead of the 41-character full name, so titles fit Google's width. All titles are at most 75 characters, and all 26 English and Hindi titles are different (tested).
- Descriptions are 139–169 characters, factual, and never promise approval.

**Headings (H1)**, keeping the same design and size:
- Inventory: "Vehicle inventory" → **"Vehicles for sale"**
- Finance: "Auto Finance" → **"Vehicle Finance"**
- Finance companies: "Drive Your Dreams. Finance Made Easier." → **"Banks & finance companies for vehicle loans"**
- Gold loan: "Gold Loan Application" → **"Gold Loan Assistance"**
- Service centre: "Expert care for every machine that works for you." → **"Tractor, car & JCB service centre in Bawdikheda"**
- Service category: "Tractors service" → **"Tractors service & repair"**
- Vehicle: model only → **brand + model**
- Home: the slogan heading is kept. The subtitle now reads "New & Used Tractors, Cars & JCB | Service Centre | Finance & Gold Loan".
- Hindi translations were added for every new heading.

**Unverified claims removed from public pages.** These were published before and are now flagged for you to restore if they are true:

| Was | Now |
|---|---|
| "Trusted by 10,000+ Happy Customers" (home) | "Serving customers across Madhya Pradesh" |
| "1 vehicles · 10 locations" (inventory) | "1 vehicles · Bawdikheda, Madhya Pradesh" |
| "certified pre-owned … across our Madhya Pradesh network" | "New and used … at our Bawdikheda showroom, with finance help" |
| "Certified used" (menu), "Used (certified)" (vehicle specs), "New & certified used" | "Used vehicles", "Used", "New & used" |
| "a trusted service centre" | "a service centre" |
| Gold loan: "Fair valuation at partner branches" | "Valuation is done by the bank or finance company" |

**Structured data:** one shared builder, `src/lib/seo-schema.js`, used by both the app and the build. This rules out duplicate or conflicting blocks.

| Page type | Data |
|---|---|
| Home | `AutoDealer` (name, Hindi name, address, phone, email, logo, Instagram, area served: Madhya Pradesh; **no hours, no map position, no rating**) + `WebSite` + `WebPage` |
| Inventory, parts, finance companies list | `CollectionPage` + `BreadcrumbList` |
| Finance, gold loan, service centre, service category | `WebPage` + `BreadcrumbList` + `Service` provided by the business |
| Contact | `ContactPage` + `BreadcrumbList` |
| Vehicle | `ItemPage` + `BreadcrumbList` + `Product`/`Offer` (real price, condition, photos) |
| Other pages | `WebPage` + `BreadcrumbList` |

Further rules:
- Each page has **exactly one** JSON-LD block in its HTML (tested).
- When a visitor moves to another page inside the app, the previous page's block is removed.
- Hindi pages carry Hindi names and `/hi` addresses.

**Internal links:**
- Every page's HTML summary links to all main sections and has a breadcrumb trail.
- Breadcrumb names now match the menu, for example "Vehicles for sale" and "Banks & finance companies".
- Topic landing pages (Stage D/E) will add more contextual links.

### 4. Finance companies: transparency

- The list page is now **"Banks & finance companies"**, not "Our banking & finance partners". It says plainly: *Only lenders marked "Official partner" have a confirmed arrangement with LOVEWANSHI. Others are listed for information.*
- Lender pages:
  - The title is "`<Lender>` — Vehicle Loan Information". "Vehicle Finance Partner" appears only when you have confirmed the partnership.
  - A visible note reads: *A partnership between LOVEWANSHI and `<Lender>` is not confirmed yet. This page is for information; `<Lender>` alone decides eligibility, interest rates, terms and approval.* (also in Hindi)
  - Descriptions say "Partnership not yet confirmed".
- **The 5 lenders whose identity itself is unconfirmed are noindex** and left out of the new sitemap: IndoStar, Tiger Finance, Vastu Finance, Dugar Finance, Baid Finance.
- The other 8 are indexable as information pages: SK Finance, Axis Bank, AU Small Finance Bank, Cholamandalam, Kogta, Kotak Mahindra Bank, TVS Credit, ICICI Bank.
- The "Official partner" badge already depended on the database flag. No lender has it today.

### 5. Unknown addresses now answer 404

`middleware.js` now runs on every page address (not on files):

| Address | Answer |
|---|---|
| Website pages (`/`, `/finance` … and the same under `/hi/…`) | Normal page |
| `/service/<category>` | 404 if no such published category |
| `/finance-partners/<lender>` | 404 if no such lender |
| `/parts/<id>` | 404 if no such published part |
| `/vehicle/<id>` | 404 if deleted or unknown, 410 if sold (Stage B) |
| Sign-in, account and dashboard addresses | Unchanged (noindex, login required). `/hi/login` and similar are 404, since there are no Hindi sign-in pages |
| **Anything else** (typos, old links, `/inventory/extra` …) | **404**, noindex. People still see the website's "page not found" page |
| Database slow or down | Normal page (fail open) |

**Safety:** the build now **stops** if `src/App.tsx` gains an address that the middleware does not know. A new page can never be answered with 404 by mistake.

**Performance cost:**
- Ordinary pages: none (under 1 ms of matching).
- Vehicle, service-category, lender and part pages: one quick database check, about 0.25–0.35 s from this test machine. Usually less from Vercel's network.

### 6. Files changed in Stage C

| File | Change |
|---|---|
| `middleware.js` | All addresses: route list, catalogue checks, 404 for unknown |
| `src/lib/seo-schema.js` + `.d.ts` (new) | Shared structured-data builder |
| `src/lib/seo-routes.json` | New titles and descriptions (EN/HI), breadcrumb names, page types, services, short names, `hoursConfirmed: false`, Instagram |
| `src/lib/seo.ts` | Short title suffix. Page structured data per route. `usePageLd`. Removes stale build-time data after navigation |
| `scripts/seo-build.mjs` | Shared builder. Hours only when confirmed. Honest lender pages (noindex when identity unconfirmed). Better service descriptions. Neutral vehicle text |
| `scripts/verify-build.mjs` | Build stops if an app address is unknown to the middleware |
| `supabase/functions/sitemap/index.ts` | New format leaves out noindex lenders (still not deployed) |
| `src/pages/site/VehicleDetail.tsx` | Heading brand + model, no repeated year, neutral description, "Used" instead of "Used (certified)" |
| `src/pages/site/partners/FinancePartners.tsx` | Transparent wording, partnership note, noindex for unconfirmed identity |
| `src/pages/site/service/ServiceCategory.tsx`, `Parts.tsx`, `Privacy.tsx` | Shared structured data. Better category description |
| `src/components/site/FinanceHero.tsx`, `src/pages/site/GoldLoan.tsx`, `service/ServiceHome.tsx`, `Inventory.tsx`, `Navbar.tsx` | Headings and wording (§3) |
| `src/i18n/dict.ts`, `src/i18n/hi.ts` | Wording without unverified claims. Hindi for new text |
| `src/pages/owner/Pages.tsx` | Brand/Model hints. Automatic description without "Certified" |
| `tests/seo.test.mjs` | Now 201 checks: 404s, titles, structured data, honesty checks |
| `docs/KEYWORD_STRATEGY.md`, `docs/LOCAL_SEO_STRATEGY.md` (new) | Strategies |

### 7. Tests

| Test | Result |
|---|---|
| Production build (TypeScript, SEO pages, safety check including the new route check) | ✅ |
| `tests/seo.test.mjs` | ✅ **201/201**. This includes 8 unknown addresses → 404, 12 real addresses and files → 200, one valid JSON-LD block per page (26 pages), no ratings or hours in data, unique titles at most 75 characters, honest lender wording, unconfirmed-identity lender noindex, and no "10,000+", "10 locations" or "certified" in the HTML |
| `tests/smoke.mjs` on the build | ✅ **30/30** |
| `tests/smoke.mjs` on the dev server | ✅ **30/30** |
| Browser check of 13 pages (titles, H1, canonical, structured data), in-app navigation, and Hindi pages | ✅ No page errors. No leftover vehicle data after moving to Finance |
| Visual check, phone and desktop: Home, Finance, Finance companies, a lender page, Gold loan, Service | ✅ Layout unchanged; new headings fit. One fix applied: the home subtitle was shortened, because on desktop the longer version ran under the banner photo |
| Lighthouse (local, median of 3) | Finance 84 (LCP 3.5 s, CLS 0.05), Vehicle 90 (LCP 3.1 s, CLS 0). SEO **100**, Best practices **100** and Accessibility 96–100 on all 5 pages checked |
| Supabase security advisor | No new findings: Stage C changed no database objects. Existing items are listed below |
| GitHub Actions on this branch, run 51971535335 (build, smoke, SEO checks) | ✅ passed |
| Vercel preview build of commit `2729225` (includes the new middleware) | ✅ "Deployment has completed" (preview only, not production) |

**Not tested:**
- dashboards after sign-in (no staff passwords used)
- real form submissions (would trigger live staff emails)
- the preview on Vercel (behind Vercel login)

### 8. Remaining issues

1. **LCP is still 3.1–3.5 s** in the slow-4G simulation (target 2.5 s). This is planned for Stage G.
2. **Finance page CLS is 0.05** (under the 0.1 limit). The new two-word heading can change line breaks when the web font arrives. A small fix is possible in Stage G.
3. **Claims still on pages, for your review in Stage E:**
   - Home strip: "Trusted Dealer — 100% Genuine", "Gold Loan — Quick Approval"
   - Gold loan page: "Quick Approval", "Attractive Interest Rates"

   Approval and rates are the lender's decision, so these should be reworded in Stage E (finance).
4. **Existing security advisor items** (not caused by SEO work, listed for awareness):
   - The database function `rls_auto_enable()` can be called by anyone. This should be locked down, which is a database change and needs your approval. *(Stage J: the call has no effect; see `docs/FINAL_PRODUCTION_READINESS_REPORT.md`, section 3.)*
   - "Leaked password protection" is off in Supabase Auth. You can switch it on: Authentication → Policies, or Security settings.
   - The public form functions (`submit_*`) are public by design.
5. **The sitemap function is still to be deployed** at go-live.

### 9. Information needed from you

1. **Opening hours:** the real hours, including Sunday. Then I'll publish them consistently: footer, contact page and search data.
2. **Tractor data:** approve the correction in §2, and tell me whether the model is "605 NOVO 4WILL" or "605 NOVO 4WD".
3. **Towns served:** which towns around Bawdikheda the business genuinely serves.
4. **Pin code and district** of the showroom.
5. **Claims:** are any of these true and provable? "10,000+ customers", "certified" used vehicles, other branches. If not, they stay removed.
6. **Finance partners:** which lenders have a real arrangement with LOVEWANSHI. Mark them in Owner → Banks; the website then shows the "Official partner" badge and partner wording automatically.

---

## Stage D: Vehicle and inventory SEO (completed 26 December 2026, awaiting approval)

### 1. Vehicle category landing pages

| Address | Shows | Title (EN) |
|---|---|---|
| `/vehicles/tractors` | All tractors in stock | Tractors for Sale in Bawdikheda – New & Used |
| `/vehicles/used-tractors` | Used tractors | Used Tractors for Sale – Second-Hand Tractors, Bawdikheda |
| `/vehicles/new-tractors` | New tractors | New Tractors for Sale in Bawdikheda |
| `/vehicles/cars` | Cars and four-wheelers | Cars & Four-Wheelers for Sale in Bawdikheda |
| `/vehicles/used-cars` | Used cars | Used Cars for Sale – Second-Hand Cars, Bawdikheda |
| `/vehicles/harvesters` | Harvesters | Harvesters for Sale – Combine Harvesters, Bawdikheda |
| `/vehicles/jcb` | JCB and construction equipment | JCB, Backhoe Loaders & Construction Equipment for Sale |
| `/vehicles/matador` | Matador vehicles | Matador Vehicles for Sale in Bawdikheda |
| `/vehicles/pickups` | Pickup vehicles | Pickup Vehicles for Sale in Bawdikheda – New & Used |
| `/inventory` *(existing)* | **All new and used vehicles** | New & Used Tractors, Cars & JCB for Sale, Bawdikheda |

**Every category page has:**
- Hindi version (`/hi/vehicles/…`)
- unique title and description
- keyword H1
- breadcrumb (visible and in the data)
- the matching stock
- a factual introduction (no claims)
- links to finance help, selling or exchanging a vehicle, and that kind's service page
- links to the other categories and to all vehicles
- the mobile action bar
- structured data: `CollectionPage` + `BreadcrumbList` + `ItemList` (links to each vehicle)

**Empty categories are not thin pages.**
- A category with no vehicle in stock is **noindex** and is left out of the sitemap.
- It shows "Tell us what you are looking for" with an enquiry form.
- It becomes indexable automatically when stock arrives. The raw HTML is always indexable; only the app adds noindex, so an old build can never hide new stock.
- **Today:** tractors and used tractors are indexable. The other 7 are noindex, because no stock of those kinds is listed.

**The menu** (Vehicles) now links to these pages instead of filtered inventory addresses.

### 2. Individual vehicle pages

| Requirement | Done |
|---|---|
| **Search-friendly address** | `/vehicle/<condition>-<brand>-<model>-<year>-<kind>-<id>`, for example `/vehicle/used-mahindra-605-novo-4will-2025-tractor-903f48f3-…`. The id at the end keeps it unique and stable. It is built only from the listing's own fields |
| **One address per vehicle (no duplicates)** | The old id-only address and any out-of-date name (after brand or model is corrected) answer **301** to the current address. The query string is kept, so WhatsApp shares still work. Inside the app the address is replaced too. Canonical = the readable address. *Note:* after the proposed tractor data correction, the address stays exactly the same |
| **Unique title and description** | `<Brand Model> — Used/New <Kind> for Sale in <Location>`, with the year shown once |
| **Manufacturer, model, year, condition** | Shown and used exactly as stored. **No data was changed.** The tractor still needs the correction proposed in Stage C |
| **Specifications** | Only the stored fields: year, power, fuel, usage, transmission, owners, location |
| **Alt text** | For example "Used MAHINDRA 605 NOVO 4WILL tractor (2025) – photo 2 of 6", on the main photo and the thumbnails. Cards say "Used `<brand> <model>` tractor" |
| **Availability** | Badge "Available" or "Reserved" (was "Verified"). Product data: `InStock`, or `LimitedAvailability` when reserved |
| **Location** | The listing's location field (always Bawdikheda today) |
| **Enquiry, WhatsApp, call** | The existing buttons and form, plus the mobile bar. The WhatsApp message names the vehicle and links to its page |
| **Breadcrumbs** | Home › Vehicles for sale › `<category page>` › `<vehicle>`, visible and in the data |
| **Related inventory** | "More `<category>` for sale" (sold vehicles excluded), plus links to the category page, all vehicles and finance |

**Unverified per-listing claims removed:**
- Every vehicle showed "RC & insurance verified", "120-point inspection" (or "Manufacturer warranty"), "Free first service" and a "Verified" badge, whatever the vehicle.
- These are now "Exchange of your old vehicle: ask us" and "Finance help with banks and finance companies".
- The "Loan ready" badge is now "Finance help".
- "Get the best price" is now "Ask for the price".

### 3. Dynamic inventory: what happens in each state

| Vehicle state | Page | Status | Sitemap | Category pages |
|---|---|---|---|---|
| Added (available) | Works immediately at its readable address | 200 | Included automatically (live sitemap) | Listed |
| Reserved | Normal page, "Reserved" | 200 | Included | Listed |
| Details edited (name changed) | New readable address | Old address → **301** | New address | Listed |
| **Sold** | Still opens for people, showing "sold"; noindex | **410 Gone** | Removed | Removed |
| **Deleted** | "No longer available" page with links | **404** | Removed | Removed |
| Unknown or invalid address | Not-found page | **404** | — | — |

- The database has no "unpublished" or "draft" state for vehicles; the only states are available, reserved and sold. If one is added later, it should be treated like sold.
- **Duplicates prevented:**
  - one canonical address per vehicle (301 for others)
  - `?lang=hi` → `/hi/…`
  - filtered inventory views keep the canonical `/inventory`

### 4. Product structured data

- `Product` + `Offer` is output **only when the listing is eligible**: a real price above 0, at least one real photo, and not sold. Otherwise the page keeps `ItemPage` + breadcrumb only.
- Fields come only from the listing: name, brand, model, category, description (the automatic "Certified" text is neutralised), photos, price in INR, condition, availability, seller = the business.
- **No ratings, reviews, warranty or invented specifications.**
- Checked by the tests: Product present on the eligible listing, and absent when not eligible (logic), in both English and Hindi.

### 5. Vehicle images

| Item | Done |
|---|---|
| **Main photo** | Preloaded in the page HTML, high priority, explicit `sizes`. The gallery box has a fixed shape (no layout shift) |
| **Responsive sizes** | Supabase image resizing is not available on the current plan (HTTP 403). New uploads now also store a **640-px copy**, and pages give phones the small file through `srcset`. Existing photos (1600 px, about 80–130 KB) are used as they are; re-uploading a photo creates the small copy |
| **File names** | New uploads are named from the listing, for example `vehicles/v2/2026-12/used-mahindra-605-novo-tractor-1a2b3c4d.webp` (was a random code). Existing files are **not renamed**: that would change stored records |
| **Fallback** | If the small copy cannot be uploaded, the photo is stored the old way and used without `srcset`, so it can never show a broken image |
| **Loading** | The first two cards on listing pages load first; the rest are lazy |

### 6. Search intent and cannibalisation

See `docs/KEYWORD_STRATEGY.md` §5. In short:

| Page | Targets |
|---|---|
| `/inventory` | All vehicles |
| `/vehicles/<kind>` | One kind (its titles never name a model) |
| `/vehicle/<listing>` | The exact model |

The vehicle breadcrumb links up to its category page. The cluster table now marks the vehicle clusters ✅.

### 7. Staff data entry (Owner / Manager → Vehicles)

- **Blocks saving when Model is just a year**, with the message: *"This looks like a year. Put the model name here (e.g. 605 Novo) and the year in the Year box."*
- The Year must be between 1950 and next year; the box accepts digits only.
- Hints and examples on Brand, Model, Year and Usage (hours for tractors, JCB and harvesters; km for cars and pickups).
- **Live preview:** "Your listing will show as" with the heading, condition, kind, year, location and the web address. A warning appears when Brand looks like it contains the model.
- **No vehicle record was changed.**

  Editing the tractor will now ask for the model to be fixed before saving. That is the intended guard: the correction proposed in Stage C still needs your OK and the exact model name.

### 8. Mobile conversion

- **Call / WhatsApp / Enquire bar** fixed to the bottom on phones, on vehicle and category pages:
  - **Enquire** on a vehicle page scrolls to the form; on a category page it opens an enquiry form.
  - **WhatsApp** is pre-filled with the vehicle or category and its link.
  - The round floating WhatsApp button is hidden there on phones, so the two don't overlap.
  - Tablets and desktops keep the existing buttons.
- Category pages show an enquiry form directly when there is no stock.
- **GA4 events** (once switched on) already count `phone_click`, `whatsapp_click` and `generate_lead` from these buttons.

### 9. Files changed in Stage D

| File | Change |
|---|---|
| `src/lib/vehicle-url.js` + `.d.ts` (new) | Readable addresses, id parsing, category page definitions (EN/HI), photo `srcset` |
| `src/pages/site/VehicleCategory.tsx` (new) | Category landing page |
| `src/components/site/MobileCtaBar.tsx` (new) | Mobile Call / WhatsApp / Enquire bar |
| `src/pages/site/VehicleDetail.tsx` | Readable address and replacement, eligible-only Product, category breadcrumb, alt text, `srcset`, related links, honest badges, mobile bar |
| `src/components/site/VehicleCard.tsx`, `VehicleArt.tsx`, `Home.tsx`, `Showroom3D.tsx`, `dashboard/modules/Enquiries.tsx` | Readable vehicle links, alt text, `srcset` |
| `src/components/site/Navbar.tsx`, `WhatsAppButton.tsx`, `SiteLayout.tsx` (PageHero `titleLines`) | Menu links to category pages, hide the round button where the bar is, heading space |
| `src/components/owner/VehiclePhotos.tsx`, `src/pages/owner/Pages.tsx` | Readable file names and 640-px copy; form checks, hints and preview |
| `src/App.tsx`, `src/lib/seo.ts`, `src/i18n/hi.ts` | Route `/vehicles/:slug` (also `/hi/…`); Hindi text |
| `middleware.js` | Category pages known; vehicle 301 to the current address; 404/410 as before |
| `scripts/seo-build.mjs`, `scripts/verify-build.mjs` | Readable vehicle files, category pages with crawlable links, inventory links; route check knows category pages |
| `supabase/functions/sitemap/index.ts` | New format: readable vehicle addresses and stocked category pages (still not deployed) |
| `tests/seo.test.mjs`, `tests/smoke.mjs` | 253 SEO checks; 33 smoke checks (category pages added) |
| `docs/KEYWORD_STRATEGY.md` | Statuses, cannibalisation rules |

### 10. Tests

| Test | Result |
|---|---|
| Production build (TypeScript, 49 English/Hindi pages, safety check) | ✅ |
| `tests/seo.test.mjs` | ✅ **253/253**. This includes:<br>• readable address format<br>• 301 from id-only, out-of-date-name and Hindi old addresses (query kept)<br>• 404 for deleted, unknown and invalid addresses, and 410 for sold (fake database)<br>• reserved stays 200<br>• database down → normal page<br>• all 9 categories × 2 languages: 200, canonical, CollectionPage, heading, one link per vehicle<br>• unknown category → 404<br>• inventory links to every category<br>• unique short category titles<br>• **the sitemap function's copy of the address builder gives the same addresses as the website** |
| `tests/smoke.mjs` on the build and on the dev server | ✅ **33/33** each (3 category pages added) |
| Enquiry forms, with the database call intercepted (nothing saved, no emails) | ✅ Vehicle page via the mobile bar (vehicle id sent), empty category page form, category page modal: all three show "Enquiry sent successfully" |
| Phone browser check | ✅ Bar shown and round button hidden on vehicle and category pages; normal elsewhere. Category card → readable vehicle address. Old id address → readable address. Alt texts present. No page errors |
| GitHub Actions run 51976053192 (build, smoke, SEO) | ✅ passed |
| Vercel preview build of commit `88f0d38` | ✅ "Deployment has completed" (preview only, not production) |

**Lighthouse** (local, mobile, simulated slow 4G):

| Page | Performance | LCP | CLS |
|---|---|---|---|
| `/vehicles/used-tractors`, `/vehicles/tractors` | 79–80 | 4.7–4.9 s | **0** |
| `/vehicles/cars`, `/vehicles/jcb` (no stock) | 90–94 | 2.7–2.9 s | 0.03 |
| Vehicle page | 78 | 4.8 s | **0** |
| `/inventory` | 80 | 4.9 s | 0.015 |

- SEO 100, Best practices 100, Accessibility 94–97.
- **CLS fixed during this stage:** the first version of the category heading moved when the web font arrived (CLS 0.19). The words "for sale" now always start their own line on phones, giving CLS 0.

**Not tested:**
- **The owner form changes:** these need an owner or manager login. The code type-checks and builds; please try Owner → Vehicles → Add.
- **Real photo uploads:** these write to storage.
- **Real enquiries:** these send live staff emails.
- **The Vercel preview:** it is behind the Vercel login.

### 11. Remaining issues

1. **LCP on pages with vehicle photos is about 4.7–4.9 s** in the slow-4G simulation (target 2.5 s). The vehicle page read 3.1 s in Stage B with the older, id-only address on the same local setup; part of the difference is the server-side vehicle check (about 0.3 s from this test machine) and simulation variation. The photo (about 125 KB at 1600 px) also loads alongside the app's code.

   Stage G options:
   - smaller copies of the existing photos (needs your OK, since it adds files to storage)
   - an image service
   - making the app start faster
2. **The tractor listing data** still needs your approval and the exact model name (Stage C proposal).
3. **Menu blurb claim:** "Mahindra, Swaraj, John Deere & more" under Tractors suggests those brands are sold. Please confirm, or I'll make it neutral in Stage E or F.
4. **The sitemap function** must be deployed when this goes live; its new format includes readable vehicle addresses and category pages.

### 12. Information needed from you

1. **Tractor correction** (Stage C §2): approve it, and tell me the model ("605 NOVO 4WILL" or "605 NOVO 4WD").
2. **Brands:** do you sell Mahindra, Swaraj and John Deere (the menu text)? Are you an authorised dealer for any brand?
3. **Usage figure:** the tractor's "800 HRS". Is it engine hours as recorded by you? The category text says "engine hours as recorded by us".
4. **Photos:** may I create 640-px copies of the 6 existing tractor photos in storage? This is new files only; nothing is overwritten.

---

## Stage E: Finance SEO (completed 26 December 2026, awaiting approval)

**Starting point (reviewed before building):**
- Stages A–D had already given `/finance`, `/gold-loan` and `/finance-partners` unique EN/HI titles, self canonicals, hreflang and breadcrumb/Service data.
- Stage C had made lender pages honest ("partnership not confirmed").

Stage E reuses all of that and adds only what was missing.

### 1. Finance pages: what exists now

| Address | Purpose | New in Stage E? |
|---|---|---|
| `/finance` | Hub: all loan types, the process, EMI example, enquiry form | Links to every loan page + gold loan, shared 4-step process, honest lender section |
| `/finance/tractor-loan` | New and used tractor loans | ✅ new |
| `/finance/car-loan` | New and used car / four-wheeler loans | ✅ new |
| `/finance/jcb-loan` | JCB, backhoe loader and construction equipment loans | ✅ new |
| `/finance/used-vehicle-loan` | Loans on any used vehicle in stock | ✅ new |
| `/gold-loan` | Gold-loan assistance | Claims rewritten, consent added, links to loan pages |
| `/finance-partners` and `/finance-partners/<lender>` | Lender information | **noindex** until a partnership is confirmed (see §4) |

**Why only these pages:**
- The existing finance enquiry form offers exactly these vehicle kinds and new/used, so each page matches a real option the business already handles.
- Pickup, harvester, matador and commercial vehicles stay on the `/finance` hub. A separate page for each would repeat the same text (thin or duplicate pages).

**Every new page has:**
- English and Hindi versions with unique titles (at most 76 characters with the suffix) and descriptions
- a keyword H1, a self canonical and reciprocal hreflang (`en` / `hi` / `x-default`, the same on both)
- a visible breadcrumb (Home › Vehicle finance › `<loan>`) and the same in the data
- a summary in the raw HTML, including the 4 steps

### 2. The enquiry process, explained the same way everywhere

This text is shared (`src/lib/finance-pages.js`, `FinanceSteps` component). It is on every loan page and the hub, in English and Hindi, and in the raw HTML:

1. **Send an enquiry.** About 2 minutes; this is not a loan application.
2. **We call you.** We explain the documents the lender usually asks for and agree which lender to approach. Documents are not sent with the enquiry; they are requested securely later.
3. **The lender reviews.** It checks eligibility and may ask for more documents.
4. **The lender decides.** The lender alone decides approval, the amount, the interest rate and the terms; if approved and accepted, the lender pays the loan.

Also on every page:
- **"Documents lenders usually ask for".** The existing list, with "the final list depends on the lender".
- **A "Please note" box:**
  - LOVEWANSHI is not a lender.
  - Approval, amount, rate, fees and tenure are decided only by the lender.
  - We do not promise approval, a fixed rate or a timeline.
  - The EMI calculator is an example, not a quote.
- **The full disclaimer**, which now states that LOVEWANSHI is not a lender and that a lender is a partner only where marked "Official partner".

**Not stated anywhere** (never invented):
- interest rates, processing fees, loan amounts or eligibility rules
- turnaround times, bank logos or lender names
- approval likelihood

### 3. Unsupported claims removed or rewritten

| Where | Was | Now |
|---|---|---|
| Gold loan page, hero points | Quick Approval · Secure & Trusted · Attractive Interest Rates · Easy Process | Simple Enquiry · Lender Values Your Gold · Rates Set by the Lender · Help at Every Step |
| Gold loan page, "why" cards | "Get the best value for your gold" · "Fast processing & disbursal — Funds in hours, not days" · "100% secure & transparent — Gold kept in insured vaults" | "Valuation by the lender" · "One enquiry, then a call" · "Know the terms first — the lender explains the amount, rate and terms before you agree" |
| Gold loan page | "Turn your gold into instant financial support", "get instant assistance!", "financial freedom you deserve", "Apply today — meet your financial needs!" | "Get financial support against your gold jewellery", "our team will call you", "The lender explains the amount, rate and terms before you decide", "Send an enquiry — we will call you" |
| Home, finance and gold banners | Attractive interest rates · Fast approval · Quick Approval · "13 finance partners" | Banks & finance companies · Help with documents · Simple Enquiry · "Banks & finance companies" (the count shows only confirmed partners) |
| Home trust strip | Trusted Dealer "100% Genuine" · Easy Finance "Multiple Banks" · Gold Loan "Quick Approval" | "New & Used Vehicles" · Finance Help "Banks & NBFCs" · Gold Loan "Enquiry Help" |
| Home promo and "why us" | "attractive finance options from multiple leading banks" · "instant loans against your gold" · "Same-day finance … leading banks and NBFCs, with doorstep documentation" · "trusted gold-loan partners for fast disbursal" | Help applying with banks and finance companies · help with a loan enquiry against gold · "Finance help … The lender decides approval" · the lender values the gold and decides |
| Home FAQ | "in-principle decision from our partner banks within 24–72 hours … collects documents at your village" · "every pre-owned vehicle goes through a 120-point inspection" | "How does vehicle finance work?" (the 4 steps; "how long depends on the lender") · "real photos, the price and the condition; you can inspect the vehicle before you decide" |
| Finance hero | "Get the best financing options … with minimal hassle" | "Help applying for a loan … The lender decides approval and terms." |

- Obsolete Hindi translations of the removed claims were deleted. A test checks that none of these phrases remain anywhere in the built app code.
- **Kept as brand slogans** (not specific promises): "Drive your dreams with easy finance", "Finance Made Easy", "Your trusted partner for vehicle finance". Tell me if you want these reworded too.

### 4. Lenders: confirmed partnerships only

The database shows **0 confirmed partnerships** (all 13 lenders are `not_confirmed`). Therefore:

| Place | Before | Now |
|---|---|---|
| Home lender strip, finance hero band, finance page lender grid, gold loan "partners", vehicle page "finance options", EMI planner bank comparison | All 13 lender names | Only confirmed partners. With none confirmed, the sections show "We help you apply with banks and finance companies; suitable lenders are suggested after your enquiry", or are hidden |
| Finance enquiry form "Preferred finance company" | Checkboxes for all 13 | Only confirmed partners. Today only "Let LOVEWANSHI recommend" is shown. A lender pre-selected from its own page still works, and staff can assign any lender afterwards as before |
| Gold enquiry form "Preferred bank / NBFC" | Lenders with a gold product (none) | Only confirmed partners with a gold product |
| `/finance-partners` (list) | Indexable | **noindex**, no structured data, out of the sitemap, while it names any unconfirmed lender. It stays available to visitors as information |
| `/finance-partners/<lender>` (13 pages) | 8 indexable | **All noindex**, no structured data, out of the sitemap. They become indexable automatically once confirmed |

- **When you confirm a lender** in Owner → Banks (partnership confirmed), it is named, badged "Official partner", indexable and in the sitemap automatically.
- **One exception:** the lender list page's noindex is also set at build time, so it needs a redeploy.

### 5. Internal links added

```
Vehicle category pages ──► the matching loan page (tractors → tractor loan, cars → car loan, JCB → JCB loan)
Vehicle pages ──► matching loan page (+ used vehicle loan for used vehicles)
Lender pages ("finance options" box) ──► matching loan page
Loan pages ──► stock of that kind (with live counts) · EMI example · gold loan · service page · the other loan pages · enquiry form
/finance hub ──► every loan page + gold loan
/gold-loan ──► every loan page ("Buying a vehicle?")
```

The raw HTML of `/finance`, `/gold-loan` and each loan page also contains these links, for crawlers that don't run JavaScript.

### 6. Structured data

| Page | Data |
|---|---|
| Loan pages | `WebPage` + `BreadcrumbList` + `Service` (provider: the business, `serviceType` "Loan application assistance (LOVEWANSHI is not a lender)", area: Madhya Pradesh) |
| `/finance`, `/gold-loan` | `WebPage` + `BreadcrumbList` + `Service` (since Stage C) |

**Not used:** `FinancialProduct`, `LoanOrCredit`, interest rates or ratings. LOVEWANSHI does not offer the loans, and no rates exist.

Unconfirmed lender pages carry **no** structured data. Tests check all of this.

### 7. Forms: mobile, consent, privacy

- **Vehicle finance enquiry** (all finance pages):
  - It already required consent, with a privacy-policy link.
  - On loan pages it now starts with the right vehicle kind (and "used" on the used-vehicle page).
  - The mobile Call / WhatsApp / Enquire bar scrolls to it.
- **Gold-loan enquiry:**
  - **Added a required consent checkbox** with a privacy link: *contact by LOVEWANSHI and the bank or finance company by call, SMS or WhatsApp; LOVEWANSHI is not a lender; the lender values the gold and decides the loan*.
  - It is required before sending, as on the vehicle finance form.
  - *Note:* the consent is enforced in the form. The gold-lead database function has no consent field, so it is not stored. Storing it needs a database change (your approval).
- **Customer data is not exposed to search engines:**
  - Forms send data only to the existing database functions (POST, never in the address).
  - Success screens show only a reference number.
  - Account and dashboard pages are noindex.
  - GA4 (when enabled) never receives personal data (Stage B).

### 8. Files changed in Stage E

| File | Change |
|---|---|
| `src/lib/finance-pages.js` + `.d.ts` (new) | Loan pages (EN/HI), the 4 steps, `financePathFor()` |
| `src/pages/site/FinanceTopic.tsx` (new), `src/components/site/FinanceSteps.tsx` (new) | Loan page; shared process and documents |
| `src/pages/site/Finance.tsx`, `src/components/site/FinanceHero.tsx`, `EmiPlanner.tsx`, `ApplyBanners.tsx`, `src/pages/site/Home.tsx`, `GoldLoan.tsx` | Confirmed lenders only, claims rewritten, links |
| `src/components/finance/EnquiryForm.tsx`, `src/components/shared/Forms.tsx` | Confirmed-lender picker, vehicle kind preset, gold consent, neutral success text |
| `src/pages/site/partners/FinancePartners.tsx`, `src/services/financePartners.ts`, `src/services/live.ts`, `src/types` | noindex rules, links to loan pages, disclaimer, `official` flag on lenders |
| `src/pages/site/VehicleCategory.tsx`, `VehicleDetail.tsx`, `src/components/site/WhatsAppButton.tsx`, `src/App.tsx` | Finance links, mobile bar, route |
| `src/i18n/dict.ts`, `src/i18n/hi.ts` | Rewritten wording (EN/HI); obsolete claim translations removed |
| `middleware.js`, `scripts/seo-build.mjs`, `scripts/verify-build.mjs`, `supabase/functions/sitemap/index.ts` | Loan pages known, built and in the sitemap; lender noindex rules; still not deployed |
| `tests/seo.test.mjs`, `tests/smoke.mjs`, `docs/KEYWORD_STRATEGY.md` | Tests; statuses |

### 9. Tests

| Test | Result |
|---|---|
| Production build (TypeScript, 53 EN/HI pages, safety check) | ✅ |
| `tests/seo.test.mjs` | ✅ **338/338**. This includes:<br>• 4 loan pages × 2 languages: 200, self canonical, reciprocal hreflang, Service + breadcrumb, the 4 steps in the raw HTML, **no rates, no approval/speed promises, no unconfirmed lender names**<br>• `/finance/not-a-loan` → 404<br>• lender list and all 13 lender pages noindex with no structured data<br>• home, finance, gold, inventory, category and vehicle pages free of unconfirmed lender names and banned claims<br>• **the built app code contains none of the removed claims**<br>• the hub links to every loan page<br>• the sitemap function knows every loan page |
| `tests/smoke.mjs` on the build and on the dev server | ✅ **35/35** each (2 loan pages added) |
| Forms on a phone (database calls intercepted: nothing saved, no emails) | ✅ Finance enquiry on `/finance/used-vehicle-loan`: blocked without consent; sent with consent as tractor / used / "let LOVEWANSHI recommend" with no lender pre-ticked. Gold-loan form: blocked without the new consent; sent with it. Vehicle and category enquiries still work |
| Phone browser check | ✅ JCB loan page form pre-set to JCB, no lender checkboxes, mobile bar shown, round button hidden, `WebPage+BreadcrumbList+Service`. No page errors |
| Lighthouse (local, mobile) | Loan pages: performance 90–93, **LCP 2.9 s**, CLS 0.005–0.04. `/gold-loan` 92–93, CLS 0.02. `/finance` 79–85, CLS 0.05. SEO **100**, Best practices **100**, Accessibility 96 |
| Layout shift found and fixed during the stage | The used-vehicle loan heading re-wrapped when the font arrived (CLS 0.16). It now breaks before the last word on phones, giving CLS 0.005 |
| GitHub Actions run 51980047552 (build, smoke, SEO) | ✅ passed |
| Vercel preview build of commit `38b05da` | ✅ "Deployment has completed" (preview only, not production) |

**Not tested:**
- real submissions (they would create records and send staff emails)
- owner screens (they need a login)
- the Vercel preview (behind the Vercel login)

### 10. Remaining issues and items for your approval

1. **No lender partnership is confirmed.** Lenders therefore cannot be named on indexed pages, and the lender list is noindex. To change this, confirm real partnerships in Owner → Banks.
2. **Gold-loan consent is not stored** in the database (enforced in the form only). Adding a consent field to the gold-lead function is a database change and needs your approval.
3. **Brand slogans kept:** "Drive your dreams with easy finance", "Finance Made Easy", "Your trusted partner for vehicle finance". Shall these stay?
4. **Other home FAQ answers make service claims** I could not verify: "services all major … brands, with village pickup", "evaluators give a transparent valuation on the spot". They are planned for Stage F (FAQ). Please confirm whether village pickup and on-the-spot valuation are offered.
5. **Carried over:**
   - tractor data correction
   - opening hours
   - towns served
   - brands sold
   - deploying the sitemap function at go-live

---

## Stage F: Structured data, FAQ and content (completed 26 December 2026, awaiting approval)

**Not repeated:** Stages A–E already built the shared structured-data builder (C), Product eligibility (D), finance pages and honest lender rules (E), and EN/HI metadata and hreflang (B–E). Stage F audits and validates them, adds the FAQ, and improves thin pages.

### 1. Structured data audit and validation

**A new check runs over every built page (English and Hindi).**

There are 54 page files; the indexable ones are validated and the noindex ones must carry no data at all. The check requires:

| Rule | Status |
|---|---|
| **Exactly one** JSON-LD block, valid JSON, `@context` schema.org, no duplicate `@id` | ✅ |
| A page node (`WebPage` / `CollectionPage` / `ContactPage` / `ItemPage`) with `url` = canonical, a name, `inLanguage` matching the page language (`en-IN` / `hi-IN`), and part of the website | ✅ |
| `BreadcrumbList`: positions 1…n, names, links in the page's own language, last item = this page | ✅ |
| `Product`: only for eligible listings, with name, price > 0, INR, availability, condition and image. **Never** for sold vehicles | ✅ (1 listing) |
| `Service`: provider = the business, name, `serviceType` | ✅ |
| `AutoDealer` (the business, a LocalBusiness / Organization type): **home page only**; name, phone, website and street/locality **identical to the verified details** in `seo-routes.json` | ✅ |
| **Forbidden anywhere:** `FAQPage`, `Review`, `AggregateRating`, `Rating`, `LoanOrCredit`, `FinancialProduct`, opening hours, coordinates (`geo`) | ✅ none |
| **noindex pages** (sign-in, lender pages, empty reviews/parts, empty categories): no structured data | ✅ fixed in this stage: an empty page's build-time data is now removed in the browser |

The browser check (14 pages, phone) confirmed **one block per page after the app starts**. It matches the build-time block, with nothing left over after moving between pages.

**Types in use (summary):**
- Home: `AutoDealer` + `WebSite` + `WebPage`
- Category and list pages: `CollectionPage` (+ `ItemList` on vehicle categories)
- Finance, gold loan and service pages: `WebPage` + `Service`
- Vehicle: `ItemPage` + `Product`
- Contact: `ContactPage`
- All pages except home: `BreadcrumbList`

**Kept intentionally:**
- The business node appears on the home page only; other pages reference it by `@id`. This is the usual pattern and avoids repeating the business on every page.
- **`Organization` is not added separately:** `AutoDealer` already is one (schema.org LocalBusiness → Organization).

### 2. FAQ (English and Hindi)

- **23 questions in 7 topics:**
  - buying and selling vehicles (4)
  - new and used tractors (3)
  - vehicle finance assistance (5)
  - gold-loan assistance (3)
  - service centre (3)
  - documents (2)
  - enquiries, callbacks and contact (3)
- **One source:** `src/lib/faqs.js`, used by the app, the build and the tests.
- **Where it appears:**
  - the **new `/faq` page** (`/hi/faq`), with topic links and a contact box
  - the matching topic on home (4 answers), inventory, finance, gold loan, service, contact and the tractor category pages
  - answers are in the raw HTML from the start (`<details>` / `<dl>`)
  - the footer links to the FAQ
- **What the answers say:**
  - LOVEWANSHI is **not a lender**; the lender decides approval, amount, rate, fees and terms, and values the gold.
  - How long a loan takes "depends on the lender".
  - The RTO handles ownership transfer.
  - The service centre confirms each job, and extra work starts only after quotation approval (an existing feature).
  - Documents are not sent with the enquiry forms (as the privacy policy says).
- **What they never say:** approval or rate promises, timelines, "instant", village pickup, on-the-spot valuation, doorstep documents, brands or authorised dealership, customer numbers, lender names. A test checks this.
- **No `FAQPage` markup.** Since August 2023 Google shows FAQ rich results only for well-known government and health websites, so this site does not qualify. The markup would add nothing, so it is not used and no FAQ rich results are promised.

### 3. Helpful content: thin pages and claims

| Page | Change |
|---|---|
| `/inventory` | "Browse by type" links (9 category pages, finance help, sell your vehicle) + buying and documents FAQ |
| `/contact` | Removed "usually within 30 minutes during business hours". Added the contact FAQ |
| `/finance`, `/gold-loan`, `/service` | Matching FAQ topic added |
| `/reviews` | 0 published reviews. The intro no longer says "Real experiences from farmers, transporters and families…"; it explains how reviews work. The empty state invites the first review. **noindex while no review is published** |
| `/parts` | Empty catalogue. Wording clarified ("the parts desk will tell you whether it can be supplied"). **noindex while no part is published** |
| Home FAQ | Replaced: "every pre-owned vehicle goes through a 120-point inspection", "in-principle decision … within 24–72 hours … collects documents at your village", "evaluators give a transparent valuation on the spot", "services all major … brands, with village pickup" |
| Shared text | "Genuine service: trained technicians, genuine parts and village pickup" → "Service centre: servicing and repairs in Bawdikheda; extra work only after you approve the quotation". "genuine spares and doorstep pickup" → "spare parts … with a quotation before extra work". Service form hint "or request village pickup" removed |
| Enquiry success message | "will call you within 30 minutes during business hours" → "will call you back on the number you gave" |

- Empty reviews and parts pages are also left out of the new sitemap format.
- **Removed claims were not restored** ("13 finance partners", "Quick Approval", "100% Genuine", "10,000+ customers").

**Bug fixed along the way:** WhatsApp links were `wa.me/7697272905`, without India's country code (the settings store 10 digits). That number format does not open the right WhatsApp chat. All website WhatsApp links now use `91` + the number.

**Internal links added:**
- inventory → every category page, finance and sell
- topic FAQs → the matching pages
- FAQ ↔ topic pages
- footer → FAQ and gold loan (the noindex lender list was removed from the footer)

### 4. Gold-loan consent: proposal only

`docs/PROPOSAL_GOLD_LOAN_CONSENT.md` covers:
- the fields to store (`consent`, `consent_text`, `consent_at`, `privacy_version`)
- the timestamp, taken from the server clock
- versioning of the privacy policy
- server-side validation in a new `submit_gold_lead` version, with the old version kept working until go-live
- unchanged RLS, triggers and existing rows
- the exact migration SQL and a two-step rollback
- tests

**Nothing was applied.**

### 5. Files changed in Stage F

| File | Change |
|---|---|
| `src/lib/faqs.js` + `.d.ts` (new), `src/components/site/FaqList.tsx` (new), `src/pages/site/Faq.tsx` (new) | FAQ data, list and block components, FAQ page |
| `src/pages/site/Home.tsx`, `Inventory.tsx`, `Finance.tsx`, `GoldLoan.tsx`, `service/ServiceHome.tsx`, `Contact.tsx`, `VehicleCategory.tsx`, `Reviews.tsx`, `service/Parts.tsx` | FAQ blocks, type links, honest wording, noindex when empty |
| `src/lib/seo.ts` | `useFixedPageSeo` (pages that are noindex when empty); noindex pages carry no structured data; `/faq` has a Hindi address |
| `src/lib/seo-routes.json`, `src/App.tsx`, `middleware.js`, `src/components/site/Footer.tsx` | `/faq` route, metadata (EN/HI) and footer link |
| `src/components/site/WhatsAppButton.tsx`, `src/services/serviceCentre.ts`, `VehicleDetail.tsx`, `MobileCtaBar.tsx` | WhatsApp country code; readable button text |
| `src/i18n/dict.ts`, `src/i18n/hi.ts`, `src/components/shared/Forms.tsx` | Claims removed (EN/HI), Hindi for new text, success message |
| `scripts/seo-build.mjs`, `supabase/functions/sitemap/index.ts` | FAQ answers in the raw HTML; `/faq` in the new sitemap; empty reviews/parts left out (not deployed) |
| `tests/seo.test.mjs`, `tests/smoke.mjs` | Structured-data validator, FAQ and internal-link checks; `/faq` smoke |
| `docs/PROPOSAL_GOLD_LOAN_CONSENT.md`, `docs/CONTENT_STRATEGY.md` (new), `docs/KEYWORD_STRATEGY.md` | Proposal, content plan, statuses |

### 6. Tests

| Test | Result |
|---|---|
| Production build (TypeScript, 54 EN/HI pages, safety check incl. the route check) | ✅ |
| `tests/seo.test.mjs` | ✅ **351/351**. This includes:<br>• EN/HI metadata, canonicals and reciprocal hreflang<br>• **structured-data validation on every built page**<br>• FAQ page EN/HI (all 23 questions in the raw HTML, no FAQPage)<br>• FAQ answers free of promises and unconfirmed services; every question in both languages<br>• each topic page's FAQ in its raw HTML<br>• **internal links: all distinct links in the raw HTML of all built pages answer 200/301** (no 404/410)<br>• earlier stages' checks |
| `tests/smoke.mjs` on the build and on the dev server | ✅ **36/36** each (`/faq` added) |
| Intercepted form tests (nothing saved, no emails) | ✅ Vehicle enquiry (vehicle page, empty category, category modal), finance enquiry (blocked without consent, sent with consent), gold loan (blocked without consent, sent with consent) |
| Phone browser check, 14 pages | ✅ One structured-data block per page at runtime. noindex reviews/parts have none. One H1 per page. No page errors. WhatsApp links `wa.me/917697272905` |
| Lighthouse accessibility (mobile) | `/faq` **100** (after fixing the new WhatsApp button's contrast), `/hi/faq` 100, `/contact` 100, home 100, inventory 98, finance 96, reviews 98 |
| Lighthouse SEO | **100** on indexable pages. `/reviews` scores 63 **by design**: it is noindex while empty, which Lighthouse reports as "blocked from indexing" |
| Lighthouse CLS | 0–0.08 on all pages checked (`/faq` 0.08: the heading re-wraps when the font arrives; under the 0.1 limit) |
| GitHub Actions run 51983033199 (build, smoke, SEO) | ✅ passed |
| Vercel preview build of commit `db3de70` | ✅ "Deployment has completed" (preview only, not production) |

**Accessibility items not changed** (they existed before Stage F; listed for Stage G):
- the white text on the existing WhatsApp-green buttons elsewhere has low contrast (1.98:1)
- the logo link's accessible name differs from its visible text
- heading order on inventory and reviews

### 7. Unresolved facts (owner)

1. Opening hours (Contact vs footer conflict).
2. Towns served, pin code and district.
3. Brands sold or authorised dealership; the menu text says "Mahindra, Swaraj, John Deere & more".
4. **Village pickup and on-the-spot valuation:** all mentions are removed until confirmed.
5. Confirmed lender partnerships (none today).
6. Tractor listing correction (Brand/Model) and the model name ("4WILL" or "4WD").
7. Gold-loan consent migration: approve `docs/PROPOSAL_GOLD_LOAN_CONSENT.md`.
8. Guides: owner input needed before any article is published (`docs/CONTENT_STRATEGY.md` §3).

### 8. Risks

- **Pages that are noindex while empty** (empty categories, reviews, parts, lender pages): their noindex is set by the app in the browser and the raw HTML stays indexable, so new content is never hidden by an old build. This relies on Google running the page's JavaScript, which it does. The lender list is the exception: it is also noindex at build time.
- **Sitemap function not yet deployed:** until go-live, the live sitemap is the old format. It must be deployed together with the merge.
- **Home and other carousels** have content wider than the screen; this was already the case and `overflow-x: clip` prevents sideways scrolling.
- **Dashboards and owner screens** were not tested signed-in (no staff passwords used).

---

## Stage G: Performance and image optimisation (completed 26 December 2026, awaiting approval)

Branch `seo-enterprise` only. Nothing was merged or deployed. DNS, production settings, the database, RLS and all records are unchanged. No existing image was overwritten, moved or deleted.

### 1. How it was measured (read this first)

- **These are lab tests, not real-user Core Web Vitals.** They were made with Lighthouse 12 (headless Chromium) on local builds served by `tests/vercel-local.mjs`, which copies the Vercel rules. The live website and the Vercel preview were not speed-tested (the preview is behind a login).
- **Before** is the Stage F commit `adc98bb`. **After** is the final Stage G build.
- **Test A: real throttling.** The browser is actually slowed to a slow-4G-like profile: 150 ms round trip, 1.6 Mbps down, 750 kbps up, CPU 4x slower. Before and after runs alternated. Median of 5 runs for home and 3 for the other pages. This is the main result.
- **Test B: Lighthouse's default mobile test.** It estimates slow-network timings instead of slowing the browser. Median of 3 runs; before and after were run hours apart, not alternated.
- **Desktop:** Lighthouse desktop preset, median of 3 runs, also run hours apart.
- **INP cannot be measured by a page-load test.** TBT (total blocking time) is only a rough lab stand-in.
- **Limits:**
  - The local server uses HTTP/1.1; Vercel uses HTTP/2 or newer. Pages with many small files may behave differently live.
  - Distance to Vercel is not included.
  - Only one vehicle, with 6 photos, is in stock.
  - No physical phone was used.
- **Real-user figures** need the site to be live with enough visitors (Search Console, "Core Web Vitals", a 28-day window).

### 2. Results

**Test A: real throttling, mobile**

| Page | Score | LCP | CLS | TBT | Page weight |
|---|---|---|---|---|---|
| Home | 76 → 81 | 3.46 → **2.63 s** | 0.002 → 0.002 | 445 → 468 ms | 1024 → 826 KB |
| `/inventory` | 75 → 80 | 4.42 → **3.81 s** | 0.002 → 0.002 | 208 → 236 ms | 559 → 530 KB |
| Vehicle page | 67 → 79 | 6.45 → **4.36 s** | 0 → 0.016 | 207 → 241 ms | 1744 → 712 KB |
| `/vehicles/used-tractors` | 70 → 79 | 4.56 → **4.07 s** | 0 → 0 | 342 → 234 ms | 559 → 531 KB |
| `/finance` | 64 → 73 | 5.37 → **3.95 s** | 0 → 0 | 388 → 422 ms | 541 → 534 KB |
| `/finance/tractor-loan` | 79 → 87 | 4.13 → **3.19 s** | 0.002 → 0.007 | 209 → 205 ms | 430 → 437 KB |
| `/gold-loan` | 66 → 83 | 5.15 → **3.33 s** | 0.143 → **0.015** | 245 → 270 ms | 569 → 520 KB |
| `/service` | 73 → 79 | 4.99 → **4.31 s** | 0 → 0 | 209 → 184 ms | 515 → 494 KB |
| `/faq` | 89 → 93 | 2.36 → 2.29 s | 0.112 → **0.032** | 166 → 235 ms | 400 → 408 KB |

**Test B: Lighthouse default mobile**

| Page | Score | LCP | CLS |
|---|---|---|---|
| Home | 87 → 89 | 3.6 → 3.2 s | 0.003 → 0.003 |
| `/inventory` | 79 → 89 | 5.0 → 3.3 s | 0.012 → 0.003 |
| Vehicle page | 78 → 78 | 5.1 → 4.8 s | 0 → 0 |
| `/vehicles/used-tractors` | 79 → 87 | 4.8 → 3.5 s | 0 → 0 |
| `/finance` | 86 → **83** | 3.6 → **3.8 s** | 0.051 → 0.051 |
| `/finance/tractor-loan` | 92 → **91** | 2.8 → **2.9 s** | 0.008 → 0.009 |
| `/gold-loan` | 92 → **89** | 2.8 → **3.3 s** | 0.015 → 0.017 |
| `/service` | 92 → **90** | 3.1 → 3.0 s | 0.018 → 0.018 |
| `/faq` | 87 → 94 | 2.9 → 2.8 s | 0.113 → 0.033 |

Test B disagrees with test A on `/finance`, `/finance/tractor-loan` and `/gold-loan`, which are slightly worse here. The cause was not established. Real-user data should settle it.

**Desktop**

| Page | Score | LCP | CLS | Page weight |
|---|---|---|---|---|
| Home | 100 → 100 | 0.7 → 0.7 s | 0.014 → 0.014 | 1149 → 895 KB |
| `/inventory` | 100 → 99 | 0.7 → 1.0 s | 0.002 → 0.002 | 850 → 765 KB |
| Vehicle page | 97 → 98 | 1.2 → 1.1 s | 0 → 0.001 | 1868 → 837 KB |
| `/vehicles/used-tractors` | 100 → 100 | 0.7 → 0.6 s | 0.003 → 0.003 | 784 → 700 KB |
| `/finance` | 99 → 100 | 0.8 → 0.8 s | 0.012 → 0.012 | 750 → 672 KB |
| `/finance/tractor-loan` | 100 → 100 | 0.6 → 0.7 s | 0.003 → 0.003 | 655 → 662 KB |
| `/gold-loan` | 100 → 100 | 0.7 → 0.7 s | 0.019 → 0.010 | 694 → 644 KB |
| `/service` | 94 → 100 | 1.0 → 0.6 s | 0.136 → **0.012** | 640 → 618 KB |
| `/faq` | 96 → 100 | 0.6 → 0.6 s | 0.122 → **0.003** | 625 → 633 KB |

**Against the targets (lab only)**

| Target | Desktop | Slow mobile (test A) |
|---|---|---|
| CLS 0.1 or less | Met on all 9 pages | Met on all 9 pages |
| LCP under 2.5 s | Met on all 9 pages | **Not met on 8 of 9.** Only `/faq` passes; home is close at 2.63 s |
| INP under 200 ms | Not measured | Not measured. TBT did not clearly improve: up on 6 pages, down on 3 |

The LCP gain comes partly from showing the main photo in the plain HTML. The photo is visible sooner, but menus and forms still work only after the app's code has loaded.

### 3. What changed

**Vehicle photos: smaller copies**
- New `scripts/vehicle-images.mjs`, run by every build. It reads each photo of each on-sale vehicle from storage (read only) and writes **new files**: 480-px and 800-px WebP copies in `dist/vimg/<width>/catalog-media/…`.
- Storage and the database are not touched. Original photo addresses are unchanged and still used for the largest screens.
- Copies made in this build: **12, from 6 photos.** The originals total 1,320 KB. The 480-px copies total 201 KB and the 800-px copies 506 KB.
- **Safe fallback:** `vercel.json` rewrites any `/vimg/…` address that has no built copy (for example, a vehicle added after the last build) to the original photo in storage. A copy that is missing or fails to build never shows a broken image. Tests check both a built copy and the fallback.
- `photoSrcSet()` (`src/lib/vehicle-url.js`) now offers the browser 480w, 800w and the original at 1600w. The phone picks the copy that suits its screen: in the test the main photo was 92 KB instead of 126 KB, and the six thumbnails 26–39 KB each.
- The thumbnail strip on vehicle pages uses the 480-px copy.
- On the vehicle page, `srcset` is now set before `src`, so the browser does not start downloading the full-size photo first.
- The owner's photo upload (`VehiclePhotos.tsx`) no longer uploads a separate 640-px copy. Copies are now made at build time. Upload names stay readable, and nothing already uploaded is touched.

**Site images: AVIF versions with the WebP kept**
- New files in `public/images/`: hero-banner, hero-banner-mobile, finance-hero, finance-hero-mobile, gold-jewellery and showroom, each as `.avif`. They are 37–47 % smaller, except finance-hero-mobile (11 %). Measured similarity to the WebP files is 38.9–40.9 dB PSNR.
- Browsers that support AVIF get it. All others get the unchanged WebP, through `<picture>`, CSS `image-set()` or a `type`-tagged preload.
- Below-the-fold images now load lazily and have explicit sizes. The mobile home banner is no longer downloaded on desktops.

**Main image shown sooner**
- Home, `/finance`, `/gold-loan`, `/inventory`, the category pages and every vehicle page now show their main image in the plain HTML, before the app's JavaScript runs. It uses the same file and sizes the app uses, so it is downloaded only once.
- The plain-HTML version of the home page and other pages now has early connections to the photo/data server (`preconnect`).
- Vehicle, category, home and inventory pages carry the vehicles they show inside their HTML. The app draws the cards and photos at once and then refreshes from the database a moment later. A vehicle sold since the build disappears at that refresh. Sold vehicles are never written in.
- List pages carry no descriptions in this data.

**JavaScript and fonts**
- Each page's HTML now preloads that page's own code (`modulepreload`, from the build manifest). Before, the page code downloaded only after the main code. The manifest file is deleted after the build.
- Icons are now one shared 14 KB (gzip) file instead of about 35 tiny files that pages fetched one after another. The number of JS files went from 91 to 56.
  - Trade-off: the home page's first code download grew from 207 KB to 215 KB (gzip).
- Google Fonts: the site loads only the Cormorant Garamond styles it uses (italic 400/500/600). Nothing displayed in upright Cormorant was found, and screenshots are unchanged.

**Layout stability**
- The FAQ heading has a fixed line break on phones and cannot wrap on larger screens.
- The service-page FAQ appears only after the service list has loaded, so it is no longer pushed down while visible.
- Page content is at least one screen tall, so the footer is not shown and then pushed away while a page loads.
- The gold-loan photo has its dimensions set.

**Phones: fixed bars**
- The Call / WhatsApp / Enquire bar now slides away while a form field has focus, so it cannot cover a field while the keyboard is open. It comes back when the field loses focus.
- The footer's last row has extra bottom space on phones. Before, the floating WhatsApp button (iPhone SE size, all pages) and the bottom bar (vehicle, category and finance-topic pages) covered the "Back to top" button.

**Accessibility fixes listed in Stage F**
- The text on WhatsApp-green buttons is now dark green `#063b2b` instead of white (11 public buttons; contrast 1.98:1 → 6.35:1).
- The logo link's accessible name now matches its visible text.
- Hidden "Vehicles in stock" headings were added on inventory and category pages, and "Ratings and your review" on reviews (Hindi added), so heading levels go in order.

### 4. Checks run

| Check | Result |
|---|---|
| SEO test suite (`tests/seo.test.mjs`) | ✅ **363/363**. New this stage: all 12 photo copies served as WebP; a copy that was not built falls back to the original; originals still load from storage; all 6 AVIF files and their WebP originals served; every image, source and preload address in the raw HTML loads; AVIF home preload and preconnect present; vehicle page shows its main photo in the raw HTML with copies and no duplicate preload |
| Browser smoke test, build and dev server | ✅ 36/36 on each |
| Phone layout, 3 phones (Pixel 5, iPhone 12, iPhone SE) × 10 pages | ✅ 30/30: no button, link or field covered by a fixed bar at the page end; no sideways scrolling; the bottom bar hides while typing on every page that has a form and the bar |
| Look: before/after screenshots of the top 1,800 px of 8 pages, phone and desktop | ✅ 0.00–0.18 % of pixels differ noticeably. The footer (extra space on phones) was outside the compared area |
| Lighthouse accessibility, mobile | 100 on home, inventory, category, finance, gold loan, contact and FAQ. Reviews 100 (was 98). Service 96 (see section 5) |
| Lighthouse SEO / best practices | 100 / 100 on indexable pages. Reviews SEO 63 **by design** (noindex while empty) |
| TypeScript | ✅ no errors |

### 5. Remaining slow pages and why

1. **All pages on slow mobile: shared JavaScript.** About 200 KB (gzip) of code downloads alongside the main photo and competes with it for the same slow connection. About 43 KB of the 55 KB Supabase client is unused on the home page. Loading it later, or rendering pages on a server, would help most, but it affects how data and sign-in load. It needs its own approved stage.
2. **Vehicle page (4.36 s), `/service` (4.31 s), used tractors (4.07 s), `/finance` (3.95 s) and `/inventory` (3.81 s)** are the slowest in test A. All improved, and all are still over 2.5 s.
3. **`/service` accessibility 96:** the gold step numbers on white have low contrast (2.46:1). Fixing this changes a brand colour, so it is left for the owner's decision.

### 6. Risks

- **Photo copies are made at build time.**
  - A vehicle added after a deploy uses its original photos (through the fallback) until the next build, so it is slower, but the photo still shows.
  - If storage is unreachable during a build, the copies are skipped and the build still succeeds.
  - The build now downloads each on-sale photo once, which lengthens the build as stock grows.
- **Vehicles inside the HTML** reflect the build moment. A changed price or status can show the old value briefly, until the database refresh. Sold vehicles are excluded at build time and removed again at refresh.
- **sharp** (image library) was added as a build-only dependency. If it is missing on the build machine, the build logs a warning and full-size photos are used.
- **AVIF:** old browsers that do not support AVIF get the unchanged WebP files.
- **The mobile bottom bar** now hides while any form field is focused, then returns.
- **Owner data note (not changed):** the tractor's description in the database says "Certified pre-owned…". "Certified" is a claim removed elsewhere in Stage F. It is shown on the vehicle page because it is your listing text. I did not edit the record; please reword it in the dashboard if it is not an actual certification.

### 7. Not done (needs approval, or out of scope for this stage)

- Stage H was not started.
- No deploy, merge, DNS or database change.
- The sitemap function is still not deployed (planned for go-live).

---

## Stage H: Off-page SEO and AI search (completed 27 December 2026, awaiting approval)

Work is on the `seo-enterprise` branch only. Nothing was merged or deployed. No listing, account, form or message was created outside the website. No database, DNS, sign-in, data-loading or image change.

### 1. Work completed

| Area | Result |
|---|---|
| Business information check | `OFF_PAGE_SEO_STRATEGY.md` section 1 |
| Google Business Profile checklist, English and Hindi descriptions, categories | Section 2 |
| Directory plan with priority, cost and risk | Section 3 |
| Review collection process and message | Section 4 |
| Backlink opportunities and what to refuse | Section 5 |
| Publishing plan for the 10 guides | `CONTENT_STRATEGY.md` section 5 |
| AI search improvements | On the website (section 4 below) |
| `LOCAL_SEO_STRATEGY.md` | Corrected: look for an existing profile first; use the signboard name; no lender or loan-agency category |

### 2. Local SEO opportunities

1. **A Google profile probably already exists.** A third-party list (rentechdigital.com) shows "LOVEWANSHI ENTERPRISES BAWDIKHEDA" with the same last phone digits as the business, a rating of 4 from 4 reviews, no website, and categories that do not fit (vehicle examination office, insurance agency, financial institution). We have not seen the Google profile itself, so this is **not confirmed**. The owner should search Google Maps and claim it, not create a second one.
2. **The location is ambiguous.** Several villages in Madhya Pradesh are called Bawdikheda. The map point in that list is in the Pachore area of Rajgarh district. District, tehsil and pin code are needed.
3. **The town list in the enquiry forms may be wrong.** Betul, Multai, Chhindwara and the others are far from the Rajgarh–Pachore area. Not changed.
4. **Opening hours still differ** between the Contact page and the footer.

### 3. Backlink opportunities and risks

- **Best:** claimed listings with the same details, a confirmed lender's dealer list, real suppliers, farmer events, trade association membership.
- **Risky:** paid plans on JustDial and IndiaMART (sales calls, unrelated leads), and TractorJunction's broker terms (read them first).
- **Refuse:** link packages, private blog networks, automated submissions, paid guest posts, bulk link exchanges.
- **Finance directories:** skipped. They would make LOVEWANSHI look like a lender.
- **Not verified:** dealer listings on OLX, CarDekho, CarTrade, Truck Junction, Infra Junction, Sulekha and Apple; Bing Places availability in India; and the dealer registration costs of the tractor sites.

### 4. AI search improvements (on the branch)

| Change | File |
|---|---|
| One verified business description, English and Hindi, used in the plain HTML of every page and in the home page's business data. The Hindi text had left out construction equipment; the two now match | `seo-routes.json`, `seo-schema.js`, `seo-build.mjs` |
| New FAQ topic "About LOVEWANSHI", 3 questions: who we are, vehicle finance compared with gold loan, official website and contacts. FAQ total: 26 | `faqs.js`; shown on `/faq` and `/contact` |
| Vehicle, finance, gold-loan and service pages link to each other in the plain HTML, in both languages | new `related-links.js`, `seo-build.mjs` |
| Service pages had no visible link to the matching vehicles or loan help. A small "Vehicles and finance help" row was added at the bottom | new `RelatedLinks.tsx`, `ServiceHome.tsx`, `ServiceCategory.tsx` |
| FAQ answers now show their links in the plain HTML, as they already did on the visible page | `seo-build.mjs` |
| The plain-HTML menu links to `/faq` and the six vehicle types. The link to `/finance-partners` was removed from it, because that page is hidden from Google | `seo-build.mjs` |
| Hindi service pages: the Hindi description promised "genuine parts" and "clear estimates", which the English did not and nobody has confirmed. Both now say the same. Vehicle names are now in Hindi | `ServiceCategory.tsx`, `seo-build.mjs` |

**Visible changes are limited to** the new link row on the service pages, and the three new questions on `/faq` and `/contact`.

No `llms.txt` or "AI markup" was added: Google says neither is needed. Being mentioned in AI answers cannot be promised.

### 5. Content publishing recommendations

- **Can be written now, with the owner's check:** #2 used tractor checklist, #3 used car checklist, #6 loan documents (general), #1 new or used tractor (general), and #4 how a finance enquiry works (low priority; mostly covered already).
- **Must wait for facts:** #5, #7, #8, #9 and #10.
- Nothing was published. The website needs new `/guides` addresses first, which is separate work needing approval.

### 6. Tests

| Check | Result |
|---|---|
| Production build and build checker | ✅ |
| TypeScript | ✅ no errors |
| SEO suite | ✅ **369/369** (6 new: business description on all 62 indexable pages, English and Hindi agree, business data, topic links, no unverified claims in the plain text, no special AI file) |
| Browser smoke test | ✅ 36/36 on the build and 36/36 on the dev server |
| Changed pages: 8 addresses × phone and desktop | ✅ one main heading each, no sideways scrolling, no page errors, layout shift 0.023 or less |
| Phone layout, 3 phones × 10 pages | ✅ 30/30 |
| Lighthouse | SEO 100 on `/service`, `/service/tractors`, `/contact` and `/faq`. Accessibility 100, except `/service` 96 (gold step numbers, known since Stage G) |

Loading speed was not measured again in this stage.

### 7. Unresolved questions and problems found

**For the owner**
1. Does a Google profile exist, and who controls it?
2. District, tehsil, pin code, map position, opening hours, towns served.
3. Main part of sales (tractors, cars or equipment), for the Google category.
4. Confirmed lenders and any authorised dealerships.
5. **The GitHub repository is public** and was a top search result for the business name. Making it private is recommended, after checking that Vercel and the tests still work. Not changed.

**Found, not changed**
1. **The live website still shows old claims** ("10,000+", "100% Genuine", "Quick Approval", "Certified", "leading banks") until this branch goes live. This is what Google and AI tools read today.
2. **Unknown file addresses** (for example `/anything.txt`) answer "200 OK" with the app page instead of 404. The address checker skips addresses that look like files. Low impact; suggested for Stage I.
3. **Desktop header at 1280 px wide:** "Home" overlaps the logo by about 40 px. The live site does the same. It is fine at 1366 px and wider.
4. **Hindi service pages** still have some English text, such as "Book an appointment".
5. The website's review pop-up can appear after an enquiry, not only after a completed sale.
6. "Main pachore Road" in the business settings has a small "p".
7. Still open from earlier stages: the tractor listing says "Certified", the footer's "About" link opens Reviews, the gold-loan consent proposal, and the sitemap function to deploy at go-live.

### 8. Not done

- Stage I was not started.
- No merge, deployment, external submission, contact, or database or DNS change.

---

## Stage I: Analytics, conversion tracking and technical corrections (completed 27 December 2026, awaiting approval)

Branch `seo-enterprise` only. Nothing was merged, deployed or changed in the database, DNS or repository settings.

### 1. Analytics: what was found and what changed

**Finding: the Measurement ID is missing**, so no statistics run today. No ID was invented. The setup steps are in **`docs/ANALYTICS_SETUP_GUIDE.md`**.

The tracking written in Stage B was reviewed. It was never switched on, so none of these problems affected a visitor. All are fixed:

| Problem found | Now |
|---|---|
| Google's script would have added the real page address to every event by itself, including a booking reference such as `/service/track?ref=…` | Every event carries an address rebuilt from the list of public pages, without the query. Unknown addresses are reported only as `/not-found` |
| It loaded for every visitor without asking | Loads only after the visitor presses **Allow** |
| It loaded during page start | Waits until the page has loaded and the browser is idle |
| Campaign labels (`utm_…`) were dropped, so shared links could not be compared | Kept, unless the value looks like a phone number or email |
| "Share on WhatsApp" was counted as contacting the business | Not counted |
| Callback, spare-part and registration were not separate; button presses were not counted | Added (below) |

### 2. Conversions

Button presses and received enquiries are separate events. An enquiry counts only after the database accepts it.

| Asked for | Button | Success |
|---|---|---|
| Phone | `phone_click` | (Google cannot know whether a call happened) |
| WhatsApp | `whatsapp_click` | (same) |
| Vehicle enquiry | `form_send_click` | `vehicle_enquiry_sent` |
| Finance enquiry | `form_send_click` | `finance_enquiry_sent` |
| Gold-loan enquiry | `form_send_click` | `gold_loan_enquiry_sent` |
| Service centre | `form_send_click` | `service_enquiry_sent` |
| Callback request | `form_send_click` | `callback_request_sent` |
| Registration | none: account pages are never measured | `sign_up`, sent on the next public page |
| Also | | `parts_request_sent`, `general_enquiry_sent`, `review_submitted`, `view_item` (vehicle viewed) |

Every received enquiry also sends one `generate_lead`. That is the one to count.

The sign-up page got **one line**, which leaves a mark in the visitor's own browser. The sign-up process itself is unchanged.

### 3. Reporting

The guide has the monthly table, the formulas for the conversion rates, where to find each number, and how to see **which pages and sources bring genuine customers**: compare Google's landing pages and sources with the enquiries you mark as genuine in the Owner dashboard, and ask "How did you find us?" on every call.

### 4. Technical corrections

| Item | Before | Now |
|---|---|---|
| Unknown page addresses | 404 (Stage C) | 404, and still not redirected to the home page |
| Unknown **file** addresses (`/x.txt`, `/wp-login.php`, `/.env`, old images and scripts) | "200 OK" with the app page | **404** with a small page and links (new `404.html`) |
| Broken `%` codes in an address | 200 | 404 |
| Addresses below sign-in pages (`/login/anything`) | 200 | 404 |
| `/app`, `/auth`, `/demo` and below: "noindex" header | Missing on some | On all of them |
| Header at 1280 px | "Home" 52 px over the logo | 39 px free |
| Header for **signed-in** customers | Buttons over the logo on phones up to 412 px; tight or overlapping up to 1920 px | Fits everywhere. On wide screens only the picture shows; the name is in its menu |
| Header at 320 px | Logo under the search button | Fits; the logo is slightly smaller on small phones |
| Contact email and Inventory sort box at 320 px | Cut off at the edge | Fit |

The header was measured at **33 widths from 320 to 1920 px**, in English and Hindi, signed in (simulated) and out: 132 combinations, 31 problems before, **0** now. 24 pages at 12 widths: 288 combinations, **0** with sideways scrolling or cut-off content.

**Sitemap:** the new sitemap's own code was run against the live stock list. Every address in it answers 200, can be indexed, and names itself as the main address. No private page is in it. Pages that are empty today (reviews, spare parts, vehicle types without stock) are left out, and all 18 were confirmed "noindex" in a browser.

### 5. Privacy and consent

- A small question, "May we count your visit?", with two equal buttons. It appears **only once an ID is set**, never covers the Call / WhatsApp bar, and hides while someone types in a form.
- The answer can be changed on the Privacy page. Saying no removes Google's cookies.
- The Privacy page text (English and Hindi) now describes exactly what is counted. It also appears only once an ID is set.
- No other tracking tool was added. What is collected and why: guide, section 5.
- India's data-protection rules: notice and consent duties are [reported to start about 13 May 2027](https://www.legal500.com/firms/237811-saga-legal/c-india/news-and-developments/the-privacy-timer-starts-now-analysing-the-dpdp-rules-and-its-18-month-countdown). Asking first already follows the advice lawyers generally give. This is not legal advice.

### 6. GitHub repository security review

**No secret or password was found.** Checked: every commit with the gitleaks scanner, plus a search of the full history for service keys, database addresses, tokens, private keys and mail passwords. The scanner's 4 hits are all the Supabase *publishable* key, which every visitor's browser receives by design. No customer data, database export or `.env` file was ever committed.

**What the public can read today**
- The full source code, database structure and security rules.
- The staff ID pattern and the owner-setup steps in `README.md`. They give no access, but help someone guess what to try.
- Internal reports in `docs/`, including open questions about the business.
- One personal Gmail address, as the author of a commit.

**Not visible to me** (GitHub refused these to my connection): collaborators, repository secrets, webhooks, deploy keys. Please look at them yourself under **Settings**.

**Other findings**
1. `sharp`, a tool that resizes photos during the build, has a known high-severity weakness. It never runs for visitors and handles only your own photos, so the risk is low. Suggested: update to 0.35.6 as its own small change, then compare the photos. The parts that visitors receive: **0 known weaknesses**.
2. The test workflow could use GitHub's default permissions. It is now limited to reading the code.
3. `main` has no protection against a mistaken push.
4. The wiki is on and unused.

**Recommendation: make the repository private, but first settle the Vercel question below.**

| Topic | What to know |
|---|---|
| **Vercel (most important)** | For private repositories, Vercel deploys a commit [only if its author has access to the Vercel project](https://vercel.com/docs/git). On the free Hobby plan the author must be the **owner** of the Vercel account. 68 of the 69 commits carry the assistant's no-reply address, so **new deployments could be blocked**. The website already online would stay online |
| How to solve it | On **Hobby**: commits must carry the name and email linked to your GitHub account. On **Pro**: the author must be a team member, and paid seats apply. Check your plan under Vercel → Settings → Billing |
| Vercel's access | GitHub → Settings → Applications → Vercel must keep access to this repository |
| GitHub Actions (the tests) | Free for public repositories. Private: GitHub Free includes a monthly allowance, given as [2,000 minutes](https://docs.github.com/en/get-started/learning-about-github/githubs-plans) or a [money value](https://docs.github.com/en/billing/concepts/product-billing/github-actions). A test run took about 2 minutes before this stage, so this should be enough |
| Protections lost on GitHub Free | [Secret scanning](https://docs.github.com/en/code-security/how-tos/secure-your-secrets/detect-secret-leaks/enable-secret-scanning) and [branch protection](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) need a paid plan on private repositories |
| Who needs access | You (owner), the Vercel app, the Claude app. Nobody else was found to need it |
| [Effects of the change](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility) | Existing forks stay public: there are 0. Stars are lost: there are 0. Copies already made by others or by search engines cannot be recalled |
| Website and automations | Nothing in the code reads files from the public repository, so visitors and n8n are not affected |

**Suggested order, when you decide**
1. Check the Vercel plan and settle whose name is on commits.
2. Merge and deploy this branch first, while everything works as today.
3. GitHub → Settings → General → Danger Zone → **Change visibility → Private**.
4. Push one small change to a test branch. Check that Vercel builds it and the tests run.
5. If Vercel refuses, change it back to public and nothing is lost except time.

The visibility was **not** changed.

### 7. Tests

| Check | Result |
|---|---|
| Production build, TypeScript, build checker | ✅ The checker now also confirms that the 404 page exists and that every website address still opens |
| SEO suite | ✅ **409/409** (40 new: missing files, private pages, sitemap, no Measurement ID in the build) |
| **Analytics suite (new)**: `npm run test:analytics` | ✅ **42/42**: consent, page views, clicks, 7 forms (mistake, failed send, success), registration, private pages |
| Enquiry forms | ✅ Mocked. The test blocks every other database write and fails if one is tried: none was |
| **No personal details** | ✅ Forms were filled with a made-up name, phone, email, village, message, registration number, amounts and password. None appeared in anything handed to Google, in any form tested |
| Browser smoke test | ✅ 38/38 on the build and 38/38 on the dev server (2 new: header at 12 widths, English and Hindi) |
| Header, 132 combinations | ✅ 0 problems |
| 24 pages × 12 widths | ✅ 0 problems |
| Phone layout, 3 phones × 10 pages | ✅ 30/30 |
| Lighthouse on `/contact` and `/privacy` | SEO 100, accessibility 100 |
| Build with a made-up ID | ✅ No request to Google before "Allow", one after; on the next page it is made only after the page has loaded |

The new suite also runs in GitHub's automatic tests.

**Speed, before → after** (slow-phone setting, runs alternated, middle value of 3):

| Page | Main content visible | Page size |
|---|---|---|
| Home | 2.60 s → 2.49 s | 827 → 832 KB |
| Inventory | 3.62 s → 3.81 s | 531 → 536 KB |
| Tractors | 3.97 s → 4.02 s | 532 → 535 KB |
| Finance | 4.04 s → 3.86 s | 535 → 538 KB |

These differences are smaller than the difference between two runs of the same page, so there is **no measurable change**. A first version added two small files to every page; they were joined into one before the Tractors and Finance runs above. Home and Inventory were measured with the first version. With an ID set, Google's own script (not measured here) loads after the page, and only for visitors who allow it.

Known and unchanged: on a phone, `/finance` sometimes moves slightly when the font arrives (0.08; Google's limit is 0.1). The previous version does the same.

### 8. Not verified

- **Google's side.** Google's script cannot be reached from here. The tests check everything the website hands to it, using a made-up ID. The first real check is step D of the guide.
- **Missing-file 404 on Vercel itself.** Tested on the local copy of Vercel's rules, and [Vercel's documentation](https://vercel.com/docs/routing/custom-404-pages) describes the same behaviour. The preview needs your Vercel sign-in. Your check: open the preview address with `/anything.txt` at the end. It should say "Page not found".
- **A real signed-in session** in the header. The account button was simulated, so no account was used.

### 9. What I need from you

1. **Google Analytics:** create the property and add the ID (guide, section 1).
2. **Privacy text:** ask your adviser to read it before switching on.
3. **Repository:** private or public, and which Vercel plan you have.
4. **`sharp` update:** yes or no.
5. Still open from earlier: opening hours; district, tehsil and pin code; confirmed lenders; whether a Google profile exists; "Certified" in the tractor listing; "Main pachore Road"; the gold-loan consent proposal; the sitemap function at go-live; approval to merge.

### 10. Not done

- Stage J was not started.
- No merge, deployment, DNS, database, permission or repository-visibility change. No form was sent to the real database, and no account was created.

---

## Stage J: Final SEO, security and production-readiness audit (completed 27 December 2026, awaiting approval)

Audit only, on branch `seo-enterprise`. The full report, with every finding, the deployment checklist and the open actions, is **`docs/FINAL_PRODUCTION_READINESS_REPORT.md`**.

**Decision: not ready yet.** The website and its SEO are ready. One Critical and four High items in data protection, abuse protection, RC-amount checking and backups should be fixed first. They exist on the live website today and do not come from the SEO work.

### SEO result

| Check | Result |
|---|---|
| Unique titles and descriptions, canonical, Hindi/English pairs, one main heading | All 62 indexable pages correct |
| Sitemap | 44 addresses, all open and indexable; 18 pages with nothing to show are left out |
| Internal links | 64 checked, 0 broken |
| Unknown, deleted, sold, reserved | 404, 404, 410, stays online |
| Private pages | "noindex" |
| Preferred domain | `https://www.lovewanshienterprises.com/` everywhere |
| Lighthouse SEO, accessibility, best practices | 100 on the four pages measured |
| Tests | 409/409, 42/42, 38/38 twice |

### SEO items left

1. The sign-in page promises "price-drop alerts", which do not exist. Reword it.
2. Vehicle types without stock are marked "noindex" only after the page's script runs.
3. 23 titles are longer than 65 characters.
4. The old Vercel address still shows a copy of the site; a redirect in Vercel is better.
5. Main content on a slow phone: 2.5–4.2 s (target 2.5 s).
6. The live website keeps the old claims, "200" answers for unknown addresses and the old sitemap until the merge.

### Not done

No fix, migration, permission change, package update, merge or deployment. No real enquiry, email or account was used.
