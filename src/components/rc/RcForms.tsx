/**
 * RC forms: utilize a limit, add a new RC, change its details, delete it.
 * The figures shown here are only a preview; the database calculates, checks and refuses.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, IndianRupee, Loader2, Plus, ShieldCheck } from 'lucide-react';
import { Button, Field, FileInput, InfoNote, Input, Modal, Select, Textarea } from '@/components/ui';
import { useStore } from '@/store/AppStore';
import { fmtDate, yearProblem } from '@/lib/date';
import { cn } from '@/lib/format';
import {
  fromPaise, parseAmount, rcAddDocument, rcAddPartner, rcCreateAccount, rcDeleteAccount, rcError, rcRecord, rcSaveCategory, rcSaveDetails, rupee, toPaise, uploadRcDocument,
  type RcAccount, type RcCategory, type RcPartnerAccess, type RcProduct,
} from '@/services/rc';
import { blocked, coveredBy, Effect, FILES, monthText, partnersOf, Row, thisMonth, today, usable } from './rcKit';

const spin = <Loader2 size={15} className="animate-spin" />;
const Err = ({ text }: { text: string }) => (text ? <p role="alert" className="text-sm text-red-600">{text}</p> : null);
/** Footer of the two-step forms: fill in, look at it once more, save. Saved entries cannot be edited. */
const steps = (step: 'edit' | 'review', busy: boolean, on: { close: () => void; review: () => void; back: () => void; save: () => void }) => (step === 'edit'
  ? <><Button variant="outline" onClick={on.close}>Cancel</Button><Button variant="gold" onClick={on.review}>Review</Button></>
  : <><Button variant="outline" disabled={busy} onClick={on.back}>Back</Button><Button variant="gold" disabled={busy} icon={busy ? spin : <ShieldCheck size={15} />} onClick={on.save}>Confirm and save</Button></>);

// ===================================================================== use the limit
export function UseModal({ accounts, categories, products, preset, isOwner, onClose, onDone }: {
  accounts: RcAccount[]; categories: RcCategory[]; products: RcProduct[]; preset?: RcAccount; isOwner: boolean; onClose: () => void; onDone: () => void;
}) {
  const { state, toast } = useStore();
  const [clientKey] = useState(() => crypto.randomUUID());
  const mine = accounts.filter((a) => a.can_record && a.status !== 'closed');
  const [partner, setPartner] = useState(preset?.partner_id ?? (partnersOf(mine).length === 1 ? mine[0].partner_id : ''));
  const ofPartner = mine.filter((a) => a.partner_id === partner);
  const [accountId, setAccountId] = useState(preset?.account_id ?? '');
  const account = ofPartner.find((a) => a.account_id === accountId) ?? (ofPartner.length === 1 ? ofPartner[0] : undefined);
  const covered = account ? coveredBy(account, categories) : [];
  const [f, setF] = useState({ category: '', product: '', vehicle: '', customer: '', invoiceNo: '', invoiceDate: '', amount: '', date: today(), employee: '', remarks: '', exception: '' });
  const set = (x: Partial<typeof f>) => setF((s) => ({ ...s, ...x }));
  const [file, setFile] = useState<File | null>(null);
  const [step, setStep] = useState<'edit' | 'review'>('edit');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const category = covered.length === 1 ? covered[0].id : covered.some((c) => c.id === f.category) ? f.category : '';
  const known = products.filter((p) => p.category_id === category && p.active);
  const only = account ? products.filter((p) => p.category_id === category && account.product_ids.includes(p.id)) : []; // some accounts are for certain products only
  const listed = (only.length ? only : known).find((p) => p.name.toLowerCase() === f.product.trim().toLowerCase());
  const amount = parseAmount(f.amount);
  const stop = account ? blocked(account, f.date || today()) : '';
  const after = account && amount !== null ? fromPaise(toPaise(account.available) - toPaise(amount)) : null;
  const past = !!f.date && f.date.slice(0, 7) < thisMonth(); // it counts in that month; the limit of this month stays as it is
  const over = account && !past && amount !== null && toPaise(amount) > toPaise(usable(account));

  const review = () => {
    setErr('');
    if (!account) return setErr('Choose the finance partner and the RC account.');
    if (stop && !isOwner) return setErr(stop);
    if (stop && !f.exception.trim()) return setErr('Enter the reason for the owner exception.');
    if (!category) return setErr('Choose the product category.');
    if (only.length && !listed) return setErr(`This RC account is only for: ${only.map((p) => p.name).join(', ')}`);
    if (f.product.trim().length < 2) return setErr('Enter the product name or model.');
    if (!f.invoiceNo.trim()) return setErr('Enter the loan account number.');
    if (!f.date || f.date > today()) return setErr('Enter the payment received date (not in the future).');
    if (!f.invoiceDate || f.invoiceDate > today()) return setErr('Enter the sanctioned date (not in the future).');
    if (amount === null || amount <= 0) return setErr('Enter a valid amount in rupees (up to 2 decimals).');
    if (over) return setErr(`Not enough RC limit. Available: ${rupee(usable(account))}. This entry: ${rupee(amount)}.`);
    const year = yearProblem(f.date) ?? yearProblem(f.invoiceDate); if (year) return setErr(year);
    setStep('review');
  };
  const save = async () => {
    setBusy(true); setErr('');
    try {
      const document = file ? await uploadRcDocument(account!.partner_id, account!.account_id, file) : null;
      await rcRecord({ account: account!.account_id, kind: 'utilization', amount, date: f.date, reference: f.invoiceNo.trim(), customer: f.customer, vehicle: f.vehicle, remarks: f.remarks, document, exceptionReason: stop ? f.exception : null, clientKey,
        category, product: listed?.id ?? null, productName: f.product.trim(), invoiceNo: f.invoiceNo.trim(), invoiceDate: f.invoiceDate, employee: f.employee || null });
      toast(past ? 'Saved' : `${rupee(amount)} recorded · ${rupee(after)} still available`); onDone();
    } catch (x) { setErr(rcError(x)); setStep('edit'); } finally { setBusy(false); }
  };
  const employees = state.employees.filter((e) => e.status !== 'inactive');

  return (
    <Modal open onClose={onClose} size="lg" title="Utilize limit" subtitle="When a customer’s loan uses the limit of a bank" footer={steps(step, busy, { close: onClose, review, back: () => setStep('edit'), save: () => void save() })}>
      <div className="space-y-4">
        {step === 'edit' ? <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Finance partner" required><Select value={partner} disabled={!!preset} onChange={(e) => { setPartner(e.target.value); setAccountId(''); }}><option value="">Choose…</option>{partnersOf(mine).map(([id, n]) => <option key={id} value={id}>{n}</option>)}</Select></Field>
            <Field label="RC account" required><Select value={account?.account_id ?? ''} disabled={!!preset || !partner} onChange={(e) => setAccountId(e.target.value)}><option value="">Choose…</option>{ofPartner.map((a) => <option key={a.account_id} value={a.account_id}>{`${a.account_name} · ${rupee(usable(a))}`}</option>)}</Select></Field>
            <Field label="Product category" required>{covered.length === 1
              ? <Input value={covered[0].name} disabled />
              : <Select value={category} disabled={!account} onChange={(e) => set({ category: e.target.value, product: '' })}><option value="">Choose…</option>{covered.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>}</Field>
            <Field label="Product name or model" required>{only.length
              ? <Select value={listed?.name ?? ''} onChange={(e) => set({ product: e.target.value })}><option value="">Choose…</option>{only.map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}</Select>
              : <><Input value={f.product} list="rc-products" maxLength={160} placeholder="e.g. Mahindra 575 DI" onChange={(e) => set({ product: e.target.value })} /><datalist id="rc-products" data-no-translate>{known.map((p) => <option key={p.id} value={p.name} />)}</datalist></>}</Field>
            <Field label="Amount used (₹)" required><Input value={f.amount} inputMode="decimal" placeholder="e.g. 5,00,000" leading={<IndianRupee size={15} />} invalid={!!over} onChange={(e) => set({ amount: e.target.value })} /></Field>
            <Field label="Loan account number" required><Input value={f.invoiceNo} maxLength={80} onChange={(e) => set({ invoiceNo: e.target.value })} /></Field>
            <Field label="Payment received date" required><Input type="date" value={f.date} max={today()} onChange={(e) => set({ date: e.target.value })} /></Field>
            <Field label="Sanctioned date" required><Input type="date" value={f.invoiceDate} max={today()} onChange={(e) => set({ invoiceDate: e.target.value })} /></Field>
            <Field label="RC number"><Input value={f.vehicle} maxLength={160} onChange={(e) => set({ vehicle: e.target.value })} /></Field>
            <Field label="Customer name"><Input value={f.customer} maxLength={160} onChange={(e) => set({ customer: e.target.value })} /></Field>
            <Field label="Responsible company employee"><Select value={f.employee} onChange={(e) => set({ employee: e.target.value })}><option value="">Not chosen</option>{employees.map((e) => <option key={e.id} value={e.id}>{`${e.name} · ${e.code}`}</option>)}</Select></Field>
            <Field label="Document" hint="PDF or photo, up to 10 MB. Kept private."><FileInput accept={FILES} onFiles={(l) => setFile(l[0] ?? null)} /></Field>
          </div>
          <Field label="Remarks"><Textarea rows={2} value={f.remarks} maxLength={1000} onChange={(e) => set({ remarks: e.target.value })} /></Field>
          {stop && <div className="rounded-xl border border-red-200 bg-red-50 p-3"><p className="text-sm font-semibold text-red-800">{stop}</p>
            {isOwner && account?.status !== 'closed' && <Field label="Owner exception — reason" className="mt-2" required><Textarea rows={2} value={f.exception} maxLength={500} onChange={(e) => set({ exception: e.target.value })} /></Field>}</div>}
        </> : <>
          <p className="text-sm text-ink-soft">Please check before saving. Saved entries cannot be edited or deleted.</p>
          <dl className="grid gap-x-6 gap-y-2 rounded-xl bg-surface-muted p-4 text-sm sm:grid-cols-2">
            <Row k="Finance partner" v={account!.partner_name} /><Row k="RC account" v={account!.account_name} /><Row k="Product" v={`${categories.find((c) => c.id === category)?.name} · ${f.product}`} /><Row k="Amount used" v={rupee(amount)} />
            <Row k="Loan account number" v={f.invoiceNo} /><Row k="Payment received date" v={fmtDate(f.date)} /><Row k="Sanctioned date" v={fmtDate(f.invoiceDate)} />{f.vehicle && <Row k="RC number" v={f.vehicle} />}{f.customer && <Row k="Customer name" v={f.customer} />}
            {f.employee && <Row k="Responsible company employee" v={employees.find((e) => e.id === f.employee)?.name} />}{file && <Row k="Document" v={file.name} />}{f.remarks && <Row k="Remarks" v={f.remarks} />}
          </dl>
        </>}
        {past && <InfoNote>{`This entry counts in ${monthText(f.date)}. The limit of this month does not change.`}</InfoNote>}
        {account && !past && amount !== null && amount > 0 && (
          <div className="grid gap-3 sm:grid-cols-3" aria-live="polite">
            <div className="rounded-xl border border-line p-3"><p className="text-xs text-ink-faint">Sanctioned limit</p><p className="text-sm tabular-nums"><b>{rupee(account.sanctioned)}</b></p></div>
            <Effect label="Utilized" before={account.outstanding} after={fromPaise(toPaise(account.outstanding) + toPaise(amount))} />
            <Effect label="Available" before={account.available} after={after!} />
          </div>
        )}
        {over && step === 'edit' && <p className="text-sm font-medium text-red-700">{`Not enough RC limit. Only ${rupee(usable(account!))} can be used.`}</p>}
        <Err text={err} />
      </div>
    </Modal>
  );
}

// ===================================================================== add or change an RC account
function Chips({ items, chosen, onToggle }: { items: { id: string; name: string }[]; chosen: string[]; onToggle: (id: string) => void }) {
  return <div className="flex flex-wrap gap-2">{items.map((c) => { const on = chosen.includes(c.id); return (
    <button key={c.id} type="button" role="checkbox" aria-checked={on} onClick={() => onToggle(c.id)} className={cn('min-h-10 rounded-md border px-3 py-1.5 text-sm font-medium transition', on ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-white text-ink-soft hover:border-navy-300')}>{c.name}</button>
  ); })}</div>;
}
const Group = ({ title, children }: { title: string; children: ReactNode }) => <fieldset className="space-y-2"><legend className="label">{title}</legend>{children}</fieldset>;

/** account: change this one. Without it a new RC account is added, for a finance partner from the list or a new one. */
export function AccountModal({ account, access, categories, products, isOwner, onClose, onDone, onLists }: {
  account?: RcAccount; access: RcPartnerAccess[]; categories: RcCategory[]; products: RcProduct[]; isOwner: boolean; onClose: () => void; onDone: () => void; onLists: () => Promise<unknown>;
}) {
  const { toast } = useStore();
  const [clientKey] = useState(() => crypto.randomUUID());
  const partners = access.filter((a) => a.can_manage_limits);
  const a = account;
  const [f, setF] = useState({ partner: a?.partner_id ?? '', newPartner: '', name: a?.account_name ?? '', facilityRef: a?.facility_ref ?? '', limit: '', validFrom: a ? a.valid_from ?? '' : today(), validTo: a?.valid_to ?? '',
    interest: a?.interest_rate?.toString() ?? '', terms: a?.repayment_terms ?? '', notes: a?.internal_notes ?? '', remarks: '', last4: a?.account_number_last4 ?? '', branch: a?.branch ?? '', lowPct: String(a?.low_limit_pct ?? 10),
    status: a?.status ?? 'active', overdraft: String(a?.overdraft_limit ?? 0), held: String(a?.held_amount ?? 0), reason: '' });
  const set = (x: Partial<typeof f>) => setF((s) => ({ ...s, ...x }));
  const [cats, setCats] = useState<string[]>(a?.category_ids ?? []);
  const [prods, setProds] = useState<string[]>(a?.product_ids ?? []);
  const [newCat, setNewCat] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [more, setMore] = useState(false);
  const [step, setStep] = useState<'edit' | 'review'>('edit');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const limit = parseAmount(f.limit), interest = f.interest.trim() ? Number(f.interest) : null, overdraft = parseAmount(f.overdraft || '0'), held = parseAmount(f.held || '0');
  const flip = (l: string[], id: string) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]);
  const choosable = products.filter((p) => cats.includes(p.category_id) && (p.active || prods.includes(p.id)));
  const needsReason = !!a && (f.status !== a.status || overdraft !== a.overdraft_limit || held !== a.held_amount);
  const partnerName = f.partner === 'new' ? f.newPartner.trim() : a?.partner_name ?? partners.find((p) => p.partner_id === f.partner)?.partner_name ?? '';
  const addCategory = async () => {
    const name = newCat.trim(); if (!name) return;
    const has = categories.find((c) => c.name.toLowerCase() === name.toLowerCase()); if (has) { setCats((c) => (c.includes(has.id) ? c : [...c, has.id])); return setNewCat(''); }
    setBusy(true); try { const id = await rcSaveCategory(null, name); await onLists(); setCats((c) => [...c, id]); setNewCat(''); } catch (x) { setErr(rcError(x)); } finally { setBusy(false); }
  };
  const check = () => {
    if (!a && !f.partner) return 'Choose the finance partner.';
    if (f.partner === 'new' && f.newPartner.trim().length < 2) return 'Enter the name of the bank or finance company.';
    if (f.name.trim().length < 2) return 'Enter the RC account name.';
    if (!a && !cats.length) return 'Choose at least one product category.';
    if (!a && (limit === null || limit <= 0)) return 'Enter the sanctioned limit in rupees.';
    if (!a && !f.validFrom) return 'Enter the start date.';
    if (!a && !f.validTo) return 'Enter the expiry date.';
    const year = yearProblem(f.validFrom) ?? yearProblem(f.validTo); if (year) return year;
    if (f.validFrom && f.validTo && f.validTo <= f.validFrom) return 'The expiry date must be after the start date.';
    if (interest !== null && !(interest >= 0 && interest <= 100)) return 'The interest rate must be between 0 and 100%.';
    if (f.last4 && !/^\d{4}$/.test(f.last4)) return 'Account number: enter only the last 4 digits.';
    const lp = Number(f.lowPct); if (!(lp >= 0 && lp <= 100)) return 'Low-limit alert must be between 0 and 100%.';
    if (overdraft === null || held === null) return 'Enter a valid amount in rupees (up to 2 decimals).';
    if (needsReason && !f.reason.trim()) return 'Enter the reason for this change.';
    return '';
  };
  const input = () => ({ name: f.name.trim(), last4: f.last4, branch: f.branch.trim(), validFrom: f.validFrom || null, validTo: f.validTo || null, lowPct: Number(f.lowPct), facilityRef: f.facilityRef.trim(), categories: cats,
    products: prods.filter((p) => choosable.some((x) => x.id === p)), interest, terms: f.terms.trim(), notes: f.notes.trim() });
  const save = async () => {
    const e = check(); setErr(e); if (e) return;
    setBusy(true);
    try {
      let id = a?.account_id ?? '', partner = a?.partner_id ?? f.partner;
      if (a) await rcSaveDetails(id, { ...input(), status: f.status, reason: f.reason.trim(), overdraft: overdraft!, held: held! });
      else {
        if (partner === 'new') { partner = await rcAddPartner(f.newPartner); set({ partner }); await onLists(); }
        id = await rcCreateAccount({ ...input(), partner, limit: limit!, date: f.validFrom > today() ? today() : f.validFrom, remarks: f.remarks.trim(), clientKey });
      }
      let lost = 0; for (const x of files) await rcAddDocument(partner, id, x).catch(() => { lost++; }); // the account is saved already
      toast(lost ? 'Saved, but a document could not be uploaded. Please add it on the account page.' : a ? 'RC updated' : 'New RC added', lost ? 'error' : undefined); onDone();
    } catch (x) { setErr(rcError(x)); setStep('edit'); } finally { setBusy(false); }
  };
  const review = () => { const e = check(); setErr(e); if (!e) setStep('review'); };
  const shared = cats.length > 1;

  return (
    <Modal open onClose={onClose} size="lg" title={a ? 'Edit RC' : 'Add new RC'} subtitle={a ? `${a.partner_name} · the sanctioned limit changes only with “Enhance”, “Reduce” or “Renew”` : 'The limit that a bank or finance company has given. It is full again on the 1st of every month.'}
      footer={a ? <><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="gold" disabled={busy} icon={busy ? spin : undefined} onClick={() => void save()}>Save changes</Button></>
        : steps(step, busy, { close: onClose, review, back: () => setStep('edit'), save: () => void save() })}>
      {step === 'review' ? (
        <div className="space-y-4">
          <dl className="grid gap-x-6 gap-y-2 rounded-xl bg-surface-muted p-4 text-sm sm:grid-cols-2">
            <Row k="Finance partner" v={partnerName} /><Row k="RC account" v={f.name} /><Row k="Sanctioned limit" v={rupee(limit)} /><Row k={shared ? 'Shared limit for' : 'Product'} v={categories.filter((c) => cats.includes(c.id)).map((c) => c.name).join(', ')} />
            <Row k="Valid" v={`${fmtDate(f.validFrom)} – ${fmtDate(f.validTo)}`} />{f.facilityRef && <Row k="DSA code" v={f.facilityRef} />}{interest !== null && <Row k="Interest rate" v={`${interest}%`} />}{files.length > 0 && <Row k="Documents" v={files.map((x) => x.name).join(', ')} />}
          </dl>
          <Effect label="Available at the start" before={0} after={limit ?? 0} />
          <Err text={err} />
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            {!a && <Field label="Finance partner" required><Select value={f.partner} onChange={(e) => set({ partner: e.target.value })}><option value="">Choose…</option>{partners.map((p) => <option key={p.partner_id} value={p.partner_id}>{p.partner_name}</option>)}<option value="new">+ New finance partner</option></Select></Field>}
            {f.partner === 'new' && <Field label="Name of the bank or finance company" required hint="It is not shown on the website."><Input value={f.newPartner} maxLength={80} onChange={(e) => set({ newPartner: e.target.value })} /></Field>}
            <Field label="RC account name" required><Input value={f.name} maxLength={120} placeholder="e.g. Axis Bank Tractor RC" onChange={(e) => set({ name: e.target.value })} /></Field>
            <Field label="DSA code"><Input value={f.facilityRef} maxLength={80} onChange={(e) => set({ facilityRef: e.target.value })} /></Field>
            {!a && <Field label="Sanctioned limit (₹)" required><Input value={f.limit} inputMode="decimal" placeholder="e.g. 30,00,000" leading={<IndianRupee size={15} />} onChange={(e) => set({ limit: e.target.value })} /></Field>}
            <Field label="Interest rate (% per year)"><Input value={f.interest} inputMode="decimal" placeholder="Optional" onChange={(e) => set({ interest: e.target.value.replace(/[^\d.]/g, '') })} /></Field>
            <Field label="Start date" required={!a}><Input type="date" value={f.validFrom} onChange={(e) => set({ validFrom: e.target.value })} /></Field>
            <Field label="Expiry date" required={!a} hint={a?.valid_to ? 'Changes with “Renew limit”' : undefined}><Input type="date" value={f.validTo} disabled={!!a?.valid_to} onChange={(e) => set({ validTo: e.target.value })} /></Field>
          </div>
          <Group title={a ? 'Product categories' : 'Product categories *'}>
            <Chips items={categories.filter((c) => c.active || cats.includes(c.id))} chosen={cats} onToggle={(id) => setCats((c) => flip(c, id))} />
            <div className="flex max-w-sm gap-2"><Input value={newCat} maxLength={80} placeholder="Another category" aria-label="Another category" onChange={(e) => setNewCat(e.target.value)} /><Button variant="outline" disabled={busy || !newCat.trim()} icon={<Plus size={15} />} onClick={() => void addCategory()}>Add</Button></div>
            {shared && <InfoNote>This is one shared limit for all chosen products. It counts once in the total.</InfoNote>}
          </Group>
          {choosable.length > 0 && <Group title="Only for certain products (optional)"><p className="text-xs text-ink-faint">Choose none if every product of the category is allowed.</p><Chips items={choosable} chosen={prods} onToggle={(id) => setProds((p) => flip(p, id))} /></Group>}
          <Field label="Terms and repayment conditions"><Textarea rows={2} value={f.terms} maxLength={1000} onChange={(e) => set({ terms: e.target.value })} /></Field>
          <Field label="Documents (sanction letter, agreement)" hint="PDF or photo, up to 10 MB each. Kept private."><FileInput multiple accept={FILES} onFiles={setFiles} /></Field>
          {!a && <Field label="Remarks"><Textarea rows={2} value={f.remarks} maxLength={1000} onChange={(e) => set({ remarks: e.target.value })} /></Field>}
          <Field label="Internal notes" hint="Only for your own staff. The finance partner does not see them."><Textarea rows={2} value={f.notes} maxLength={2000} onChange={(e) => set({ notes: e.target.value })} /></Field>
          {a && (
            <div className="grid gap-4 rounded-xl border border-line p-4 sm:grid-cols-2">
              <Field label="Amount held back (₹)" hint="This part of the limit cannot be used now."><Input value={f.held} inputMode="decimal" leading={<IndianRupee size={15} />} onChange={(e) => set({ held: e.target.value })} /></Field>
              {isOwner && <Field label="Overdraft allowed (₹)" hint="How far the limit may go below zero. Normally 0."><Input value={f.overdraft} inputMode="decimal" leading={<IndianRupee size={15} />} onChange={(e) => set({ overdraft: e.target.value })} /></Field>}
              {isOwner && <Field label="Account status"><Select value={f.status} onChange={(e) => set({ status: e.target.value as 'active' })}><option value="active">Active</option><option value="suspended">Suspended</option><option value="closed">Closed</option></Select></Field>}
              {needsReason && <Field label="Reason" className="sm:col-span-2" required><Textarea rows={2} value={f.reason} maxLength={500} onChange={(e) => set({ reason: e.target.value })} /></Field>}
            </div>
          )}
          <button type="button" className="flex items-center gap-1.5 text-sm font-medium text-navy-700" aria-expanded={more} onClick={() => setMore(!more)}><ChevronDown size={15} className={cn('transition', more && 'rotate-180')} />More details</button>
          {more && <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Branch"><Input value={f.branch} maxLength={120} onChange={(e) => set({ branch: e.target.value })} /></Field>
            <Field label="Account number (last 4 digits)"><Input value={f.last4} maxLength={4} inputMode="numeric" onChange={(e) => set({ last4: e.target.value.replace(/\D/g, '') })} /></Field>
            <Field label="Low-limit alert below (%)"><Input value={f.lowPct} inputMode="decimal" onChange={(e) => set({ lowPct: e.target.value })} /></Field>
          </div>}
          <Err text={err} />
        </div>
      )}
    </Modal>
  );
}
const REASONS = ['Added by mistake', 'Added twice', 'The bank has ended this limit', 'Other'];
/** Takes an RC out of every list and total. Its entries are kept, so it can be brought back. */
export function DeleteRcModal({ account, onClose, onDone }: { account: RcAccount; onClose: () => void; onDone: () => void }) {
  const { toast } = useStore();
  const [reason, setReason] = useState(''); const [other, setOther] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const go = async () => {
    const why = reason === 'Other' ? other.trim() : reason;
    if (why.length < 2) return setErr(reason === 'Other' ? 'Write the reason' : 'Choose why it is deleted');
    setBusy(true); setErr('');
    try { await rcDeleteAccount(account.account_id, why); toast('RC deleted'); onDone(); } catch (x) { setErr(rcError(x)); setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} size="sm" title="Delete this RC?" subtitle={<span data-no-translate>{account.account_name} · {account.partner_name}</span>}
      footer={<><Button variant="outline" onClick={onClose}>Keep it</Button><Button variant="danger" disabled={busy} onClick={() => void go()}>Delete</Button></>}>
      <div className="space-y-4">
        <p className="text-sm text-ink-soft">It goes out of every list and total. Its entries and documents are kept, and it can be brought back.</p>
        {account.outstanding > 0 && <InfoNote>{`${rupee(account.outstanding)} of this limit is in use this month.`}</InfoNote>}
        <Field label="Why?" required error={reason === 'Other' ? undefined : err}><Select value={reason} onChange={(e) => { setReason(e.target.value); setErr(''); }}><option value="">Choose…</option>{REASONS.map((r) => <option key={r} value={r}>{r}</option>)}</Select></Field>
        {reason === 'Other' && <Field label="Reason" required error={err}><Input value={other} maxLength={300} onChange={(e) => { setOther(e.target.value); setErr(''); }} autoFocus /></Field>}
      </div>
    </Modal>
  );
}
/** Money of several accounts added up, in paise. An account with a shared limit is one account, so it counts once. */
export function useTotals(accounts: RcAccount[]) {
  return useMemo(() => { const t = (k: 'sanctioned' | 'outstanding' | 'pending_recovery' | 'available') => fromPaise(accounts.reduce((s, x) => s + toPaise(x[k]), 0)); return { sanctioned: t('sanctioned'), outstanding: t('outstanding'), pending: t('pending_recovery'), available: t('available') }; }, [accounts]);
}
