# Office features: enquiries, customer details, Excel, team, customer edits, speed

**Status:** sections 1 to 5 are **live since 29 December 2026** (database file 30 first, then the website). Section 6 is built and tested with invented data on a local copy and is **not live**.

## 1. What was added

| Wish | Where | New |
|---|---|---|
| Enquiry of a customer at the office, with a reminder | "Add customer enquiry" on Enquiries, Customers and the employee pages | Father's name and address, the date the customer promised, and a reminder in the same form |
| Customer details everywhere | Enquiries, follow-ups, customers, finance enquiries, service bookings | One "Customer details" card with "Edit details" |
| Excel of all data | Owner: Excel downloads (18 lists, or all in one file). Manager: the own team's lists | New page |
| Who handles which client | Customers ("Handled by"), Employees (number of clients), employee profile (Clients) | Filter, and hand a client to someone else |
| Add and remove employees | Employees and Staff Accounts | One form to add; "Remove" hands the clients over first |
| Customers edit what they sent | My enquiries, Finance, Service, Reviews, Profile | Edit and cancel; father's name and address |
| Speed | Whole website | See section 4 |
| Logos of banks and finance companies | Home, Finance, lender list and pages | 13 pictures cut from the owner's image, `public/images/partners` |

## 2. Database file

`supabase/proposed/20261228000030_customer_details.sql`, rollback of the same name.

- Adds empty columns only: seven on `customers`, one on `enquiries`. No existing row is changed, no table is added, no access rule is changed.
- Adds four functions: `save_my_details`, `edit_my_request`, `cancel_my_request`, `move_clients`. Each checks who is asking.
- Works with or without the files `…20` to `…27`.
- The rollback stops while customer details are filled in, so nothing is lost by accident.

## 3. Rules

- A customer can change only their own requests, and only while the office has not started or finished the work. The office is told about each change.
- A changed review waits for approval again.
- Removing an employee deletes nothing: the login is closed, past work stays in the reports, and the person can be brought back.
- Finished work stays with the employee who did it. Only clients and open work move.
- An employee sees and changes only the own clients, as before. Employees have no Excel page.
- Every Excel download is written to the activity log. The files hold private details.
- A finance company that was given an **older** finance application can read that customer's row in the database, so it could technically read the new address boxes too. The website does not show them there.
- The logos say nothing about an official partnership. Only the owner's "Official partner" setting does.

## 4. Speed

Measured on a slow 4G connection (150 ms, 4 Mbit/s) with a database answer time of 200 ms, on a test copy:

| Step | Before | After |
|---|---|---|
| Open the lender list | 1.05 s | 0.56 s |
| Open it a second time | 0.54 s | 0.30 s |
| Sign in until the dashboard shows | 2.1 s | 1.3 s |
| Finance applications list | 0.85 s | 0.35 s |
| Reload an open dashboard | 3.0 s | 2.0 s |

How: page code is fetched shortly before it is needed (never on data saver or 2G), the login check and the data are asked for together, and lists already seen are shown at once while they are refreshed.

## 5. Tests

`tests/db/office.test.mjs` runs 103 checks (with section 6) on two databases: as live today plus the new file, and with every proposed file.

## 6. Sales by the whole team (not live yet)

| Wish | Where | New |
|---|---|---|
| Record what was sold at the showroom or through the website | Sales page, now also for managers and employees | "Sold through", the kind (vehicle, spare part, something else), and the buyer's father's name, address and other details in the same form |
| Turn an enquiry into a sale | "Mark as sold" in the enquiry | Customer and employee are filled in; the enquiry becomes "converted" and shows the sale number |
| See who handles and who sold | Sales, Enquiries, Customers | Name and staff ID, filter by employee |
| Excel of sales, enquiries, customers and reminders | "Download Excel" above each list (owner and managers) | Exactly the rows shown, with father's name, full address, promised date, employee, staff ID, mobile and manager |
| Find promised dates | Filter on Enquiries | Today, next 7 days, passed |

**Database file:** `supabase/proposed/20261229000031_sales_by_staff.sql`, rollback of the same name. It adds empty columns only (`customers.other_details`; `sales.item_kind`, `sold_via`, `enquiry_id`), one read rule, and new versions of `save_sale` and `cancel_sale`. No existing row and no existing access rule is changed. The database file goes live first: today's website keeps working with it.

**Who may do what**

| | See | Record | Correct | Cancel |
|---|---|---|---|---|
| Owner | all | yes | yes | yes |
| Manager | own team | for the own team | own team | no |
| Employee | own sales | own sales | no | no |
| Finance partner, customer, visitor | nothing | no | no | no |

- The owner gets a notification for each sale recorded or corrected by someone else.
- One vehicle cannot be sold twice. Spare parts and other things count in the value, not in the number of vehicles.
- "Other details" can be read by the customer in the database, so nothing should be written there that they may not see. The form says so.
