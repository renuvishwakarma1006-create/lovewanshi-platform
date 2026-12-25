# SEO — what is set up and how it works

Domain: **https://lovewanmshienterprisescom.com**

## Built into the website

| Item | Where |
|---|---|
| Own title + description for every public page | `src/lib/seo-routes.json` (fixed pages); vehicle, spare-part, finance-partner and service-category pages build theirs from the listing |
| Correct tags in the **first HTML response** (Google, WhatsApp, Facebook previews) | `scripts/seo-build.mjs` runs after `vite build` and writes one HTML file per page: `dist/finance.html`, `dist/vehicle/<id>.html` … `vercel.json` `cleanUrls` serves them |
| Canonical URL on every page | Prevents duplicates between the domain, `www.` and `lovewanshi-platform.vercel.app` |
| `www.` → main domain (301) | `vercel.json` |
| Sharing image 1200×630 | `public/og-image.jpg`; vehicle pages use the vehicle's first photo |
| Structured data | Home: `AutoDealer` (name, address, phone). Vehicle: `Product` with price in ₹, condition, availability. Breadcrumbs on detail pages |
| Live sitemap | `https://lovewanmshienterprisescom.com/sitemap.xml` is served by the Supabase Edge Function `sitemap`. It always lists vehicles, parts and partners added since the last deploy |
| robots.txt | Allows the public site; blocks `/app/`, `/login`, `/signup`, `/auth/`. Login and 404 pages also carry `noindex` |
| Speed | Fonts no longer block the first paint. The right banner is preloaded for phone or desktop. Hashed files are cached for a year. The page no longer jumps while loading |
| App manifest + icons | `public/site.webmanifest` |

**Test results** (Lighthouse, phone, local build with compression):

| Page | SEO | Best practices | Accessibility | Performance |
|---|---|---|---|---|
| Home | 100 | 100 | 93 | 85 |
| Finance | 100 | 100 | 96 | 88 |
| Contact | 100 | 100 | 93 | 90 |
| Inventory | 100 | 100 | 95 | 86 |

Before these changes, performance was 45–61.

**Crawl results** (18 public pages, desktop + phone): no errors, unique titles, descriptions, canonical links, one H1 per page, and no sideways scrolling.

**When business details change** (address, phone), update them in `src/lib/seo-routes.json` as well as in Owner → Settings, then redeploy.

## Steps only the owner can do (free, about 15 minutes)

1. **Google Search Console:**
   - Go to https://search.google.com/search-console and click **Add property** → **Domain** → `lovewanmshienterprisescom.com`.
   - Add the TXT record Google shows at your domain provider.
   - Then go to **Sitemaps** → submit `sitemap.xml`.
2. **Google Business Profile:**
   - Go to https://business.google.com and create or claim the business at **Main Pachore Road, Bawdikheda**.
   - Use the same name, phone and website as on the site.
   - Add showroom photos and opening hours.
   - This drives the "near me" and Google Maps results, which matter most for a local dealer.
3. **Bing Webmaster Tools** (optional): https://www.bing.com/webmasters, where you can import from Google Search Console.
4. **Reviews:** ask happy customers to leave Google reviews. The website's own reviews page stays as well.
5. **Vehicle photos and descriptions:** every vehicle with real photos and a few lines of description gets its own search result and a proper WhatsApp preview when shared.
