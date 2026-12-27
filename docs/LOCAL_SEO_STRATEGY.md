# Local SEO strategy: Bawdikheda and Madhya Pradesh

**Rule for everything below:** only verified business facts are published. Anything not yet confirmed is listed in section 2 and kept off the website's search data.

## 1. Verified business identity (used in search data and page summaries)

| Fact | Value | Source |
|---|---|---|
| Name | LOVEWANSHI ENTERPRISES AND AUTO DEALER (also "Lovewanshi Enterprises & Auto Dealer", "लववंशी एंटरप्राइजेज एंड ऑटो डीलर") | Owner, business settings |
| Address | Main Pachore Road, Bawdikheda, Madhya Pradesh, India | Business settings (Owner → Settings) |
| Phone / WhatsApp | +91 7697272905 | Business settings |
| Email | lovewanshienterprises@gmail.com | Business settings |
| Website | https://www.lovewanshienterprises.com | Domain owner |
| Instagram | https://www.instagram.com/lovewanshi_enterprises | Set in `src/lib/social.ts` as the official profile |
| Area served | Madhya Pradesh (state level only) | Business location |

This is published as `AutoDealer` structured data on the home page and as the plain-text summary in every page's HTML.

**Deliberately not included:**
- map coordinates (not supplied)
- opening hours (see below)
- ratings (there are no published reviews)

## 2. Facts that need the owner's confirmation (not published in search data)

| Item | What we found | What is needed |
|---|---|---|
| **Opening hours** | The Contact page shows "Mon–Sat 9:00 AM – 7:30 PM · Sun 10:00 AM – 2:00 PM". The footer shows only "Mon–Sat 9:00 AM – 7:30 PM", with no Sunday | The real hours, including Sunday and holidays. Then set `hoursConfirmed: true` in `src/lib/seo-routes.json` and make the footer match |
| **Towns served** | The enquiry forms offer these customer locations: Bawdikheda, Betul, Multai, Amla, Chhindwara, Harda, Itarsi, Narmadapuram, Sarni, Pandhurna. Nothing confirms that the business serves them, and the forms are where customers say where *they* are, not where the business operates. Most of these towns are far from the Rajgarh–Pachore area, so the list itself may be wrong | The towns from which customers genuinely come and that the business serves (delivery, service visits, finance). Only those can get a mention or a location page |
| **Pin code, tehsil and district** | Not in the business settings. Several villages in Madhya Pradesh are called Bawdikheda (for example in Rajgarh and Mandsaur districts), so the village name alone is ambiguous | Pin code, tehsil and district, for the address in Google Business Profile and the search data |
| **Map position** | Not supplied | The exact pin from Google Maps, once the Business Profile is verified. It can then be added to the search data |
| **Brands sold, authorised dealerships** | None documented | Whether LOVEWANSHI is an authorised dealer for any manufacturer. If not, never write "authorised dealer" |
| **"Certified" used vehicles** | The website said "certified pre-owned" and "Certified used" | Whether there is an inspection or certification process. Until confirmed, the wording is "used" |
| **"10,000+ happy customers", "10 locations"** | Shown on the home page and inventory | Real figures, if any. Replaced with neutral wording in Stage C |
| **Finance partnerships** | 13 lenders listed; none marked as a confirmed partner | Which lenders have a real arrangement (Owner → Banks → mark the partnership confirmed). Until then, pages say "partnership not yet confirmed" |

## 3. On-site local signals (done in Stages B and C)

- The address, phone, WhatsApp and email are in the raw HTML of every page, in English and Hindi, so crawlers and AI answer engines can read them.
- `AutoDealer` structured data, with `areaServed` = Madhya Pradesh and `sameAs` = Instagram.
- "Bawdikheda" is in the titles and headings of the pages where the service happens there: the home page, inventory, service centre, gold loan and contact.
- The Contact page is marked as a `ContactPage` with a breadcrumb.
- Hindi pages (`/hi/…`) for Hindi searches.

## 4. Location pages: rules

- **No pages for towns that are not genuinely served.** No copies of the same page with a different town name; Google treats those as doorway pages and they can hurt the whole site.
- **When the owner confirms towns** (section 2), at most one page per *confirmed* town or district, each with real local content:
  - how customers from that town reach the showroom (distance and route)
  - real vehicles sold or serviced for customers there, with permission
  - which finance companies actually serve that area
  - pickup or service visits, if offered
- A town without such content gets **no** page. It can be mentioned in the service-area list instead.

## 5. Google Business Profile (GBP): the most important local step

**This happens outside the website and needs the owner.** Do not create a listing without the owner, and never create more than one. The full checklist, descriptions and categories are in `OFF_PAGE_SEO_STRATEGY.md` section 2 (Stage H); where the two differ, that file is newer.

1. **Look for an existing profile first.** A third-party list with matching phone digits suggests that one probably already exists (not confirmed on Google). Claim it if it does; create one at https://business.google.com only if it does not.
2. **Business name:** as written on the signboard and bills (for example "Lovewanshi Enterprises and Auto Dealer"), with no extra keywords. Keywords in the name break Google's rules, and Google may question a name in full capitals.
3. **Primary category:** "Tractor dealer" or "Used car dealer", whichever matches most sales. **Additional categories, only where true:**
   - Used truck dealer
   - Agricultural machinery supplier
   - Construction equipment supplier
   - Auto repair shop / Tractor repair shop
   - Auto parts store
   - *Not* a bank, loan agency or financial institution category: LOVEWANSHI is not a lender (corrected in Stage H)
4. **Address:** the same text as the website: Main Pachore Road, Bawdikheda, plus the pin code. Place the map pin exactly. Google verifies by postcard, phone or video.
5. **Service area:** only the confirmed towns (section 2).
6. **Hours:** the confirmed hours. Add holiday hours before festivals.
7. **Phone:** +91 7697272905. **Website:** https://www.lovewanshienterprises.com. Optional appointment link: `/service/book`.
8. **Description (750 characters):** factual, the same facts as the website, no claims you cannot prove.
9. **Photos:** real showroom front (helps people find it), interior, vehicles, service bay, team. At least 10 to start, then new photos monthly.
10. **Products:** add real vehicles from the inventory with price and a link to their `/vehicle/…` page.
11. **Reviews:** ask real customers after a sale or service: send the GBP review link by WhatsApp. **Never** buy reviews, write them yourself, or offer rewards for them. Reply to every review, good or bad.
12. **Posts:** a weekly update (new stock, service offers, festival hours).
13. **When GBP is live,** tell the developer the profile link. It becomes a `sameAs` link in the website's search data, and the map can be embedded on the Contact page.

## 6. Consistent listings (citations): after GBP

Use exactly the same name, address and phone everywhere:
- JustDial
- IndiaMART (for equipment and parts)
- Sulekha
- Facebook page
- Instagram bio
- tractor and vehicle marketplaces where vehicles are actually listed (for example TractorJunction or CarDekho dealer pages, *if the business uses them*)

Execution steps, with what is allowed and what is not, are in `OFF_PAGE_SEO_STRATEGY.md`, prepared in Stage H (section 3 has priority, cost and risk for each site). No external account is created without the owner's approval.

## 7. Measuring local results

| Tool | What to watch |
|---|---|
| GBP Performance | Searches, calls, direction requests, website clicks |
| Search Console | Queries containing "bawdikheda", "near me" or Hindi place words |
| GA4 (when switched on) | `phone_click`, `whatsapp_click`, `generate_lead` by landing page |
