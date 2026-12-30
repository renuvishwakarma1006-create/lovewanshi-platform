/** The button “Deleted” of a list: what was taken out, by whom, and the way back. The database shows only what the person may bring back. */
import { useState } from 'react';
import { Trash2, Undo2 } from 'lucide-react';
import { Button, Modal } from '@/components/ui';
import { useStore } from '@/store/AppStore';
import { useAsync } from '@/services/serviceCentre';
import { api, type DeletedKind } from '@/services/live';
import { fmtDate } from '@/lib/date';

const TITLE: Record<DeletedKind, string> = { customer: 'Deleted customers', sale: 'Deleted sales', follow_up: 'Deleted reminders', service_booking: 'Deleted service bookings' };

export function DeletedButton({ kind, onChanged }: { kind: DeletedKind; onChanged?: () => void }) {
  const [open, setOpen] = useState(false);
  return <><Button variant="outline" icon={<Trash2 size={15} />} onClick={() => setOpen(true)}>Deleted</Button>{open && <DeletedModal kind={kind} onClose={() => setOpen(false)} onChanged={onChanged} />}</>;
}

function DeletedModal({ kind, onClose, onChanged }: { kind: DeletedKind; onClose: () => void; onChanged?: () => void }) {
  const { actions } = useStore();
  const list = useAsync(() => api.deletedItems(kind), [kind]);
  const [busy, setBusy] = useState(''); const [err, setErr] = useState('');
  const back = async (id: string) => { setBusy(id); setErr(''); try { await actions.restoreItem(id); onChanged?.(); await list.reload(); } catch (e) { setErr((e as Error).message); } finally { setBusy(''); } };
  return (
    <Modal open onClose={onClose} size="lg" title={TITLE[kind]} subtitle="They can be brought back with everything that belongs to them">
      {err && <p role="alert" className="mb-3 text-sm text-red-600">{err}</p>}
      {!list.data ? <p className="py-6 text-center text-sm text-ink-faint">{list.error ?? 'Loading…'}</p> : list.data.length === 0 ? <p className="py-6 text-center text-sm text-ink-faint">Nothing was deleted.</p> : (
        <ul className="divide-y divide-line">{list.data.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="text-sm font-semibold" data-no-translate>{r.label}</p>
            <p className="text-xs text-ink-soft"><span data-no-translate>{r.deleted_by_name}</span> · {fmtDate(r.deleted_at)}</p></div>
            <Button size="sm" variant="outline" disabled={!!busy} icon={<Undo2 size={13} />} onClick={() => void back(r.id)}>Bring back</Button></li>
        ))}</ul>
      )}
    </Modal>
  );
}
