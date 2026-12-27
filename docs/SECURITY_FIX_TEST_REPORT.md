# Security fixes: test report

**Date:** 27 December 2026, branch `seo-enterprise`. **All tests ran on local copies with invented people.** Production was only read (row counts, function definitions). No email, SMS, WhatsApp message, enquiry or n8n run was sent.

## 1. Results

| Test | Command | Result |
|---|---|---|
| Database access, PostgreSQL 17.12 (production's main version) | `npm run test:db` | **350 of 350** |
| Database access, PostgreSQL 16 | same | **350 of 350** |
| Bot-check service and link rule | `npm run test:forms` | **44 of 44** |
| Production build with type check | `npm run build` | Passes |
| Browser test, development site | `npm run test:smoke` | **38 of 38** |
| Browser test, built site | same | **38 of 38** |
| SEO | `npm run test:seo` | **409 of 409** |
| Website statistics | `npm run test:analytics` | **42 of 42** |
| All role dashboards and forms, today's database | manual script | 63 of 65 (see below) |
| Same, with the proposed database | manual script | 63 of 65, **the same two** |
| New behaviour in the browser, today's database | manual script | 16 of 16 |
| New behaviour in the browser, proposed database | manual script | 19 of 19 |
| Bot check in the browser, Cloudflare mocked | manual script | 10 of 10 |

**The two that did not pass** are the same with both databases, so they do not come from these changes:
1. Owner → Reports scrolls sideways by 91 px on a phone. This is already known (L11 in the readiness report).
2. The script looked for a different test name on the customer's profile page. The page was checked by hand and works.

The new website was tested with **both** databases, because it must work before and after the migrations.

## 2. Database checks by area

| Area | Checks | What is proven |
|---|---|---|
| Existing data and rules | 3 | No row changes. Only the two notification policies differ. Every table is protected |
| Customer ownership | 62 | Below |
| Notifications | 85 | Below |
| Public forms | 51 | Below |
| RC amounts | 111 | Below |
| `rls_auto_enable()` | 10 | 6 kinds of caller refused; new tables still protected |
| Gold-loan consent | 20 | Below |
| Rollback | 8 | Below |

### Customer ownership
- An account sees only its own enquiries, loan requests, gold leads, bookings and history.
- Typing another number, or even verifying one, opens no older record.
- Requests sent later without signing in do not appear in an account.
- 8 protected record fields and 5 protected profile fields cannot be changed. Name, email and location can.
- Only the owner can see the review list and confirm a link. A written reason is required, and it is logged.
- Employee, manager, owner and bank access is as before.
- Deleting an account keeps its requests for staff.

### Notifications
- Only the person's own notifications can be marked as read. No role can change the text, recipient, link, type or date.
- 26 kinds of wrong link are refused for the owner, for managers and directly by the table.
- A manager can reach the owner and their own team, nobody else.
- Automation messages still arrive with their link, and every link the system uses is accepted.

### Public forms
- Every form accepts a normal visitor, and staff are notified once.
- The same request twice gives the same reference. 12 identical requests at the same moment save one enquiry.
- Limits per number, email, account and connection work. Other visitors are not affected.
- Above the message budget, all 10 test enquiries were saved and only 3 started messages. The owner was told once.
- A pass works once, for one form, for 10 minutes. A mistake in the form does not use it up.
- Stored counters contain no number, email or address.

### RC amounts
- Not-a-number, infinite, negative, too precise, too large and missing amounts are refused for every entry type, for the owner and for managers. Unreal dates are refused.
- After every refused call, the balances and the number of entries were the same.
- Exact figures were checked after settlement, utilisation, reversal, limit increase, limit reduction, renewal and recovery.
- The same form sent twice at once records one entry.
- A bank sees only its own account.

### Gold-loan consent
- Refused without consent, sentence or known policy version. Nothing is saved.
- Consent, sentence, server time and version are stored and cannot be edited.
- Older leads stay "not recorded".

### Rollback
- A rollback in the wrong order stops without changes.
- All 7 rollbacks ran in reverse order. Afterwards functions, rights, columns, checks, triggers and policies were the same as before, except for the items kept on purpose (consent columns and ownership notes).
- The ownership rollback stopped as designed while two records shared a number, and ran once they were cleared.
- All 7 files could be applied again.

## 3. `sharp` 0.35.6

Tested in a separate copy of the project. `package.json` on the branch still has 0.34.5.

| Check | Result |
|---|---|
| Production build | Passes; the finished site is identical, file for file |
| Pictures compared | 48 of 48 identical, plus 5 special cases with the same size and format |
| SEO tests on that build | 409 of 409 |
| `npm audit` | 1 high → 0 |

The other suites were not repeated on that copy, because its finished site is identical to the one tested above.

## 4. Not tested, and why

| Item | Why | When |
|---|---|---|
| The visitor address on real Supabase servers | Exists only there | On a test project, **before** migration `…22` |
| Real Cloudflare Turnstile | Needs the owner's keys | On the test project, then in "monitor" mode |
| `form-pass` and `whatsapp` on Supabase's servers | Not deployed. `form-pass` was tested locally in Node.js; for `whatsapp` only the changed lookup was tested | Test project |
| Backup and restore | Free plan has no backups | After the upgrade |
| Speed with very large amounts of data | Live data is very small | When data grows |

## 5. Run the tests again

The database test needs a PostgreSQL server **on your own computer**. It refuses any other address. It creates a temporary database and removes it at the end.

```bash
PGHOST=/var/run/postgresql PGUSER=postgres npm run test:db
```

Both new tests also run in the GitHub test workflow of this branch, on a throwaway database.
