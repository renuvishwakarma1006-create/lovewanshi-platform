/**
 * Owner → Staff accounts. The owner activates each fixed Staff ID (MGR-001,
 * EMP-001 … EMP-007), sets and resets passwords, and deactivates accounts.
 *
 * Everything goes through the `staff-admin` Edge Function, which checks that the
 * caller is the active owner and talks to Supabase Auth on the server. Passwords
 * are typed here, sent once over HTTPS and hashed by Supabase Auth; they are never
 * stored, listed or shown again, and the form is cleared as soon as it is sent.
 */
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { KeyRound, Loader2, Pencil, Power, RefreshCw, ShieldCheck, UserMinus, UserPlus } from 'lucide-react';
import { useStore } from '@/store/AppStore';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { Badge, Button, Card, Field, Input, Modal, Select } from '@/components/ui';
import { TableWrap } from '@/components/dashboard/modules/common';
import { RemoveEmployeeModal } from '@/components/dashboard/modules/Team';
import { LOCATIONS } from '@/data/catalog';
import { api } from '@/services/live';
import type { Employee } from '@/types';
import { FormError, PasswordInput } from '@/pages/auth/live/authKit';
import { SUPABASE_KEY, SUPABASE_URL, supabase } from '@/lib/supabase';

interface StaffRow {
  code: string; kind: 'owner' | 'manager' | 'employee'; name: string | null; phone: string | null; status?: string;
  has_account: boolean; active?: boolean; recovery_email?: string | null; last_sign_in_at?: string | null;
}
type Dialog = { mode: 'activate' | 'password' | 'edit'; row: StaffRow } | null;

async function staffAdmin<T = { ok: boolean }>(route: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Please sign in again.');
  const r = await fetch(`${SUPABASE_URL}/functions/v1/staff-admin/${route}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` }, body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j as { error?: string }).error ?? 'Something went wrong. Please try again.');
  return j as T;
}

const PW_RULE = 'At least 10 characters, with letters and at least one number.';
const pwProblem = (p: string, c: string) => (p.length < 10 ? 'Use at least 10 characters.' : !/[A-Za-z]/.test(p) || !/\d/.test(p) ? 'Use letters and at least one number.' : p.length > 72 ? 'Use at most 72 characters.' : p !== c ? 'The passwords do not match.' : '');

export default function StaffAccounts() {
  const { state, toast, reload } = useStore();
  const [params, setParams] = useSearchParams();
  const adding = params.get('add') === 'employee' || params.get('add') === 'manager' ? (params.get('add') as 'employee' | 'manager') : null;
  const [leaving, setLeaving] = useState<Employee | null>(null);
  const [rows, setRows] = useState<StaffRow[] | null>(null);
  const [loadErr, setLoadErr] = useState('');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busyCode, setBusyCode] = useState('');

  const load = useCallback(async () => {
    setLoadErr('');
    try { setRows((await staffAdmin<{ staff: StaffRow[] }>('list')).staff); } catch (e) { setLoadErr((e as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const toggle = async (row: StaffRow) => {
    const off = row.active !== false;
    if (off && !window.confirm(`Deactivate ${row.code}${row.name && row.name !== row.code ? ` (${row.name})` : ''}? They will be signed out on every device and cannot log in until you reactivate the account.`)) return;
    setBusyCode(row.code);
    try {
      await staffAdmin(off ? 'deactivate' : 'reactivate', { code: row.code });
      setRows((rs) => rs?.map((r) => (r.code === row.code ? { ...r, active: !off } : r)) ?? rs);
      toast(off ? `${row.code} deactivated and signed out` : `${row.code} reactivated`); void load(); void reload();
    }
    catch (e) { toast((e as Error).message, 'error'); }
    setBusyCode('');
  };

  const people = rows?.filter((r) => r.kind !== 'owner') ?? [];
  const activeCount = people.filter((r) => r.has_account && r.active).length;

  return (
    <>
      <PageHeader title="Staff accounts" sub="Activate staff IDs, set passwords and control who can sign in"
        actions={<><Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => void load()}>Refresh</Button><Button variant="gold" icon={<UserPlus size={15} />} onClick={() => setParams({ add: 'employee' })}>Add employee</Button></>} />
      <Card className="mb-5">
        <div className="flex flex-col gap-2 text-sm text-ink-soft sm:flex-row sm:items-start sm:gap-3">
          <ShieldCheck size={18} className="mt-0.5 shrink-0 text-navy-700" />
          <div>
            <p>Staff sign in at <b className="text-ink">/staff-login</b> with their Staff ID and the password you set. Passwords are encrypted by Supabase Auth — nobody, including you, can view an existing password. If someone forgets theirs, set a new one here.</p>
            <p className="mt-1">Deactivating an account signs it out everywhere immediately. Staff IDs are permanent and cannot be reassigned.</p>
          </div>
        </div>
      </Card>
      {loadErr && <div className="mb-5"><FormError text={loadErr} /></div>}
      {!rows && !loadErr && <div className="flex justify-center py-16"><Loader2 className="animate-spin text-navy-700" /></div>}
      {rows && (
        <TableWrap footer={<p className="px-4 py-3 text-xs text-ink-faint">{activeCount} of {people.length} manager and employee accounts active</p>}>
          <table className="table-x min-w-[760px]">
            <thead><tr><th>Staff ID</th><th>Name</th><th>Role</th><th>Account</th><th>Last sign-in</th><th className="text-right">Actions</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.code}>
                  <td className="font-semibold text-ink" data-no-translate>{r.code}</td>
                  <td>{r.has_account || (r.name && r.name !== r.code) ? <span data-no-translate>{r.name}</span> : <span className="text-ink-faint">Not set up</span>}{r.phone ? <span className="block text-xs text-ink-faint" data-no-translate>{r.phone}</span> : null}</td>
                  <td className="capitalize">{r.kind}</td>
                  <td>{!r.has_account ? <Badge tone="gray">No account yet</Badge> : r.active ? <Badge tone="green" dot>Active</Badge> : <Badge tone="red" dot>Deactivated</Badge>}</td>
                  <td className="text-xs text-ink-soft">{r.last_sign_in_at ? new Date(r.last_sign_in_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}</td>
                  <td>
                    {r.kind === 'owner' ? <p className="text-right text-xs text-ink-faint">Your account · change your password in My profile</p> : (
                      <div className="flex flex-wrap justify-end gap-2">
                        {!r.has_account ? (
                          <Button size="sm" variant="gold" icon={<UserPlus size={14} />} onClick={() => setDialog({ mode: 'activate', row: r })}>Activate</Button>
                        ) : (
                          <>
                            <Button size="sm" variant="outline" icon={<KeyRound size={14} />} onClick={() => setDialog({ mode: 'password', row: r })}>Set new password</Button>
                            <Button size="sm" variant="outline" icon={<Pencil size={14} />} onClick={() => setDialog({ mode: 'edit', row: r })}>Edit</Button>
                            <Button size="sm" variant="outline" className={r.active ? 'text-red-600' : ''} disabled={busyCode === r.code} icon={busyCode === r.code ? <Loader2 size={14} className="animate-spin" /> : <Power size={14} />} onClick={() => void toggle(r)}>{r.active ? 'Deactivate' : 'Reactivate'}</Button>
                            {r.kind === 'employee' && r.active && state.employees.some((e) => e.code === r.code) && <Button size="sm" variant="outline" className="text-red-600" icon={<UserMinus size={14} />} onClick={() => setLeaving(state.employees.find((e) => e.code === r.code)!)}>Remove</Button>}
                          </>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
      {leaving && <RemoveEmployeeModal e={leaving} onClose={() => { setLeaving(null); void load(); }} />}
      {adding && rows && <AddStaffDialog kind={adding} rows={rows} onClose={() => setParams({}, { replace: true })} onDone={(msg) => { setParams({}, { replace: true }); toast(msg); void load(); void reload(); }} />}
      {dialog && <StaffDialog dialog={dialog} onClose={() => setDialog(null)} onDone={(msg, patch) => {
        setDialog(null);
        if (patch) setRows((rs) => rs?.map((r) => (r.code === dialog.row.code ? { ...r, ...patch } : r)) ?? rs);
        toast(msg); void load(); void reload();
      }} />}
    </>
  );
}

function StaffDialog({ dialog, onClose, onDone }: { dialog: NonNullable<Dialog>; onClose: () => void; onDone: (msg: string, patch?: Partial<StaffRow>) => void }) {
  const { mode, row } = dialog;
  const [name, setName] = useState(row.name && row.name !== row.code ? row.name : '');
  const [phone, setPhone] = useState(row.phone ?? '');
  const [recovery, setRecovery] = useState(row.recovery_email ?? '');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const needsPw = mode !== 'edit';
  const needsDetails = mode !== 'password';

  const submit = async () => {
    setErr('');
    if (needsDetails && name.trim().length < 2) return setErr('Enter the staff member’s name.');
    if (needsDetails && phone.replace(/\D/g, '') && !/^[6-9]\d{9}$/.test(phone.replace(/\D/g, ''))) return setErr('Enter a valid 10-digit mobile number, or leave it empty.');
    if (needsPw) { const p = pwProblem(pw, pw2); if (p) return setErr(p); }
    setBusy(true);
    try {
      if (mode === 'activate') await staffAdmin('activate', { code: row.code, name: name.trim(), phone, recovery_email: recovery.trim(), password: pw });
      if (mode === 'password') await staffAdmin('set-password', { code: row.code, password: pw });
      if (mode === 'edit') await staffAdmin('update', { code: row.code, name: name.trim(), phone, recovery_email: recovery.trim() });
      setPw(''); setPw2('');
      const details = { name: name.trim(), phone: phone.replace(/\D/g, '') || null, recovery_email: recovery.trim() || null };
      onDone(mode === 'activate' ? `${row.code} is active — share the password with them in person` : mode === 'password' ? `New password set for ${row.code}; their other sessions were signed out` : `${row.code} updated`,
        mode === 'activate' ? { ...details, has_account: true, active: true } : mode === 'edit' ? details : undefined);
    } catch (e) { setErr((e as Error).message); setPw(''); setPw2(''); } finally { setBusy(false); }
  };

  const title = mode === 'activate' ? `Activate ${row.code}` : mode === 'password' ? `Set a new password for ${row.code}` : `Edit ${row.code}`;
  return (
    <Modal open onClose={() => { setPw(''); setPw2(''); onClose(); }} title={title}
      subtitle={mode === 'password' ? 'The old password stops working immediately and the account is signed out on every device.' : `${row.kind === 'manager' ? 'Manager' : 'Employee'} account`}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="gold" disabled={busy} icon={busy ? <Loader2 size={15} className="animate-spin" /> : undefined} onClick={() => void submit()}>{mode === 'activate' ? 'Create account' : mode === 'password' ? 'Save password' : 'Save changes'}</Button></>}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }} autoComplete="off">
        {needsDetails && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" required><Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" /></Field>
            <Field label="Mobile number"><Input value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d\s]/g, ''))} inputMode="tel" autoComplete="off" placeholder="98XXX XXXXX" /></Field>
          </div>
        )}
        {needsDetails && (
          <Field label="Recovery email (optional)" hint="Only needed if this person should be able to reset their own password by email. Without it, you reset their password here.">
            <Input type="email" value={recovery} onChange={(e) => setRecovery(e.target.value)} autoComplete="off" placeholder="name@gmail.com" />
          </Field>
        )}
        {needsPw && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Password" hint={PW_RULE}><PasswordInput value={pw} onChange={setPw} autoComplete="new-password" showMeter /></Field>
            <Field label="Confirm password"><PasswordInput value={pw2} onChange={setPw2} autoComplete="new-password" /></Field>
          </div>
        )}
        <FormError text={err} />
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

/**
 * A new person: the next free Staff ID is used, or a new one is made, and the account is opened in the same step.
 * If opening fails, the ID stays free and the next try uses it again.
 */
function AddStaffDialog({ kind: first, rows, onClose, onDone }: { kind: 'employee' | 'manager'; rows: StaffRow[]; onClose: () => void; onDone: (msg: string) => void }) {
  const { state } = useStore();
  const [kind, setKind] = useState(first);
  const managers = state.managers.filter((m) => m.code);
  const [v, setV] = useState({ name: '', phone: '', recovery: '', location: LOCATIONS[0] as string, designation: '', manager: managers[0]?.code ?? '' });
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [made, setMade] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const put = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));
  const free = rows.find((r) => r.kind === kind && !r.has_account)?.code;
  const submit = async () => {
    setErr('');
    const phone = v.phone.replace(/\D/g, '');
    if (v.name.trim().length < 2) return setErr('Enter the staff member’s name.');
    if (phone && !/^[6-9]\d{9}$/.test(phone)) return setErr('Enter a valid 10-digit mobile number, or leave it empty.');
    if (kind === 'employee' && !v.manager) return setErr('Choose the manager for this employee.');
    const p = pwProblem(pw, pw2); if (p) return setErr(p);
    setBusy(true);
    try {
      const code = made || free || (await staffAdmin<{ code: string }>('add-slot', { kind, manager_code: v.manager })).code;
      setMade(code);
      await staffAdmin('activate', { code, name: v.name.trim(), phone, recovery_email: v.recovery.trim(), password: pw });
      setPw(''); setPw2('');
      const mgr = managers.find((m) => m.code === v.manager);
      // the account works already; if only this small step fails, the owner is told what to check
      const extra = await api.update(kind === 'manager' ? 'managers' : 'employees', code, { location: v.location, ...(v.designation.trim() ? { designation: v.designation.trim().slice(0, 80) } : {}), ...(kind === 'employee' && mgr ? { manager_id: mgr.id } : {}) }, 'code').then(() => true, () => false);
      onDone(extra ? `${code} is active — share the password with them in person` : `${code} is active, but the manager and location could not be saved. Please check the profile.`);
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} size="lg" title={kind === 'manager' ? 'Add manager' : 'Add employee'} subtitle={made || free ? `Staff ID ${made || free}` : 'A new Staff ID is made for them'}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="gold" disabled={busy} icon={busy ? <Loader2 size={15} className="animate-spin" /> : undefined} onClick={() => void submit()}>Create account</Button></>}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void submit(); }} autoComplete="off">
        <Field label="Role"><Select value={kind} disabled={!!made} onChange={(e) => setKind(e.target.value as 'employee')}><option value="employee">Employee</option><option value="manager">Manager</option></Select></Field>
        {kind === 'employee' && <Field label="Manager" required><Select value={v.manager} onChange={put('manager')}>{managers.map((m) => <option key={m.id} value={m.code}>{m.name} · {m.code}</option>)}</Select></Field>}
        <Field label="Full name" required className={kind === 'manager' ? undefined : 'sm:col-span-2'}><Input value={v.name} onChange={put('name')} maxLength={100} autoComplete="off" /></Field>
        <Field label="Mobile number"><Input value={v.phone} onChange={(e) => setV((s) => ({ ...s, phone: e.target.value.replace(/[^\d\s]/g, '') }))} inputMode="tel" autoComplete="off" placeholder="98XXX XXXXX" /></Field>
        <Field label="Work location"><Select value={v.location} onChange={put('location')}>{LOCATIONS.map((l) => <option key={l}>{l}</option>)}</Select></Field>
        <Field label="Job title (optional)"><Input value={v.designation} onChange={put('designation')} maxLength={80} autoComplete="off" /></Field>
        <Field label="Recovery email (optional)" hint="Only needed if this person should reset their own password by email"><Input type="email" value={v.recovery} onChange={put('recovery')} autoComplete="off" placeholder="name@gmail.com" /></Field>
        <Field label="Password" hint={PW_RULE}><PasswordInput value={pw} onChange={setPw} autoComplete="new-password" showMeter /></Field>
        <Field label="Confirm password"><PasswordInput value={pw2} onChange={setPw2} autoComplete="new-password" /></Field>
        <div className="sm:col-span-2"><FormError text={err} /></div>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
