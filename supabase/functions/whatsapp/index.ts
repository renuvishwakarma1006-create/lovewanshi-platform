// Lovewanshi — WhatsApp Cloud API Edge Function
//
//   POST /whatsapp/notify   database triggers (signed with the hook secret) → customer / owner messages
//   GET  /whatsapp/webhook  Meta webhook verification (hub.verify_token)
//   POST /whatsapp/webhook  Meta delivery statuses + incoming customer messages
//   POST /whatsapp/check    owner: test the saved token & phone number ID
//   POST /whatsapp/test     owner: send a test template to a number
//   POST /whatsapp/send     owner / manager / employee: send an approved template to a customer
//   POST /whatsapp/dispatch the automation Edge Function (signed with the hook secret): one template message,
//                           through the same duplicate-proof log as /notify
//
// Secrets (access token, app secret) are read from Supabase Vault through
// public.whatsapp_runtime_config(), which only the service role can call.
import { createClient } from 'npm:@supabase/supabase-js@2';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

/** Only our own website may call this from a browser. Calls without an Origin (servers) are checked by the function itself. */
const ORIGINS = (Deno.env.get('SITE_ORIGINS') ?? 'https://www.lovewanshienterprises.com,https://lovewanshienterprises.com,https://lovewanshi-platform.vercel.app').split(',').map((o) => o.trim());
const foreign = (req: Request) => { const o = req.headers.get('origin'); return !!o && !ORIGINS.includes(o); };
const cors = (req: Request) => ({
  'Access-Control-Allow-Origin': foreign(req) ? ORIGINS[0] : req.headers.get('origin') ?? ORIGINS[0], Vary: 'Origin',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
});
/** Adds the browser rules to an answer. */
const withCors = (req: Request, r: Response) => { for (const [k, v] of Object.entries(cors(req))) r.headers.set(k, v); r.headers.set('Cache-Control', 'no-store'); return r; };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
/** Compares two secrets in the same time, however many characters are right. */
function sameSecret(a: string | null | undefined, b: string | null | undefined) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

type Cfg = {
  enabled: boolean; phone_number_id: string | null; owner_alert_phone: string | null; language: string; api_version: string;
  notify_enquiry: boolean; notify_finance: boolean; notify_service: boolean; notify_gold: boolean; notify_owner: boolean;
  templates: Record<string, string>; verify_token: string; access_token: string | null; app_secret: string | null; hook_secret: string | null;
};

async function config(): Promise<Cfg> {
  const { data, error } = await admin.rpc('whatsapp_runtime_config');
  if (error || !data) throw new Error('WhatsApp settings could not be loaded');
  return data as Cfg;
}

/** "9876543210" → "919876543210"; "+971 50…" → "97150…". */
export function waNumber(raw: string | null | undefined): string | null {
  const d = String(raw ?? '').replace(/\D/g, '');
  if (/^[6-9]\d{9}$/.test(d)) return `91${d}`;
  if (/^0[6-9]\d{9}$/.test(d)) return `91${d.slice(1)}`;
  if (d.length >= 8 && d.length <= 15) return d;
  return null;
}

const STATUS_LABEL: Record<string, string> = {
  'submitted': 'Submitted', 'under-review': 'Under review', 'documents-required': 'Documents required',
  'approved': 'Approved', 'rejected': 'Not approved', 'completed': 'Completed',
};

type SendResult = { ok: true; id: string } | { ok: false; error: string };

async function sendTemplate(cfg: Cfg, to: string, template: string, params: string[], language?: string): Promise<SendResult> {
  if (!cfg.access_token || !cfg.phone_number_id) return { ok: false, error: 'WhatsApp is not connected (token or phone number ID missing)' };
  const lang = language ?? (template === 'hello_world' ? 'en_US' : cfg.language || 'en');
  const payload: Record<string, unknown> = {
    messaging_product: 'whatsapp', to, type: 'template',
    template: { name: template, language: { code: lang }, ...(params.length ? { components: [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text: String(text).slice(0, 1000) })) }] } : {}) },
  };
  try {
    const r = await fetch(`https://graph.facebook.com/${cfg.api_version || 'v21.0'}/${cfg.phone_number_id}/messages`, {
      method: 'POST', headers: { Authorization: `Bearer ${cfg.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const e = j?.error;
      return { ok: false, error: [e?.message, e?.error_data?.details].filter(Boolean).join(' — ') || `HTTP ${r.status}` };
    }
    return { ok: true, id: j?.messages?.[0]?.id ?? '' };
  } catch (e) {
    return { ok: false, error: `Could not reach WhatsApp: ${(e as Error).message}` };
  }
}

/** Log first (the unique index stops a record being messaged twice), then send, then store the result. */
async function deliver(cfg: Cfg, m: { phone: string | null | undefined; template: string | undefined; params: string[]; event: string; relatedType?: string; relatedId?: string; customerId?: string | null; language?: string }) {
  const to = waNumber(m.phone);
  if (!to) return { skipped: 'no valid phone' };
  if (!m.template) return { skipped: 'no template name set' };
  const { data: row, error } = await admin.from('whatsapp_messages').insert({
    direction: 'out', phone: to, kind: 'template', template: m.template, body: m.params.join(' | '), event: m.event,
    related_type: m.relatedType ?? null, related_id: m.relatedId ?? null, customer_id: m.customerId ?? null, status: 'queued',
  }).select('id').single();
  if (error) return { skipped: error.code === '23505' ? 'already sent' : error.message };
  const res = await sendTemplate(cfg, to, m.template!, m.params, m.language);
  await admin.from('whatsapp_messages').update(res.ok ? { status: 'sent', wamid: res.id || null, updated_at: new Date().toISOString() } : { status: 'failed', error: res.error, updated_at: new Date().toISOString() }).eq('id', row.id);
  return res;
}

const TABLE: Record<string, { table: string; label: string }> = {
  enquiry: { table: 'enquiries', label: 'Vehicle enquiry' },
  finance: { table: 'finance_applications', label: 'Finance application' },
  service: { table: 'service_bookings', label: 'Service booking' },
  gold: { table: 'gold_leads', label: 'Gold loan enquiry' },
};

async function handleNotify(req: Request) {
  const cfg = await config();
  if (!sameSecret(req.headers.get('x-lw-hook'), cfg.hook_secret)) return json({ error: 'forbidden' }, 403);
  if (!cfg.enabled) return json({ skipped: 'disabled' });
  const { event, op, id } = await req.json();
  const meta = TABLE[event];
  if (!meta) return json({ error: 'unknown event' }, 400);
  const { data: rec } = await admin.from(meta.table).select('*, customer:customers(id, name, phone)').eq('id', id).maybeSingle();
  if (!rec) return json({ error: 'record not found' }, 404);
  const c = rec.customer as { id: string; name: string; phone: string } | null;
  const name = (c?.name ?? 'Customer').split(' ')[0];
  const results: Record<string, unknown> = {};
  const t = cfg.templates ?? {};

  if (event === 'finance' && op === 'update') {
    if (cfg.notify_finance) results.customer = await deliver(cfg, { phone: c?.phone, template: t.finance, params: [name, rec.ref, STATUS_LABEL[rec.status] ?? rec.status], event: `finance:${rec.status}`, relatedType: meta.table, relatedId: rec.id, customerId: c?.id });
    return json(results);
  }

  const customerOn = (event === 'enquiry' && cfg.notify_enquiry) || (event === 'finance' && cfg.notify_finance) || (event === 'service' && cfg.notify_service) || (event === 'gold' && cfg.notify_gold);
  if (customerOn) {
    const params = event === 'finance' ? [name, rec.ref, STATUS_LABEL.submitted]
      : event === 'service' ? [name, rec.ref, rec.preferred_date ? new Date(rec.preferred_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'soon']
        : [name, rec.ref];
    results.customer = await deliver(cfg, { phone: c?.phone, template: t[event], params, event: `${event}:new`, relatedType: meta.table, relatedId: rec.id, customerId: c?.id });
  }
  if (cfg.notify_owner && cfg.owner_alert_phone) {
    results.owner = await deliver(cfg, { phone: cfg.owner_alert_phone, template: t.owner, params: [meta.label, c?.name ?? 'Customer', c?.phone ?? '-', rec.ref], event: `${event}:owner`, relatedType: meta.table, relatedId: rec.id, customerId: c?.id });
  }
  return json(results);
}

async function verifySignature(raw: string, header: string | null, secret: string) {
  if (!header?.startsWith('sha256=')) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw)));
  const hex = [...sig].map((b) => b.toString(16).padStart(2, '0')).join('');
  return sameSecret(header.slice(7), hex);
}

async function handleWebhook(req: Request, url: URL) {
  const cfg = await config();
  if (req.method === 'GET') {
    const ok = url.searchParams.get('hub.mode') === 'subscribe' && sameSecret(url.searchParams.get('hub.verify_token'), cfg.verify_token);
    return ok ? new Response(url.searchParams.get('hub.challenge') ?? '', { status: 200 }) : new Response('forbidden', { status: 403 });
  }
  // only messages signed by Meta are accepted; without the App Secret nothing can be checked, so nothing is accepted
  if (!cfg.app_secret) return new Response('not set up', { status: 401 });
  const raw = await req.text();
  if (!(await verifySignature(raw, req.headers.get('x-hub-signature-256'), cfg.app_secret))) return new Response('bad signature', { status: 401 });
  const body = JSON.parse(raw || '{}');
  for (const entry of body.entry ?? []) for (const change of entry.changes ?? []) {
    const v = change.value ?? {};
    for (const s of v.statuses ?? []) {
      const status = ['sent', 'delivered', 'read', 'failed'].includes(s.status) ? s.status : null;
      if (!status || !s.id) continue;
      await admin.from('whatsapp_messages').update({ status, error: s.errors?.[0]?.title ?? s.errors?.[0]?.message ?? null, updated_at: new Date().toISOString() }).eq('wamid', s.id);
    }
    for (const m of v.messages ?? []) {
      const from = String(m.from ?? '');
      const text = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? `[${m.type}]`;
      const last10 = from.replace(/\D/g, '').slice(-10);
      const { data: cust } = await admin.from('customers').select('id').eq('phone', last10).order('joined_at').limit(1).maybeSingle();   // a number can have a staff record and an account record
      await admin.from('whatsapp_messages').insert({ direction: 'in', phone: from, kind: m.type === 'text' ? 'text' : 'other', body: String(text).slice(0, 2000), status: 'received', wamid: m.id ?? null, customer_id: cust?.id ?? null });
    }
  }
  return new Response('ok', { status: 200 });
}

/**
 * Two-step login: an account that has set it up counts only after the 6-digit code was entered.
 * The token was already checked by getUser, so its "aal" can be trusted here.
 */
function secondStepOk(user: { factors?: { status: string }[] }, jwt: string) {
  if (!user.factors?.some((f) => f.status === 'verified')) return true;
  try { return JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).aal === 'aal2'; } catch { return false; }
}
/** Signed-in caller's role, from their own JWT. */
async function callerRole(req: Request): Promise<string | null> {
  const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!jwt) return null;
  const { data } = await admin.auth.getUser(jwt);
  if (!data.user || !secondStepOk(data.user, jwt)) return null;
  const { data: p } = await admin.from('profiles').select('role, is_active').eq('id', data.user.id).maybeSingle();
  return p?.is_active ? p.role : null;
}

async function handleCheck(req: Request) {
  if ((await callerRole(req)) !== 'owner') return json({ error: 'Only the owner can do this' }, 403);
  const cfg = await config();
  if (!cfg.access_token) return json({ ok: false, message: 'No access token saved yet.' });
  if (!cfg.phone_number_id) return json({ ok: false, message: 'Add the Phone number ID first.' });
  try {
    const r = await fetch(`https://graph.facebook.com/${cfg.api_version || 'v21.0'}/${cfg.phone_number_id}?fields=display_phone_number,verified_name,quality_rating`, { headers: { Authorization: `Bearer ${cfg.access_token}` } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = j?.error?.message ?? `HTTP ${r.status}`;
      await admin.rpc('whatsapp_record_check', { p_ok: false, p_message: msg, p_display_phone: null });
      return json({ ok: false, message: msg });
    }
    const msg = `Connected as ${j.verified_name ?? 'your business'} (${j.display_phone_number ?? ''})${j.quality_rating ? ` · quality ${j.quality_rating}` : ''}`;
    await admin.rpc('whatsapp_record_check', { p_ok: true, p_message: msg, p_display_phone: j.display_phone_number ?? null });
    return json({ ok: true, message: msg, phone: j.display_phone_number, name: j.verified_name });
  } catch (e) {
    return json({ ok: false, message: `Could not reach WhatsApp: ${(e as Error).message}` });
  }
}

async function handleTest(req: Request) {
  if ((await callerRole(req)) !== 'owner') return json({ error: 'Only the owner can do this' }, 403);
  const cfg = await config();
  const { to, template } = await req.json().catch(() => ({}));
  const phone = waNumber(to);
  if (!phone) return json({ ok: false, error: 'Enter a valid WhatsApp number' }, 400);
  const name = template || cfg.templates?.test || 'hello_world';
  const res = await sendTemplate(cfg, phone, name, []);
  await admin.from('whatsapp_messages').insert({ direction: 'out', phone, kind: 'template', template: name, event: 'test', status: res.ok ? 'sent' : 'failed', wamid: res.ok ? res.id || null : null, error: res.ok ? null : res.error });
  return json(res);
}

async function handleSend(req: Request) {
  const role = await callerRole(req);
  if (!role || !['owner', 'manager', 'employee'].includes(role)) return json({ error: 'Only staff can send WhatsApp messages' }, 403);
  const cfg = await config();
  if (!cfg.enabled) return json({ ok: false, error: 'WhatsApp messaging is switched off in Settings' }, 400);
  const { to, template, params, customerId } = await req.json().catch(() => ({}));
  if (!template) return json({ ok: false, error: 'Choose a template' }, 400);
  const phone = waNumber(to);
  if (!phone) return json({ ok: false, error: 'Enter a valid WhatsApp number' }, 400);
  const p = Array.isArray(params) ? params.map(String) : [];
  const res = await sendTemplate(cfg, phone, template, p);
  await admin.from('whatsapp_messages').insert({ direction: 'out', phone, kind: 'template', template, body: p.join(' | '), event: 'manual', customer_id: customerId ?? null, status: res.ok ? 'sent' : 'failed', wamid: res.ok ? res.id || null : null, error: res.ok ? null : res.error });
  return json(res);
}

/** Called only by the automation Edge Function (n8n workflows), signed with the same hook secret as /notify. */
async function handleDispatch(req: Request) {
  const cfg = await config();
  if (!sameSecret(req.headers.get('x-lw-hook'), cfg.hook_secret)) return json({ error: 'forbidden' }, 403);
  if (!cfg.enabled) return json({ ok: false, skipped: 'WhatsApp messaging is switched off in Settings' });
  const { to, template, params, event, related_id, related_type, customer_id } = await req.json().catch(() => ({}));
  if (!template || !event) return json({ ok: false, error: 'template and event are required' }, 400);
  const res = await deliver(cfg, { phone: to, template, params: Array.isArray(params) ? params.map(String) : [], event: String(event).slice(0, 200),
    relatedType: related_type ?? 'automation', relatedId: related_id ?? undefined, customerId: customer_id ?? null });
  if ('skipped' in res) return json({ ok: false, skipped: res.skipped });
  return json(res);
}

async function handle(req: Request): Promise<Response> {
  if (foreign(req)) return json({ error: 'forbidden' }, 403);
  if (req.method === 'OPTIONS') return new Response('ok');
  const url = new URL(req.url);
  const route = url.pathname.replace(/\/+$/, '').split('/').pop();
  try {
    if (route === 'notify' && req.method === 'POST') return await handleNotify(req);
    if (route === 'webhook') return await handleWebhook(req, url);
    if (route === 'check' && req.method === 'POST') return await handleCheck(req);
    if (route === 'test' && req.method === 'POST') return await handleTest(req);
    if (route === 'send' && req.method === 'POST') return await handleSend(req);
    if (route === 'dispatch' && req.method === 'POST') return await handleDispatch(req);
    return json({ error: 'not found' }, 404);
  } catch (e) {
    console.error(e);
    return json({ error: 'Something went wrong. Please try again.' }, 500);
  }
}
Deno.serve(async (req) => withCors(req, await handle(req)));
