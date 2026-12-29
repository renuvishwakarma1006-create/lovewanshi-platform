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
import { Badge, Button, Card } from '@/components/ui';
import { TableWrap } from '@/components/dashboard/modules/common';
import { RemoveEmployeeModal } from '@/components/dashboard/modules/Team';
import { AddStaffDialog, StaffDialog, type StaffDialogState, type StaffRow } from '@/components/dashboard/modules/StaffDialogs';
import type { Employee } from '@/types';
import { FormError } from '@/pages/auth/live/authKit';
import { staffAdmin } from '@/services/staffAdmin';

export default function StaffAccounts() {
  const { state, toast, reload } = useStore();
  const [params, setParams] = useSearchParams();
  const adding = params.get('add') === 'employee' || params.get('add') === 'manager' ? (params.get('add') as 'employee' | 'manager') : null;
  const [leaving, setLeaving] = useState<Employee | null>(null);
  const [rows, setRows] = useState<StaffRow[] | null>(null);
  const [loadErr, setLoadErr] = useState('');
  const [dialog, setDialog] = useState<StaffDialogState>(null);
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
        actions={<><Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => void load()}>Refresh</Button><Button variant="gold" icon={<UserPlus size={15} />} onClick={() => setParams({ add: 'employee' })}>Add employee</Button><Button variant="navy" icon={<UserPlus size={15} />} onClick={() => setParams({ add: 'manager' })}>Add manager</Button></>} />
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
