# LOVEWANSHI — n8n Automations (implementation, testing, go-live)

Status (25 Dec 2026): **all 7 workflows are published in n8n and the system runs in IN-APP ONLY mode.**
- Staff, managers, the owner and finance-partner staff get real notifications inside the website.
- Email and WhatsApp stay off (recorded as skipped) until the client connects them, and then the owner switches to *Live*.
- Verified end to end with dummy records:
  - the n8n webhook refuses calls without the key (403)
  - website → n8n → back works in test mode (messages recorded as test)
  - in-app only mode delivered a real in-app notification while email and WhatsApp were skipped
See `docs/AUTOMATION_AUDIT.md` for the audit that came before this work.

## 1. How it fits together

- **Supabase is the only source of truth.** Business tables, RC figures and permissions stay where they were. Supabase also decides who may receive each message.
- **n8n only formats and delivers.** It never holds a Supabase key.

```
business write (enquiry, finance case, document, gold lead, RC entry …)
  → AFTER trigger → automation_events (outbox, unique dedupe_key, minimal payload)
  → pg_cron every minute → Edge Function automation/dispatch
  → POST n8n "Master Event Router" webhook (header x-lw-automation)
      → event context includes only the people allowed to see this record
      → n8n plans the messages → WhatsApp / Email sub-workflows
          → automation/deliver: claim once (automation_deliveries), test-mode check,
            WhatsApp sent through the EXISTING whatsapp Edge Function (Vault token, same log),
            in-app written to the existing notifications table, emails handed back to n8n (Gmail)
          → automation/result (email sent/failed) · automation/run (heartbeat)
n8n schedules: Follow-up Reminders (every 15 min, 8 AM–9 PM IST) · Daily Report (8 PM IST) · RC Alerts (9:15 AM IST)
n8n Error Monitor: logs failures to automation_runs and alerts the owner
```

## 2. n8n workflows (project "lovewanshi", all **unpublished**)

| Workflow | ID | What it does |
|---|---|---|
| LOVEWANSHI - Master Event Router (published) | `AfWbIvQMl4oQu6mo` | Webhook `/webhook/lovewanshi-events` with header auth. Turns each event into messages and calls the two sub-workflows |
| LOVEWANSHI - WhatsApp Notifications | `fhsyfIxfYovmqAxb` | Sub-workflow: WhatsApp + in-app delivery through Supabase |
| LOVEWANSHI - Customer Follow-up Reminders | `uE7D2rbZE1pe1n9R` | See the reminder list below this table |
| LOVEWANSHI - Email Notifications | `0FTDWRJleS3uOfwn` | Sub-workflow: claim → Resend SMTP (from no-reply@lovewanshienterprises.com) → report sent/failed |
| LOVEWANSHI - Daily Employee Performance Reports | `5ESkwYkzAJ7omR1C` | 8 PM. The owner gets all employees; each manager gets only their team (email + in-app) |
| LOVEWANSHI - RC Limit Alerts | `zJwEqig8EWYyEpje` | 9:15 AM. See the alert list below this table |
| LOVEWANSHI - Automation Error Monitor | `TM9XUbTkc9JwVzjM` | Error workflow for all of the above: records the failure and alerts the owner |

**Follow-up Reminders** sends:
- callbacks in 30 min / due / overdue → the employee
- callbacks missed for more than 24 h → the manager, or the owner if there is no manager
- no customer response for 3 days → the employee
- no lender update for 3 days → the employee and the owner

**RC Limit Alerts** covers:
- low available limit
- limit expiring or expired
- recovery waiting for verification

Recipients are the owner, managers with RC access, and that partner's own staff. Every figure comes from `rc_figures()`.

The SDK source of every workflow is in `automation/n8n/*.workflow.ts`; it can recreate a workflow exactly. To get a JSON copy, use n8n's **Download** menu.

### Message rules (Master Event Router)

| Event | Messages |
|---|---|
| `enquiry.created` | Employee: WhatsApp + email. Manager: WhatsApp. Customer: email confirmation |
| `enquiry.assigned` / `finance_enquiry.assigned` | New employee: WhatsApp + email + in-app |
| `finance_enquiry.created` | Customer: WhatsApp + email. Employee: WhatsApp + email. Manager: WhatsApp. Owner: WhatsApp lead alert |
| `finance_enquiry.status` | Customer: WhatsApp + email. Employee: in-app, plus email for documents-pending / approved / rejected / disbursed |
| `finance_enquiry.partner_assigned` | Only that partner's active members: email with the reference and a portal link. **No customer contact details** |
| `finance_document.requested` | Customer: WhatsApp + email. Employee: in-app |
| `finance_application.created` / `.status` | Customer: email. Employee: WhatsApp/email/in-app |
| `gold_lead.created` | Employee: WhatsApp + email. Manager: WhatsApp. Customer: email |
| `rc.entry` | Limit changes: email to owner, RC managers and that partner. Low limit after utilisation, reduction or reversal: WhatsApp (owner, managers) + in-app + email |

The website's **existing** WhatsApp trigger already sends customer WhatsApp messages for new enquiries, old finance applications, gold leads and service bookings. The router does **not** repeat those, so customers never get double messages.

## 3. Database (migration `20261224000016_automation.sql`, applied)

- **New tables** (owner-only read via RLS; no client can insert):
  - `automation_settings`: mode (`test`, `in_app` = real in-app notifications only, `live` = all channels; migration 0017), n8n URL, test recipients, WhatsApp template names
  - `automation_events`: the outbox
  - `automation_deliveries`: one row per message; contacts stored masked
  - `automation_runs`
- **Triggers** (AFTER, wrapped so they can never block a business write) on: `enquiries`, `finance_enquiries`, `finance_enquiry_assignments`, `finance_enquiry_documents`, `finance_applications`, `gold_leads`, `rc_ledger`.
- **Functions callable only by the service role (Edge Function):**
  - `automation_event_context`, `automation_due_followups`, `automation_daily_report`, `automation_rc_alerts`
  - `automation_claim`, `automation_result`, `automation_log_run`, `automation_take_events`, `automation_mark_event`
  - `automation_runtime` (reads the secret)
- **Owner-only functions:** `automation_rotate_secret()` (creates the n8n key in Vault and shows it once) and `automation_health()`.
- **Cron job** `automation-dispatch` runs every minute and does nothing until a key and the n8n URL exist.
- **Retries** wait 2, 4, 8, 16 and 32 minutes; after 6 attempts the event is marked `failed` and stays visible.
- **Watchdog** (migration 0018, cron `automation-watchdog`, hourly at :05) gives the owner one in-app alert per problem per day. It runs inside Supabase, so it still works if n8n itself is down, when its own Error Monitor can't fire. It alerts when:
  - events wait more than 20 minutes or fail
  - follow-up reminders haven't run for 75 minutes (9 AM–9 PM IST)
  - the 8 PM report or the 9:15 AM RC check didn't run that day
- **WhatsApp delivery receipts:** a trigger on `whatsapp_messages` updates the matching automation message to *delivered* or *failed*.
- **Housekeeping** (cron `automation-cleanup`, 3:45 AM IST) deletes:
  - messages older than 180 days
  - runs older than 90 days
  - delivered events older than 90 days

## 4. Edge Functions

- **`automation`** (new; `verify_jwt` is off because it checks its own secret in constant time). Routes:
  - `dispatch`, `context`, `deliver`, `result`, `run`
  - `due-followups`, `daily-report`, `rc-alerts`, `health`
- **`whatsapp`** (existing): added `POST /whatsapp/dispatch`. It is signed with the existing hook secret and reuses the same sender, `whatsapp_messages` log and duplicate index. No other route changed.

## 5. Website

- **Owner → Automation** (`/app/owner/automation`):
  - test/live switch (asks for confirmation)
  - n8n connection key (shown once)
  - n8n URL, website URL, and test recipients
  - workflow health and last success
  - events waiting or failed
  - WhatsApp / email / in-app counts
  - recent messages with a failed/pending filter
- Owner only; menu label is in English and Hindi.

## 6. Tests performed (all with dummy `ZZ TEST` records and fake contacts; everything removed afterwards)

| Area | Result |
|---|---|
| Triggers create events (enquiry, finance enquiry + status, RC entries) with minimal payloads | ✅ 5/5 |
| Event context routing: employee + manager + owner + customer; RC → owner + RC managers + that partner only | ✅ |
| Follow-up stages: due → employee; 26 h late → manager escalation | ✅ |
| Daily report: IST day boundaries; manager gets only their team | ✅ |
| RC alerts: ₹1,00,000 limit with ₹95,000 used → low (₹5,000 left), expiring in 19 days, figures from `rc_figures` | ✅ |
| Test mode: WhatsApp / email / in-app recorded as `test`, nothing sent | ✅ |
| Duplicate prevention: same dedupe key twice → `duplicate`, sent once | ✅ |
| Live-mode paths: WhatsApp switched off → `skipped` with reason; in-app written; email handed to n8n; no contact → `skipped` | ✅ (switched back to test straight away) |
| Failed delivery: email `failed` recorded; n8n webhook unavailable → event kept, retried with backoff, error shown | ✅ |
| Unauthorised access | ✅ See the list below this table |
| Owner access: reads everything, can update settings, cannot set `secret_set_at` | ✅ |
| n8n: every workflow created and validated; test runs with pinned data | ✅ All 7 succeeded, message counts and branches correct |
| Owner → Automation page, desktop + 390 px mobile, with intercepted data | ✅ 11/11 checks, no page errors, no sideways scrolling |
| Typecheck, build, smoke test | ✅ |

Unauthorised access checks:
- **The automation Edge Function with a wrong or missing key** → 403.
- **A non-owner signed-in user:**
  - sees 0 rows in every automation table
  - cannot call `automation_runtime`, `automation_claim`, `automation_event_context`, `automation_rotate_secret` or `automation_health` (42501)
  - cannot insert into `automation_deliveries`
- **Anonymous users** are blocked the same way.

**Not tested yet, because they need things only the owner can provide:**
- real n8n → Supabase calls: they need the `LOVEWANSHI Automation` credential in n8n
- real Gmail sending: it needs the Gmail credential
- real WhatsApp sending: it needs the Meta token and approved templates
- the published webhook rejecting a wrong header: this only works once the router is published

## 7. What the owner must provide

1. **n8n credential "LOVEWANSHI Automation"** (Header Auth):
   - On Owner → Automation, press **Create connection key** and copy the key shown.
   - In n8n, go to **Credentials → Header Auth**, set the name to `x-lw-automation` and paste the key as the value.
   - Select this credential on every HTTP Request node and on the router webhook.
2. **n8n credential "LOVEWANSHI Gmail"**: Gmail OAuth for the business inbox, selected on "Send Email".
3. **WhatsApp Business API:**
   - token + phone number ID in Owner → Settings → WhatsApp
   - Meta approval of these templates (names can be changed in `automation_settings.templates`):
     - `staff_new_assignment`: {{1}} staff name, {{2}} what (e.g. "Finance enquiry"), {{3}} reference, {{4}} customer name
     - `staff_followup_reminder`: {{1}} staff name, {{2}} reminder ("Callback due now"), {{3}} customer, {{4}} customer phone, {{5}} time/reference
     - `manager_escalation_alert`: {{1}} manager, {{2}} employee, {{3}} what, {{4}} due time
     - `documents_required`: {{1}} customer first name, {{2}} reference, {{3}} document
     - `rc_limit_alert`: {{1}} RC account, {{2}} finance partner, {{3}} available ₹, {{4}} utilisation %
     - existing: `enquiry_received`, `finance_status_update`, `new_lead_alert`
4. **Phone and email for MGR-001 and EMP-001…007**, and finance-partner staff accounts. Without them, staff get in-app notifications only.
5. **The real public website address**, for links in messages (Owner → Automation).

## 8. Production activation checklist (owner approval required at step 6)

1. Credentials 1–2 above are created in n8n and assigned to the nodes.
2. **Publish "Automation Error Monitor" first.** Then set it as the error workflow of the WhatsApp and Email sub-workflows (n8n refuses this until the monitor is published). The other five already point to it.
3. While still in TEST mode, put your own phone/email in Owner → Automation → test recipients.
4. Publish the sub-workflows, then the router and the scheduled workflows. Create a test enquiry and check that the copy reaches only you, and that Owner → Automation shows it.
5. Confirm the WhatsApp templates are approved and the staff contacts are filled in.
6. **Owner presses "Go live…"** on Owner → Automation.
7. Watch Owner → Automation for 48 hours.

## 9. Rollback

- **Instant:** Owner → Automation → *Switch to test mode*. Nothing more is sent; events and messages are still recorded.
- **Stop n8n:** unpublish the workflows in n8n.
- **Stop dispatch:** run `select cron.unschedule('automation-dispatch');`. Events wait in the outbox and nothing is lost.
- **Remove completely:** drop the four `automation_*` tables, the `automation_*` triggers and functions, and delete the `automation` Edge Function. No existing feature depends on them. The added `/whatsapp/dispatch` route is unused without them.
