// Lovewanshi — staff sign-in by Staff ID (OWN-001, MGR-001, EMP-001…).
//
//   POST /staff-auth/login   { staff_id, password } → { access_token, refresh_token }
//   POST /staff-auth/forgot  { staff_id }           → generic message
//
// The Staff ID is resolved to its Supabase Auth identity here, on the server.
// Supabase Auth verifies the password and creates the session. The role always
// comes from public.profiles in the database, never from the browser.
// Request bodies are never logged.
import { createClient } from 'npm:@supabase/supabase-js@2';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(URL_, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
/** Only our own website may call this from a browser. Calls without an Origin (servers) are checked by the function itself. */
const ORIGINS = (Deno.env.get('SITE_ORIGINS') ?? 'https://www.lovewanshienterprises.com,https://lovewanshienterprises.com,https://lovewanshi-platform.vercel.app').split(',').map((o) => o.trim());
const foreign = (req: Request) => { const o = req.headers.get('origin'); return !!o && !ORIGINS.includes(o); };
const cors = (req: Request) => ({
  'Access-Control-Allow-Origin': foreign(req) ? ORIGINS[0] : req.headers.get('origin') ?? ORIGINS[0], Vary: 'Origin',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS',
});
/** Adds the browser rules to an answer. */
const withCors = (req: Request, r: Response) => { for (const [k, v] of Object.entries(cors(req))) r.headers.set(k, v); r.headers.set('Cache-Control', 'no-store'); return r; };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const CODE_RE = /^(OWN|MGR|EMP)-\d{3}$/;
const WRONG = 'Staff ID or password is incorrect.';
const MAX_PER_ID = 5;      // failed attempts per Staff ID per 15 minutes
const MAX_PER_IP = 20;     // failed attempts per network address per 15 minutes

async function sha256(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function ipHash(req: Request) {
  // the address the platform saw; x-forwarded-for can be filled in by the visitor, so it is only a fallback
  const ip = req.headers.get('cf-connecting-ip') || (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  return sha256(`lw-staff:${ip}`);
}
async function recent(col: 'staff_code' | 'ip_hash', val: string, kind: 'login' | 'forgot', minutes: number, okFilter: boolean | null) {
  let q = admin.from('staff_login_attempts').select('id', { count: 'exact', head: true }).eq(col, val).eq('kind', kind).gte('created_at', new Date(Date.now() - minutes * 60000).toISOString());
  if (okFilter !== null) q = q.eq('ok', okFilter);
  const { count, error } = await q;
  if (error) throw new Error('attempts could not be counted'); // without the count nobody signs in, instead of everybody without a limit
  return count ?? 0;
}
/**
 * Is this Staff ID paused for this address? Wrong attempts from anywhere pause the ID for 15 minutes, as before.
 * An address where this person signed in during the last 30 days counts only its own wrong attempts,
 * so a stranger cannot keep a staff member out.
 */
async function paused(code: string, ip: string) {
  if (await recent('staff_code', code, 'login', 15, false) < MAX_PER_ID) return false;
  const { data: known } = await admin.from('staff_login_attempts').select('id').eq('staff_code', code).eq('ip_hash', ip).eq('kind', 'login').eq('ok', true)
    .gte('created_at', new Date(Date.now() - 30 * 86400000).toISOString()).limit(1);
  if (!known?.length) return true;
  const { count, error } = await admin.from('staff_login_attempts').select('id', { count: 'exact', head: true }).eq('staff_code', code).eq('ip_hash', ip).eq('kind', 'login').eq('ok', false)
    .gte('created_at', new Date(Date.now() - 15 * 60000).toISOString());
  return !!error || (count ?? 0) >= MAX_PER_ID;
}
const record = (staff_code: string, ip_hash: string, kind: 'login' | 'forgot', ok: boolean) => admin.from('staff_login_attempts').insert({ staff_code, ip_hash, kind, ok });

async function staffEmail(code: string): Promise<{ email: string; role: string; active: boolean } | null> {
  const { data: p } = await admin.from('profiles').select('id, role, is_active').eq('staff_code', code).maybeSingle();
  if (!p) return null;
  const { data: u } = await admin.auth.admin.getUserById(p.id);
  if (!u?.user?.email) return null;
  return { email: u.user.email, role: p.role, active: p.is_active };
}

async function login(req: Request) {
  const body = await req.json().catch(() => ({}));
  const code = String(body.staff_id ?? '').trim().toUpperCase();
  const password = String(body.password ?? '');
  if (!CODE_RE.test(code) || password.length < 1 || password.length > 200) return json({ error: WRONG }, 400);
  const ip = await ipHash(req);
  if (await paused(code, ip) || await recent('ip_hash', ip, 'login', 15, false) >= MAX_PER_IP) {
    return json({ error: 'Too many unsuccessful attempts. Please wait 15 minutes and try again.' }, 429);
  }
  const who = await staffEmail(code);
  if (!who || !who.active || !['owner', 'manager', 'employee'].includes(who.role)) { await record(code, ip, 'login', false); return json({ error: WRONG }, 401); }
  const client = createClient(URL_, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signInWithPassword({ email: who.email, password });
  if (error || !data.session) { await record(code, ip, 'login', false); return json({ error: WRONG }, 401); }
  await record(code, ip, 'login', true);
  return json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
}

async function forgot(req: Request) {
  const body = await req.json().catch(() => ({}));
  const code = String(body.staff_id ?? '').trim().toUpperCase();
  const redirect = String(body.redirect_to ?? '');
  const generic = { message: 'If this Staff ID has a recovery email, a password reset link has been sent to it. Managers and employees: please ask the owner to reset your password.' };
  if (!CODE_RE.test(code)) return json(generic);
  const ip = await ipHash(req);
  if (await recent('staff_code', code, 'forgot', 60, null) >= 3 || await recent('ip_hash', ip, 'forgot', 60, null) >= 10) return json(generic);
  await record(code, ip, 'forgot', true);
  const who = await staffEmail(code);
  // only accounts with a real email can receive a link; internal staff sign-in addresses cannot
  if (who && who.active && !who.email.endsWith('@staff.lovewanshi.internal')) {
    const client = createClient(URL_, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const safeRedirect = /^https:\/\/(www\.)?lovewanshienterprises\.com\/|^https:\/\/lovewanshi-platform\.vercel\.app\/|^http:\/\/localhost:\d+\//.test(redirect) ? redirect : 'https://www.lovewanshienterprises.com/reset-password';
    await client.auth.resetPasswordForEmail(who.email, { redirectTo: safeRedirect });
  }
  return json(generic);
}

async function handle(req: Request): Promise<Response> {
  if (foreign(req)) return json({ error: 'forbidden' }, 403);
  if (req.method === 'OPTIONS') return new Response('ok');
  if (req.method !== 'POST') return json({ error: 'not found' }, 404);
  const route = new URL(req.url).pathname.replace(/\/+$/, '').split('/').pop();
  try {
    if (route === 'login') return await login(req);
    if (route === 'forgot') return await forgot(req);
    return json({ error: 'not found' }, 404);
  } catch (e) {
    console.error('staff-auth error', (e as Error).name);
    return json({ error: 'Something went wrong. Please try again.' }, 500);
  }
}
Deno.serve(async (req) => withCors(req, await handle(req)));
