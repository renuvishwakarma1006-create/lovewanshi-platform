// Lovewanshi — owner-only staff account management.
//
//   POST /staff-admin/list         → staff slots with account status (never passwords)
//   POST /staff-admin/activate     { code, name, phone, password, recovery_email? }
//   POST /staff-admin/set-password { code, password }
//   POST /staff-admin/deactivate   { code }
//   POST /staff-admin/reactivate   { code }
//   POST /staff-admin/update       { code, name, phone, recovery_email? }
//   POST /staff-admin/add-slot     { kind: 'employee' | 'manager' }
//   POST /staff-admin/reset-two-step { code }   → the person lost the phone with the codes
//
// The caller must be the active owner (checked from the database, not the request).
// Passwords go straight to Supabase Auth, which hashes them; they are never stored,
// returned or logged here.
import { createClient } from 'npm:@supabase/supabase-js@2';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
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
class Fail extends Error { constructor(msg: string, public status = 400) { super(msg); } }

const STAFF_DOMAIN = 'staff.lovewanshi.internal';
const CODE_RE = /^(MGR|EMP)-\d{3}$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
/** Internal sign-in address for a staff account without a recovery email. The random part makes it impossible to guess or pre-register. */
const internalEmail = (code: string) => `${code.toLowerCase()}.${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}@${STAFF_DOMAIN}`;

function checkPassword(pw: unknown) {
  const p = String(pw ?? '');
  if (p.length < 10) throw new Fail('Use at least 10 characters for the password.');
  if (p.length > 72) throw new Fail('Use at most 72 characters for the password.');
  if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) throw new Fail('Use letters and at least one number in the password.');
  return p;
}
/**
 * Two-step login: an account that has set it up counts only after the 6-digit code was entered.
 * The token was already checked by getUser, so its "aal" can be trusted here.
 */
function secondStepOk(user: { factors?: { status: string }[] }, jwt: string) {
  if (!user.factors?.some((f) => f.status === 'verified')) return true;
  try { return JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).aal === 'aal2'; } catch { return false; }
}
async function ownerFrom(req: Request) {
  const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data } = await admin.auth.getUser(jwt);
  if (!data.user) throw new Fail('Please sign in again.', 401);
  if (!secondStepOk(data.user, jwt)) throw new Fail('Please sign in again and enter the code from your app.', 401);
  const { data: p } = await admin.from('profiles').select('id, role, is_active, full_name').eq('id', data.user.id).maybeSingle();
  if (!p || p.role !== 'owner' || !p.is_active) throw new Fail('Only the owner can manage staff accounts.', 403);
  return p;
}
async function slot(code: string) {
  if (!CODE_RE.test(code)) throw new Fail('Unknown Staff ID.');
  if (code.startsWith('MGR')) {
    const { data } = await admin.from('managers').select('id, code, name').eq('code', code).maybeSingle();
    if (!data) throw new Fail('Unknown Staff ID.');
    return { kind: 'manager' as const, id: data.id as string };
  }
  const { data } = await admin.from('employees').select('id, code, name').eq('code', code).maybeSingle();
  if (!data) throw new Fail('Unknown Staff ID.');
  return { kind: 'employee' as const, id: data.id as string };
}
async function profileFor(code: string) {
  const { data } = await admin.from('profiles').select('id, role, is_active').eq('staff_code', code).maybeSingle();
  return data as { id: string; role: string; is_active: boolean } | null;
}
const log = (actor: string, action: string, target: string) => admin.from('activity_logs').insert({ actor, actor_role: 'owner', action, target });

async function list() {
  const [m, e, p] = await Promise.all([
    admin.from('managers').select('id, code, name, phone, email').not('code', 'is', null).order('code'),
    admin.from('employees').select('id, code, name, phone, email, status, manager_id').like('code', 'EMP-%').order('code'),
    admin.from('profiles').select('id, role, staff_code, full_name, is_active, manager_id, employee_id').not('staff_code', 'is', null),
  ]);
  const accounts = new Map<string, { id: string; is_active: boolean }>();
  (p.data ?? []).forEach((x) => accounts.set(x.staff_code, x));
  // one lookup for every staff sign-in record (email and last sign-in), instead of one per row
  const { data: auth } = await admin.rpc('staff_auth_summary');
  const authById = new Map<string, { email: string | null; last_sign_in_at: string | null }>((auth ?? []).map((u: { id: string; email: string | null; last_sign_in_at: string | null }) => [u.id, u]));
  const info = async (code: string) => {
    const acc = accounts.get(code);
    if (!acc) return { has_account: false };
    const u = authById.get(acc.id);
    const email = u?.email ?? '';
    return { has_account: true, active: acc.is_active, recovery_email: email.endsWith(`@${STAFF_DOMAIN}`) ? null : email, last_sign_in_at: u?.last_sign_in_at ?? null };
  };
  const owner = (p.data ?? []).find((x) => x.role === 'owner');
  const rows = [
    ...(owner ? [{ code: owner.staff_code, kind: 'owner', name: owner.full_name, phone: null, ...(await info(owner.staff_code)) }] : [{ code: 'OWN-001', kind: 'owner', name: null, phone: null, has_account: false }]),
    ...(await Promise.all((m.data ?? []).map(async (x) => ({ code: x.code, kind: 'manager', name: x.name, phone: x.phone, ...(await info(x.code)) })))),
    ...(await Promise.all((e.data ?? []).map(async (x) => ({ code: x.code, kind: 'employee', name: x.name, phone: x.phone, status: x.status, ...(await info(x.code)) })))),
  ];
  return { staff: rows };
}

async function activate(actor: string, b: Record<string, unknown>) {
  const code = String(b.code ?? '').toUpperCase();
  const s = await slot(code);
  if (await profileFor(code)) throw new Fail(`${code} already has an account. Use “Set new password” instead.`);
  const name = String(b.name ?? '').trim();
  const phone = String(b.phone ?? '').replace(/\D/g, '');
  if (name.length < 2) throw new Fail('Enter the staff member’s name.');
  if (phone && !/^[6-9]\d{9}$/.test(phone)) throw new Fail('Enter a valid 10-digit mobile number, or leave it empty.');
  const recovery = String(b.recovery_email ?? '').trim().toLowerCase();
  if (recovery && !EMAIL_RE.test(recovery)) throw new Fail('Enter a valid recovery email, or leave it empty.');
  if (recovery.endsWith(`@${STAFF_DOMAIN}`)) throw new Fail('Use a real email address for recovery.');
  const password = checkPassword(b.password);
  const email = recovery || internalEmail(code);
  const { data: created, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, app_metadata: { lw_staff: true, staff_code: code }, user_metadata: { full_name: name },
  });
  if (error || !created.user) throw new Fail(/already/i.test(error?.message ?? '') ? 'That recovery email is already used by another account.' : 'Could not create the account. Please try again.');
  const uid = created.user.id;
  try {
    const link = s.kind === 'manager' ? { role: 'manager', manager_id: s.id } : { role: 'employee', employee_id: s.id };
    const up = await admin.from('profiles').update({ ...link, staff_code: code, full_name: name, phone: phone || null, email, email_verified: true, is_active: true, customer_id: null }).eq('id', uid);
    if (up.error) throw up.error;
    const table = s.kind === 'manager' ? 'managers' : 'employees';
    const rec = await admin.from(table).update({ name, phone, email: recovery || null, ...(s.kind === 'employee' ? { status: 'active' } : {}) }).eq('id', s.id);
    if (rec.error) throw rec.error;
  } catch (e) {
    await admin.auth.admin.deleteUser(uid);
    throw new Fail('Could not finish setting up the account. Nothing was saved.');
  }
  await log(actor, 'activated staff account', code);
  return { ok: true };
}

async function setPassword(actor: string, b: Record<string, unknown>) {
  const code = String(b.code ?? '').toUpperCase();
  await slot(code);
  const p = await profileFor(code);
  if (!p) throw new Fail(`${code} has no account yet. Activate it first.`);
  const password = checkPassword(b.password);
  const { error } = await admin.auth.admin.updateUserById(p.id, { password });
  if (error) throw new Fail('Could not change the password. Please try again.');
  await admin.rpc('staff_revoke_sessions', { p_user: p.id });   // signed-in devices must log in again
  await log(actor, 'reset staff password', code);
  return { ok: true };
}

/** The person lost the phone: the codes are switched off, and every device must log in again. */
async function resetTwoStep(actor: string, b: Record<string, unknown>) {
  const code = String(b.code ?? '').toUpperCase();
  await slot(code);
  const p = await profileFor(code);
  if (!p) throw new Fail(`${code} has no account yet.`);
  const { data, error } = await admin.auth.admin.mfa.listFactors({ userId: p.id });
  if (error) throw new Fail('Could not switch it off. Please try again.');
  for (const f of data.factors) {
    const r = await admin.auth.admin.mfa.deleteFactor({ id: f.id, userId: p.id });
    if (r.error) throw new Fail('Could not switch it off. Please try again.');
  }
  await admin.rpc('staff_revoke_sessions', { p_user: p.id });
  await log(actor, 'switched off two-step login', code);
  return { ok: true };
}

async function setActive(actor: string, b: Record<string, unknown>, active: boolean) {
  const code = String(b.code ?? '').toUpperCase();
  await slot(code);
  const p = await profileFor(code);
  if (!p) throw new Fail(`${code} has no account yet.`);
  // the database trigger on profiles.is_active blocks sign-in, ends every session and updates the employee status
  const { error } = await admin.from('profiles').update({ is_active: active }).eq('id', p.id);
  if (error) throw new Fail('Could not update the account. Please try again.');
  await log(actor, active ? 'reactivated staff account' : 'deactivated staff account', code);
  return { ok: true };
}

async function update(actor: string, b: Record<string, unknown>) {
  const code = String(b.code ?? '').toUpperCase();
  const s = await slot(code);
  const name = String(b.name ?? '').trim();
  const phone = String(b.phone ?? '').replace(/\D/g, '');
  if (name.length < 2) throw new Fail('Enter the staff member’s name.');
  if (phone && !/^[6-9]\d{9}$/.test(phone)) throw new Fail('Enter a valid 10-digit mobile number, or leave it empty.');
  const table = s.kind === 'manager' ? 'managers' : 'employees';
  const p = await profileFor(code);
  const patch: Record<string, unknown> = { name, phone };
  if (b.recovery_email !== undefined && p) {
    const recovery = String(b.recovery_email ?? '').trim().toLowerCase();
    if (recovery && (!EMAIL_RE.test(recovery) || recovery.endsWith(`@${STAFF_DOMAIN}`))) throw new Fail('Enter a valid recovery email, or leave it empty.');
    const { data: cur } = await admin.auth.admin.getUserById(p.id);
    const current = cur.user?.email ?? '';
    const isInternal = current.endsWith(`@${STAFF_DOMAIN}`);
    // only touch the sign-in address when the recovery email actually changes
    if ((recovery && recovery !== current) || (!recovery && !isInternal)) {
      const email = recovery || internalEmail(code);
      const { error } = await admin.auth.admin.updateUserById(p.id, { email, email_confirm: true });
      if (error) throw new Fail(/already/i.test(error.message) ? 'That email is already used by another account.' : 'Could not update the email.');
      await admin.from('profiles').update({ email }).eq('id', p.id);
    }
    patch.email = recovery || null;
  }
  await admin.from(table).update(patch).eq('id', s.id);
  if (p) await admin.from('profiles').update({ full_name: name, phone: phone || null }).eq('id', p.id);
  await log(actor, 'updated staff details', code);
  return { ok: true };
}

async function addSlot(actor: string, b: Record<string, unknown>) {
  const kind = b.kind === 'manager' ? 'manager' : 'employee';
  if (kind === 'manager') {
    const { data } = await admin.from('managers').select('code').not('code', 'is', null);
    const n = Math.max(0, ...(data ?? []).map((x) => Number(String(x.code).slice(4)))) + 1;
    const code = `MGR-${String(n).padStart(3, '0')}`;
    const { error } = await admin.from('managers').insert({ code, name: code, phone: '', location: 'Bawdikheda' });
    if (error) throw new Fail('Could not add the manager ID.');
    await log(actor, 'added staff ID', code);
    return { ok: true, code };
  }
  const { data } = await admin.from('employees').select('code').like('code', 'EMP-%');
  const n = Math.max(0, ...(data ?? []).map((x) => Number(String(x.code).slice(4)))) + 1;
  const code = `EMP-${String(n).padStart(3, '0')}`;
  const mgr = String(b.manager_code ?? 'MGR-001');
  const { data: m } = await admin.from('managers').select('id').eq('code', mgr).maybeSingle();
  if (!m) throw new Fail('Choose the manager for this employee.');
  const { error } = await admin.from('employees').insert({ code, name: code, phone: '', location: 'Bawdikheda', manager_id: m.id, status: 'inactive' });
  if (error) throw new Fail('Could not add the employee ID.');
  await log(actor, 'added staff ID', code);
  return { ok: true, code };
}

async function handle(req: Request): Promise<Response> {
  if (foreign(req)) return json({ error: 'forbidden' }, 403);
  if (req.method === 'OPTIONS') return new Response('ok');
  if (req.method !== 'POST') return json({ error: 'not found' }, 404);
  const route = new URL(req.url).pathname.replace(/\/+$/, '').split('/').pop();
  try {
    const owner = await ownerFrom(req);
    const actor = owner.full_name ?? 'Owner';
    const body = route === 'list' ? {} : await req.json().catch(() => ({}));
    switch (route) {
      case 'list': return json(await list());
      case 'activate': return json(await activate(actor, body));
      case 'set-password': return json(await setPassword(actor, body));
      case 'deactivate': return json(await setActive(actor, body, false));
      case 'reactivate': return json(await setActive(actor, body, true));
      case 'update': return json(await update(actor, body));
      case 'add-slot': return json(await addSlot(actor, body));
      case 'reset-two-step': return json(await resetTwoStep(actor, body));
      default: return json({ error: 'not found' }, 404);
    }
  } catch (e) {
    if (e instanceof Fail) return json({ error: e.message }, e.status);
    console.error('staff-admin error', (e as Error).name);
    return json({ error: 'Something went wrong. Please try again.' }, 500);
  }
}
Deno.serve(async (req) => withCors(req, await handle(req)));
