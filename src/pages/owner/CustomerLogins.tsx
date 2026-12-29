/**
 * Owner → Customer logins. A customer who makes a login starts with an empty record. When the office
 * already knows somebody with the same number or email, the owner compares the two here and decides:
 * join them, or mark them as two people. Every decision can be taken back.
 * The list and the decisions are functions of the database that only the owner can call.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link2, Loader2, Phone, RefreshCw, Undo2, Users } from 'lucide-react';
import { useStore } from '@/store/AppStore';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { Badge, Button, Card, EmptyState, Field, InfoNote, Input, Modal } from '@/components/ui';
import { InfoRow, Timeline } from '@/components/dashboard/modules/common';
import { FormError } from '@/pages/auth/live/authKit';
import { SOURCE_LABEL } from '@/lib/analytics';
import { fmtDate } from '@/lib/date';
import { cn, fmtPhone, title } from '@/lib/format';
import { joinLogin, markDifferent, undoDecision, type CustomerCard, type LoginDecision, type LoginMatch } from '@/services/customerLogins';
import type { LeadSource } from '@/types';

const HOW = [
  { id: 'call', label: 'I called the office number and they told me the login email', text: 'Called the office number and they told the login email' },
  { id: 'visit', label: 'They showed me the login on their phone', text: 'The customer showed the login on their phone' },
  { id: 'known', label: 'I know this person and asked them', text: 'Known to the owner, who asked the customer' },
  { id: 'other', label: 'Another way', text: '' },
];
const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Please try again.');
const Raw = ({ children }: { children: ReactNode }) => <span data-no-translate className="break-words">{children}</span>;
const None = () => <span className="font-normal text-ink-faint">Not filled in</span>;
const keyOf = (m: LoginMatch) => m.login.id + m.office.id;

function Counts({ c }: { c: CustomerCard }) {
  return (
    <>
      <InfoRow label="Requests">{c.requests}</InfoRow>
      {c.sales > 0 && <InfoRow label="Sales">{c.sales}</InfoRow>}
    </>
  );
}

function Match({ m, busy, onJoin, onDifferent }: { m: LoginMatch; busy: boolean; onJoin: () => void; onDifferent: () => void }) {
  const { login, own, office } = m;
  const phone = login.phone ?? own?.phone;
  return (
    <Card title={<Raw>{office.name}</Raw>}
      subtitle={<span className="flex flex-wrap gap-2">{m.same_phone && <Badge tone="blue">Same mobile number</Badge>}{m.same_email && <Badge tone="blue">Same email</Badge>}{!m.same_phone && !m.same_email && <Badge>Linked by an earlier request</Badge>}</span>}>
      <div className="grid gap-5 md:grid-cols-2">
        <section>
          <h4 className="mb-1 text-sm font-semibold text-navy-800">Website login</h4>
          <InfoRow label="Name">{login.name || own?.name ? <Raw>{login.name || own?.name}</Raw> : <None />}</InfoRow>
          <InfoRow label="Email">{login.email ? <><Raw>{login.email}</Raw><span className="block text-xs font-normal text-ink-faint">{login.email_confirmed ? 'Email confirmed' : 'Email not confirmed'}</span></> : <None />}</InfoRow>
          <InfoRow label="Mobile number">{phone ? <><Raw>{fmtPhone(phone)}</Raw><span className={cn('block text-xs font-normal', login.phone_confirmed ? 'text-ink-faint' : 'text-amber-700')}>{login.phone_confirmed ? 'Number confirmed' : 'Typed by them, not proved'}</span></> : <None />}</InfoRow>
          <InfoRow label="Login made on">{fmtDate(login.since)}</InfoRow>
          {own ? <Counts c={own} /> : <InfoRow label="Requests">None yet</InfoRow>}
        </section>
        <section>
          <h4 className="mb-1 text-sm font-semibold text-navy-800">Office record</h4>
          <InfoRow label="Name"><Raw>{office.name}</Raw></InfoRow>
          {office.father_name && <InfoRow label="Father’s name"><Raw>{office.father_name}</Raw></InfoRow>}
          {office.email && <InfoRow label="Email"><Raw>{office.email}</Raw></InfoRow>}
          <InfoRow label="Mobile number"><Raw>{fmtPhone(office.phone)}</Raw></InfoRow>
          <InfoRow label="Place">{office.address || office.location ? <Raw>{office.address || office.location}</Raw> : <None />}</InfoRow>
          <InfoRow label="Customer since">{fmtDate(office.since)}</InfoRow>
          <InfoRow label="Came from">{SOURCE_LABEL[office.source as LeadSource] ?? title(office.source)}</InfoRow>
          <InfoRow label="Handled by">{office.employee ? <Raw>{office.employee}</Raw> : 'Nobody yet'}</InfoRow>
          <Counts c={office} />
        </section>
      </div>
      <div className="mt-5 flex flex-col gap-2 border-t border-line/70 pt-4 sm:flex-row sm:flex-wrap">
        <Button variant="gold" disabled={busy} icon={<Link2 size={16} />} onClick={onJoin}>Same person: join</Button>
        <Button variant="outline" disabled={busy} icon={busy ? <Loader2 size={16} className="animate-spin" /> : <Users size={16} />} onClick={onDifferent}>Not the same person</Button>
        <a className="btn btn-md btn-outline sm:ml-auto" href={`tel:+91${office.phone}`}><Phone size={16} /> Call office number</a>
      </div>
    </Card>
  );
}

function JoinModal({ m, onClose, onDone }: { m: LoginMatch; onClose: () => void; onDone: () => Promise<void> }) {
  const { state } = useStore();
  const notes = state.interactions.filter((x) => x.customerId === m.office.id);
  const [how, setHow] = useState(''), [other, setOther] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const save = async () => {
    const text = how === 'other' ? other.trim() : HOW.find((h) => h.id === how)?.text ?? '';
    if (!how) return setErr('Choose how you checked that this is the same person');
    if (text.length < 10) return setErr('Write how you checked that this is the same person');
    setBusy(true); setErr('');
    try { await joinLogin(m.login.id, m.office.id, text); await onDone(); } catch (e) { setErr(message(e)); setBusy(false); }
  };
  return (
    <Modal open onClose={busy ? () => undefined : onClose} title="Join login and office record" subtitle={<><Raw>{m.login.email ?? m.login.name}</Raw> → <Raw>{m.office.name}, {fmtPhone(m.office.phone)}</Raw></>}
      footer={<><Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button variant="gold" disabled={busy} icon={busy ? <Loader2 size={15} className="animate-spin" /> : <Link2 size={15} />} onClick={() => void save()}>Join them</Button></>}>
      <div className="space-y-4">
        <div>
          <p className="label">How did you check that this is the same person?</p>
          <div className="mt-2 space-y-2" role="radiogroup" aria-label="How did you check that this is the same person?">
            {HOW.map((h) => (
              <button key={h.id} type="button" role="radio" aria-checked={how === h.id} onClick={() => { setHow(h.id); setErr(''); }}
                className={cn('block min-h-11 w-full rounded-xl border px-3.5 py-2.5 text-left text-sm font-medium transition', how === h.id ? 'border-navy-700 bg-navy-50 text-navy-900 ring-1 ring-navy-700' : 'border-line bg-white text-ink-soft hover:border-navy-300')}>
                {h.label}
              </button>
            ))}
          </div>
        </div>
        {how === 'other' && <Field label="How did you check?"><Input value={other} maxLength={200} onChange={(e) => setOther(e.target.value)} /></Field>}
        <InfoNote>
          <span className="block font-semibold text-ink">What the customer will see</span>
          <span className="block">All earlier requests of this office record, and the notes your team wrote on it.</span>
        </InfoNote>
        {notes.length > 0 && (
          <details className="rounded-xl border border-line px-3.5 py-2.5 text-sm">
            <summary className="min-h-6 cursor-pointer font-medium text-navy-800">Read the notes first</summary>
            <div className="mt-3 max-h-64 overflow-y-auto pr-1"><Timeline items={notes} /></div>
          </details>
        )}
        <p className="text-sm text-ink-soft">{m.own ? 'Both records become one. Nothing is lost, and you can undo it later.' : 'You can undo it later.'}</p>
        <FormError text={err} />
      </div>
    </Modal>
  );
}

function UndoModal({ d, onClose, onDone }: { d: LoginDecision; onClose: () => void; onDone: () => Promise<void> }) {
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true); setErr('');
    try { await undoDecision(d.id); await onDone(); } catch (e) { setErr(message(e)); setBusy(false); }
  };
  return (
    <Modal open size="sm" onClose={busy ? () => undefined : onClose} title={d.decision === 'joined' ? 'Separate them again?' : 'Put it back on the list?'} subtitle={<Raw>{d.record.name}, {fmtPhone(d.record.phone)}</Raw>}
      footer={<><Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button variant="gold" disabled={busy} icon={busy ? <Loader2 size={15} className="animate-spin" /> : <Undo2 size={15} />} onClick={() => void save()}>{d.decision === 'joined' ? 'Separate' : 'Put back'}</Button></>}>
      <div className="space-y-3 text-sm text-ink-soft">
        <p>{d.decision === 'joined' ? 'The customer stops seeing the office record at once. What they sent before joining comes back to their login.' : 'You can then decide again.'}</p>
        <FormError text={err} />
      </div>
    </Modal>
  );
}

export default function CustomerLogins() {
  const { state, toast, reload, refreshLogins } = useStore();
  const data = state.logins;
  const [err, setErr] = useState(''), [loading, setLoading] = useState(false), [busy, setBusy] = useState('');
  const [join, setJoin] = useState<LoginMatch | null>(null), [undo, setUndo] = useState<LoginDecision | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setErr('');
    try { await refreshLogins(); } catch (e) { setErr(message(e)); } finally { setLoading(false); }
  }, [refreshLogins]);
  useEffect(() => { void load(); }, [load]);

  /** The decision is saved: show the new list first, then bring the other pages up to date. */
  const done = async (text: string) => { toast(text); await load(); void reload(); };
  const different = async (m: LoginMatch) => {
    setBusy(keyOf(m)); setErr('');
    try { await markDifferent(m.login.id, m.office.id); await done('Marked as two people'); } catch (e) { setErr(message(e)); } finally { setBusy(''); }
  };

  return (
    <>
      <PageHeader title="Customer logins" sub="Join a new website login with the customer’s earlier office record"
        actions={<Button variant="outline" disabled={loading} icon={<RefreshCw size={16} className={loading ? 'animate-spin' : ''} />} onClick={() => void load()}>Refresh</Button>} />
      {err && <div className="mb-4"><FormError text={err} /></div>}
      {data === undefined && !err && <Card><p role="status" className="flex items-center justify-center gap-2 py-8 text-sm text-ink-faint"><Loader2 size={16} className="animate-spin" /> Loading…</p></Card>}
      {data === null && <Card><EmptyState title="Not switched on yet" text="The database does not have this feature yet." /></Card>}
      {data && (
        <div className="space-y-6">
          {data.waiting.length > 0 && <InfoNote>Families often share one number. Call the number in the office record and ask which email they used for the login. Join only when you are sure.</InfoNote>}
          {data.waiting.length === 0 && <Card><EmptyState icon={<Link2 size={22} />} title="Nobody is waiting" text="When a new login has the same number or email as an office record, it shows here." /></Card>}
          {data.waiting.map((m) => <Match key={keyOf(m)} m={m} busy={busy === keyOf(m)} onJoin={() => setJoin(m)} onDifferent={() => void different(m)} />)}
          {data.decided.length > 0 && (
            <Card title="Already decided" bodyClass="p-0">
              <ul className="divide-y divide-line/60">
                {data.decided.map((d) => (
                  <li key={d.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 text-sm">
                      <p className="flex flex-wrap items-center gap-2"><b className="text-ink"><Raw>{d.record.name}</Raw></b><Badge tone={d.decision === 'joined' ? 'green' : 'gray'}>{d.decision === 'joined' ? 'Joined' : 'Two people'}</Badge></p>
                      <p className="mt-1 text-ink-soft"><Raw>{[d.login.email ?? d.login.name, fmtPhone(d.record.phone)].filter(Boolean).join(' · ')}</Raw></p>
                      {d.how && <p className="mt-1 text-ink-faint">{HOW.some((h) => h.text === d.how) ? d.how : <Raw>{d.how}</Raw>}</p>}
                      <p className="mt-1 text-xs text-ink-faint">{fmtDate(d.at)}{d.by && <> · <Raw>{d.by}</Raw></>}</p>
                    </div>
                    <Button variant="outline" size="sm" className="self-start sm:self-auto" icon={<Undo2 size={15} />} onClick={() => setUndo(d)}>Undo</Button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}
      {join && <JoinModal m={join} onClose={() => setJoin(null)} onDone={async () => { setJoin(null); await done('Joined. The customer now sees the earlier records.'); }} />}
      {undo && <UndoModal d={undo} onClose={() => setUndo(null)} onDone={async () => { const j = undo.decision === 'joined'; setUndo(null); await done(j ? 'Separated again' : 'Back on the list'); }} />}
    </>
  );
}
