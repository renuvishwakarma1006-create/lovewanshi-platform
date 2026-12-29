/** Owner → Security: two-step login, who signs in with which Staff ID, and wrong passwords. */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, Loader2, RefreshCw, ShieldCheck, ShieldOff } from 'lucide-react';
import { useStore } from '@/store/AppStore';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { TableWrap } from '@/components/dashboard/modules/common';
import { TwoStepCard } from '@/components/dashboard/modules/TwoStep';
import { Badge, Button, Card, InfoNote, Modal } from '@/components/ui';
import { FormError } from '@/pages/auth/live/authKit';
import { securityOverview, staffAdmin, type SecurityStaff, type SignInTry } from '@/services/staffAdmin';
import { fmtDateTime } from '@/lib/date';
import { publicError } from '@/lib/errors';

const FACTS = [
  'Five wrong passwords pause a Staff ID for 15 minutes.',
  'Dashboards close by themselves: after 1 hour without use on a computer, after 12 hours on a phone.',
  'Nobody can read a password, not even you. You can only set a new one.',
  'Each manager and employee sees only their own team or customers. The database checks this, not only the screen.',
];

export default function Security() {
  const { toast } = useStore();
  const [data, setData] = useState<{ staff: SecurityStaff[]; recent: SignInTry[] } | null | undefined>(undefined);
  const [err, setErr] = useState('');
  const [reset, setReset] = useState<SecurityStaff | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setErr('');
    try { setData(await securityOverview()); } catch (e) { setErr(publicError(e, 'The sign-ins could not be loaded. Please try again.')); setData(null); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const nameOf = new Map((data?.staff ?? []).map((s) => [s.code, s.name]));
  const switchOff = async () => {
    setBusy(true);
    try { await staffAdmin('reset-two-step', { code: reset!.code }); toast('Two-step login is off for this person. They must log in again.'); setReset(null); await load(); } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader title="Security" sub="Who signs in to the dashboards, and how the accounts are protected"
        actions={<Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => void load()}>Refresh</Button>} />
      <div className="grid gap-5 xl:grid-cols-2">
        <TwoStepCard />
        <Card title="Always on">
          <ul className="space-y-2.5">{FACTS.map((f) => <li key={f} className="flex gap-2.5 text-sm text-ink-soft"><ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-700" /><span>{f}</span></li>)}</ul>
          <Link to="/app/owner/profile" className="btn btn-md btn-outline mt-5"><KeyRound size={15} />Change my password</Link>
        </Card>
      </div>

      {err && <div className="mt-5"><FormError text={err} /></div>}
      {data === undefined && <div className="flex justify-center py-16"><Loader2 className="animate-spin text-navy-700" /></div>}
      {data === null && !err && <InfoNote className="mt-5">The list of sign-ins is not available yet.</InfoNote>}
      {data && <>
        <h2 className="plain mb-3 mt-8 text-xl text-ink">Staff accounts</h2>
        <TableWrap>
          <table className="table-x min-w-[760px]">
            <thead><tr><th>Name</th><th>Staff ID</th><th>Two-step login</th><th>Last sign-in</th><th>Wrong passwords, 30 days</th><th /></tr></thead>
            <tbody>{data.staff.map((s) => (
              <tr key={s.code}>
                <td className="font-medium text-ink" data-no-translate>{s.name || s.code}</td>
                <td><span data-no-translate>{s.code}</span>{!s.active && <Badge tone="red" className="ml-2">Deactivated</Badge>}</td>
                <td>{s.two_step ? <Badge tone="green">On</Badge> : <Badge tone="gray">Off</Badge>}</td>
                <td className="text-sm">{s.last_login ? fmtDateTime(s.last_login) : '—'}</td>
                <td><span className="tabular-nums">{s.wrong_month}</span>{s.paused && <Badge tone="red" className="ml-2">Paused now</Badge>}</td>
                <td className="text-right">{s.two_step && s.role !== 'owner' && <Button size="sm" variant="outline" icon={<ShieldOff size={14} />} onClick={() => setReset(s)}>Lost phone</Button>}</td>
              </tr>))}</tbody>
          </table>
        </TableWrap>

        <h2 className="plain mb-1 mt-8 text-xl text-ink">Last sign-ins</h2>
        <p className="mb-3 text-sm text-ink-faint">The last 30 days, at most 60 entries. “New connection” is normal on mobile data; look closer when a wrong password comes with it.</p>
        <TableWrap>
          {!data.recent.length ? <p className="px-4 py-8 text-center text-sm text-ink-faint">Nobody has signed in yet.</p> : (
          <table className="table-x min-w-[640px]">
            <thead><tr><th>Name</th><th>Staff ID</th><th>When</th><th>Result</th><th>Connection</th></tr></thead>
            <tbody>{data.recent.map((r, i) => (
              <tr key={`${r.at}${i}`}>
                <td className="font-medium text-ink">{nameOf.has(r.code) ? <span data-no-translate>{nameOf.get(r.code) || r.code}</span> : <span className="text-ink-faint">Unknown Staff ID</span>}</td>
                <td data-no-translate>{r.code}</td>
                <td className="text-sm">{fmtDateTime(r.at)}</td>
                <td>{r.kind === 'forgot' ? <Badge tone="gray">Asked for a new password</Badge> : r.ok ? <Badge tone="green">Signed in</Badge> : <Badge tone="red">Wrong password</Badge>}</td>
                <td className="text-sm text-ink-soft">{r.known_place ? 'Used before' : 'New connection'}</td>
              </tr>))}</tbody>
          </table>)}
        </TableWrap>
      </>}

      {reset && <Modal open onClose={() => setReset(null)} title="Switch off two-step login?" subtitle={reset.name ?? reset.code}
        footer={<><Button variant="outline" onClick={() => setReset(null)}>Cancel</Button><Button variant="danger" disabled={busy} icon={busy ? <Loader2 size={15} className="animate-spin" /> : undefined} onClick={() => void switchOff()}>Switch off</Button></>}>
        <p className="text-sm text-ink-soft">Use this when the person lost the phone with the codes. They are logged out everywhere and can log in with Staff ID and password again. Ask them to set it up on the new phone.</p>
      </Modal>}
    </>
  );
}
