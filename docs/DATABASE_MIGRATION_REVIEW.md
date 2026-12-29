# Database migration review

**Status, 29 December 2026:** all files, `…20` to `…31`, are **live**, with the updated `staff-auth` and `whatsapp` functions. After each one, the functions, policies, constraints, indexes, triggers and columns of the live database were the same as in the tested copy, and no existing record had changed.

The reasons and the release order are in [SECURITY_FIX_IMPLEMENTATION_PLAN.md](SECURITY_FIX_IMPLEMENTATION_PLAN.md). Test results are in [SECURITY_FIX_TEST_REPORT.md](SECURITY_FIX_TEST_REPORT.md).

## 1. Files

All in `supabase/proposed/`. Each has a rollback with the same name in `supabase/proposed/rollback/`.

| File | Contents | Needs first |
|---|---|---|
| `20261227000020_customer_ownership.sql` | Record ownership by account | – |
| `20261227000021_notification_security.sql` | Notification rights and links | – |
| `20261227000022_public_form_protection.sql` | Limits, duplicates, bot check, message budget | `…20` |
| `20261227000023_rc_amount_validation.sql` | Valid RC amounts and dates | – |
| `20261227000024_rls_auto_enable_execute.sql` | One function's rights | – |
| `20261227000025_gold_loan_consent.sql` | Consent, step 1 | `…22` |
| `20261227000026_gold_loan_consent_required.sql` | Consent, step 2 | `…25` and the new website live |
| `20261227000027_smaller_rules.sql` | Activity log, booking photos, partner staff | – |
| `20261228000028_owner_two_step.sql` | Two-step login checked by the database | – |
| `20261228000029_sales_list.sql` | List of single sales, owner only (new table) | – |
| `20261228000030_customer_details.sql` | Father's name, address, promised date; customers edit their own requests. **Live since 29 December 2026** | – |
| `20261229000031_sales_by_staff.sql` | Managers and employees record sales; buyer's other details, kind, sold through, enquiry. **Live since 29 December 2026** | 29, 30 |
| `20261229000032_customer_logins.sql` | Owner joins a customer login with the office record, marks two people, or undoes it. One new private table, four owner functions. **Live since 29 December 2026; the page that used it was removed the same day.** [CUSTOMER_LOGINS.md](CUSTOMER_LOGINS.md) | 20, 30 |

`…28` and `…29` are explained in [OWNER_TWO_STEP_AND_SALES.md](OWNER_TWO_STEP_AND_SALES.md), `…30` and `…31` in [OFFICE_FEATURES.md](OFFICE_FEATURES.md).

Each file runs as one transaction: it applies completely or not at all. It waits at most a few seconds for a table and then gives up. A file that depends on another one stops if the other is missing.

## 2. Summary of effects

| File | Rows changed | Policies changed | Access after the change |
|---|---|---|---|
| `…20` | 0 | 0 | Narrower for customers, same for staff and banks |
| `…21` | 0 | 2, both stricter | Narrower |
| `…22` | 0 | 0 | Same rights, with limits. One unused function closed |
| `…23` | 0 | 0 | Same rights, invalid values refused |
| `…24` | 0 | 0 | Visitors and signed-in users lose one unneeded right |
| `…25` | 0 | 0 | Same |
| `…26` | 0 | 0 | Old function without consent removed |
| `…27` | 0 | 1, stricter | Same rights, with limits |

No migration deletes or edits a customer, enquiry, vehicle, lender or financial row.

## 3. Objects in detail

### `…20` customer ownership

| Object | Change |
|---|---|
| `customers` | New columns `account_id` and `is_account`. An account can own only one record. A mobile number stays unique among **staff** records; an account record may have the same number |
| `private.my_customer_id()`, `private.my_recipient_id()` | Return the record owned by the signed-in account |
| `private.ensure_customer()`, `private.link_or_create_customer()` | No matching of accounts by mobile number |
| `private.handle_new_user()`, `private.sync_profile_from_auth()` | A new or verified number no longer links records |
| `customers_guard` (trigger) | Protects the fields customers may not change |
| `customer_link_candidates()` | New, owner only: possible matches to review |
| `confirm_customer_link()` | New, owner only: attaches one record, with a written reason, and logs it |
| `private.customer_link_review` | New: earlier links that wait for review |
| `submit_finance_enquiry()`, `submit_service_booking()` | A typed email no longer fills the customer record |

If an account is deleted, its record and requests stay for staff.

### `…21` notification security

| Object | Change |
|---|---|
| `notifications` | Rights reduced: change only `read`; add only the fields the screens use |
| Policy "mark own notifications read" | Own notifications only, and only to "read" |
| Policy "owner and managers send messages" | Manager limited to the owner and own team; link and length checked |
| `notifications_link_internal` (check) | Only dashboard links can be stored |
| `private.dashboard_link_ok()` | New: the link rule |
| `private.notify()` | Leaves out an invalid link; skips customer messages without a recipient |

The reading policy is unchanged.

### `…22` public form protection

| Object | Change |
|---|---|
| `private.form_guard`, `form_submissions`, `form_passes` | New private tables: limits, counters, one-time passes |
| `private.form_gate()`, `form_done()`, `form_messages_ok()` and helpers | New: the shared check |
| `submit_enquiry`, `submit_finance_enquiry`, `submit_service_booking`, `request_spare_part`, `submit_gold_lead`, `submit_review`, `submit_service_feedback` | The shared check is added; the rest is unchanged |
| `track_service_booking`, `respond_service_quotation`, `submit_service_feedback` | Wrong attempts are counted reliably |
| `private.automation_enqueue()`, `private.queue_whatsapp()` | Respect the message budget |
| `issue_form_pass()` | New, service role only |
| `set_form_bot_check()`, `set_form_ip_limit()`, `form_protection_status()` | New, owner only. The limit per internet connection starts by counting only |
| `submit_finance_application()` | Right to run it removed. The website no longer uses it |
| Scheduled job `form-guard-cleanup` | New: deletes counters after 8 days |

### `…23` RC amounts

| Object | Change |
|---|---|
| `private.rc_amount_ok()`, `private.rc_date_ok()` | New: the rules |
| `rc_ledger`, `rc_accounts` | Checks added. The migration stops if an existing row does not fit |
| `rc_ledger.valid_to_before` | New column: the validity date a renewal replaced, so a reversal can bring it back |
| `rc_create_account()`, `rc_record()`, `rc_update_account()` | The same rules, with clear messages |

`private.rc_figures()`, which calculates the balances, is not touched.

### `…24` `rls_auto_enable()`

Removes the right to run the function from `public`, `anon` and `authenticated`. Keeps it for `postgres` and `service_role`.

### `…25` and `…26` gold-loan consent

| Object | Change |
|---|---|
| `gold_leads` | New columns `consent`, `consent_text`, `consent_at`, `privacy_version`, all empty for old rows |
| `gold_leads_consent_complete` (check) | Either all four are filled or none |
| `gold_leads_consent_guard` (trigger) | Consent cannot be edited |
| `submit_gold_lead()` with 9 inputs | New: requires consent, sentence and a known policy version |
| `submit_gold_lead()` with 6 inputs | Stays in step 1, removed in step 2 |

### `…27` smaller rules

| Object | Change |
|---|---|
| `activity_log_stamp` (trigger) | Fills in name, role and time for entries sent by the website |
| `private.booking_photo_ok()` and policy "booking photos: upload" | Same places as before, now with a number limit |
| `link_partner_member()` | Refuses an account whose email is not confirmed |

## 4. Rollback

Run in reverse order: `…27`, `…26`, `…25`, `…24`, `…23`, `…22`, `…21`, `…20`.

| File | Safe? | Note |
|---|---|---|
| `…20` | With a condition | Stops if a mobile number is used by two records, because the old rule cannot hold them. Keeps a private list of who owned what |
| `…21` | Yes | Brings wider rights back |
| `…22` | Yes | Only counters and passes are deleted |
| `…23` | Yes | Brings weaker checks back |
| `…24` | Yes | – |
| `…25` | Yes | Consent columns and their protection stay, so no evidence is lost |
| `…26` | Yes | – |
| `…27` | Yes | Brings weaker rules back |
| `…28` | 0 | 0 | Same. Accounts with two-step login count only after the code |
| `…29` | 0 | 1 new, on the new table | Sales list: only the owner |
| `…30` | 0 | 0 | Eight new, empty columns (customer details, promised date) and four functions. See `OFFICE_FEATURES.md` |

Applied to the live database: `…28` and `…29` on 28 December 2026; `…30`, `…31`, `…24`, `…21`, `…27`, `…23`, `…20`, `…22`, `…25` and `…26` (in this order) on 29 December 2026. Nothing is waiting.

A rollback brings the original problem back. Use it only if something important stops working.

## 5. Before applying

- [ ] Owner's approval for each file, by name
- [ ] Export made and opened (plan, section 7)
- [x] Tried on a private copy of the Supabase software (a hosted test project is optional)
- [ ] The website that works with both versions is live
- [ ] Row counts written down

## 6. After each file

- [ ] Row counts are the same
- [ ] Owner, manager, employee, bank and customer test accounts can sign in and see the right data
- [ ] One test enquiry arrives and is then removed
- [ ] Supabase → Advisors shows no new security warning

Use only test accounts, never the nine permanent staff IDs.

## 7. How the files were compared with production

Read-only, on 27 December 2026. The 22 functions these files replace or drop are the same in production as in the repository. The policies, rights and checks they change were as expected.
