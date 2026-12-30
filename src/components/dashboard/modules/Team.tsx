/** Owner: an employee leaves. Their clients and open work go to someone else first, then the login is closed. Nothing is deleted. */
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { Employee } from '@/types';
import { useStore, type DataState } from '@/store/AppStore';
import { Button, Field, InfoNote, Modal, Select } from '@/components/ui';
import { askDelete } from '@/components/ui/AskDelete';

export const clientsOf = (s: DataState, id: string) => s.customers.filter((c) => c.employeeId === id);
export function openWorkOf(s: DataState, id: string) {
  return {
    clients: clientsOf(s, id).length,
    enquiries: s.enquiries.filter((e) => e.employeeId === id && !['converted', 'lost'].includes(e.status)).length,
    reminders: s.followUps.filter((f) => f.employeeId === id && f.status !== 'completed').length,
    other: s.financeLeads.filter((f) => f.employeeId === id && !['rejected', 'disbursed', 'closed'].includes(f.status)).length + s.serviceRequests.filter((r) => r.employeeId === id && !['completed', 'cancelled'].includes(r.status)).length
      + s.goldLeads.filter((g) => g.employeeId === id && !['disbursed', 'closed'].includes(g.status)).length,
  };
}

export function RemoveEmployeeModal({ e, onClose }: { e: Employee; onClose: () => void }) {
  const { state, actions } = useStore();
  const w = openWorkOf(state, e.id);
  const total = w.clients + w.enquiries + w.reminders + w.other;
  const others = state.employees.filter((x) => x.id !== e.id && x.status !== 'inactive');
  const [to, setTo] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (total > 0 && !to) return setErr('Choose who takes over the clients');
    if (!(await askDelete({ what: '', name: `${e.name} · ${e.code}`, onlyLast: true, lastText: 'They are signed out at once. You can bring them back later.', yes: 'Yes, remove' }))) return;
    setBusy(true); setErr('');
    try { await actions.removeEmployee(e.id, to || undefined); onClose(); } catch (x) { setErr((x as Error).message); setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={`Remove ${e.name}?`} subtitle={e.code}
      footer={<><Button variant="outline" onClick={onClose}>Keep employee</Button><Button variant="navy" disabled={busy || (total > 0 && !others.length)} icon={busy ? <Loader2 size={15} className="animate-spin" /> : undefined} onClick={() => void go()}>Remove employee</Button></>}>
      <div className="grid gap-4">
        <ul className="grid grid-cols-2 gap-2 text-center text-sm sm:grid-cols-4">
          {([['Clients', w.clients], ['Open enquiries', w.enquiries], ['Open reminders', w.reminders], ['Other open work', w.other]] as const).map(([l, n]) => <li key={l} className="rounded-xl bg-brand-ivory py-2.5"><b className="block font-display text-lg">{n}</b><span className="text-xs text-ink-faint">{l}</span></li>)}
        </ul>
        {total > 0 && (others.length
          ? <Field label="Give their clients and open work to" error={err || undefined} required><Select value={to} invalid={!!err} onChange={(x) => { setTo(x.target.value); setErr(''); }}><option value="" disabled>Choose an employee</option>{others.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.code}</option>)}</Select></Field>
          : <p role="alert" className="text-sm text-red-600">There is no other working employee. Add one first, so these clients are not lost.</p>)}
        <InfoNote>They are signed out at once and cannot log in any more. Their past work stays in the reports, and you can bring them back later.</InfoNote>
        {err && !total && <p role="alert" className="text-sm text-red-600">{err}</p>}
      </div>
    </Modal>
  );
}
