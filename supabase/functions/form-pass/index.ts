// LOVEWANSHI — bot check for the public website forms. PROPOSED, NOT DEPLOYED.
//
//   POST /form-pass  { form, token }  →  { pass }
//
// Verifies the visitor's Cloudflare Turnstile token with Cloudflare and answers with a one-time pass that the
// database accepts for one request of that form (issue_form_pass, migration 20261227000022). The secret key is an
// Edge Function secret (TURNSTILE_SECRET_KEY) and is never sent to the browser. No form content comes here.
import { createClient } from 'npm:@supabase/supabase-js@2';

const FORMS = ['vehicle_enquiry', 'finance_enquiry', 'service_booking', 'spare_part', 'gold_loan', 'review', 'service_feedback'];
const HOSTS = (Deno.env.get('TURNSTILE_HOSTNAMES') ?? 'www.lovewanshienterprises.com,lovewanshienterprises.com').split(',').map((h) => h.trim()).filter(Boolean);
const ORIGINS = HOSTS.map((h) => `https://${h}`);

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') ?? '';
  const cors: Record<string, string> = {
    'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0], Vary: 'Origin',
    'Access-Control-Allow-Headers': 'apikey, authorization, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json({ error: 'not found' }, 404);

  const secret = Deno.env.get('TURNSTILE_SECRET_KEY');
  if (!secret) return json({ error: 'not configured' }, 503);
  const body = await req.json().catch(() => null) as { form?: unknown; token?: unknown } | null;
  const form = body?.form, token = body?.token;
  if (typeof form !== 'string' || !FORMS.includes(form) || typeof token !== 'string' || token.length < 10 || token.length > 2048) return json({ error: 'bad request' }, 400);

  try {
    const check = new URLSearchParams({ secret, response: token });
    const ip = req.headers.get('cf-connecting-ip');
    if (ip) check.set('remoteip', ip);
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: check, signal: AbortSignal.timeout(8_000) });
    const v = await r.json() as { success?: boolean; action?: string; hostname?: string };
    if (v.success !== true || v.action !== form || !HOSTS.includes(v.hostname ?? '')) return json({ error: 'not confirmed' }, 403);
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    const { data, error } = await admin.rpc('issue_form_pass', { p_form: form });
    if (error || typeof data !== 'string') throw new Error('pass could not be issued');
    return json({ pass: data });
  } catch (e) {
    console.error('form-pass:', (e as Error).message);
    return json({ error: 'try again' }, 502);
  }
});
