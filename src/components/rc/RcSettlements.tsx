/**
 * Utilization of limit: an amount that was used and is available again (rc_settlements in the database).
 *   draft → submitted → (under verification) → confirmed / partly confirmed → available again; or disputed, rejected.
 * The available limit grows only by the amount that is confirmed; every step is checked and kept by the database.
 */
import { useState } from 'react';
import { BadgeCheck, CheckCircle2, ChevronDown, CircleAlert, IndianRupee, Loader2, Paperclip, Pencil, RotateCcw, Search, Trash2, XCircle } from 'lucide-react';
import { Badge, Button, Card, Field, InfoNote, Input, Modal, Select, Textarea, Toggle } from '@/components/ui';
import { useStore } from '@/store/AppStore';
import { useAsync } from '@/services/serviceCentre';
import { fmtDate, fmtDateTime, yearProblem } from '@/lib/date';
import { cn } from '@/lib/format';
import {
  SETTLEMENT_LABEL, fetchSettlementEvents, fromPaise, openRcDocument, parseAmount, rcDiscardSettlement, rcError, rcSaveSettlement, rcSettlementStep, rupee, settlementOpen, toPaise,
  type RcAccount, type RcRole, type RcSettlement, type RcSettlementStatus, type RcStep,
} from '@/services/rc';
import { dsaText, Effect, monthText, partnersOf, thisMonth, today } from './rcKit';

const TONE: Record<RcSettlementStatus, 'gray' | 'amber' | 'navy' | 'green' | 'red'> = { draft: 'gray', submitted: 'amber', under_verification: 'amber', partially_settled: 'navy', settled: 'navy', rejected: 'red', disputed: 'red', restored: 'green' };
const EVENT: Record<string, string> = { submitted: 'Submitted', checking: 'Under verification', 'payment confirmed': 'Confirmed', disputed: 'Disputed', restored: 'Available again', rejected: 'Rejected', 'restoration corrected': 'Corrected' };
const minus = (a: number, b: number) => fromPaise(toPaise(a) - toPaise(b));
const past = (d: string) => !!d && d.slice(0, 7) < thisMonth(); // it counts in that month, whose limit is closed
const pastText = (d: string) => `This entry counts in ${monthText(d)}. The limit of this month does not change.`;

export function SettlementList({ settlements, accounts, role, showAccount, onChanged }: { settlements: RcSettlement[]; accounts: RcAccount[]; role: RcRole; showAccount?: boolean; onChanged: () => void }) {
  const { state, toast } = useStore();
  const [step, setStep] = useState<{ s: RcSettlement; what: RcStep } | null>(null);
  const [edit, setEdit] = useState<RcSettlement | null>(null);
  const [open, setOpen] = useState('');
  const run = async (fn: () => Promise<unknown>, msg: string) => { try { await fn(); toast(msg); onChanged(); } catch (x) { toast(rcError(x), 'error'); } };
  if (!settlements.length) return <p className="py-8 text-center text-sm text-ink-faint">No entries here.</p>;
  return (
    <>
      <ul className="divide-y divide-line">{settlements.map((s) => {
        const a = accounts.find((x) => x.account_id === s.account_id); if (!a) return null;
        const left = minus(s.verified_amount, s.restored_amount), closed = a.status === 'closed', live = settlementOpen(s) && !closed;
        const partner = role === 'bank', check = a.can_verify || partner;
        const own = s.created_by === state.session?.authUserId && role !== 'owner'; // somebody else has to check it
        const btn = (what: RcStep, label: string, icon: React.ReactNode, strong = false, red = false) => <Button key={what} size="sm" variant={strong ? 'gold' : 'outline'} className={red ? 'text-red-600' : undefined} icon={icon} onClick={() => setStep({ s, what })}>{label}</Button>;
        return (
          <li key={s.id} className="py-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-semibold tabular-nums">{rupee(s.amount)} <Badge tone={TONE[s.status]}>{SETTLEMENT_LABEL[s.status]}</Badge></p>
                <p className="mt-0.5 text-xs text-ink-faint"><span data-no-translate>{s.settlement_no}</span> · {fmtDate(s.payment_date)}{s.reference && <> · <span data-no-translate>{s.reference}</span></>}{showAccount && ` · ${a.partner_name} · ${a.account_name}`}</p>
                {s.verified_amount > 0 && <p className="mt-1 text-sm text-ink-soft"><span>Confirmed</span> <b className="tabular-nums">{rupee(s.verified_amount)}</b> · <span>Available again</span> <b className="tabular-nums">{rupee(s.restored_amount)}</b></p>}
                {(s.last_note || s.remarks) && <p className="mt-1 text-sm text-ink-soft">{s.last_note ?? s.remarks}</p>}
                <p className="mt-1 flex flex-wrap gap-x-4 text-xs">
                  {s.document_path && <button type="button" className="inline-flex items-center gap-1 py-1 text-navy-700 underline" onClick={() => void openRcDocument(s.document_path!).catch((x) => toast(rcError(x), 'error'))}><Paperclip size={12} />Document</button>}
                  {s.status !== 'draft' && <button type="button" aria-expanded={open === s.id} className="inline-flex items-center gap-1 py-1 text-navy-700" onClick={() => setOpen(open === s.id ? '' : s.id)}><ChevronDown size={12} className={cn('transition', open === s.id && 'rotate-180')} />All steps</button>}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {s.status === 'draft' && a.can_record && !closed && <><Button size="sm" variant="gold" icon={<Pencil size={13} />} onClick={() => setEdit(s)}>Edit and submit</Button>
                  <Button size="sm" variant="outline" className="text-red-600" icon={<Trash2 size={13} />} onClick={() => window.confirm('Delete this draft?') && void run(() => rcDiscardSettlement(s.id), 'Draft deleted')}>Delete</Button></>}
                {live && left > 0 && a.can_verify && !own && btn('restore', 'Make available again', <RotateCcw size={13} />, true)}
                {live && check && !own && toPaise(s.verified_amount) < toPaise(s.amount) && btn('confirm', s.verified_amount > 0 ? 'Confirm the rest' : 'Confirm', <CheckCircle2 size={13} />, left <= 0)}
                {live && check && s.status === 'submitted' && !own && <Button size="sm" variant="outline" icon={<Search size={13} />} onClick={() => void run(() => rcSettlementStep(s.id, 'start', null, ''), 'Marked as under verification')}>Start checking</Button>}
                {live && (check || a.can_record) && s.status !== 'disputed' && s.restored_amount === 0 && btn('dispute', 'Dispute', <CircleAlert size={13} />)}
                {live && a.can_verify && btn('reject', s.restored_amount > 0 ? 'Close the rest' : 'Reject', <XCircle size={13} />, false, true)}
              </div>
            </div>
            {live && own && <p className="mt-2 text-xs text-ink-soft">You recorded this one, so the owner or another manager confirms it.</p>}
            {open === s.id && <Steps id={s.id} />}
          </li>
        );
      })}</ul>
      {step && <StepModal {...step} account={accounts.find((x) => x.account_id === step.s.account_id)!} role={role} onClose={() => setStep(null)} onDone={() => { setStep(null); onChanged(); }} />}
      {edit && <SettlementModal accounts={accounts} draft={edit} role={role} onClose={() => setEdit(null)} onDone={() => { setEdit(null); onChanged(); }} />}
    </>
  );
}

function Steps({ id }: { id: string }) {
  const log = useAsync(() => fetchSettlementEvents(id), [id]);
  if (!log.data) return <p className="mt-2 text-xs text-ink-faint">{log.error ?? 'Loading…'}</p>;
  return <ol className="mt-3 space-y-1.5 border-l-2 border-line pl-4 text-xs">{log.data.map((e) => (
    <li key={e.id}><b className="font-semibold text-ink">{EVENT[e.action] ?? e.action}</b>{e.amount !== null && <span className="tabular-nums"> · {rupee(e.amount)}</span>}<span className="text-ink-faint"> · <span data-no-translate>{e.actor_name}</span> · {fmtDateTime(e.created_at)}</span>{e.note && <span className="block text-ink-soft">{e.note}</span>}</li>
  ))}</ol>;
}

const STEP_TEXT: Record<Exclude<RcStep, 'start' | 'confirm_restore'>, { title: string; label?: string; note: string; ask: string }> = {
  confirm: { title: 'Confirm', label: 'Confirmed amount (₹)', note: 'Note', ask: 'Confirm' },
  restore: { title: 'Make available again', label: 'Amount that is available again (₹)', note: 'Note', ask: 'Make available again' },
  dispute: { title: 'Dispute', note: 'What is wrong?', ask: 'Dispute' },
  reject: { title: 'Reject', note: 'Reason', ask: 'Reject' },
};
function StepModal({ s, what, account, role, onClose, onDone }: { s: RcSettlement; what: RcStep; account: RcAccount; role: RcRole; onClose: () => void; onDone: () => void }) {
  const { toast } = useStore();
  const t = STEP_TEXT[what as 'confirm'];
  const [amount, setAmount] = useState(String(what === 'restore' ? minus(s.verified_amount, s.restored_amount) : s.amount));
  const [note, setNote] = useState('');
  const [both, setBoth] = useState(account.can_verify);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const needsNote = what === 'dispute' || what === 'reject', amt = parseAmount(amount);
  const back = what === 'restore' ? amt : what === 'confirm' && both && amt !== null ? Math.max(0, minus(amt, s.restored_amount)) : 0; // what becomes available
  const save = async () => {
    setErr('');
    if (t.label && (amt === null || amt <= 0)) return setErr('Enter a valid amount in rupees (up to 2 decimals).');
    if (what === 'confirm' && toPaise(amt!) > toPaise(s.amount)) return setErr(`This is more than the entry (${rupee(s.amount)})`);
    if (needsNote && !note.trim()) return setErr('Enter the reason.');
    setBusy(true);
    try { await rcSettlementStep(s.id, what === 'confirm' && both && role !== 'bank' ? 'confirm_restore' : what, t.label ? amt : null, note.trim()); toast(back && !past(s.payment_date) ? `${rupee(back)} is available again` : 'Saved'); onDone(); }
    catch (x) { setErr(rcError(x)); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={what === 'reject' && s.restored_amount > 0 ? 'Close the rest' : t.title} subtitle={`${s.settlement_no} · ${rupee(s.amount)} · ${account.account_name}`}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant={needsNote ? 'danger' : 'gold'} disabled={busy} icon={busy ? <Loader2 size={15} className="animate-spin" /> : <BadgeCheck size={15} />} onClick={() => void save()}>{what === 'reject' && s.restored_amount > 0 ? 'Close the rest' : t.ask}</Button></>}>
      <div className="space-y-4">
        {what === 'reject' && <InfoNote>{s.restored_amount > 0 ? 'What is available again stays. The rest does not count.' : 'Nothing becomes available. The amount stays in use.'}</InfoNote>}
        {t.label && <Field label={t.label} required><Input value={amount} inputMode="decimal" leading={<IndianRupee size={15} />} onChange={(e) => setAmount(e.target.value)} /></Field>}
        {what === 'confirm' && account.can_verify && role !== 'bank' && <label className="flex items-start gap-3 text-sm"><Toggle checked={both} onChange={setBoth} label="The limit is available again" /><span><b className="block font-semibold">The limit is available again</b><span className="text-ink-soft">Switch off if the finance partner has not given the limit free yet.</span></span></label>}
        <Field label={t.note} required={needsNote}><Textarea rows={2} value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} /></Field>
        {past(s.payment_date) && <InfoNote>{pastText(s.payment_date)}</InfoNote>}
        {!!back && !past(s.payment_date) && <div className="grid gap-3 sm:grid-cols-2"><Effect label="Utilized" before={account.outstanding} after={minus(account.outstanding, back)} /><Effect label="Available" before={account.available} after={fromPaise(toPaise(account.available) + toPaise(back))} /></div>}
        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      </div>
    </Modal>
  );
}

export function SettlementModal({ accounts, preset, draft, role, onClose, onDone }: { accounts: RcAccount[]; preset?: RcAccount; draft?: RcSettlement; role: RcRole; onClose: () => void; onDone: () => void }) {
  const { toast } = useStore();
  const [clientKey] = useState(() => crypto.randomUUID());
  const mine = accounts.filter((a) => a.can_record && a.status !== 'closed'), start = preset ?? mine.find((a) => a.account_id === draft?.account_id);
  const [partner, setPartner] = useState(start?.partner_id ?? (partnersOf(mine).length === 1 ? mine[0].partner_id : ''));
  const ofPartner = mine.filter((a) => a.partner_id === partner);
  const [accountId, setAccountId] = useState(start?.account_id ?? '');
  const account = ofPartner.find((a) => a.account_id === accountId) ?? (ofPartner.length === 1 ? ofPartner[0] : undefined);
  const [f, setF] = useState({ amount: draft ? String(draft.amount) : '', date: draft?.payment_date ?? today(), reference: draft?.reference ?? '', remarks: draft?.remarks ?? '' });
  const [done, setDone] = useState(role === 'owner'); // nobody else has to confirm what the owner enters
  const [err, setErr] = useState(''); const [busy, setBusy] = useState('');
  const amount = parseAmount(f.amount), open = account ? minus(account.outstanding, account.pending_recovery) : 0;
  const save = async (submit: boolean) => {
    setErr('');
    if (!account) return setErr('Choose the finance partner and the DSA code.');
    if (amount === null || amount <= 0) return setErr('Enter a valid amount in rupees (up to 2 decimals).');
    if (!f.date || f.date > today()) return setErr('Enter the limit set-up date (not in the future).');
    if (yearProblem(f.date)) return setErr(yearProblem(f.date)!);
    if (submit && !f.reference.trim()) return setErr('Enter the agreement number.');
    if (submit && !past(f.date) && toPaise(amount) > toPaise(open)) return setErr(`This is more than the amount that is used (${rupee(open)})`);
    setBusy(submit ? 'submit' : 'draft');
    try {
      const id = await rcSaveSettlement({ id: draft?.id ?? null, account: account.account_id, amount, date: f.date, reference: f.reference.trim(), remarks: f.remarks.trim(), document: draft?.document_path ?? null, submit, clientKey });
      if (submit && done) await rcSettlementStep(id, 'confirm_restore', null, '');
      toast(!submit ? 'Draft saved' : done ? (past(f.date) ? 'Saved' : `${rupee(amount)} is available again`) : 'Submitted. The available limit grows when it is confirmed.'); onDone();
    } catch (x) { setErr(rcError(x)); } finally { setBusy(''); }
  };
  return (
    <Modal open onClose={onClose} size="lg" title="Utilization of limit" subtitle="Makes a used amount available again. The total limit of the bank stays the same."
      footer={<><Button variant="outline" disabled={!!busy} onClick={() => void save(false)}>Save as draft</Button><Button variant="gold" disabled={!!busy} icon={busy === 'submit' ? <Loader2 size={15} className="animate-spin" /> : undefined} onClick={() => void save(true)}>Submit</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Finance partner" required><Select value={partner} disabled={!!start} onChange={(e) => { setPartner(e.target.value); setAccountId(''); }}><option value="">Choose…</option>{partnersOf(mine).map(([id, n]) => <option key={id} value={id}>{n}</option>)}</Select></Field>
          <Field label="DSA code" required><Select value={account?.account_id ?? ''} disabled={!!start || !partner} onChange={(e) => setAccountId(e.target.value)}><option value="">Choose…</option>{ofPartner.map((a) => <option key={a.account_id} value={a.account_id}>{dsaText(a)}</option>)}</Select></Field>
          <Field label="Increase sanctioned limit (₹)" required hint={account && !past(f.date) ? `Used now: ${rupee(open)}` : undefined}><Input value={f.amount} inputMode="decimal" placeholder="e.g. 3,00,000" leading={<IndianRupee size={15} />} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
          <Field label="Limit set-up date" required><Input type="date" value={f.date} max={today()} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Agreement number" required><Input value={f.reference} maxLength={120} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
        </div>
        <Field label="Remarks"><Textarea rows={2} value={f.remarks} maxLength={1000} onChange={(e) => setF({ ...f, remarks: e.target.value })} /></Field>
        {role === 'owner' && <label className="flex items-start gap-3 text-sm"><Toggle checked={done} onChange={setDone} label="Available again at once" /><span><b className="block font-semibold">Available again at once</b><span className="text-ink-soft">Switch off if the bank has not confirmed it yet.</span></span></label>}
        {past(f.date) ? <InfoNote>{pastText(f.date)}</InfoNote> : account && amount !== null && amount > 0 && toPaise(amount) <= toPaise(open) && <div className="grid gap-3 sm:grid-cols-3" aria-live="polite">
          <div className="rounded-xl border border-line p-3"><p className="text-xs text-ink-faint">Sanctioned limit</p><p className="text-sm tabular-nums"><b>{rupee(account.sanctioned)}</b></p></div>
          <Effect label="Utilized" before={account.outstanding} after={minus(account.outstanding, amount)} /><Effect label="Available" before={account.available} after={fromPaise(toPaise(account.available) + toPaise(amount))} /></div>}
        {!done && <InfoNote>{role === 'owner' ? 'The available limit grows when you confirm it.' : 'The available limit grows when the owner or another manager confirms it.'}</InfoNote>}
        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      </div>
    </Modal>
  );
}

const FILTERS = ['open', 'draft', 'restored', 'rejected', 'all'] as const;
const FILTER_LABEL = { open: 'Open', draft: 'Drafts', restored: 'Available again', rejected: 'Rejected', all: 'All' };
export function SettlementsPanel({ settlements, accounts, role, onChanged }: { settlements: RcSettlement[]; accounts: RcAccount[]; role: RcRole; onChanged: () => void }) {
  const [show, setShow] = useState<(typeof FILTERS)[number]>('open');
  const of = (k: (typeof FILTERS)[number]) => settlements.filter((s) => (k === 'all' ? true : k === 'open' ? settlementOpen(s) : s.status === k));
  return (
    <Card title="Utilization of limit" subtitle="Used amounts that are available again. An amount counts when it is confirmed.">
      <div className="mb-2 flex flex-wrap gap-2" role="tablist" aria-label="Status">{FILTERS.filter((k) => k !== 'draft' || role !== 'bank').map((k) => (
        <button key={k} type="button" role="tab" aria-selected={show === k} onClick={() => setShow(k)} className={cn('min-h-10 rounded-md border px-4 py-1.5 text-sm font-medium transition', show === k ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-white text-ink-soft hover:border-navy-300')}><span>{FILTER_LABEL[k]}</span> <span className="tabular-nums opacity-70">{of(k).length}</span></button>
      ))}</div>
      <SettlementList settlements={of(show)} accounts={accounts} role={role} showAccount onChanged={onChanged} />
    </Card>
  );
}
