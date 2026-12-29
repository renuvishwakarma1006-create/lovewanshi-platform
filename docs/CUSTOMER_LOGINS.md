# Customer logins: joining a website login with the office record

**Status:** the page was live for a short time on 29 December 2026 and was **removed from the dashboard the same day at the owner's request**. The database part stays, unused: nobody but the owner can call it and it changes nothing by itself. The page can be brought back from commit `00da967`. What follows describes how it worked.

A customer who makes a login always starts with a new, empty record, because a typed mobile number proves nothing. When the office already knows the person, the owner compares the two on **Customer Logins** (`/app/owner/customer-logins`, in the Sales group of the menu, with the number of waiting pairs) and decides.

| Button | What happens |
|---|---|
| Same person: join | The owner says how it was checked. The login gets the office record. If the login already has its own record (it has one as soon as it sends a request), both become one: the older record stays, everything of the other moves into it, empty details are filled in, nothing that is filled in is overwritten. The customer gets a message in the account |
| Not the same person | Only that pair leaves the list, for example one family with one number |
| Undo | Under "Already decided". The two are separated again, with the requests, notes, messages and details they had. Requests sent after joining stay with the office record, except loan and service requests of a login that had its own record before: those go back to the login |

A pair is on the list when the office record has the number or the email of the login, or the number the login used in a request, or when the two were linked before December 2026.

**What the customer can see after joining:** all earlier requests, and the notes the team wrote on the customer record. The page says so and shows the notes first. Follow-ups, calls and sales stay visible to staff only.

## Database file

`supabase/proposed/20261229000032_customer_logins.sql`, rollback of the same name. It needs files `…20` and `…30`.

- One new table, `private.customer_login_decisions`, which the API cannot reach. It holds the copy and the row numbers needed for Undo, and is deleted together with the login or the customer record.
- Four functions for the owner only, with the code of the two-step login if it is on: `customer_login_list`, `join_customer_login`, `mark_customer_login_different`, `undo_customer_login`.
- Applying it changes no existing table, function, policy or row. `confirm_customer_link` and `customer_link_candidates` from file `…20` stay as they are.
- The rollback stops while a joined pair exists, because the copy for Undo would be lost.

If the website is released first, the menu item stays hidden until the database has the functions.

## Tests

`tests/db/customer-logins.test.mjs` (part of `npm run test:db`): 75 checks on an empty local PostgreSQL. Who may call what, both kinds of join, nothing lost, different employees, a new office record made in between, three joins and undos in a row, a deleted login, the rollback.
