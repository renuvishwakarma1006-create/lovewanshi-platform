# Complete SEO audit: LOVEWANSHI ENTERPRISES AND AUTO DEALER

**Stage A of the enterprise SEO project.**

- **Audit date:** 26 December 2026
- **Site:** https://www.lovewanshienterprises.com
- **How it was tested:** every result below was measured on the live site or read from the code and database. Nothing is assumed.

## 1. Method

| What | How |
|---|---|
| Raw HTML that crawlers receive | `curl` with a Googlebot user agent on 30 addresses: status code, `robots`, canonical, `<title>` |
| What Google sees after JavaScript | Headless Chromium on a phone screen (390×844), 19 public addresses: H1/H2/H3, word count, images, links, JSON-LD, hreflang, breadcrumbs, horizontal overflow |
| Speed | Lighthouse 12 (mobile, simulated slow 4G) against the live site. The PageSpeed Insights API had no quota left that day |
| Code | Repository `main` @ `dbdf68e`: routes, SEO helper, build-time page writer, sitemap function, `vercel.json`, `robots.txt` |
| Data | Supabase: what the public can read (RLS), live inventory, finance partner records, settings |

## 2. Architecture (as found)

| Layer | Findings |
|---|---|
| Front end | Vite 8 + React 18 single-page app, React Router 7. Public pages are lazily loaded |
| SEO in the browser | `src/lib/seo.ts` `useSeo` sets title, description, canonical, Open Graph and Twitter tags, robots, hreflang and JSON-LD. `RouteSeo` reads the fixed pages from `src/lib/seo-routes.json` |
| SEO in the raw HTML | `scripts/seo-build.mjs` runs at the end of every build. It writes `dist/<path>/index.html` per public page with that page's head tags, and reads vehicles, partners, service categories and parts from Supabase |
| Safety check | `scripts/verify-build.mjs` stops the build if the page files or hosting rules are broken |
| Sitemap | Edge Function `sitemap`, served at `/sitemap.xml` through a `vercel.json` rewrite, so it is always live |
| Hindi | The same address with `?lang=hi`. Translation is applied in the browser, and the choice is saved in `localStorage` |
| Hosting | Vercel. Static files win over rewrites, and the SPA fallback `/(.*) → /index.html` comes last |
| Analytics | **None.** No Google Analytics, Tag Manager or other tracking |
| Images | Site images are WebP in `/public/images` (largest 188 KB). Vehicle photos are WebP in the Supabase Storage bucket `catalog-media` |
| Private areas | `/app/owner`, `/app/manager`, `/app/employee`, `/app/bank` and `/app/customer` need a login and are protected by Supabase RLS. Public tables (`vehicles`, `settings`, `service_categories`, approved `reviews`) are read-only for the public |

## 3. Domain, HTTPS and redirects (all tested)

| Check | Result | Verdict |
|---|---|---|
| `https://www.lovewanshienterprises.com/` | 200 | ✅ Preferred domain works |
| `https://lovewanshienterprises.com/*` | 308 → `https://www.…/*`, path kept | ✅ |
| `http://www.lovewanshienterprises.com/` | 308 → https | ✅ |
| `http://lovewanshienterprises.com/` | 308 → https apex → 308 → www | ✅ Two hops is fine; a single hop would need a DNS-side change (not needed) |
| HSTS | `max-age=63072000` | ✅ |
| Trailing slash `/finance/` | 200 with canonical `/finance` | ✅ No duplicate |
| `/index.html` | 200, same as home | 🟡 Duplicate of `/`. Low risk: nobody links to it |
| Old misspelled domain | Belongs to another project now; nothing in this site points to it | ✅ |

## 4. Findings by priority

### 🔴 Critical

| # | Finding | Evidence | Impact |
|---|---|---|---|
| C1 | **Vehicle page layout shift (CLS) is 0.642.** Google's limit is 0.1 | Lighthouse, `/vehicle/903f48f3…`: Performance 54, CLS 0.642, LCP 5.6 s | This is a Core Web Vitals fail on the most important lead page type. It hurts ranking and makes the page jump while people read it |
| C2 | **No analytics or conversion tracking at all** | No GA4 or tag code anywhere in `src/` or `index.html` | No way to measure organic visits, landing pages, calls, WhatsApp clicks or form enquiries, so SEO results cannot be proven |

### 🟠 High

| # | Finding | Evidence | Impact |
|---|---|---|---|
| H1 | **Deleted or unknown vehicles are indexable "soft 404s"** | `/vehicle/00000000-…` gives HTTP 200, `robots: index, follow`, the home page title, no H1, 15 words | When a vehicle is sold and deleted, Google keeps a broken page with the home title. Search Console will report soft 404s |
| H2 | **Account utility pages are indexable with the home title** | `/recover`, `/reset-password`, `/verify`, `/welcome` and `/auth/callback` each give 200, `index, follow` and the home title | These are duplicates of the home page in Google's eyes and low-value pages. `/app/*` is blocked in robots.txt, which is correct |
| H3 | **The Hindi version conflicts with its canonical in the raw HTML** | `/finance?lang=hi`: the raw HTML is the English file with canonical `/finance`. After JavaScript runs it becomes `?lang=hi` with a Hindi title | Google advises against a canonical that changes after JavaScript. The Hindi pages may be folded into English and not shown to Hindi searchers |
| H4 | **The raw HTML has no page content, only the head** | Every page's raw HTML is about 5 KB with an empty `<div id="root">` | Google renders JavaScript, so it is not blocked. But AI answer engines and many crawlers (ChatGPT, Perplexity, social previews) read only raw HTML, so they see no business text, headings or links |
| H5 | **No pages for "tractor finance", "JCB finance" and similar searches** | `/finance` is one page with H1 "Auto Finance" | People search by vehicle type (for example "tractor loan Madhya Pradesh" or "JCB finance"). There is no page to rank for them |
| H6 | **No inventory pages by category or condition** | `/inventory` filters work only inside the page (64 words, no H2). There is no `/vehicles/tractors` or `/used-tractors` | "Used tractor dealer MP" and "pickup for sale" have no landing page |
| H7 | **Finance partner pages say "Vehicle Finance Partner", but no partnership is confirmed in the database** | All 13 `finance_partners` rows have `partnership_status = not_confirmed`, and 5 of them have `identity_confirmed = false`. All are public and in the sitemap | A trust and accuracy risk with financial content (Google's "Your Money or Your Life" category). Unconfirmed claims can hurt both the brand and search rankings |
| H8 | **Business JSON-LD is minimal** | Only on the home page: `AutoDealer` with name, address, phone. No opening hours, geo, `sameAs`, `WebSite`, logo object or `@graph` linking | Weaker local signals. Google can't link the site to its Business Profile |
| H9 | **Slow main image (LCP) on finance and inventory** | `/finance` LCP 5.4 s (Performance 77). `/inventory` LCP 6.0 s (73). Home LCP 3.1 s (88) | All three are above the 2.5 s target on slow mobile |

### 🟡 Medium

| # | Finding | Evidence |
|---|---|---|
| M1 | Vehicle addresses use an id (`/vehicle/903f48f3-…`) with no words in them | Search-friendly addresses with words, like `/vehicle/mahindra-605-novo-…`, help users and click-through a little |
| M2 | Duplicated year in a vehicle title: "2025 MAHINDRA 605 NOVO 4WILL 2025 — …" | The model text already contains the year. The title builder should not repeat it |
| M3 | Breadcrumbs are missing on Inventory, Finance, Gold loan, Service, Reviews, Contact and Privacy | Rendered check: `crumbs:false` |
| M4 | 404 page canonical points to `/404`, and it carries the home page's `AutoDealer` JSON-LD | The fallback HTML contains the home JSON-LD. Harmless while the page is noindex, but untidy |
| M5 | Utility pages are in the sitemap: `/service/track`, `/service/book` | Tracking a booking needs a reference number and has no search value |
| M6 | Most images have no `width`/`height` | For example home 11 of 14, vehicle 7 of 9, inventory 8 of 10. Causes layout shifts (see C1) |
| M7 | Service category descriptions from the database are very short | `/service/tractors` description is 27 characters |
| M8 | Headings are brand slogans, not search phrases | Home H1 "Drive Your Dreams With Lovewanshi". Finance partners H1 "Drive Your Dreams. Finance Made Easier." Gold loan H1 "Gold Loan Application". Nice copy, but no service or place words |
| M9 | No blog or guides | There is no content for informational searches ("how to buy a used tractor", "documents for a tractor loan") |
| M10 | No FAQ content | Customers' common questions about finance, documents and servicing are not answered on the pages |
| M11 | Contact page has no map and no LocalBusiness data. Opening hours differ: Contact shows "Mon–Sat 9:00–7:30, Sun 10:00–2:00", the Footer shows only "Mon–Sat 9:00 AM–7:30 PM" | Inconsistent business information. The owner should confirm the hours |
| M12 | The Hindi choice "sticks" for later visits through `localStorage` | Correct for people. Crawlers start fresh, so it's not an SEO problem, but it matters for the URL design |

### 🟢 Low

| # | Finding |
|---|---|
| L1 | `robots.txt` blocks `/login` and `/signup`, so crawlers can't see their `noindex`. Harmless, but `noindex` alone is the cleaner rule |
| L2 | The home page horizontal overflow check reports `scrollWidth > viewport`. `overflow-x: clip` stops the scrolling (fixed earlier), so people are not affected |
| L3 | `/index.html` is reachable as a duplicate of `/` |
| L4 | Google Fonts loads 5 font families from a third-party host (not render-blocking, but around 100 KB+) |
| L5 | No `<lastmod>` accuracy for fixed pages: the sitemap uses today's date every day |

## 5. What is already good (verified, keep it)

- **Domain and HTTPS:** HTTPS everywhere, HSTS, and non-www → www 308 redirects with the path kept.
- **Unique titles and descriptions:** every public page has its own, in English and Hindi, delivered in the raw HTML. WhatsApp and Facebook previews work.
- **Login pages:** `noindex` in the raw HTML. `/app/*` is disallowed in robots.txt and needs a login, and its data is protected by RLS.
- **Live sitemap:** includes vehicles, service categories and partners, with hreflang alternates, and leaves out sold vehicles.
- **Vehicle structured data:** Product + Offer + BreadcrumbList, with genuine price, condition and photos only.
- **Lighthouse scores:** SEO 100 and Best Practices 100 on all four measured pages. Accessibility 96–100. Home Performance 88 with CLS 0.
- **Lead buttons:** phone (`tel:`) and WhatsApp links are on every page.
- **Bundles:** JavaScript is split into vendor chunks (React 56 KB, Supabase 54 KB, app 50 KB gzipped). Hindi loads only when chosen.
- **Build safety check:** a broken build cannot replace the live site.

## 6. Baseline measurements (before any change)

| Page (mobile, Lighthouse 12) | Performance | Accessibility | Best practices | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|
| `/` | 88 | 100 | 100 | 100 | 3.1 s | 0 | 170 ms |
| `/finance` | 77 | 96 | 100 | 100 | 5.4 s | 0 | 120 ms |
| `/inventory` | 73 | 98 | 100 | 100 | 6.0 s | 0.028 | 180 ms |
| `/vehicle/903f48f3…` | 54 | 97 | 100 | 100 | 5.6 s | **0.642** | 120 ms |

There is no Chrome field data (real-user CrUX) for the domain yet: it is too new.

**Live data at audit time:**
- 1 vehicle (used tractor, available)
- 6 published service categories
- 0 spare parts
- 0 approved reviews
- 13 finance partner records (none with a confirmed partnership)

## 7. Constraints found during the audit

- **No access to the Vercel project.** The project is in the Vercel team `shrishti-creation-point`, which my Vercel connection cannot see, so preview deployments can't be inspected from here. All changes are tested locally with a production build, plus the same tests the GitHub Action runs, before going to `main`.
- **Owner-confirmed facts needed** (never invented):
  - opening hours
  - Google Business Profile link
  - social media pages
  - which finance partners are actually confirmed
  - towns genuinely served
- **No reviews exist,** so no rating markup can be used.

## 8. Plan for Stages B to J (based on these findings)

| Stage | Fixes |
|---|---|
| B: Technical | H1 (soft-404 handling for missing vehicles), H2 (noindex utility pages), H3 (Hindi addresses with their own correct canonical and raw HTML), H4 (static page summary in the raw HTML), M4, M5, L1, L3, sitemap accuracy |
| C: On-page and local | H8 (full `@graph` business data), M3 (breadcrumbs everywhere), M8 (headings with service and place words, keeping the design), M11 (Contact page map and consistent hours, after owner confirmation) |
| D: Vehicles | M1 (readable vehicle addresses, old ones still work), M2, H6 (category and condition landing pages that update themselves from inventory), related vehicles, a "no longer available" state |
| E: Finance | H5 (finance pages per vehicle type, with careful disclaimers), H7 (partner pages wording "finance options we can help with" until a partnership is confirmed, and noindex for unconfirmed identities) |
| F: Schema and content | M9, M10 (FAQ, blog structure; articles published only after owner review) |
| G: Performance | C1, H9, M6 (image dimensions and reserved space, hero sizing) |
| H: Off-page and AI search | `OFF_PAGE_SEO_STRATEGY.md`, `llms.txt`, a clear business summary |
| I: Tracking and owner tools | C2 (GA4-ready event tracking with no personal data, switched on only when a measurement ID is supplied), owner SEO settings |
| J: Testing and reports | All test lists, final documents, deployment after approval |
