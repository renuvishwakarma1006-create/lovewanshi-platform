// Lovewanshi — staff account management for the owner, and for managers within their own team.
//
//   POST /staff-admin/list         → staff slots with account status (never passwords)
//   POST /staff-admin/activate     { code, name, phone, password, recovery_email?, manager_code? }
//   POST /staff-admin/set-password { code, password }
//   POST /staff-admin/deactivate   { code }
//   POST /staff-admin/reactivate   { code }
//   POST /staff-admin/update       { code, name, phone, recovery_email? }
//   POST /staff-admin/add-slot     { kind: 'employee' | 'manager' }
//   POST /staff-admin/reset-two-step { code }   → the person lost the phone with the codes
//
// The caller must be the active owner, or an active manager (checked from the database, not the request). A manager
// can use list, add-slot, activate, set-password and deactivate, only for employees of the own team.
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
type Caller = { id: string; role: 'owner' | 'manager'; name: string; managerId: string | null };
async function callerFrom(req: Request): Promise<Caller> {
  const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data } = await admin.auth.getUser(jwt);
  if (!data.user) throw new Fail('Please sign in again.', 401);
  if (!secondStepOk(data.user, jwt)) throw new Fail('Please sign in again and enter the code from your app.', 401);
  const { data: p } = await admin.from('profiles').select('id, role, is_active, full_name, manager_id').eq('id', data.user.id).maybeSingle();
  if (!p || !p.is_active || (p.role !== 'owner' && !(p.role === 'manager' && p.manager_id))) throw new Fail('Only the owner or a manager can manage staff accounts.', 403);
  return { id: p.id, role: p.role, name: p.full_name ?? (p.role === 'owner' ? 'Owner' : 'Manager'), managerId: p.manager_id };
}
/** The managers who manage the same team as this one (managers.team_with), the manager included. */
async function teamManagers(id: string): Promise<string[]> {
  const { data, error } = await admin.from('managers').select('id, team_with');
  const me = data?.find((m) => m.id === id);
  if (error || !me) throw new Fail('Could not read the team. Please try again.');
  return data!.filter((m) => (m.team_with ?? m.id) === (me.team_with ?? me.id)).map((m) => m.id as string);
}
/** The owner may work with every Staff ID, a manager only with employees of the own team. */
async function allowed(c: Caller, code: string) {
  if (c.role === 'owner') return;
  const { data: e } = code.startsWith('EMP') && CODE_RE.test(code) ? await admin.from('employees').select('manager_id').eq('code', code).maybeSingle() : { data: null };
  if (!e?.manager_id || !(await teamManagers(c.managerId!)).includes(e.manager_id)) throw new Fail('This employee is not in your team.', 403);
}
async function slot(code: string) {
  if (!CODE_RE.test(code)) throw new Fail('Unknown Staff ID.');
  if (code.startsWith('MGR')) {
    const { data } = await admin.from('managers').select('id, code, name').eq('code', code).maybeSingle();
    if (!data) throw new Fail('Unknown Staff ID.');
    return { kind: 'manager' as const, id: data.id as string, name: data.name as string };
  }
  const { data } = await admin.from('employees').select('id, code, name').eq('code', code).maybeSingle();
  if (!data) throw new Fail('Unknown Staff ID.');
  return { kind: 'employee' as const, id: data.id as string, name: data.name as string };
}
async function profileFor(code: string) {
  const { data } = await admin.from('profiles').select('id, role, is_active').eq('staff_code', code).maybeSingle();
  return data as { id: string; role: string; is_active: boolean } | null;
}
const log = (c: Caller, action: string, target: string) => admin.from('activity_logs').insert({ actor: c.name, actor_role: c.role, action, target });
/** Tells the managers of the team (the database copies it to both managers of a shared team) and, when a manager did it, the owner. */
async function tell(c: Caller, code: string, team: string, owner: string, body: string) {
  const { data: e } = await admin.from('employees').select('manager_id').eq('code', code).maybeSingle();
  const rows = [
    ...(e?.manager_id ? [{ recipient_role: 'manager', recipient_id: e.manager_id, title: team, body, kind: 'activity', link: '/app/manager/team' }] : []),
    ...(c.role === 'manager' ? [{ recipient_role: 'owner', recipient_id: null, title: owner, body: `${body} · by ${c.name}`, kind: 'activity', link: '/app/owner/staff' }] : []),
  ];
  for (const r of rows) await admin.from('notifications').insert(r); // a message that is not saved does not undo the work
}

async function list(c: Caller) {
  const team = c.role === 'manager' ? await teamManagers(c.managerId!) : null;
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
  if (team) return { staff: await Promise.all((e.data ?? []).filter((x) => team.includes(x.manager_id)).map(async (x) => ({ code: x.code, kind: 'employee', name: x.name, phone: x.phone, status: x.status, ...(await info(x.code)), recovery_email: null }))) };
  const owner = (p.data ?? []).find((x) => x.role === 'owner');
  const rows = [
    ...(owner ? [{ code: owner.staff_code, kind: 'owner', name: owner.full_name, phone: null, ...(await info(owner.staff_code)) }] : [{ code: 'OWN-001', kind: 'owner', name: null, phone: null, has_account: false }]),
    ...(await Promise.all((m.data ?? []).map(async (x) => ({ code: x.code, kind: 'manager', name: x.name, phone: x.phone, ...(await info(x.code)) })))),
    ...(await Promise.all((e.data ?? []).map(async (x) => ({ code: x.code, kind: 'employee', name: x.name, phone: x.phone, status: x.status, ...(await info(x.code)) })))),
  ];
  return { staff: rows };
}

async function activate(actor: Caller, b: Record<string, unknown>) {
  const code = String(b.code ?? '').toUpperCase();
  const s = await slot(code);
  await allowed(actor, code);
  if (await profileFor(code)) throw new Fail(`${code} already has an account. Use “Set new password” instead.`);
  const name = String(b.name ?? '').trim();
  const phone = String(b.phone ?? '').replace(/\D/g, '');
  if (name.length < 2) throw new Fail('Enter the staff member’s name.');
  if (phone && !/^[6-9]\d{9}$/.test(phone)) throw new Fail('Enter a valid 10-digit mobile number, or leave it empty.');
  const recovery = actor.role === 'owner' ? String(b.recovery_email ?? '').trim().toLowerCase() : ''; // only the owner opens the way by email
  if (recovery && !EMAIL_RE.test(recovery)) throw new Fail('Enter a valid recovery email, or leave it empty.');
  if (recovery.endsWith(`@${STAFF_DOMAIN}`)) throw new Fail('Use a real email address for recovery.');
  const password = checkPassword(b.password);
  // the owner chooses the manager in the same form, so the right team is told
  const { data: mgr } = actor.role === 'owner' && s.kind === 'employee' && b.manager_code ? await admin.from('managers').select('id').eq('code', String(b.manager_code)).maybeSingle() : { data: null };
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
    const rec = await admin.from(table).update({ name, phone, email: recovery || null, ...(s.kind === 'employee' ? { status: 'active' } : {}), ...(mgr ? { manager_id: mgr.id } : {}) }).eq('id', s.id);
    if (rec.error) throw rec.error;
  } catch (e) {
    await admin.auth.admin.deleteUser(uid);
    throw new Fail('Could not finish setting up the account. Nothing was saved.');
  }
  await log(actor, 'activated staff account', code);
  if (s.kind === 'employee') await tell(actor, code, 'New employee in your team', 'New employee added', `${code} · ${name}`);
  return { ok: true };
}

async function setPassword(actor: Caller, b: Record<string, unknown>) {
  const code = String(b.code ?? '').toUpperCase();
  await slot(code);
  await allowed(actor, code);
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
async function resetTwoStep(actor: Caller, b: Record<string, unknown>) {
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

async function setActive(actor: Caller, b: Record<string, unknown>, active: boolean) {
  const code = String(b.code ?? '').toUpperCase();
  const s = await slot(code);
  await allowed(actor, code);
  const p = await profileFor(code);
  if (!p) throw new Fail(`${code} has no account yet.`);
  // the database trigger on profiles.is_active blocks sign-in, ends every session and updates the employee status
  const { error } = await admin.from('profiles').update({ is_active: active }).eq('id', p.id);
  if (error) throw new Fail('Could not update the account. Please try again.');
  await log(actor, active ? 'reactivated staff account' : 'deactivated staff account', code);
  if (s.kind === 'employee') await tell(actor, code, active ? 'Employee is back in your team' : 'Employee removed from your team', active ? 'Employee is back' : 'Employee removed', `${code} · ${s.name}`);
  return { ok: true };
}

async function update(actor: Caller, b: Record<string, unknown>) {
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

/** The next free number. When two people add someone at the same moment, the second one gets the number after it. */
async function addSlot(actor: Caller, b: Record<string, unknown>) {
  const kind = b.kind === 'manager' ? 'manager' : 'employee';
  if (kind === 'manager' && actor.role !== 'owner') throw new Fail('Only the owner can add a manager.', 403);
  const [table, prefix] = kind === 'manager' ? ['managers', 'MGR'] : ['employees', 'EMP'];
  let row: Record<string, unknown> = { phone: '', location: 'Bawdikheda' };
  if (kind === 'employee') {
    const q = admin.from('managers').select('id');
    const { data: m } = await (actor.role === 'manager' ? q.eq('id', actor.managerId!) : q.eq('code', String(b.manager_code ?? 'MGR-001'))).maybeSingle();
    if (!m) throw new Fail('Choose the manager for this employee.');
    row = { ...row, manager_id: m.id, status: 'inactive' };
  }
  for (let i = 0; i < 4; i++) {
    const { data, error: unread } = await admin.from(table).select('code').like('code', `${prefix}-%`);
    if (unread) break;
    const code = `${prefix}-${String(Math.max(0, ...(data ?? []).map((x) => Number(String(x.code).slice(4)) || 0)) + 1).padStart(3, '0')}`;
    const { error } = await admin.from(table).insert({ ...row, code, name: code });
    if (!error) { await log(actor, 'added staff ID', code); return { ok: true, code }; }
    if (error.code !== '23505') break;
  }
  throw new Fail(kind === 'manager' ? 'Could not add the manager ID.' : 'Could not add the employee ID.');
}

async function handle(req: Request): Promise<Response> {
  if (foreign(req)) return json({ error: 'forbidden' }, 403);
  if (req.method === 'OPTIONS') return new Response('ok');
  if (req.method !== 'POST') return json({ error: 'not found' }, 404);
  const route = new URL(req.url).pathname.replace(/\/+$/, '').split('/').pop();
  try {
    const actor = await callerFrom(req);
    if (actor.role === 'manager' && !['list', 'activate', 'set-password', 'deactivate', 'add-slot'].includes(route ?? '')) throw new Fail('Only the owner can do this.', 403);
    const body = route === 'list' ? {} : await req.json().catch(() => ({}));
    switch (route) {
      case 'list': return json(await list(actor));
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
