# Content strategy: LOVEWANSHI ENTERPRISES AND AUTO DEALER

**Prepared in Stage F.** All content is written in English and Hindi, and states only what the business actually does.

## 1. What exists now

| Content | Where | Languages |
|---|---|---|
| Home, inventory, finance hub, gold loan, service, contact | Fixed pages | EN + HI |
| 9 vehicle category pages | `/vehicles/<kind>` | EN + HI |
| 4 finance help pages (tractor, car, JCB, used vehicle) | `/finance/<loan>` | EN + HI |
| 6 service category pages | `/service/<category>` | EN + HI |
| **FAQ**: 23 questions in 7 topics (buying and selling, tractors, finance, gold loan, service, documents, contact) | `/faq`, plus the matching topic on home, inventory, finance, gold loan, service, contact and tractor pages | EN + HI |
| Vehicle listings | `/vehicle/<listing>` | EN + HI |

**Where the FAQ lives.** It has one source, `src/lib/faqs.js`, so an answer is corrected once and changes everywhere. Each answer is in the page's HTML from the start, so it is readable without opening it.

## 2. Writing rules (apply to every new page or answer)

1. **Facts only:**
   - what LOVEWANSHI does: sells the listed stock, helps with finance enquiries, services vehicles, takes enquiries
   - what others decide: lenders decide approval, amount, rate and terms; the RTO handles ownership transfer
2. **Never:**
   - approval, rate or timeline promises
   - "instant", "same day", "guaranteed", "lowest", "best"
   - unconfirmed services (village pickup, on-the-spot valuation, doorstep documents)
   - authorised-dealer or brand claims
   - customer numbers, ratings, lender names (until confirmed)
3. **Plain language:** short sentences, everyday words, and the answer first.
4. **Hindi says the same as English,** not a looser version.
5. **One topic per page.** No near-copies of a page for each town or brand (doorway pages).
6. **Always link to the next step:** the enquiry form, the matching stock, the finance help page or the service booking.

## 3. Article plan (guides): needs the owner's review before publishing

The master brief asked for guides. They are **not published yet**, because each one needs facts and experience from the owner to be genuinely useful. Automatically written filler would add nothing and could mislead.

| # | Guide (EN / HI) | Main search intent | Needs from the owner | Links to |
|---|---|---|---|---|
| 1 | New vs used tractor: how to choose | "new or used tractor" | Typical uses of your customers, what you advise them | `/vehicles/tractors`, `/finance/tractor-loan` |
| 2 | How to buy a used tractor: checklist | "used tractor checklist" | Your own inspection points | `/vehicles/used-tractors` |
| 3 | Things to check before buying a used car | "used car checklist" | Your own inspection points | `/vehicles/used-cars` |
| 4 | Tractor finance: how the enquiry works | "tractor loan process" | Confirmed lenders, common questions you hear | `/finance/tractor-loan` |
| 5 | Commercial vehicle finance (pickup, matador) | "pickup loan" | Same as above | `/finance` |
| 6 | Documents for a vehicle loan | "vehicle loan documents" | The lists your confirmed lenders actually use | `/finance`, `/faq#documents` |
| 7 | Harvester buying guide | "harvester buying" | Seasons, models you deal in | `/vehicles/harvesters` |
| 8 | JCB / construction equipment finance | "JCB loan" | Confirmed lenders for equipment | `/finance/jcb-loan` |
| 9 | How to sell your old vehicle | "sell old tractor" | How you buy or exchange vehicles | `/contact?topic=sell` |
| 10 | Tractor maintenance by season | "tractor service" | Your service centre's advice | `/service/tractors` |

**Process for each guide:**
1. I draft it.
2. The owner corrects it.
3. It is published at `/guides/<topic>` with `Article` structured data, including author, date and publisher. There is no `FAQPage` markup.
4. It is linked from the related pages.

## 4. Thin pages handled in Stage F

| Page | Problem | Done |
|---|---|---|
| `/inventory` | About 60 words; filters only | Added "Browse by type" links (9 categories, finance, sell) and buying and documents FAQs |
| `/contact` | About 110 words, plus an unverified "usually within 30 minutes" | Promise removed; contact FAQ added (how to contact, what happens next, how information is used) |
| `/finance`, `/gold-loan`, `/service` | Lists and forms, few answers | Matching FAQ topic added to each |
| `/reviews` | No published reviews, yet a "4.x stars" style layout and "Real experiences from …" wording | Honest intro and empty-state text. **noindex until reviews are published** |
| `/parts` | Empty catalogue | Clearer wording. **noindex until parts are published** |
| Home | FAQ claimed a 120-point inspection, village pickup, on-the-spot valuation and 24–72 hours | Replaced with 4 answers from the shared FAQ |

## 5. Next content steps (after Stage F)

1. The owner confirms: opening hours, towns served, brands, village pickup and valuation, lender partners.
2. Publish guides 1, 2 and 6 first; they have the clearest search demand.
3. Add real photos of the showroom and service centre, and of recent deliveries (with customer permission).
4. Ask real customers for reviews on Google Business Profile and on the website.
