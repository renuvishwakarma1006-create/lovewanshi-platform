/** Switch two-step login on, add a second phone, or remove one (owner: Settings and Security; managers and employees: My profile). */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Loader2, Plus, ShieldCheck, Smartphone, Trash2 } from 'lucide-react';
import { Badge, Button, Card, Field, InfoNote, Input, Modal } from '@/components/ui';
import { useStore } from '@/store/AppStore';
import { fmtDate } from '@/lib/date';
import { codeError, finishPhone, listPhones, removePhone, startPhone, type CodePhone } from '@/lib/mfa';

const spin = <Loader2 size={15} className="animate-spin" />;

function AddPhone({ first, taken, onClose, onDone }: { first: boolean; taken: string[]; onClose: () => void; onDone: () => void }) {
  const { toast } = useStore();
  const [name, setName] = useState(['My phone', 'Second phone', 'Third phone'].find((n) => !taken.includes(n)) ?? '');
  const [setup, setSetup] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(''); try { await fn(); } catch (e) { setErr(codeError(e)); setCode(''); } finally { setBusy(false); } };
  const next = () => {
    if (!name.trim()) return setErr('Write a name for this phone.');
    if (taken.includes(name.trim())) return setErr('A phone with this name is already set up. Choose another name.');
    void run(async () => setSetup(await startPhone(name.trim())));
  };
  const finish = () => {
    if (!/^\d{6}$/.test(code)) return setErr('Enter the 6 numbers shown in the app.');
    void run(async () => { await finishPhone(setup!.id, code); toast(first ? 'Two-step login is on' : 'Phone added'); onDone(); });
  };
  const close = () => { if (setup) void removePhone(setup.id).catch(() => undefined); onClose(); }; // forget an unfinished set-up
  return (
    <Modal open onClose={close} title={first ? 'Set up two-step login' : 'Add another phone'} subtitle={setup ? 'Step 2 of 2: scan and confirm' : 'Step 1 of 2: get the app'}
      footer={<><Button variant="outline" onClick={close}>Cancel</Button><Button variant="gold" disabled={busy} icon={busy ? spin : undefined} onClick={setup ? finish : next}>{setup ? 'Confirm code' : 'Next'}</Button></>}>
      {!setup ? (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); next(); }}>
          <p className="text-sm text-ink-soft">Install <b>Google Authenticator</b> from the Play Store or App Store on the phone you want to use. Then press Next.</p>
          <Field label="Name of this phone" error={err}><Input value={name} maxLength={40} onChange={(e) => { setName(e.target.value); setErr(''); }} invalid={!!err} /></Field>
        </form>
      ) : (
        <form className="grid gap-5 sm:grid-cols-[200px_1fr]" onSubmit={(e) => { e.preventDefault(); finish(); }}>
          <img src={setup.qr} alt="Code to scan with the authenticator app" width={200} height={200} className="mx-auto rounded-lg border border-line bg-white p-2" />
          <div className="space-y-4">
            <p className="text-sm text-ink-soft">In the app press <b>+</b>, choose <b>Scan a QR code</b> and point the phone at this picture.</p>
            <div className="text-sm text-ink-soft"><p>If you cannot scan, type this key in the app:</p>
              <p className="mt-1 flex items-center gap-2"><code data-no-translate className="break-all rounded bg-surface-muted px-2 py-1 text-xs text-ink">{setup.secret}</code>
                <button type="button" aria-label="Copy the key" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink-soft hover:bg-brand-cream/70" onClick={() => void navigator.clipboard.writeText(setup.secret).then(() => toast('Copied'))}><Copy size={15} /></button></p></div>
            <Field label="6-digit code from the app" error={err}><Input value={code} inputMode="numeric" autoComplete="one-time-code" maxLength={7} autoFocus invalid={!!err} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setErr(''); }} /></Field>
            <p className="text-xs text-ink-faint">Never show this picture or key to anyone.</p>
          </div>
        </form>
      )}
    </Modal>
  );
}

export function TwoStepCard() {
  const { state, toast, reload } = useStore();
  const [phones, setPhones] = useState<CodePhone[] | null>(null);
  const [err, setErr] = useState('');
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<CodePhone | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { try { setPhones(await listPhones()); setErr(''); } catch (e) { setErr(codeError(e)); } }, []);
  useEffect(() => { void load(); }, [load]);
  const on = !!phones?.length;
  // reload: if this session was opened with the removed phone, the code of another phone is asked for
  const remove = async () => {
    setBusy(true);
    try { await removePhone(removing!.id); toast(phones!.length === 1 ? 'Two-step login is off' : 'Phone removed'); setRemoving(null); await reload(); await load(); } catch (e) { toast(codeError(e), 'error'); } finally { setBusy(false); }
  };
  return (
    <Card title="Two-step login" subtitle="A code from your phone as well as your password" action={phones && (on ? <Badge tone="green">On</Badge> : <Badge tone="gray">Off</Badge>)}>
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      {!phones && !err && <p className="text-sm text-ink-faint">Loading…</p>}
      {phones && !on && <div className="space-y-4"><p className="text-sm text-ink-soft">Someone who learns your password still cannot open your dashboard without your phone.</p>
        <Button variant="gold" icon={<ShieldCheck size={15} />} onClick={() => setAdding(true)}>Set up</Button></div>}
      {on && <>
        <ul>{phones!.map((p) => (
          <li key={p.id} className="flex items-center gap-3 border-b border-line/60 py-2.5 last:border-0"><Smartphone size={17} className="shrink-0 text-navy-700" />
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium" data-no-translate>{p.name}</span><span className="block text-xs text-ink-faint">Added {fmtDate(p.addedAt)}</span></span>
            <button type="button" aria-label={`Remove ${p.name}`} className="flex h-11 w-11 items-center justify-center rounded-lg text-ink-faint hover:bg-red-50 hover:text-red-600" onClick={() => setRemoving(p)}><Trash2 size={15} /></button></li>))}</ul>
        {phones!.length === 1 && <InfoNote className="mt-3">Add a second phone you trust. If the first one is lost, you can still log in.</InfoNote>}
        {state.session?.role !== 'owner' && <p className="mt-3 text-sm text-ink-soft">If you lose the phone, the owner can switch this off for you.</p>}
        <Button className="mt-4" variant="outline" icon={<Plus size={15} />} onClick={() => setAdding(true)}>Add another phone</Button>
      </>}
      {adding && <AddPhone first={!on} taken={(phones ?? []).map((p) => p.name)} onClose={() => { setAdding(false); void load(); }} onDone={() => { setAdding(false); void load(); }} />}
      {removing && <Modal open onClose={() => setRemoving(null)} title="Remove this phone?" subtitle={removing.name}
        footer={<><Button variant="outline" onClick={() => setRemoving(null)}>Keep it</Button><Button variant="danger" disabled={busy} icon={busy ? spin : undefined} onClick={() => void remove()}>Remove</Button></>}>
        <p className="text-sm text-ink-soft">{phones!.length === 1 ? 'This is the only phone. Two-step login will be switched off, and the password alone will open your dashboard.' : 'Codes from this phone will no longer work. You may be asked for a code from your other phone.'}</p>
      </Modal>}
    </Card>
  );
}

/** Owner → Overview: until two-step login is on. "Later" hides it on this device for a week. */
const LATER = 'lw.twostep.later';
export function TwoStepReminder() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    let later = 0; try { later = Number(localStorage.getItem(LATER)) || 0; } catch { /* storage blocked */ }
    if (Date.now() < later) return;
    let on = true; void listPhones().then((p) => { if (on) setShow(!p.length); }).catch(() => undefined);
    return () => { on = false; };
  }, []);
  if (!show) return null;
  const hide = () => { try { localStorage.setItem(LATER, String(Date.now() + 7 * 864e5)); } catch { /* storage blocked */ } setShow(false); };
  return (
    <div className="mb-5 flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3.5 sm:flex-row sm:items-center">
      <ShieldCheck size={20} className="hidden shrink-0 text-amber-800 sm:block" />
      <p className="min-w-0 flex-1 text-sm text-ink"><b className="block">Protect your account with your phone</b><span className="text-ink-soft">Only a password protects your account today. Two-step login takes 2 minutes to set up.</span></p>
      <div className="flex gap-2"><Link to="/app/owner/security" className="btn btn-sm btn-navy max-sm:flex-1">Set up now</Link><Button size="sm" variant="outline" onClick={hide}>Later</Button></div>
    </div>
  );
}
