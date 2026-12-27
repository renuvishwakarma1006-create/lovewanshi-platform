# SEO — what is set up and how it works

Domain: **https://www.lovewanshienterprises.com**

## Built into the website

| Item | Where |
|---|---|
| Own title + description for every public page | `src/lib/seo-routes.json` (fixed pages); vehicle, spare-part, finance-partner and service-category pages build theirs from the listing |
| Correct tags in the **first HTML response** (Google, WhatsApp, Facebook previews) | `scripts/seo-build.mjs` runs after `vite build` and writes one HTML file per page: `dist/finance/index.html`, `dist/vehicle/<id>/index.html` … It is run by a Vite plugin (`vite.config.ts`), so it runs with any build command. Vercel serves these files first; every other address falls back to the app |
| Canonical URL on every page | Prevents duplicates between the domain, `www.` and `lovewanshi-platform.vercel.app` |
| `www.` → main domain (301) | `vercel.json` |
| Sharing image 1200×630 | `public/og-image.jpg`; vehicle pages use the vehicle's first photo |
| Structured data | Home: `AutoDealer` (name, address, phone). Vehicle: `Product` with price in ₹, condition, availability. Breadcrumbs on detail pages |
| Live sitemap | `https://www.lovewanshienterprises.com/sitemap.xml` is served by the Supabase Edge Function `sitemap`. It always lists vehicles, parts and partners added since the last deploy |
| robots.txt | Allows the public site; blocks `/app/`, `/login`, `/signup`, `/auth/`. Login and 404 pages also carry `noindex` |
| Speed | Fonts no longer block the first paint. The right banner is preloaded for phone or desktop. Hashed files are cached for a year. The page no longer jumps while loading |
| App manifest + icons | `public/site.webmanifest` |
| **Hindi pages** | Every page also exists in Hindi at the same address + `?lang=hi`, for example `/finance?lang=hi`. It has a Hindi title and description (`hi` in `seo-routes.json`; Hindi templates for vehicle, part, partner and service pages) and its own canonical address. All pages link both languages with `hreflang`, and the sitemap lists both |
| **Build safety check** | `scripts/verify-build.mjs` plus a TypeScript check run inside every build (Vite plugin). If a page file, title, script file or the hosting fallback rule is missing, the build stops and Vercel keeps the current live version |
| **GitHub test run** | `.github/workflows/website-tests.yml` runs the build and the 30-check browser test on every push. A failure turns the commit red and GitHub emails you |

**Test results** (Lighthouse, phone, local build with compression):

| Page | SEO | Best practices | Accessibility | Performance |
|---|---|---|---|---|
| Home | 100 | 100 | 100 | 85 |
| Finance | 100 | 100 | 96 | 88 |
| Contact | 100 | 100 | 100 | 90 |
| Inventory | 100 | 100 | 95 | 86 |

Before these changes, performance was 45–61.

**Crawl results** (18 public pages, desktop + phone): no errors, unique titles, descriptions, canonical links, one H1 per page, and no sideways scrolling.

**When business details change** (address, phone), update them in `src/lib/seo-routes.json` as well as in Owner → Settings, then redeploy.

## Steps only the owner can do (free, about 15 minutes)

1. **Google Search Console:**
   - Go to https://search.google.com/search-console and click **Add property** → **Domain** → `lovewanshienterprises.com`.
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

## Live checks done on the domain (25 Dec 2026)

- **All public pages return 200** with their own title in the raw HTML:
  - `/`, `/finance`, `/inventory`, `/contact`, `/service/tractors`, `/finance-partners/sk-finance`, `/login`, `/privacy`, `/parts`
  - unknown and deep links fall back to the app
- **Googlebot and WhatsApp previews** get the page-specific title and sharing tags.
- **Redirects:** the address without `www.` redirects to `www.` (308; checked again 27 Dec 2026), and `/sitemap.xml` is served as XML from the live catalogue.
- **Vercel's automatic bot protection** briefly blocked our automated test browser after a fast crawl from a cloud server. Normal visitors, Googlebot and WhatsApp were not affected. If people ever report a "Vercel Security Checkpoint" page, check Vercel → project → **Firewall**: Attack Challenge Mode should be **off** and verified bots allowed.
- **Incident:** for about 10 minutes after the first SEO deploy, deep links returned 404. The cause was Vercel `cleanUrls` combined with the app fallback rule. It was fixed in commit 6bfce64; `cleanUrls` is not used.
