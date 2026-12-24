// LOVEWANSHI — automation bridge between Supabase and n8n
//
// Every route needs the header  x-lw-automation: <secret>  (the secret lives in Supabase
// Vault; the owner generates it on Owner → Automation and saves it in n8n as a Header
// Auth credential). n8n never receives a Supabase key.
//
//   POST /automation/dispatch       pg_cron (every minute): push pending events to the n8n Master Event Router
//   POST /automation/context        {event_id} → event context (who may receive it, minimal record)
//   POST /automation/deliver        {workflow, items[]} → claim (idempotent, test-mode aware); WhatsApp + in-app are
//                                    delivered here through the existing WhatsApp sender; email items come back to n8n
//   POST /automation/result         {delivery_id, status, provider_id?, error?}   (n8n reports an email result)
//   POST /automation/run            {workflow, execution_id, status, summary?, error?}
//   POST /automation/due-followups  callbacks / pending customer / pending bank responses
//   POST /automation/daily-report   {day?}
//   POST /automation/rc-alerts      low limit / expiry / pending recovery (figures from Supabase only)
//   POST /automation/health
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

type Runtime = { mode: 'test' | 'live'; n8n_webhook_url: string | null; secret: string | null; hook_secret: string | null };
let cached: { at: number; rt: Runtime } | null = null;
async function runtime(): Promise<Runtime> {
  if (cached && Date.now() - cached.at < 30_000) return cached.rt;
  const { data, error } = await admin.rpc('automation_runtime');
  if (error || !data) throw new Error('automation settings could not be loaded');
  cached = { at: Date.now(), rt: data as Runtime };
  return cached.rt;
}

function sameSecret(a: string | null, b: string | null) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await admin.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as T;
}

// ---------------------------------------------------------------- dispatch (Supabase → n8n)
async function dispatch(rt: Runtime) {
  if (!rt.n8n_webhook_url) return { skipped: 'n8n webhook URL is not set' };
  const events = await rpc<{ id: string; event_type: string }[]>('automation_take_events', { p_limit: 20 });
  const out: Record<string, string> = {};
  for (const ev of events ?? []) {
    const context = await rpc<Record<string, unknown> | null>('automation_event_context', { p_event: ev.id });
    if (!context) { await rpc('automation_mark_event', { p_event: ev.id, p_ok: false, p_error: 'record no longer exists', p_skip: true }); out[ev.id] = 'skipped'; continue; }
    try {
      const r = await fetch(rt.n8n_webhook_url, {
        method: 'POST', signal: AbortSignal.timeout(15_000),
        headers: { 'Content-Type': 'application/json', 'x-lw-automation': rt.secret!, 'x-lw-event-id': ev.id },
        body: JSON.stringify(context),
      });
      if (r.ok) { await rpc('automation_mark_event', { p_event: ev.id, p_ok: true }); out[ev.id] = 'sent'; }
      else { const t = (await r.text()).slice(0, 200); await rpc('automation_mark_event', { p_event: ev.id, p_ok: false, p_error: `n8n answered HTTP ${r.status} ${t}` }); out[ev.id] = `failed ${r.status}`; }
    } catch (e) {
      await rpc('automation_mark_event', { p_event: ev.id, p_ok: false, p_error: `n8n unreachable: ${(e as Error).message}` });
      out[ev.id] = 'failed';
    }
  }
  return { processed: Object.keys(out).length, results: out };
}

// ---------------------------------------------------------------- deliver (claim + WhatsApp/in-app here, email back to n8n)
type Item = { dedupe_key: string; channel: 'whatsapp' | 'email' | 'in_app'; recipient_role: string; recipient_id?: string | null; to?: string | null;
  template?: string; params?: string[]; subject?: string; title?: string; body?: string; link?: string; kind?: string; event_id?: string | null;
  related_id?: string | null; related_type?: string | null; customer_id?: string | null; partner_id?: string | null; html?: string; text?: string };
type Claimed = Item & { delivery_id?: string; action: 'duplicate' | 'test' | 'send' | 'done' | 'skip'; is_test?: boolean };

async function deliver(rt: Runtime, workflow: string, items: Item[]) {
  if (!workflow || !Array.isArray(items)) return { error: 'workflow and items are required' };
  const clean = items.filter((i) => i && typeof i.dedupe_key === 'string' && i.dedupe_key.length >= 6 && ['whatsapp', 'email', 'in_app'].includes(i.channel)).slice(0, 200);
  // the claim stores only safe columns; message text stays here
  const claimed = await rpc<Claimed[]>('automation_claim', { p_workflow: workflow.slice(0, 80), p_items: clean.map(({ html: _h, text: _t, params: _p, ...rest }) => rest) });
  const results: Record<string, unknown>[] = [];
  for (let i = 0; i < claimed.length; i++) {
    const c = claimed[i]; const src = clean.find((x) => x.dedupe_key === c.dedupe_key)!;
    if (c.channel === 'whatsapp' && c.action === 'send') {
      let status = 'failed', provider: string | null = null, error: string | null = null;
      try {
        const r = await fetch(`${SUPABASE_URL}/functions/v1/whatsapp/dispatch`, {
          method: 'POST', signal: AbortSignal.timeout(20_000),
          headers: { 'Content-Type': 'application/json', 'x-lw-hook': rt.hook_secret ?? '' },
          body: JSON.stringify({ to: c.to, template: src.template, params: src.params ?? [], event: `n8n:${c.dedupe_key}`.slice(0, 200),
            related_id: src.related_id ?? src.event_id ?? null, related_type: src.related_type ?? 'automation', customer_id: src.customer_id ?? null }),
        });
        const j = await r.json().catch(() => ({}));
        if (j.ok) { status = 'sent'; provider = j.id ?? null; }
        else if (j.skipped) { status = 'skipped'; error = j.skipped; }
        else error = j.error ?? `HTTP ${r.status}`;
      } catch (e) { error = (e as Error).message; }
      await rpc('automation_result', { p_delivery: c.delivery_id, p_status: status, p_provider: provider, p_error: error });
      results.push({ dedupe_key: c.dedupe_key, channel: c.channel, action: c.action, status, error });
    } else if (c.channel === 'email' && c.action === 'send') {
      // n8n sends the email with its own mail credential, then calls /result
      results.push({ dedupe_key: c.dedupe_key, channel: 'email', action: 'send', delivery_id: c.delivery_id, to: c.to, subject: src.subject, html: src.html, text: src.text, is_test: c.is_test });
    } else {
      results.push({ dedupe_key: c.dedupe_key, channel: c.channel, action: c.action, delivery_id: c.delivery_id ?? null });
    }
  }
  return { mode: rt.mode, results, counts: results.reduce<Record<string, number>>((a, r) => { const k = `${r.channel}:${r.status ?? r.action}`; a[k] = (a[k] ?? 0) + 1; return a; }, {}) };
}

Deno.serve(async (req) => {
  const route = new URL(req.url).pathname.replace(/\/+$/, '').split('/').pop();
  if (req.method !== 'POST') return json({ error: 'not found' }, 404);
  try {
    const rt = await runtime();
    if (!rt.secret) return json({ error: 'automation is not connected yet (no secret generated)' }, 503);
    if (!sameSecret(req.headers.get('x-lw-automation'), rt.secret)) return json({ error: 'forbidden' }, 403);
    const body = await req.json().catch(() => ({}));
    switch (route) {
      case 'dispatch': return json(await dispatch(rt));
      case 'context': return json(await rpc('automation_event_context', { p_event: body.event_id }) ?? { error: 'event not found' });
      case 'deliver': return json(await deliver(rt, body.workflow, body.items));
      case 'result': {
        if (!['sent', 'delivered', 'failed', 'skipped'].includes(body.status)) return json({ error: 'bad status' }, 400);
        await rpc('automation_result', { p_delivery: body.delivery_id, p_status: body.status, p_provider: body.provider_id ?? null, p_error: body.error ?? null });
        return json({ ok: true });
      }
      case 'run': {
        if (!['running', 'success', 'error'].includes(body.status) || !body.workflow) return json({ error: 'workflow and status are required' }, 400);
        await rpc('automation_log_run', { p: body });
        return json({ ok: true });
      }
      case 'due-followups': return json(await rpc('automation_due_followups'));
      case 'daily-report': return json(await rpc('automation_daily_report', { p_day: /^\d{4}-\d{2}-\d{2}$/.test(body.day ?? '') ? body.day : null }));
      case 'rc-alerts': return json(await rpc('automation_rc_alerts'));
      case 'health': return json({ ok: true, mode: rt.mode, n8n_connected: !!rt.n8n_webhook_url, time: new Date().toISOString() });
      default: return json({ error: 'not found' }, 404);
    }
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 500);
  }
});
