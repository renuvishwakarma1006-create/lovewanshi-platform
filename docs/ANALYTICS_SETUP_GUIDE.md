# Website statistics: setup, reports and privacy

For the owner of LOVEWANSHI ENTERPRISES AND AUTO DEALER. Written 27 December 2026.

**Status:** the website is ready to count visits, calls, WhatsApp taps and enquiries, but **counting is off**. It starts only after you create a Google Analytics account, give the website its Measurement ID, and this branch goes live. Google's menus change; if a name differs slightly, look for the nearest match.

---

## 1. Turn it on (about 20 minutes, once)

Use a Google account that belongs to the business and that you control. Do not share its password with anyone, including me.

### A. Create the account
1. Open **analytics.google.com** → **Start measuring** (or **Admin → Create → Property**).
2. Account name: `Lovewanshi`. Leave the data-sharing boxes unticked; none is needed.
3. Property name: `Lovewanshi website`. Time zone **India**. Currency **INR**.
4. Choose **Web** as the platform. Website: `https://www.lovewanshienterprises.com`. Stream name: `Website`.
5. **Turn "Enhanced measurement" OFF** before you create the stream. This matters:
   - The website already sends what is needed. Leaving it on would count some page views twice.
   - It would also collect the full address of links people tap. A WhatsApp link can contain an enquiry number.
6. Create the stream. Copy the **Measurement ID**. It starts with `G-`. It is not secret.

### B. Privacy settings in Google Analytics
| Where (Admin) | Setting |
|---|---|
| Data streams → Website → **Redact data** | Email: **on**. URL query parameters: **on**, with this list: `ref, phone, mobile, email, name, q, message, code, token, token_hash, access_token` |
| Data collection → **Google signals** | **Off** |
| Data retention | **14 months**, so you can compare with last year |
| Account settings → data sharing | Everything **off** |
| Product links | Link **Search Console** only. Do not link Google Ads unless you start advertising; tell me first, because the privacy text must change |

The website already removes personal details itself. These settings are a second lock.

### C. Give the ID to the website
1. Vercel → project **lovewanshi-platform** → **Settings → Environment Variables**.
2. Name: `VITE_GA4_ID`. Value: your `G-…` ID. Environment: **Production only**, so test versions of the site are not counted.
3. It takes effect at the next production deployment **after this branch is live**. Until then it does nothing.

### D. Check it works
1. Open the website in a private window. After a moment it asks **"May we count your visit?"** Choose **Allow**.
2. In Google Analytics open **Reports → Realtime**. Your visit should appear within a minute or two.
3. Tap a phone number and the WhatsApp button. `phone_click` and `whatsapp_click` should appear.
4. Do not send a pretend enquiry on the live website: it creates a real record.

### E. Mark what counts as a result
Admin → **Key events** → add exactly these three names:

`generate_lead` · `phone_click` · `whatsapp_click`

**Do not** also mark `vehicle_enquiry_sent`, `finance_enquiry_sent` and the others. Each enquiry already sends `generate_lead`, so it would be counted twice.

### F. Add four labels
Admin → **Custom definitions → Create custom dimension** (scope: **Event**):

| Name | Event parameter |
|---|---|
| Form type | `form_type` |
| Vehicle category | `vehicle_category` |
| Button place | `link_location` |
| Website language | `site_language` |

They fill from the day you create them, so do it on day one.

### G. Leave out your own visits
On the phones and computers used at the showroom, press **No thanks** when the website asks. Those devices are then never counted.

---

## 2. What is counted

**Pressing a button and sending an enquiry are always kept apart.** An enquiry is counted only after the database has accepted it.

| Event | Counted when | Kind |
|---|---|---|
| `page_view` | A public page is opened | Visit |
| `view_item` | A vehicle that is for sale is opened (public name and category; no price) | Interest |
| `phone_click` | A phone number is tapped | Button |
| `whatsapp_click` | A WhatsApp link to the business is tapped. "Share" links are not counted | Button |
| `form_send_click` | Send is pressed, even with a mistake in the form | Button |
| **`generate_lead`** | **Any enquiry was received** | **Success** |
| `vehicle_enquiry_sent` | Vehicle enquiry received | Success |
| `finance_enquiry_sent` | Vehicle finance enquiry received | Success |
| `gold_loan_enquiry_sent` | Gold-loan enquiry received | Success |
| `service_enquiry_sent` | Service-centre booking received | Success |
| `callback_request_sent` | "Request a callback" form received (finance company pages) | Success |
| `parts_request_sent` | Spare-part request received | Success |
| `general_enquiry_sent` | Visit / test-drive request received from the contact form | Success |
| `sign_up` | A customer account was created | Success, not an enquiry |
| `review_submitted` | A review was sent | Success, not an enquiry |

**Good to know**
- A tap on a phone number is not proof of a call, and a WhatsApp tap is not proof of a message.
- `sign_up` is sent when the new customer next opens a public page, because account pages are never measured. The true number is in **Owner → Customers**.
- On the contact form, "Buy", "Get finance" and "Exchange" count as a vehicle enquiry.
- Forms sent from inside a customer or staff dashboard are not counted.

---

## 3. Reports: where to find each number

| You want | Where in Google Analytics |
|---|---|
| Visitors | Reports → **Traffic acquisition**: Users, Sessions |
| Traffic sources | Reports → **Traffic acquisition**, by *Session source / medium* |
| Most visited vehicle categories | Reports → **Pages and screens**, by **Content group**. Look at the rows starting `Vehicles:` |
| Most viewed vehicles | Reports → Monetisation → **Ecommerce purchases**: *Item name*, *Items viewed* (ignore the money columns) |
| Phone clicks, WhatsApp clicks | Reports → **Events** → `phone_click`, `whatsapp_click` |
| All enquiries received | Reports → **Events** → `generate_lead` |
| Finance, gold-loan, service and callback enquiries | Reports → **Events** → the event with that name |
| Which first page brings enquiries | Reports → **Landing page**; choose key event `generate_lead` |
| Google searches that bring visitors | Reports → **Search Console** (after linking) |

### Monthly report: fill in on the 1st of each month

| Number | This month | Last month |
|---|---|---|
| A. Sessions | | |
| B. Users | | |
| C. Top 3 sources | | |
| D. Top 3 vehicle categories | | |
| E. Top 5 vehicles viewed | | |
| F. Phone clicks | | |
| G. WhatsApp clicks | | |
| H. Enquiries received (`generate_lead`) | | |
| I. … of which finance | | |
| J. … of which gold loan | | |
| K. … of which service | | |
| L. Enquiries in the **Owner dashboard** (all types) | | |
| M. … of which **genuine** | | |

| Rate | Formula | What it tells you |
|---|---|---|
| Enquiry rate | H ÷ A | Visits that end in an enquiry |
| Contact rate | (F + G) ÷ A | Visits with a call or WhatsApp tap |
| Form success | H ÷ `form_send_click` | Low means the form is hard to complete |
| Genuine share | M ÷ L | Quality of enquiries |

With few enquiries, percentages jump around. Compare three months together before deciding anything.

**Google will always show fewer than you really get**, because people who press "No thanks" are not counted. For the true number of enquiries, trust the Owner dashboard. Use Google for **comparison**: which page or source is better.

---

## 4. Which pages and sources bring genuine customers

Google knows **where** a visitor came from. Your dashboard knows **whether** the customer was genuine. They are not joined person by person, because that would mean sending customer details to Google. Compare them like this:

1. **Find the pages.** Explore → Blank → **Free form**. Rows: *Landing page*. Values: *Sessions*, *Key events*. Filter: *Event name* exactly `generate_lead`. Sort by Key events.
2. **Find the sources.** Same table with *Session source / medium* as rows.
3. **Find which kind of enquiry.** Add *Form type* as a column.
4. **Check quality in the dashboard.** For the same month, count the genuine enquiries of each kind. An enquiry is genuine when the number is right, the person answered, and they really want a vehicle, loan or service.
5. **Ask one question on every call:** "How did you find us?" Write the answer in the enquiry notes. This also covers phone and WhatsApp customers, whom Google cannot follow.
6. **Decide.**

| You see | It means | Do |
|---|---|---|
| Many visits, few enquiries | The page does not answer the question, or the wrong people come | Improve photos, price, details |
| Few visits, many enquiries | A good page few people see | Link to it more, share it |
| Many enquiries, few genuine | The source brings the wrong people | Spend less time there |

### Label the links you share
Add a label to links you post, so Google can tell them apart:

| Where | Link |
|---|---|
| Google Business Profile | `https://www.lovewanshienterprises.com/?utm_source=google&utm_medium=business_profile` |
| Facebook post | `…/inventory?utm_source=facebook&utm_medium=social&utm_campaign=january` |
| WhatsApp broadcast | `…/inventory?utm_source=whatsapp&utm_medium=message&utm_campaign=january` |

Use small letters, and always the same words. **Never put a customer's name or number in a link.** The website drops labels that look like a phone number or email, but it cannot recognise a name.

---

## 5. Privacy: what is collected and why

| Collected (only after "Allow") | Why | Personal? |
|---|---|---|
| Public page opened, its title and language | Which pages are useful | No |
| Website the visitor came from (its name only), campaign label | Which sources work | No |
| Vehicle viewed: public name, category, listing number | Which vehicles interest people | No |
| Buttons tapped and kind of form sent | Whether the site brings enquiries | No |
| A random number in a cookie (`_ga`), which can last up to 2 years | To tell a new visitor from a returning one | It identifies a browser, not a name. Treat it as personal data |
| Approximate city, type of device and browser (worked out by Google) | Where visitors are, phone or computer | Approximate only |

**Never sent:** name, mobile number, email, address, message, vehicle registration number, price or loan amount, gold weight, chosen lender, documents, enquiry or booking number, password.

**How the website protects this**
- Nothing is loaded from Google until the visitor presses **Allow**. No answer means no.
- "No thanks" and "Allow" look the same and are equally easy. The question is asked once.
- The answer can be changed at any time on the **Privacy policy** page. Saying no removes Google's cookies.
- A browser that sends the "do not share" signal (Global Privacy Control) is treated as "no".
- Account, sign-in, staff and dashboard pages are never measured.
- Page addresses are rebuilt without search words or booking numbers. Unknown addresses are reported only as "not found".
- No advertising features, no other tracking tools.

**The law, in short (not legal advice)**
- India's Digital Personal Data Protection Rules were notified in November 2025. The notice and consent duties start 18 months later, [around 13 May 2027 according to one law firm](https://www.legal500.com/firms/237811-saga-legal/c-india/news-and-developments/the-privacy-timer-starts-now-analysing-the-dpdp-rules-and-its-18-month-countdown). See also the [government's summary](https://pib.gov.in/PressReleasePage.aspx?PRID=2190655).
- The Act [does not mention cookies by name](https://www.mondaq.com/india/privacy-protection/1619518/cracking-the-cookie-code-digital-cookies-under-the-dpdp-act). Lawyers generally advise asking permission first for statistics cookies. This website already does.
- Google's own terms [forbid sending personal details](https://support.google.com/analytics/answer/6366371?hl=en) to Analytics.
- Please have your adviser read the Privacy page before May 2027. The customer **forms** are the more important part of that law, not the statistics.

---

## 6. For developers

- Code: `src/lib/track.ts`, `src/components/site/AnalyticsConsent.tsx`. Test: `npm run test:analytics` (Google and the database are mocked).
- A new form needs `data-lead-form="…"` on the form and `trackLead('…')` after the server's answer. Add its name to `SENT` in `track.ts`. The type of `trackLead` allows only the form kind and vehicle category, so details cannot be passed by mistake.
- To switch everything off: remove `VITE_GA4_ID` in Vercel and redeploy.
