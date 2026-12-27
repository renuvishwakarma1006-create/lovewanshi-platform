# Security fixes: test on a separate Supabase copy

**Date:** 27 December 2026, branch `seo-enterprise`, code of commit 97e8f83. Invented people only. Production was not contacted.

## Where the tests ran

A **hosted** test project could not be created: the organisation already has its two free active projects. Nothing was created, paused or paid for.
The tests ran on Supabase's own server software on a private test machine: PostgreSQL 17.12, Data API (PostgREST 16.8), Auth 2.200.0, Storage, gateway and Edge Runtime 1.83.0. The servers could not reach the internet. WhatsApp was played by a local stand-in. For Cloudflare, both a stand-in and Cloudflare's real service with its published test keys were used.

**Not proven by this:** which visitor address Supabase's hosted servers pass on, and the functions on hosted servers.

## 1. Migrations and rollbacks

Each file was applied, undone and applied again, in order. Structure, rights, policies and all rows were compared each time.

| Migration | Applied | Undone | After undoing | Applied again |
|---|---|---|---|---|
| `…20` customer ownership | Yes | Yes | Rows the same. Two private note tables stay on purpose | Yes |
| `…21` notifications | Yes | Yes | Exactly as before | Yes |
| `…22` public forms | Yes | Yes | Exactly as before | Yes |
| `…23` RC amounts | Yes | Yes | Exactly as before | Yes |
| `…24` `rls_auto_enable()` | Yes | Yes | Exactly as before | Yes |
| `…25` gold-loan consent | Yes | Yes | Existing values the same. The four consent columns, their check and their edit lock stay on purpose, so no consent record is lost | Yes |
| `…26` consent required | Yes | Yes | Exactly as before | Yes |

All seven were also undone in reverse order. Only the items kept on purpose were left. A wrong order is refused.
The rollback of `…20` stops, without changes, while a mobile number has both a staff record and an account record. After real use this is likely, so treat `…20` as hard to undo.

## 2. Results

| Test | Result |
|---|---|
| Database suite (`tests/db`) on Supabase's database image | 350 of 350 |
| Requests through the gateway with real sign-ins, five roles and visitors | 217 of 217 |
| Website in a browser, all roles, forms and RC screens | 63 of 65 (the same two as before: owner Reports is 91 px too wide on a phone; one wrong expectation in the test script) |
| New behaviour in the browser | 19 of 19 |
| Cloudflare's real widget and check with test keys | 12 of 12 |
| Supabase advisor (warnings), before and after | Same 6 speed hints, no security warning |

## 3. Findings

1. **Visitor address.** The limit uses `cf-connecting-ip` first. If Supabase's hosted servers did not pass that header on, the fallback (`x-forwarded-for`) could be chosen by the sender. **Solved since:** the connection limit now starts by counting only, so it cannot block anybody. See the addition below.
2. **Function settings.** `form-pass` and `whatsapp` must be deployed with "Verify JWT" **off**. Both make their own checks. Meta cannot send a sign-in token.
3. **Cloudflare test keys** never give a valid pass, because their answers carry no form name and another host name. A full check needs a real widget.
4. **WhatsApp, already so today:** while no Meta app secret is saved, incoming messages are accepted without a signature check. Save the app secret before using WhatsApp.
5. **`sharp` 0.35.6** needs Node.js 20.9 or newer. The site was built with it on Node.js 24 and 26; it was identical to today's build on 22, file for file. The project's own Vercel setting could not be read.

## 4. Addition: work without a paid test project (27 December 2026)

`…22` and `…23` were extended, `…27` is new, and the smaller points in the plan (section 8a) were done. These were tested on a local PostgreSQL 16 server with invented data, not again on the full Supabase software.

| Test | Result |
|---|---|
| Database suite, now with 8 migrations and their rollbacks | 377 of 377 |
| Bot check service and links | 44 of 44 |
| Staff sign-in limits | 13 of 13 |
| Search engine checks | 409 of 409 |
| Public pages and sign-in guards | 38 of 38 |
| Website statistics and consent | 42 of 42 |
| Full browser security rules: public pages, dashboards, Google and Cloudflare addresses | No conflict |
| Free backup: copy, encrypt, restore, compare | 64 of 64 tables equal |
| Known weaknesses (`npm audit`) | 0 |
