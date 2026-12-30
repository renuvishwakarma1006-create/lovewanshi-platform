/**
 * "Edit" and "Cancel" under something the signed-in customer sent: an enquiry, finance or gold-loan request, service booking,
 * part request or review. The database decides whether it is theirs and whether it can still be changed.
 */
import { useState } from 'react';
import { Loader2, Pencil, Trash2, X } from 'lucide-react';
import { askDelete } from '@/components/ui/AskDelete';
import { useStore } from '@/store/AppStore';
import type { RequestKind } from '@/services/live';
import { Button, Field, Input, Modal, Select, Stars, Textarea } from '@/components/ui';
import { EMPLOYMENT_TYPES } from '@/services/financePartners';
import { TIME_SLOTS } from '@/services/serviceCentre';
import { comingDateProblem, now, toInputDate } from '@/lib/date';

interface Box { key: string; label: string; type?: 'text' | 'number' | 'date' | 'long' | 'stars'; options?: readonly { id: string; label: string }[]; optional?: boolean; min?: number; max?: number; wide?: boolean }
const BOXES: Record<RequestKind, Box[]> = {
  enquiry: [{ key: 'message', label: 'What do you need?', type: 'long', min: 2, max: 2000, wide: true }, { key: 'budget', label: 'Budget (₹, optional)', type: 'number', optional: true, max: 9 }],
  finance: [{ key: 'vehicle_description', label: 'Vehicle brand and model', max: 200, wide: true }, { key: 'vehicle_price', label: 'Vehicle price (₹)', type: 'number', max: 10 }, { key: 'loan_amount', label: 'Finance needed (₹)', type: 'number', max: 10 },
    { key: 'employment_type', label: 'Employment or business', options: EMPLOYMENT_TYPES }, { key: 'city', label: 'City or village', max: 80 }, { key: 'requirements', label: 'Anything else (optional)', type: 'long', optional: true, max: 2000, wide: true }],
  service: [{ key: 'preferred_date', label: 'Preferred date', type: 'date' }, { key: 'preferred_time', label: 'Preferred time', options: [{ id: '', label: 'Any time' }, ...TIME_SLOTS], optional: true },
    { key: 'registration_no', label: 'Registration number (optional)', optional: true, max: 20 }, { key: 'problem', label: 'Describe the problem (optional)', type: 'long', optional: true, max: 2000, wide: true }],
  gold: [{ key: 'gold_grams', label: 'Gold weight (grams)', max: 9 }, { key: 'loan_amount', label: 'Loan amount (₹)', type: 'number', max: 9 }],
  part: [{ key: 'quantity', label: 'Quantity', type: 'number', max: 3 }, { key: 'message', label: 'Message (optional)', type: 'long', optional: true, max: 1000, wide: true }],
  review: [{ key: 'rating', label: 'Your rating', type: 'stars', wide: true }, { key: 'text', label: 'Your review', type: 'long', min: 15, max: 2000, wide: true }],
};

export function RequestActions({ kind, id, values, canEdit = true, canCancel = true, onChanged }: {
  kind: RequestKind; id: string; values: Record<string, string | number | null | undefined>; canEdit?: boolean; canCancel?: boolean; onChanged?: () => void;
}) {
  const [open, setOpen] = useState<'edit' | 'cancel' | null>(null);
  if (!canEdit && !canCancel) return null;
  const close = (changed: boolean) => { setOpen(null); if (changed) onChanged?.(); };
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {canEdit && <Button size="sm" variant="outline" icon={<Pencil size={13} />} onClick={() => setOpen('edit')}>Edit</Button>}
      {canCancel && <Button size="sm" variant="outline" className="text-red-600" icon={kind === 'review' ? <Trash2 size={13} /> : <X size={13} />} onClick={() => setOpen('cancel')}>{kind === 'review' ? 'Delete' : 'Cancel request'}</Button>}
      {open === 'edit' && <EditModal kind={kind} id={id} values={values} onClose={close} />}
      {open === 'cancel' && <CancelModal kind={kind} id={id} onClose={close} />}
    </div>
  );
}

function EditModal({ kind, id, values, onClose }: { kind: RequestKind; id: string; values: Record<string, string | number | null | undefined>; onClose: (changed: boolean) => void }) {
  const { actions } = useStore();
  const boxes = BOXES[kind];
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(boxes.map((b) => [b.key, String(values[b.key] ?? '')])));
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const put = (k: string, x: string) => { setV((s) => ({ ...s, [k]: x })); setErrs((s) => ({ ...s, [k]: '' })); };
  const today = toInputDate(now().toISOString());
  const save = async () => {
    const e: Record<string, string> = {};
    for (const b of boxes) {
      const x = (v[b.key] ?? '').trim();
      if (!x && b.optional) continue;
      if (!x || x === '0') e[b.key] = b.type === 'stars' ? 'Please select a rating' : 'Please fill this in';
      else if (b.type === 'date' && x !== values[b.key] && comingDateProblem(x)) e[b.key] = comingDateProblem(x)!;
      else if (b.min && x.length < b.min) e[b.key] = `Please write at least ${b.min} characters`;
    }
    if (kind === 'finance' && !e.loan_amount && Number(v.loan_amount) > Number(v.vehicle_price)) e.loan_amount = 'This cannot be more than the vehicle price';
    setErrs(e); setErr('');
    if (Object.keys(e).length) return;
    setBusy(true);
    try { await actions.editRequest(kind, id, v); onClose(true); } catch (x) { setErr((x as Error).message); setBusy(false); }
  };
  return (
    <Modal open onClose={() => onClose(false)} title={kind === 'review' ? 'Edit your review' : 'Edit your request'} subtitle={kind === 'review' ? 'It is checked again before it shows on the website' : 'Our team sees the change at once'}
      footer={<><Button variant="outline" onClick={() => onClose(false)}>Back</Button><Button variant="gold" disabled={busy} icon={busy ? <Loader2 size={15} className="animate-spin" /> : undefined} onClick={() => void save()}>Save changes</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {boxes.map((b) => (
          <Field key={b.key} label={b.label} error={errs[b.key]} className={b.wide ? 'sm:col-span-2' : undefined}>
            {b.type === 'stars' ? <Stars value={Number(v[b.key]) || 0} onChange={(n) => put(b.key, String(n))} size={28} />
              : b.type === 'long' ? <Textarea rows={4} value={v[b.key]} maxLength={b.max} invalid={!!errs[b.key]} onChange={(e) => put(b.key, e.target.value)} />
                : b.options ? <Select value={v[b.key]} onChange={(e) => put(b.key, e.target.value)}>{b.options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</Select>
                  : <Input type={b.type === 'date' ? 'date' : 'text'} min={b.type === 'date' && v[b.key] >= today ? today : undefined} value={v[b.key]} maxLength={b.max} invalid={!!errs[b.key]} inputMode={b.type === 'number' ? 'numeric' : b.key === 'gold_grams' ? 'decimal' : undefined}
                    onChange={(e) => put(b.key, b.type === 'number' ? e.target.value.replace(/\D/g, '') : b.key === 'gold_grams' ? e.target.value.replace(/[^\d.]/g, '') : e.target.value)} />}
          </Field>
        ))}
        {err && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{err}</p>}
      </div>
    </Modal>
  );
}

function CancelModal({ kind, id, onClose }: { kind: RequestKind; id: string; onClose: (changed: boolean) => void }) {
  const { actions } = useStore();
  const [why, setWhy] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const review = kind === 'review';
  const go = async () => {
    if (review && !(await askDelete({ what: 'Delete your review?', onlyLast: true }))) return;
    setBusy(true); setErr('');
    try { await actions.cancelRequest(kind, id, why.trim()); onClose(true); } catch (x) { setErr((x as Error).message); setBusy(false); }
  };
  return (
    <Modal open onClose={() => onClose(false)} size="sm" title={review ? 'Delete your review?' : 'Cancel this request?'} subtitle={review ? 'It is taken off the website.' : 'Our team is told, and will not call you about it.'}
      footer={<><Button variant="outline" onClick={() => onClose(false)}>{review ? 'Keep it' : 'Keep request'}</Button><Button variant="navy" disabled={busy} icon={busy ? <Loader2 size={15} className="animate-spin" /> : undefined} onClick={() => void go()}>{review ? 'Delete review' : 'Yes, cancel it'}</Button></>}>
      {!review && <Field label="Reason (optional)"><Input value={why} onChange={(e) => setWhy(e.target.value)} maxLength={300} /></Field>}
      {err && <p role="alert" className="mt-3 text-sm text-red-600">{err}</p>}
    </Modal>
  );
}
