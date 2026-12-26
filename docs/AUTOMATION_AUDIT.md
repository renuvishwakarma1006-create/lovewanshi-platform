# LOVEWANSHI — n8n Automation: Audit & Implementation Plan

Status: audit and n8n check done (below). **Build completed in test mode: see `docs/AUTOMATION.md`.**
Audit date: 24 Dec 2026. Everything below was read from the live Supabase project, the repository and the connected n8n instance. No table or column names were invented.

---

## 1. n8n connection check (Stage 2)

| Check | Result |
|---|---|
| Instance | `lovewanshiji.app.n8n.cloud` (n8n Cloud), reached through the official n8n MCP server |
| Project | One personal project, "lovewanshi" (`sebiQC7rPHJ1U8HU`). Team projects are licensed |
| Existing workflows | **None**, so there is nothing to keep, merge or de-duplicate |
| Data tables | None |
| Credentials | **None**: no Gmail/SMTP, WhatsApp, HTTP-auth or Supabase credential yet |
| Saved preferences | None |
| n8n managed ("Gateway") credentials | Not available on this instance |
| Building tools | Available: SDK reference, best practices, node search and type lookup, create/update workflow, validation, test runs with pinned data, execution history, publish/unpublish |
| Version | The MCP server does not report the n8n version |
| Network from Claude's sandbox | The sandbox cannot reach `lovewanshiji.app.n8n.cloud` directly; the host must be allowed. Workflows can still be built and test-run through the MCP tools |

---

## 2. Application & database audit (Stage 1)

### 2.1 Business records (all currently empty: 0 rows)

| Need from the brief | Real table(s) | Key columns |
|---|---|---|
| Customer enquiries / vehicle enquiries | `enquiries` (+ `customers`, `vehicles`) | `ref` (ENQ-…), `type` (purchase, sell, finance, service, gold, general), `status` (new, contacted, negotiation, pending, converted, lost), `employee_id`, `manager_id`, `created_at` |
| Finance applications (old flow) | `finance_applications`, `finance_status_history`, `finance_documents` | `status` (submitted, under-review, documents-required, approved, rejected, completed); document `status` (pending, received, verified) |
| Finance enquiries (current flow, sent to partners) | `finance_enquiries`, `finance_enquiry_assignments`, `finance_enquiry_status_history`, `finance_enquiry_documents` | `status` (new … documents-pending, submitted-to-lender, lender-review, approved, rejected, disbursed, closed); assignment `partner_id`, `active`; document `status` (requested, uploaded, accepted, rejected) |
| Gold-loan leads | `gold_leads` | `status` (new, contacted, referred, disbursed, closed), `employee_id`, `bank_id` |
| Employee / manager assignment | `employees.manager_id`, `customers.employee_id`, `enquiries.employee_id/manager_id` | Website enquiries are auto-assigned to the customer's employee (`settings.auto_assign = true`) |
| Callback commitments | `follow_ups` | `due_at`, `status` (scheduled, completed, rescheduled), `priority`, `employee_id`, `next_action` |
| Employee calling activity | `call_logs` (via `log_call` RPC), `employee_daily_activity`, `employee_monthly_metrics` | `outcome` (connected, not_answered, busy, switched_off, wrong_number), `called_at` |
| RC limits | `rc_accounts`, `rc_ledger`, `rc_access`; figures from `public.rc_overview()` / `private.rc_figures()` | Low limit is `low_limit_pct`; expiry stages are tracked in `expiry_alert_stage` |
| Bank partner access | `finance_partner_members` (`partner_admin` or `partner_staff`, `active`), `profiles.bank_id`, `private.my_partner_id()` | Partner contacts are in `finance_partner_contacts` (0 rows) |
| Service centre (not in the brief, already notified) | `service_bookings`, `service_booking_events` | |

### 2.2 Notification infrastructure that already exists

1. **In-app notifications**: `public.notifications` table, written by `private.notify(role, recipient, title, body, kind, link)`.
   - Already raised for: new enquiry (owner + assigned employee), finance status changes, partner assignments, RC events, service bookings.
2. **WhatsApp Cloud API integration (complete, but switched off)**:
   - Edge Function `whatsapp` with five routes: `/notify`, `/webhook` (Meta delivery receipts and incoming messages, HMAC-checked), `/check`, `/test`, `/send`.
   - Settings in `whatsapp_settings`: `enabled = false`, no access token, no phone number ID. The token and app secret go in Supabase Vault.
   - Approved-template names are configured: `enquiry_received`, `finance_status_update`, `gold_loan_received`, `service_booking_received`, `new_lead_alert`, `hello_world`.
   - Trigger `private.queue_whatsapp()` on `enquiries`, `finance_applications`, `gold_leads` and `service_bookings` calls `/whatsapp/notify` via `pg_net`, signed with the Vault secret `whatsapp_hook_secret`.
   - Delivery log `whatsapp_messages`, where the unique index `(event, related_id, phone)` already prevents duplicate sends. Statuses: queued, sent, delivered, read, failed, received, skipped.
3. **Scheduler**: `pg_cron` is installed. The only job is `rc-daily-checks` (09:00 IST), which sends RC expiry alerts in-app.
4. **Email**: none for business events. Supabase Auth only sends sign-up and reset emails; `docs/EMAIL_TEMPLATES.md` covers those.
5. **Audit**: `finance_audit_log` (immutable) and `activity_logs`.

### 2.3 Security facts that the automations must respect

- Every table has RLS. Staff scoping uses `private.is_owner()`, `my_manager_id()`, `my_employee_id()` and `my_partner_id()`.
- Partner isolation is enforced through `finance_partner_members` and `rc_can_view()`.
- RC figures and permissions are authoritative only in Supabase (`rc_overview`, `rc_record`).
- The service-role key exists only in Edge Functions, and secrets sit in Vault (`private.vault_get`).

### 2.4 Gaps that block real delivery (no code can fix these)

| Gap | Effect |
|---|---|
| WhatsApp Business API is not connected (no Meta token or phone number ID) | No WhatsApp can be sent to anyone yet |
| No email credential in n8n | No email can be sent yet |
| **No staff phone or email**: MGR-001 and EMP-001…007 have empty phone and email | Employee and manager alerts can only be in-app until these are filled in |
| No finance partner contacts (0 rows) | Partners can only be notified in-app on their portal |
| Only "new enquiry" and "finance status" WhatsApp templates exist | Reminders, assignment, document, RC and report messages need new templates approved by Meta |

Note: the public domain is `https://www.lovewanshienterprises.com` (set as `site_url` in automation settings, so links inside messages use it). The earlier misspelled domain is not used by this site.

---

## 3. Proposed architecture (needs approval before anything is applied)

**Principle:** Supabase stays the single source of truth and decides who may receive what. n8n only orchestrates, formats and delivers. n8n gets **no Supabase key**. It gets one webhook-signing secret and one API secret for a narrow Edge Function.

```
Supabase (triggers + pg_cron)
  └─ automation_events (outbox, dedupe_key unique)
       └─ pg_cron every minute → Edge Function automation/dispatch
            └─ HMAC-signed POST → n8n "Master Event Router" webhook
                 ├─ WhatsApp Notifications (sub-workflow) → Edge Function whatsapp/dispatch (existing sender, Vault token)
                 ├─ Email Notifications (sub-workflow) → Gmail/SMTP credential in n8n
                 └─ every send logged back → Edge Function automation/log → automation_deliveries
n8n schedules
  ├─ Follow-up Reminders (every 15 min) → automation/due-followups
  ├─ Daily Employee Performance Reports (20:00 IST) → automation/daily-report
  ├─ RC Limit Alerts (09:15 IST + on RC events) → automation/rc-alerts (reads rc_overview)
  └─ Automation Error Monitor (n8n Error Trigger) → automation/log + owner email
```

### 3.1 Database (one additive migration; nothing existing is altered)

- `automation_events`: outbox. Columns `event_type`, `entity_table`, `entity_id`, minimal `payload` (ids, refs, statuses only), `dedupe_key` (unique), `status` (pending, sent, failed, skipped), `attempts`, `next_attempt_at`, `last_error`. Retries back off and give up after 6 attempts.
- `automation_deliveries`: one row per message. Columns: channel (whatsapp, email, in_app), recipient role, masked recipient, template, status (test, queued, sent, delivered, failed, skipped), provider id, error, `dedupe_key` (unique). WhatsApp rows also link to `whatsapp_messages`.
- `automation_runs`: heartbeat and result of every workflow run, used by the monitoring page.
- `automation_settings`: `mode` = **test** (default) or **live**, a switch for each workflow, and quiet hours.
  - In **test** mode nothing reaches a real phone or inbox. Messages are recorded as `test`, or sent only to the owner's own number or email if the owner opts in.
- Triggers (AFTER, never block the business write) for:
  - new enquiry
  - assignment change
  - finance-enquiry status change and partner assignment
  - document requested
  - finance-application insert and status change
  - gold lead
  - RC ledger entries that change limits, plus low-limit crossing
- Recipient resolution is a SECURITY DEFINER function. It returns only the people allowed to see a record: the assigned employee, that employee's manager, the owner, and members of that one partner organisation.
- The existing `queue_whatsapp` path stays as it is. **To avoid double messages, the new router handles WhatsApp only for events the existing path does not cover.** Once n8n goes live, customer confirmations can move over with one setting.

### 3.2 Edge Functions

- New `automation` function. Every route is authenticated with a Vault-stored secret, compared in constant time.
  - `dispatch`: called by pg_cron; signs and sends events to n8n.
  - `log`: n8n records deliveries and runs.
  - `due-followups`: upcoming in 30 min, due, overdue, and overdue >24 h for manager escalation; pending customer and bank responses.
  - `daily-report`: per employee: enquiries, calls actually logged, follow-ups completed, pending and overdue, finance cases, approved, rejected and pending.
  - `rc-alerts`: reads `rc_overview()` only.
  - `health`.
- Existing `whatsapp` function gets one route, `dispatch`, so n8n can send a template through the **existing** sender, logs and duplicate protection. No second WhatsApp connection.

### 3.3 n8n workflows (all created **unpublished**; published only after approval)

1. **LOVEWANSHI - Master Event Router**: signed webhook, HMAC + timestamp check, de-duplication, switch by event type, calls sub-workflows.
2. **LOVEWANSHI - WhatsApp Notifications**: sub-workflow; test-mode aware; quiet hours.
3. **LOVEWANSHI - Customer Follow-up Reminders**: schedule; employee reminder; manager escalation.
4. **LOVEWANSHI - Email Notifications**: sub-workflow (customer confirmations, case updates, reports, failure alerts).
5. **LOVEWANSHI - Daily Employee Performance Reports**: schedule; owner gets everyone; each manager gets only their own team.
6. **LOVEWANSHI - RC Limit Alerts**: schedule + events. Partner staff get only their own company; amounts are formatted in ₹.
7. **LOVEWANSHI - Automation Error Monitor**: error workflow for all of the above.

Workflow JSON exports will be committed to `automation/n8n/`.

### 3.4 Owner monitoring (Owner → Automation)

Workflow health and last successful run, failed and pending notifications, WhatsApp and email delivery status, pending reminders, daily-report status, and the test/live switch. Owner-only, read from the new tables under RLS.

### 3.5 Testing plan

- Dummy records only (`ZZ TEST` names, reserved test phone numbers).
- Test mode on.
- Checks:
  - structure validation of every workflow
  - pinned-data runs
  - recipient routing for each role
  - duplicate events
  - forced send failure (bad template)
  - bad signature (rejected)
  - an employee and a partner trying to read others' events
  - database rows verified
- All test data is removed afterwards.

---

## 4. What the owner must provide (in n8n or Supabase settings, never in chat)

1. An email sending account: **Gmail** "Sign in with Google" for `lovewanshienterprises@gmail.com` inside n8n (recommended), or Brevo SMTP.
2. WhatsApp Business API: Meta token and phone number ID in Owner → Settings → WhatsApp, plus approval of the new message templates (wording will be prepared).
3. Staff phone numbers and emails for MGR-001 and EMP-001…007 (Owner → Staff).
4. Finance partner contacts, if partners should get WhatsApp or email rather than only portal notifications.

## 5. Production activation checklist (later)

Credentials connected → templates approved → staff contacts filled in → all tests green → owner reviews sample messages → owner switches `mode` to **live** → workflows published one at a time → monitor for 48 h.

## 6. Rollback

- Unpublish the n8n workflows (one click each).
- Set `automation_settings.mode = 'test'`, or disable the pg_cron dispatch job.
- The outbox simply keeps events as `pending`, so nothing is lost and no business table depends on it.
- The migration is additive; its tables and triggers can be dropped without affecting existing features.
