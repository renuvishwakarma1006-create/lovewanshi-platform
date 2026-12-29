/** Forms for staff accounts: used by the owner (Staff accounts) and by managers for their own team (My team). */
import { useState } from 'react';
import { Loader2, Plus } from 'lucide-react';
import { useStore } from '@/store/AppStore';
import { Button, Field, Input, Modal, PlaceInput, Select } from '@/components/ui';
import { LOCATIONS } from '@/data/catalog';
import { api } from '@/services/live';
import type { Employee } from '@/types';
import { leadOf, teamManagers, teams } from '@/lib/team';
import { FormError, PasswordInput } from '@/pages/auth/live/authKit';
import { staffAdmin } from '@/services/staffAdmin';

export interface StaffRow {
  code: string; kind: 'owner' | 'manager' | 'employee'; name: string | null; phone: string | null; status?: string;
  has_account: boolean; active?: boolean; recovery_email?: string | null; last_sign_in_at?: string | null;
}
export type StaffDialogState = { mode: 'activate' | 'password' | 'edit'; row: StaffRow } | null;

const PW_RULE = 'At least 10 characters, with letters and at least one number.';
const pwProblem = (p: string, c: string) => (p.length < 10 ? 'Use at least 10 characters.' : !/[A-Za-z]/.test(p) || !/\d/.test(p) ? 'Use letters and at least one number.' : p.length > 72 ? 'Use at most 72 characters.' : p !== c ? 'The passwords do not match.' : '');

/** Activate a Staff ID, set a new password, or edit the details. */
export function StaffDialog({ dialog, onClose, onDone }: { dialog: NonNullable<StaffDialogState>; onClose: () => void; onDone: (msg: string, patch?: Partial<StaffRow>) => void }) {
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
 * If opening fails, the ID stays free and the next try uses it again. A new manager gets a team in the same form; a manager
 * adds employees only to the own team, so the form is shorter for them.
 */
export function AddStaffDialog({ kind: first, rows, onClose, onDone }: { kind: 'employee' | 'manager'; rows: StaffRow[]; onClose: () => void; onDone: (msg: string) => void }) {
  const { state, actions } = useStore();
  const byManager = state.session?.role === 'manager';
  const [kind, setKind] = useState(first);
  const managers = state.managers.filter((m) => m.code);
  const [v, setV] = useState({ name: '', phone: '', recovery: '', location: LOCATIONS[0], designation: '', manager: managers[0]?.code ?? '', team: '' });
  const [people, setPeople] = useState<string[]>([]);
  const working = state.employees.filter((e) => e.status !== 'inactive');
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
    if (kind === 'employee' && !byManager && !v.manager) return setErr('Choose the manager for this employee.');
    const p = pwProblem(pw, pw2); if (p) return setErr(p);
    setBusy(true);
    try {
      const code = made || free || (await staffAdmin<{ code: string }>('add-slot', { kind, manager_code: v.manager })).code;
      setMade(code);
      await staffAdmin('activate', { code, name: v.name.trim(), phone, recovery_email: v.recovery.trim(), password: pw, ...(kind === 'employee' && !byManager ? { manager_code: v.manager } : {}) });
      setPw(''); setPw2('');
      const mgr = managers.find((m) => m.code === v.manager);
      // the account works already; if only this small step fails, the owner is told what to check
      const extra = await api.update(kind === 'manager' ? 'managers' : 'employees', code, { location: v.location, ...(v.designation.trim() ? { designation: v.designation.trim().slice(0, 80) } : {}), ...(kind === 'employee' && mgr && !byManager ? { manager_id: mgr.id } : {}), ...(kind === 'manager' && v.team ? { team_with: v.team } : {}) }, 'code').then(() => true, () => false);
      if (kind === 'manager' && !v.team && people.length) await actions.moveToTeam({ code }, people).catch(() => undefined); // says itself what went wrong
      onDone(extra ? `${code} is active — share the password with them in person` : `${code} is active, but the team and location could not be saved. Please check the profile.`);
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} size="lg" title={kind === 'manager' ? 'Add manager' : 'Add employee'} subtitle={made || free ? `Staff ID ${made || free}` : 'A new Staff ID is made for them'}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="gold" disabled={busy} icon={busy ? <Loader2 size={15} className="animate-spin" /> : undefined} onClick={() => void submit()}>Create account</Button></>}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void submit(); }} autoComplete="off">
        {!byManager && <Field label="Role"><Select value={kind} disabled={!!made} onChange={(e) => setKind(e.target.value as 'employee')}><option value="employee">Employee</option><option value="manager">Manager</option></Select></Field>}
        {kind === 'employee' && !byManager && <Field label="Manager" required><Select value={v.manager} onChange={put('manager')}>{managers.map((m) => <option key={m.id} value={m.code}>{m.name} · {m.code}</option>)}</Select></Field>}
        {kind === 'manager' && <Field label="Team"><Select value={v.team} onChange={put('team')}><option value="">Their own team</option>{teams(managers).map((t) => <option key={t[0].id} value={leadOf(t[0])}>{`Same team as ${t.map((m) => m.name).join(', ')}`}</option>)}</Select></Field>}
        <Field label="Full name" required className="sm:col-span-2"><Input value={v.name} onChange={put('name')} maxLength={100} autoComplete="off" /></Field>
        <Field label="Mobile number"><Input value={v.phone} onChange={(e) => setV((s) => ({ ...s, phone: e.target.value.replace(/[^\d\s]/g, '') }))} inputMode="tel" autoComplete="off" placeholder="98XXX XXXXX" /></Field>
        <Field label="Work location"><PlaceInput value={v.location} onChange={put('location')} /></Field>
        <Field label="Job title (optional)"><Input value={v.designation} onChange={put('designation')} maxLength={80} autoComplete="off" /></Field>
        {!byManager && <Field label="Recovery email (optional)" hint="Only needed if this person should reset their own password by email"><Input type="email" value={v.recovery} onChange={put('recovery')} autoComplete="off" placeholder="name@gmail.com" /></Field>}
        {kind === 'manager' && !v.team && working.length > 0 && (
          <fieldset className="sm:col-span-2"><legend className="mb-1.5 text-sm font-medium text-ink">Employees who move into this team (optional)</legend>
            <p className="mb-2 text-xs text-ink-faint">Their customers and open enquiries come with them. The manager can also add new employees later.</p>
            <TeamPicker people={working} chosen={people} onChange={setPeople} /></fieldset>)}
        <Field label="Password" hint={PW_RULE}><PasswordInput value={pw} onChange={setPw} autoComplete="new-password" showMeter /></Field>
        <Field label="Confirm password"><PasswordInput value={pw2} onChange={setPw2} autoComplete="new-password" /></Field>
        <div className="sm:col-span-2"><FormError text={err} /></div>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

/** Manager → My team: a new employee with the next Staff ID, for the own team. */
export function AddToMyTeam() {
  const { toast, reload } = useStore();
  const [rows, setRows] = useState<StaffRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const open = async () => { setBusy(true); try { setRows((await staffAdmin<{ staff: StaffRow[] }>('list')).staff); } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); } };
  return <>
    <Button variant="gold" disabled={busy} icon={busy ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} onClick={() => void open()}>Add employee</Button>
    {rows && <AddStaffDialog kind="employee" rows={rows} onClose={() => setRows(null)} onDone={(msg) => { setRows(null); toast(msg); void reload(); }} />}
  </>;
}

/** Employees to tick, each with the manager they have now. */
export function TeamPicker({ people, chosen, onChange }: { people: Employee[]; chosen: string[]; onChange: (ids: string[]) => void }) {
  const { state } = useStore();
  return (
    <ul className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2">{people.map((e) => (
      <li key={e.id}><label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-line px-3 py-2 text-sm hover:bg-brand-ivory">
        <input type="checkbox" className="h-4 w-4 shrink-0 accent-[#073B32]" checked={chosen.includes(e.id)} onChange={(x) => onChange(x.target.checked ? [...chosen, e.id] : chosen.filter((c) => c !== e.id))} />
        <span className="min-w-0"><span className="block truncate font-medium text-ink" data-no-translate>{e.name} · {e.code}</span>
          <span className="block truncate text-xs text-ink-faint">Now with <span data-no-translate>{teamManagers(state.managers, e.managerId).map((m) => m.name).join(', ')}</span></span></span></label></li>))}</ul>
  );
}
