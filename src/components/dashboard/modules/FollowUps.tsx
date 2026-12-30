import { useMemo, useState } from 'react';
import { AlarmClock, CalendarClock, CalendarPlus, Check, CheckCircle2, Clock, IndianRupee, MessageSquarePlus, Phone, PhoneCall, RefreshCw, Trash2, UserCheck } from 'lucide-react';
import type { Customer, FollowUp } from '@/types';
import { useStore } from '@/store/AppStore';
import { useScope } from '../useScope';
import { Avatar, Badge, Button, Card, EmptyState, Field, Input, Modal, Select, StatusBadge, Tabs, Textarea } from '@/components/ui';
import { InfoRow, Timeline } from './common';
import { comingDateProblem, daysAhead, fmtDate, fmtDateTime, fmtTime, fmtWeekday, fromInputs, isToday, now, relTime, toInputDate, toInputTime } from '@/lib/date';
import { cn, inr, title } from '@/lib/format';
import { rowId } from '@/services/live';
import { LogCallButton } from './LogCall';
import { CustomerDetails } from './CustomerDetails';
import { ExcelButton } from './ExcelButton';
import { DeletedButton } from './Deleted';
import { askDelete } from '@/components/ui/AskDelete';

export const isOverdue = (f: FollowUp) => f.status !== 'completed' && new Date(f.dueAt) < now();
export const fuState = (f: FollowUp) => (f.status === 'completed' ? 'completed' : isOverdue(f) ? 'overdue' : f.status);

/** Headline banner: "Call Ram Sharma today at 11:00 AM." */
export function TodayCallout({ followUps, onOpen }: { followUps: FollowUp[]; onOpen?: (f: FollowUp) => void }) {
  const today = followUps.filter((f) => f.status !== 'completed' && isToday(f.dueAt)).sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const next = today[0];
  if (!next) return null;
  return (
    <div className="relative overflow-hidden rounded-2xl bg-navy-900 p-5 text-white sm:p-6">
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4">
          <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-md bg-gold-300 text-navy-900 sm:flex"><PhoneCall size={22} /></span>
          <div>
            <p className="text-xs font-semibold text-gold-300">Next callback · {isOverdue(next) ? 'overdue' : relTime(next.dueAt)}</p>
            <p className="mt-1 font-display text-xl font-semibold sm:text-2xl">{`Call ${next.customerName} today at ${fmtTime(next.dueAt)}.`}</p>
            <p className="mt-1 text-sm text-white/80">{next.requirement}{next.quotedPrice ? ` · last quoted ${inr(next.quotedPrice)}` : ''} · {next.nextAction}</p>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <a href={`tel:${next.phone.replace(/\s/g, '')}`} className="btn btn-md btn-gold"><Phone size={15} />Call</a>
          {onOpen && <button onClick={() => onOpen(next)} className="btn btn-md btn-outline-dark">View history</button>}
        </div>
      </div>
      {today.length > 1 && <p className="relative mt-4 border-t border-white/10 pt-3 text-sm text-white/75">{`+${today.length - 1} more callback${today.length > 2 ? 's' : ''} today:`} {today.slice(1).map((f) => `${f.customerName} (${fmtTime(f.dueAt)})`).join(', ')}</p>}
    </div>
  );
}

export function NewReminderModal({ onClose, preset }: { onClose: () => void; preset?: Partial<FollowUp> }) {
  const { state, actions } = useStore();
  const scope = useScope();
  const customers: Customer[] = scope.role === 'owner' ? state.customers : scope.customers.length ? scope.customers : state.customers;
  const [customerId, setCustomerId] = useState(preset?.customerId ?? customers[0]?.id ?? '');
  const [requirement, setRequirement] = useState(preset?.requirement ?? '');
  const [date, setDate] = useState(toInputDate(daysAhead(1)));
  const [time, setTime] = useState('11:00');
  const [nextAction, setNextAction] = useState(preset?.nextAction ?? 'Call customer');
  const [quoted, setQuoted] = useState(preset?.quotedPrice ? String(preset.quotedPrice) : '');
  const [priority, setPriority] = useState<FollowUp['priority']>('medium');
  const [note, setNote] = useState('');
  const [employeeId, setEmployeeId] = useState(preset?.employeeId ?? (scope.role === 'employee' ? scope.uid : state.customers.find((c) => c.id === customerId)?.employeeId ?? ''));
  const [err, setErr] = useState<Record<string, string>>({});
  const save = () => {
    const e: Record<string, string> = {};
    if (!customerId) e.customer = 'Select a customer';
    if (!requirement.trim()) e.requirement = 'Describe the requirement';
    const wrong = date ? comingDateProblem(date) : 'Pick a date';
    if (wrong) e.date = wrong;
    if (!nextAction.trim()) e.nextAction = 'What should happen next?';
    if (!employeeId) e.employee = 'Choose who will be reminded';
    setErr(e);
    if (Object.keys(e).length) return;
    const c = state.customers.find((x) => x.id === customerId)!;
    actions.addFollowUp({ customerId, enquiryId: preset?.enquiryId, customerName: c.name, phone: c.phone, requirement, quotedPrice: quoted ? Number(quoted) : undefined, employeeId, dueAt: fromInputs(date, time), nextAction, priority, note: note || undefined });
    onClose();
  };
  return (
    <Modal open onClose={onClose} title="Create follow-up reminder" subtitle="The responsible employee will see this on their dashboard" size="md"
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="gold" onClick={save} icon={<CalendarPlus size={15} />}>Create reminder</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Customer" error={err.customer} className="sm:col-span-2"><Select value={customerId} onChange={(e) => setCustomerId(e.target.value)} disabled={!!preset?.customerId}>{customers.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.phone}</option>)}</Select></Field>
        <Field label="Customer requirement" error={err.requirement} className="sm:col-span-2"><Input value={requirement} onChange={(e) => setRequirement(e.target.value)} invalid={!!err.requirement} placeholder="e.g. Tractor purchase — Mahindra 575 DI" /></Field>
        <Field label="Reminder date" error={err.date}><Input type="date" value={date} invalid={!!err.date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Reminder time"><Input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
        <Field label="Next action" error={err.nextAction}><Input value={nextAction} onChange={(e) => setNextAction(e.target.value)} invalid={!!err.nextAction} /></Field>
        <Field label="Previous quoted price (₹)"><Input value={quoted} onChange={(e) => setQuoted(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="Optional" /></Field>
        <Field label="Priority"><Select value={priority} onChange={(e) => setPriority(e.target.value as FollowUp['priority'])}><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></Select></Field>
        {scope.role !== 'employee' && <Field label="Employee responsible" error={err.employee}><Select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}><option value="" disabled>Not chosen</option>{state.employees.filter((e) => scope.role === 'owner' || scope.teamIds.includes(e.id)).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</Select></Field>}
        <Field label="Negotiation note (optional)" className="sm:col-span-2"><Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="What was discussed so far?" /></Field>
      </div>
    </Modal>
  );
}

function RescheduleModal({ f, onClose }: { f: FollowUp; onClose: () => void }) {
  const { actions } = useStore();
  const [date, setDate] = useState(toInputDate(daysAhead(1)));
  const [time, setTime] = useState(toInputTime(f.dueAt));
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const save = () => {
    const wrong = date ? comingDateProblem(date) : 'Pick a date';
    if (wrong) return setErr(wrong);
    actions.rescheduleFollowUp(f.id, fromInputs(date, time), reason); onClose();
  };
  return (
    <Modal open onClose={onClose} size="sm" title="Reschedule follow-up" subtitle={f.customerName}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="gold" onClick={save}>Reschedule</Button></>}>
      <div className="grid gap-4">
        <div className="flex flex-wrap gap-2">
          {[['Later today', 0, '17:00'], ['Tomorrow 11 AM', 1, '11:00'], ['In 3 days', 3, '11:00'], ['Next week', 7, '11:00']].map(([l, d, t]) => (
            <button key={l as string} onClick={() => { setDate(toInputDate(daysAhead(d as number))); setTime(t as string); setErr(''); }} className="chip border border-line bg-white hover:border-navy-300">{l as string}</button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3"><Field label="Date" error={err}><Input type="date" value={date} invalid={!!err} onChange={(e) => { setDate(e.target.value); setErr(''); }} /></Field><Field label="Time"><Input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field></div>
        <Field label="Reason"><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Customer busy at mandi" /></Field>
      </div>
    </Modal>
  );
}

function NoteModal({ f, onClose }: { f: FollowUp; onClose: () => void }) {
  const { actions } = useStore();
  const [text, setText] = useState('');
  const [amount, setAmount] = useState('');
  const [err, setErr] = useState('');
  return (
    <Modal open onClose={onClose} size="sm" title="Add negotiation note" subtitle={f.customerName}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="gold" onClick={() => { if (text.trim().length < 5) return setErr('Write a short note (min 5 characters)'); actions.addNegotiationNote(f.id, text.trim(), amount ? Number(amount) : undefined); onClose(); }}>Save note</Button></>}>
      <div className="grid gap-4">
        <Field label="What was discussed?" error={err}><Textarea value={text} onChange={(e) => { setText(e.target.value); setErr(''); }} invalid={!!err} rows={4} placeholder="e.g. Customer agreed to ₹6,40,000 if cultivator is included…" autoFocus /></Field>
        <Field label="New quoted price (₹, optional)" hint={f.quotedPrice ? `Previous quote: ${inr(f.quotedPrice)}` : undefined}><Input value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} inputMode="numeric" leading={<IndianRupee size={14} />} /></Field>
      </div>
    </Modal>
  );
}

function FollowUpDetail({ f, showEmployee }: { f: FollowUp; showEmployee: boolean }) {
  const { state, actions, toast } = useStore();
  const remove = async () => {
    if (!(await askDelete({ what: 'Delete this reminder?', name: `${f.customerName} · ${fmtDate(f.dueAt)}`, text: 'It goes out of the list together with its notes. The customer and the enquiry stay.', kept: true }))) return;
    try { await actions.deleteItem('follow_up', f.id); } catch (e) { toast((e as Error).message, 'error'); }
  };
  const [modal, setModal] = useState<'reschedule' | 'note' | 'next' | null>(null);
  const cust = state.customers.find((c) => c.id === f.customerId);
  const emp = state.employees.find((e) => e.id === f.employeeId);
  const st = fuState(f);
  const promised = state.enquiries.find((e) => (f.enquiryId ? rowId(e.id) === f.enquiryId : false))?.promisedOn;
  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-center gap-3">
            <Avatar name={f.customerName} size={48} />
            <div>
              <h2 className="font-display text-xl font-semibold">{f.customerName}</h2>
              <p className="text-sm text-ink-soft">{f.phone} · {cust?.location}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5"><StatusBadge status={st} /><StatusBadge status={f.priority} /></div>
            </div>
          </div>
          <a href={`tel:${f.phone.replace(/\s/g, '')}`} className="btn btn-md btn-navy"><Phone size={15} />Call now</a>
        </div>
        <div className={cn('mt-5 flex items-center gap-3 rounded-xl p-3.5', st === 'overdue' ? 'bg-red-50 text-red-800' : 'bg-gold-50 text-gold-900')}>
          <AlarmClock size={20} className="shrink-0" />
          <p className="text-sm"><b>{st === 'completed' ? 'Completed' : st === 'overdue' ? 'Overdue since' : 'Reminder'}:</b> {fmtWeekday(f.dueAt)}, {fmtDate(f.dueAt, { day: 'numeric', month: 'short' })} at <b>{fmtTime(f.dueAt)}</b> — {f.nextAction}</p>
        </div>
        <div className="mt-4 grid gap-x-8 sm:grid-cols-2">
          <InfoRow label="Requirement">{f.requirement}</InfoRow>
          <InfoRow label="Previous quoted price">{f.quotedPrice ? inr(f.quotedPrice) : '—'}</InfoRow>
          <InfoRow label="Reminder date">{fmtDate(f.dueAt)}</InfoRow>
          <InfoRow label="Reminder time">{fmtTime(f.dueAt)}</InfoRow>
          <InfoRow label="Next action">{f.nextAction}</InfoRow>
          {promised && <InfoRow label="Promised date">{fmtDate(promised)}</InfoRow>}
          <InfoRow label="Employee responsible">{emp?.name}{showEmployee ? '' : ' (you)'}</InfoRow>
        </div>
        <div className="mt-5 flex flex-wrap gap-2 border-t border-line/70 pt-4">
          <Button variant="gold" size="sm" icon={<CheckCircle2 size={14} />} disabled={f.status === 'completed'} onClick={() => actions.completeFollowUp(f.id)}>Mark as completed</Button>
          <LogCallButton customerId={f.customerId} customerName={f.customerName} enquiryId={f.enquiryId} />
          <Button variant="outline" size="sm" icon={<RefreshCw size={14} />} onClick={() => setModal('reschedule')}>Reschedule</Button>
          <Button variant="outline" size="sm" icon={<MessageSquarePlus size={14} />} onClick={() => setModal('note')}>Add negotiation note</Button>
          <Button variant="outline" size="sm" icon={<CalendarPlus size={14} />} onClick={() => setModal('next')}>Create next reminder</Button>
          <Button variant="outline" size="sm" className="text-red-600" icon={<Trash2 size={14} />} onClick={() => void remove()}>Delete</Button>
          {cust && (
            <label className="flex items-center gap-2 text-xs text-ink-soft"><UserCheck size={14} />
              <select value={cust.status} onChange={(e) => actions.updateCustomerStatus(cust.id, e.target.value as Customer['status'])} className="h-8 rounded-md border border-navy-200 bg-white px-3 text-xs font-semibold text-navy-900" aria-label="Update customer status">
                {(['lead', 'active', 'customer', 'inactive'] as const).map((s) => <option key={s} value={s}>Customer: {title(s)}</option>)}
              </select>
            </label>
          )}
        </div>
      </Card>
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Previous negotiations" subtitle="Read before contacting the customer">
          <ol className="space-y-3">
            {[...f.notes].reverse().map((n) => (
              <li key={n.id} className="rounded-xl border border-line/70 p-3">
                <p className="text-sm text-ink">{n.text}</p>
                <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-ink-faint">{fmtDateTime(n.at)} · {state.employees.find((e) => e.id === n.by)?.name ?? 'Team'}{n.amount ? <Badge tone="gold">Quoted {inr(n.amount)}</Badge> : null}</p>
              </li>
            ))}
            {f.notes.length === 0 && <p className="text-sm text-ink-faint">No negotiation notes yet.</p>}
          </ol>
          <CustomerDetails customerId={f.customerId} className="mt-5" />
        </Card>
        <Card title="Customer interaction timeline" subtitle="Chronological history across all channels">
          <div className="scrollbar-thin max-h-[420px] overflow-y-auto pr-1"><Timeline items={state.interactions.filter((i) => i.customerId === f.customerId)} /></div>
        </Card>
      </div>
      {modal === 'reschedule' && <RescheduleModal f={f} onClose={() => setModal(null)} />}
      {modal === 'note' && <NoteModal f={f} onClose={() => setModal(null)} />}
      {modal === 'next' && <NewReminderModal onClose={() => setModal(null)} preset={{ customerId: f.customerId, enquiryId: f.enquiryId, requirement: f.requirement, quotedPrice: f.quotedPrice, employeeId: f.employeeId, nextAction: 'Follow up on decision' }} />}
    </div>
  );
}

type Bucket = 'today' | 'overdue' | 'upcoming' | 'completed' | 'all';

export function FollowUpWorkspace() {
  const { state } = useStore();
  const scope = useScope();
  const showEmployee = scope.role !== 'employee';
  const [bucket, setBucket] = useState<Bucket>('today');
  const [emp, setEmp] = useState('');
  const [selId, setSelId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const base = scope.followUps.filter((f) => !emp || f.employeeId === emp);
  const buckets: Record<Bucket, FollowUp[]> = useMemo(() => ({
    today: base.filter((f) => f.status !== 'completed' && isToday(f.dueAt)),
    overdue: base.filter((f) => isOverdue(f) && !isToday(f.dueAt)),
    upcoming: base.filter((f) => f.status !== 'completed' && new Date(f.dueAt) > now() && !isToday(f.dueAt)),
    completed: base.filter((f) => f.status === 'completed'),
    all: base,
  }), [base]);
  const list = [...buckets[bucket]].sort((a, b) => (bucket === 'completed' ? b.dueAt.localeCompare(a.dueAt) : a.dueAt.localeCompare(b.dueAt)));
  const sel = state.followUps.find((f) => f.id === selId) ?? list[0];
  return (
    <div className="space-y-5">
      <TodayCallout followUps={base} onOpen={(f) => { setBucket('today'); setSelId(f.id); }} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={bucket} onChange={(b) => { setBucket(b); setSelId(null); }} tabs={[
          { id: 'today', label: 'Today', count: buckets.today.length }, { id: 'overdue', label: 'Overdue', count: buckets.overdue.length },
          { id: 'upcoming', label: 'Upcoming', count: buckets.upcoming.length }, { id: 'completed', label: 'Completed', count: buckets.completed.length }, { id: 'all', label: 'All', count: buckets.all.length },
        ]} />
        <div className="flex flex-wrap gap-2">
          {showEmployee && <Select value={emp} onChange={(e) => setEmp(e.target.value)} className="h-10 sm:w-48" aria-label="Employee"><option value="">All employees</option>{state.employees.filter((e) => scope.role === 'owner' || scope.teamIds.includes(e.id)).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</Select>}
          <DeletedButton kind="follow_up" />
          <ExcelButton list="reminders" ids={list.map((f) => f.id)} />
          <Button variant="gold" icon={<CalendarPlus size={15} />} onClick={() => setCreating(true)}>New reminder</Button>
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
        <div className="space-y-2.5">
          {list.length === 0 && <Card><EmptyState icon={<Check size={22} />} title="Nothing here" text={bucket === 'today' ? 'No callbacks scheduled for today.' : 'No follow-ups in this view.'} /></Card>}
          {list.map((f) => {
            const st = fuState(f);
            const active = sel?.id === f.id;
            return (
              <button key={f.id} onClick={() => setSelId(f.id)} className={cn('card w-full p-4 text-left transition', active ? 'border-gold-400 ring-2 ring-gold-100' : 'hover:border-navy-200')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5"><Avatar name={f.customerName} size={32} /><div className="min-w-0"><p className="truncate text-sm font-semibold">{f.customerName}</p><p className="truncate text-xs text-ink-faint">{f.requirement}</p></div></div>
                  <StatusBadge status={st} />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-soft">
                  <span className={cn('flex items-center gap-1 font-semibold', st === 'overdue' ? 'text-red-600' : 'text-ink')}><Clock size={12} />{isToday(f.dueAt) ? 'Today' : fmtDate(f.dueAt, { weekday: 'short', day: 'numeric', month: 'short' })}, {fmtTime(f.dueAt)}</span>
                  {f.quotedPrice && <span>Quoted {inr(f.quotedPrice, true)}</span>}
                  {showEmployee && <span className="text-ink-faint">· {state.employees.find((e) => e.id === f.employeeId)?.name}</span>}
                </div>
              </button>
            );
          })}
        </div>
        <div className="min-w-0">{sel ? <FollowUpDetail key={sel.id} f={sel} showEmployee={showEmployee} /> : <Card><EmptyState icon={<CalendarClock size={22} />} title="Select a follow-up" text="Choose a reminder to see negotiation history and actions." /></Card>}</div>
      </div>
      {creating && <NewReminderModal onClose={() => setCreating(false)} />}
    </div>
  );
}
