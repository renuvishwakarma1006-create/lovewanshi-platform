# Proposal: store gold-loan enquiry consent

**Status:** proposal only. **Nothing has been applied.** This needs the owner's approval before the migration runs.

**Update, 27 December 2026:** the current version is in `supabase/proposed/20261227000025_gold_loan_consent.sql` and `…26…`, explained in [SECURITY_FIX_IMPLEMENTATION_PLAN.md](SECURITY_FIX_IMPLEMENTATION_PLAN.md) section 10. It replaces the SQL below.

**Prepared:** Stage F of the SEO project, 26 December 2026.

## 1. Why

Since Stage E, the gold-loan form requires the customer to tick a contact-consent box before sending. The box is checked only in the browser: `submit_gold_lead()` has no consent parameter, so the database cannot prove that consent was given.

Vehicle finance enquiries already store it. `finance_enquiries` has `consent`, `consent_text` and `consent_at`. This proposal makes gold-loan enquiries work the same way.

## 2. What will be stored

New columns on `public.gold_leads`. All are **nullable or defaulted**, so existing rows stay valid and untouched.

| Column | Type | Meaning |
|---|---|---|
| `consent` | `boolean` | `true` when the customer ticked the box. `NULL` for rows created before this change (unknown), never back-filled |
| `consent_text` | `text` | The exact sentence the customer agreed to, as shown on screen (English or Hindi) |
| `consent_at` | `timestamptz` | When consent was given, as server time (`now()` inside the function), not a time sent by the browser |
| `privacy_version` | `text` | Which privacy policy was in force, for example `2026-12-26`. The website sends it, and the function checks it against an allowed list |

No other customer data is added. Nothing is stored about the device or the IP address.

## 3. Privacy-policy version

- The Privacy page gets a visible "Last updated: 26 December 2026" line.
- A constant `PRIVACY_VERSION = '2026-12-26'` goes in `src/lib/privacy.ts` and is sent with each gold-loan enquiry.
- When the policy text changes later, the date and constant change together. The function's list of accepted versions gets the new date added, and the old one is kept for enquiries sent from pages still open in a visitor's browser.

## 4. Server-side validation

The function becomes `submit_gold_lead(p_name, p_phone, p_gold_grams, p_loan_amount, p_bank_id, p_location, p_consent, p_consent_text, p_privacy_version)`. It keeps `SECURITY DEFINER`, `search_path = ''` and all existing checks, and adds these:

1. `p_consent is distinct from true` → error `22023`: "Please agree so we can contact you about this enquiry". **No row is written.**
2. `p_consent_text` must be present and at most 1,000 characters.
3. `p_privacy_version` must be in the accepted list (`'2026-12-26'`).
4. `consent_at` is set by the database (`now()`).

**Change to the existing lender check.** Today the function accepts any *publicly visible* lender as `p_bank_id`. To match Stage E ("only confirmed partners are offered"), it would also require `official_partner` / a confirmed partnership. This is a small behaviour change, listed separately in §7 so you can accept or decline it.

**Keeping the old signature working.** The current 6-parameter `submit_gold_lead(...)` stays in place, unchanged, until the new website is live. The live website (from `main`) keeps working during the change. A second step, after go-live and only with your approval, removes the old version so the database itself always requires consent.

## 5. What stays unaffected

- **Existing rows:** 0 gold leads exist today. Any row created before the change keeps `consent = NULL`, which means "recorded before consent was stored". No updates, deletes or back-fill.
- **RLS:** no policy is created, changed or dropped. The existing policies ("gold visible by scope" for SELECT, "staff update gold in scope" for UPDATE) apply to the new columns automatically. Staff who can see a lead can see its consent; the public cannot read `gold_leads` at all, as today.
- **Triggers:** `automation_gold_leads` and `whatsapp_gold` fire on insert as now; they do not read the new columns.
- **Grants:** `EXECUTE` on the new function goes to `anon` and `authenticated`, the same as the current one.
- **Staff screens:** these can show "Consent: given on `<date>` (policy `<version>`)" in the gold-lead detail. This is optional, a front-end change only.

## 6. Exact migration (to be applied only after approval)

File: `supabase/migrations/0020_gold_lead_consent.sql`

```sql
-- 0020: store contact consent on gold-loan enquiries (same fields as finance_enquiries)
begin;

alter table public.gold_leads
  add column if not exists consent boolean,
  add column if not exists consent_text text,
  add column if not exists consent_at timestamptz,
  add column if not exists privacy_version text;

comment on column public.gold_leads.consent is 'true = customer ticked the contact-consent box; NULL = lead created before consent was stored';

-- new version with consent (the old 6-argument version stays until the new website is live)
create or replace function public.submit_gold_lead(
  p_name text, p_phone text, p_gold_grams numeric, p_loan_amount integer, p_bank_id uuid,
  p_location text, p_consent boolean, p_consent_text text, p_privacy_version text)
returns text language plpgsql security definer set search_path to '' as $$
declare v_cust public.customers; v_ref text;
begin
  if p_consent is distinct from true then
    raise exception 'Please agree so we can contact you about this enquiry' using errcode = '22023';
  end if;
  if coalesce(length(trim(p_consent_text)), 0) = 0 or length(p_consent_text) > 1000 then
    raise exception 'Consent text missing' using errcode = '22023';
  end if;
  if p_privacy_version is null or p_privacy_version not in ('2026-12-26') then
    raise exception 'Please reload the page and try again' using errcode = '22023';
  end if;
  if coalesce(p_gold_grams, 0) <= 0 or coalesce(p_loan_amount, 0) <= 0 then
    raise exception 'Enter gold quantity and loan amount' using errcode = '22023';
  end if;
  if p_bank_id is not null and not exists (select 1 from public.finance_partners where id = p_bank_id and public_visibility) then
    raise exception 'Choose a listed partner, or let us recommend one' using errcode = '22023';
  end if;
  v_cust := private.ensure_customer(p_name, p_phone, p_location, 'gold');
  insert into public.gold_leads (customer_id, employee_id, bank_id, gold_grams, loan_amount, location, consent, consent_text, consent_at, privacy_version)
  values (v_cust.id, v_cust.employee_id, p_bank_id, p_gold_grams, p_loan_amount, coalesce(nullif(p_location, ''), v_cust.location),
          true, trim(p_consent_text), now(), p_privacy_version)
  returning ref into v_ref;
  perform private.notify('owner', null, 'New gold loan lead', v_ref || ' · ' || v_cust.name || ' · ' || p_gold_grams || ' g', 'finance', '/app/owner/gold');
  perform private.log('submitted gold loan enquiry', v_ref || ' (' || v_cust.name || ')');
  return v_ref;
end $$;

revoke all on function public.submit_gold_lead(text, text, numeric, integer, uuid, text, boolean, text, text) from public;
grant execute on function public.submit_gold_lead(text, text, numeric, integer, uuid, text, boolean, text, text) to anon, authenticated;

commit;
```

**Optional (§7):** to accept only confirmed partners, the lender check line becomes
`... where id = p_bank_id and public_visibility and partnership_status <> 'not_confirmed'`.

**Front-end change** (same release): `api.submitGold` in `src/services/live.ts` sends `p_consent: true`, `p_consent_text: <the sentence shown>` and `p_privacy_version: PRIVACY_VERSION`.

**Later step** (after go-live, separate approval):
`drop function public.submit_gold_lead(text, text, numeric, integer, uuid, text);`

## 7. Rollback plan

If anything goes wrong after applying:

```sql
begin;
-- 1. remove the new function version (the old 6-argument version is still there, so the live site keeps working)
drop function if exists public.submit_gold_lead(text, text, numeric, integer, uuid, text, boolean, text, text);
-- 2. only if the new columns must go too (consent records collected since the change are lost; export them first):
-- alter table public.gold_leads drop column if exists privacy_version, drop column if exists consent_at,
--   drop column if exists consent_text, drop column if exists consent;
commit;
```

- **Step 1 alone is safe and loses nothing.** The columns can stay, empty for future rows.
- **Step 2 is destructive** for consent data collected since the change. It is commented out, and would only be done with explicit approval after exporting the data.

**Website rollback:** revert the `api.submitGold` change (one commit), so the form uses the old function again.

## 8. How it will be tested before and after

1. **On a Supabase branch database, or locally, first:**
   - Call the new function with consent false → error, no row written.
   - Call it with no text or a wrong version → error.
   - Call it with valid values → row with `consent = true`, the text, the server time and the version.
   - Call the old function → still works.
2. Check that the RLS policies are unchanged: compare `pg_policies` before and after.
3. Check that the automation triggers still fire: a test lead marked `ZZ TEST`, then deleted afterwards, as done in earlier stages.
4. On the website, with the database call intercepted, the form sends the three new fields.

## 9. Decisions needed from the owner

1. Approve the migration in §6.
2. Should the function also accept only **confirmed** partners as the preferred lender (§6, optional line)?
3. Is the privacy policy's effective date **26 December 2026**, or a date you choose?
4. Should the old 6-argument function be removed after go-live, so that consent is always required by the database?
