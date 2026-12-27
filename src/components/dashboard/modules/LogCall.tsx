/**
 * "Log call": an employee records the outcome of a phone call with a customer.
 * The database function log_call() checks the customer is theirs, saves the call,
 * adds it to the customer's history and updates the daily and monthly call counts
 * shown on the dashboards.
 */
import { useState } from 'react';
import { Loader2, PhoneCall } from 'lucide-react';
import { Button, Field, Modal, Textarea } from '@/components/ui';
import { useStore } from '@/store/AppStore';
import { publicError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { rowId } from '@/services/live';
import { cn } from '@/lib/format';

const OUTCOMES = [
  { id: 'connected', label: 'Connected', tone: 'border-emerald-300 bg-emerald-50 text-emerald-800' },
  { id: 'not_answered', label: 'Not answered', tone: 'border-amber-300 bg-amber-50 text-amber-800' },
  { id: 'busy', label: 'Busy', tone: 'border-amber-300 bg-amber-50 text-amber-800' },
  { id: 'switched_off', label: 'Switched off', tone: 'border-slate-300 bg-slate-50 text-slate-700' },
  { id: 'wrong_number', label: 'Wrong number', tone: 'border-red-300 bg-red-50 text-red-700' },
] as const;
type Outcome = (typeof OUTCOMES)[number]['id'];

export function LogCallButton({ customerId, customerName, enquiryId, size = 'sm', variant = 'outline' }: {
  customerId: string; customerName: string; enquiryId?: string; size?: 'sm' | 'md'; variant?: 'outline' | 'gold';
}) {
  const { state, toast, reload } = useStore();
  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | ''>('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // calls are logged by staff only
  if (!state.session || !['owner', 'manager', 'employee'].includes(state.session.role)) return null;

  const close = () => { setOpen(false); setOutcome(''); setNote(''); setErr(''); };
  const save = async () => {
    if (!outcome) return setErr('Choose how the call went.');
    setBusy(true); setErr('');
    const { error } = await supabase.rpc('log_call', { p_customer: customerId, p_outcome: outcome, p_note: note.trim() || null, p_enquiry: enquiryId ? rowId(enquiryId) : null });
    setBusy(false);
    if (error) return setErr(publicError(error));
    toast(`Call with ${customerName} logged`);
    close();
    void reload();
  };

  return (
    <>
      <Button size={size} variant={variant} icon={<PhoneCall size={14} />} onClick={() => setOpen(true)}>Log call</Button>
      {open && (
        <Modal open onClose={close} size="sm" title="Log call" subtitle={customerName}
          footer={<><Button variant="outline" onClick={close}>Cancel</Button><Button variant="gold" disabled={busy} icon={busy ? <Loader2 size={15} className="animate-spin" /> : undefined} onClick={() => void save()}>Save call</Button></>}>
          <div className="space-y-4">
            <div>
              <p className="label">How did the call go?</p>
              <div className="mt-2 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Call outcome">
                {OUTCOMES.map((o) => (
                  <button key={o.id} type="button" role="radio" aria-checked={outcome === o.id} onClick={() => { setOutcome(o.id); setErr(''); }}
                    className={cn('rounded-xl border px-3 py-2.5 text-sm font-medium transition', outcome === o.id ? o.tone + ' ring-2 ring-offset-1 ring-navy-300' : 'border-line bg-white text-ink-soft hover:border-navy-300')}>
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
            <Field label="Note (optional)"><Textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 1000))} rows={3} placeholder="What did the customer say? Next step?" /></Field>
            {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
          </div>
        </Modal>
      )}
    </>
  );
}
