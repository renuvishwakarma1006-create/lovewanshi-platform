/**
 * The question before anything is deleted. It is always asked twice:
 *   if (!(await askDelete({ what: 'Delete this customer?', name: 'Ram Sharma', text: '…' }))) return;
 * onlyLast: the first question was already asked in a form of its own (for example with a reason).
 */
import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button, Modal, Toggle } from './index';

export interface Question {
  what: string; name?: string; text?: string;
  /** It is kept and can be brought back; otherwise the second question says that it is gone for good. */
  kept?: boolean; onlyLast?: boolean;
  option?: { label: string; hint?: string };
  /** Other words for the second question (removing an employee). */
  lastText?: string; yes?: string;
}
export interface Answer { option: boolean }
type Open = Question & { answer: (a: Answer | null) => void };
let show: ((q: Open) => void) | null = null;

/** Resolves to null when the person keeps it. */
export const askDelete = (q: Question) => new Promise<Answer | null>((answer) => (show ? show({ ...q, answer }) : answer(null)));

export function AskDeleteHost() {
  const [q, setQ] = useState<Open | null>(null);
  const [last, setLast] = useState(false);
  const [ready, setReady] = useState(true);
  const [option, setOption] = useState(false);
  useEffect(() => { show = (x) => { setOption(false); setLast(!!x.onlyLast); setQ((old) => { old?.answer(null); return x; }); }; return () => { show = null; }; }, []);
  // a double tap on the first button must not answer the second question as well
  useEffect(() => { if (!last || !q) return; setReady(false); const t = setTimeout(() => setReady(true), 700); return () => clearTimeout(t); }, [last, q]);
  const close = (a: Answer | null) => { q?.answer(a); setQ(null); setLast(false); };
  useEffect(() => { // Escape closes this question, not the window behind it
    if (!q) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); q.answer(null); setQ(null); setLast(false); } };
    window.addEventListener('keydown', key, true); return () => window.removeEventListener('keydown', key, true);
  }, [q]);
  if (!q) return null;
  return (
    <Modal open onClose={() => close(null)} size="sm" title={last ? 'Are you sure?' : q.what} subtitle={q.name && <span data-no-translate>{q.name}</span>}
      footer={last
        ? <><Button key="no" variant="outline" onClick={() => close(null)}>No, keep it</Button><Button key="yes" variant="danger" disabled={!ready} icon={<Trash2 size={15} />} onClick={() => close({ option })}>{q.yes ?? 'Yes, delete'}</Button></>
        : <><Button key="keep" variant="outline" onClick={() => close(null)}>Keep it</Button><Button key="go" variant="danger" onClick={() => setLast(true)}>Delete</Button></>}>
      {last ? <p className="text-sm text-ink-soft"><b className="mb-1 block text-ink">Second question, to be safe.</b><span>{q.lastText ?? (q.kept ? 'After “Yes, delete” it is out of every list. It can be brought back under “Deleted”.' : 'After “Yes, delete” it is gone for good and cannot be brought back.')}</span></p> : (
        <div className="space-y-4">
          <p className="text-sm text-ink-soft">{q.text ?? (q.kept ? 'It goes out of every list and can be brought back.' : 'This cannot be undone.')}</p>
          {q.option && <label className="flex items-start gap-3 text-sm"><Toggle checked={option} onChange={setOption} label={q.option.label} /><span><b className="block font-semibold">{q.option.label}</b>{q.option.hint && <span className="text-ink-soft">{q.option.hint}</span>}</span></label>}
        </div>
      )}
    </Modal>
  );
}
