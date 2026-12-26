# Keyword strategy: LOVEWANSHI ENTERPRISES AND AUTO DEALER

**Scope:** Stage C of the SEO project.

**Search volumes:** none are written here because none have been measured yet; inventing them would be guesswork.
- After Google Search Console has 4–8 weeks of data, rank these keywords by real impressions.
- Google Ads Keyword Planner (free with a Google Ads account) can also give ranges for Madhya Pradesh.

**Principles:**
- **One main intent per page.**
- **Place words only where true:** Bawdikheda, the business address, and "Madhya Pradesh", the state the business serves. Other towns are used only after the owner confirms they are genuinely served (see `LOCAL_SEO_STRATEGY.md`).
- **No keyword stuffing.** Each phrase appears naturally in the title, H1, description, first paragraph and links.
- **English and Hindi.** Many buyers search in Hindi or Hinglish ("tractor loan kaise milega", "पुराना ट्रैक्टर"). Every page has a Hindi version at `/hi/…`.
- **Finance wording stays honest.** "help", "assistance" and "apply with banks and finance companies". Never "guaranteed", "instant approval" or "lowest rate".

## 1. Keyword clusters and the page that targets each

| Cluster | Main keywords (English) | Hindi / Hinglish | Target page | Status |
|---|---|---|---|---|
| **Brand / local dealer** | lovewanshi enterprises, lovewanshi auto dealer, vehicle dealer bawdikheda, auto dealer bawdikheda | लववंशी एंटरप्राइजेज, बावड़ीखेड़ा वाहन डीलर | `/` | ✅ Stage C |
| **Tractor dealers** | tractor dealer bawdikheda, tractor dealer madhya pradesh, tractor showroom near me, mahindra tractor dealer *(only for brands actually sold)* | ट्रैक्टर डीलर, ट्रैक्टर शोरूम | `/vehicles/tractors`, `/vehicles/new-tractors` | ✅ Stage D |
| **Used tractors** | used tractor for sale, second hand tractor madhya pradesh, old tractor price, used tractor bawdikheda | पुराना ट्रैक्टर, सेकंड हैंड ट्रैक्टर | `/vehicles/used-tractors`. Each listing `/vehicle/used-<brand>-<model>-<year>-tractor-<id>` | ✅ Stage D |
| **Used cars** | used car dealer bawdikheda, second hand car madhya pradesh, used car for sale | पुरानी कार, सेकंड हैंड कार | `/vehicles/cars`, `/vehicles/used-cars` | ✅ Stage D |
| **Harvesters** | harvester for sale, combine harvester dealer madhya pradesh, used harvester | हार्वेस्टर, कंबाइन हार्वेस्टर | `/vehicles/harvesters` | ✅ Stage D |
| **JCB / construction** | jcb for sale, used jcb, backhoe loader dealer, construction equipment madhya pradesh | जेसीबी, बैकहो लोडर | `/vehicles/jcb` | ✅ Stage D |
| **Pickups / matador** | pickup for sale, used pickup, matador vehicle, commercial vehicle dealer | पिकअप, मेटाडोर | `/vehicles/pickups`, `/vehicles/matador` | ✅ Stage D |
| **Buy and sell vehicles** | sell old tractor, sell used car, vehicle exchange, buy used vehicle | पुराना वाहन बेचें, एक्सचेंज | `/contact?topic=sell`, linked from every category page. A dedicated page needs owner content on how buying works (Stage F) | 🟡 Stage F |
| **Tractor finance** | tractor loan, tractor finance madhya pradesh, tractor loan documents, tractor loan emi | ट्रैक्टर लोन, ट्रैक्टर फाइनेंस, ट्रैक्टर लोन कैसे मिलेगा | `/finance/tractor-loan` (+ `/finance` hub) | ✅ Stage E |
| **JCB finance** | jcb loan, jcb finance, construction equipment loan | जेसीबी लोन, जेसीबी फाइनेंस | `/finance/jcb-loan` | ✅ Stage E |
| **Commercial vehicle finance** | commercial vehicle loan, pickup loan, harvester loan, car loan madhya pradesh | कमर्शियल वाहन लोन, पिकअप लोन, कार लोन | `/finance/car-loan`, `/finance/used-vehicle-loan`; pickup, harvester and matador stay on the `/finance` hub (a separate page would be thin) | ✅ Stage E |
| **Finance companies** | vehicle loan banks, nbfc vehicle loan, *bank name* tractor loan | वाहन लोन बैंक | `/finance-partners` and lender pages: **noindex until the owner confirms a partnership** (Stage E) | ⏸ Waiting for confirmed partners |
| **Gold-loan assistance** | gold loan bawdikheda, loan against gold jewellery, gold loan help | गोल्ड लोन, सोने पर लोन | `/gold-loan` | ✅ Stage C |
| **Service centre** | tractor service centre bawdikheda, tractor repair, jcb repair, car service near me | ट्रैक्टर सर्विस सेंटर, ट्रैक्टर रिपेयर | `/service` + `/service/<category>` | ✅ Stage C |
| **Spare parts** | tractor spare parts, tractor parts price | ट्रैक्टर स्पेयर पार्ट्स | `/parts` (the catalogue is empty today) | ✅ Stage C |
| **Guides (information searches)** | how to buy a used tractor, documents for tractor loan, new vs used tractor | पुराना ट्रैक्टर कैसे खरीदें | `/faq` (23 questions EN/HI) ✅ Stage F; guides planned in `CONTENT_STRATEGY.md` (owner review before publishing) | 🟡 Guides waiting |

## 2. What changed in Stage C (applied keywords)

| Page | Title (English) | H1 (visible) |
|---|---|---|
| `/` | Lovewanshi Enterprises, Bawdikheda – Tractors, Cars, JCB & Vehicle Finance | Drive Your Dreams With Lovewanshi *(design kept)*. The subtitle now names tractors, cars, JCB, service, finance and gold loan |
| `/inventory` | New & Used Tractors, Cars & JCB for Sale, Bawdikheda | Vehicles for sale |
| `/finance` | Tractor, Car, JCB & Commercial Vehicle Loan Help | Vehicle Finance |
| `/finance-partners` | Banks & Finance Companies for Vehicle Loans | Banks & finance companies for vehicle loans |
| `/finance-partners/<lender>` | `<Lender>` — Vehicle Loan Information *(or "Vehicle Finance Partner" only when confirmed)* | `<Lender>` |
| `/gold-loan` | Gold Loan Assistance, Bawdikheda – Loan Against Gold | Gold Loan Assistance |
| `/service` | Tractor, Car & JCB Service Centre in Bawdikheda | Tractor, car & JCB service centre in Bawdikheda |
| `/service/<category>` | `<Category>` Service & Repair | `<Category>` service & repair |
| `/service/book` | Book a Tractor or Vehicle Service Online | Book a service |
| `/parts` | Tractor & Vehicle Spare Parts – Price & Availability | Spare parts catalogue |
| `/reviews` | Customer Reviews of Lovewanshi Enterprises, Bawdikheda | Reviews from our customers |
| `/contact` | Contact & Showroom Address – Bawdikheda (MP) | Visit our showroom |
| `/vehicle/<id>` | `<Brand Model>` — Used/New `<Type>` for Sale in `<Location>` | `<Brand> <Model>` (previously the model only, which showed "2025") |

- **Hindi:** every page has its own Hindi title and description.
- **Title length:** all titles are at most 75 characters including the short suffix "| Lovewanshi" (checked by `tests/seo.test.mjs`).
- **Uniqueness:** all 26 English and Hindi titles are different.

## 3. Words we do not use (until the owner confirms them)

| Phrase | Why |
|---|---|
| "certified", "certified pre-owned" | No inspection or certification programme is documented |
| "10,000+ customers", "10 locations", "network" | No figures and no other branches are documented |
| "guaranteed approval", "instant approval", "lowest interest", "best rate" | The lender decides; this is also required for honest financial content |
| "official partner" (any lender) | No partnership is confirmed in the database yet |
| Town names other than Bawdikheda | Not confirmed as served (see `LOCAL_SEO_STRATEGY.md`) |
| Brand names (Mahindra, Swaraj, John Deere…) as "dealer" | Only use "used Mahindra tractor" on actual listings. Never "authorised Mahindra dealer" unless the business is one |

## 4. Measuring

When Search Console is connected, check monthly:
- **Search results → Queries:** impressions and clicks per cluster.
- **Pages:** which pages win which queries.

Add or adjust page wording only where real searches show up. Do not create a page for every town.

## 5. Avoiding cannibalisation (Stage D)

| Page type | Targets | Does not target |
|---|---|---|
| `/inventory` | "vehicles for sale Bawdikheda", "new and used vehicles" (all kinds) | One kind of vehicle |
| `/vehicles/<kind>` | One kind, or one kind and condition: "used tractors for sale", "JCB for sale" | Brand or model names; the title never names a model |
| `/vehicle/<listing>` | The exact brand, model, year and condition: "used Mahindra 605 Novo 2025 tractor" | The generic category phrase. Its breadcrumb links up to its category page |

- **Filters stay on the inventory address.** `/inventory?category=tractor` and similar filtered views keep the canonical `/inventory`. The menu links to the category pages instead, so only one address competes per intent.
- **Empty category pages stay out of Google** (noindex, not in the sitemap) until a vehicle of that kind is in stock. No thin pages.
