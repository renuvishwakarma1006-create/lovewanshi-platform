import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, BadgeCheck, CalendarDays, Check, CheckCircle2, Clock, FileText, Info, Loader2, Package, PackageSearch, RefreshCw, ShieldCheck, Star, Wrench, X } from 'lucide-react';
import { Badge, Button, Field, Input, Modal, Stars, Textarea } from '@/components/ui';
import { WaIcon } from '@/components/site/WhatsAppButton';
import { useStore } from '@/store/AppStore';
import { cn, isValidMobile } from '@/lib/format';
import { fmtDate, fmtDateTime } from '@/lib/date';
import {
  BOOKING_STATUSES, GROUP_LABEL, ITEM_KINDS, STOCK_LABEL, errMessage, partImage, partPrice, requestPart, respondQuotation, rupees, statusLabel, statusTone, submitFeedback, waText,
  type CatalogService, type PriceBreakdown, type Quotation, type ServicePackage, type SparePart, type TrackedBooking,
} from '@/services/serviceCentre';

// ---------------------------------------------------------------- states
export function LoadingBlock({ label = 'Loading…', className }: { label?: string; className?: string }) {
  return <div role="status" className={cn('flex items-center justify-center gap-2 py-16 text-sm text-ink-soft', className)}><Loader2 size={18} className="animate-spin text-gold-600" />{label}</div>;
}
export function ErrorBlock({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="mx-auto flex max-w-lg flex-col items-center gap-3 rounded-2xl border border-red-200 bg-red-50/70 px-6 py-8 text-center">
      <AlertTriangle className="text-red-500" />
      <p className="text-sm text-red-700">{message}</p>
      {onRetry && <Button variant="outline" size="sm" icon={<RefreshCw size={14} />} onClick={onRetry}>Try again</Button>}
    </div>
  );
}
export function EmptyBlock({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-white/60 px-6 py-10 text-center">
      <span className="text-gold-600">{icon ?? <Info />}</span>
      <p className="font-serif text-[19px]">{title}</p>
      {text && <p className="max-w-md text-sm text-ink-soft">{text}</p>}
      {action}
    </div>
  );
}

// ---------------------------------------------------------------- headings
export function SectionHead({ eyebrow, title, sub, action, light }: { eyebrow: string; title: ReactNode; sub?: ReactNode; action?: ReactNode; light?: boolean }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <p className={cn('font-caps inline-flex items-center gap-3 text-[12px]', light ? 'text-gold-300' : 'text-gold-700')}><span className="h-px w-10 bg-gold-500" />{eyebrow}</p>
        <h2 className={cn('mt-2 text-[32px] leading-[1.08] sm:text-[40px]', light && 'text-white')}>{title}</h2>
        {sub && <p className={cn('mt-3 text-[15px] leading-relaxed', light ? 'text-white/75' : 'text-ink-soft')}>{sub}</p>}
      </div>
      {action}
    </div>
  );
}

// ---------------------------------------------------------------- status
export function StatusPill({ status }: { status: string }) {
  return <Badge tone={statusTone(status)} dot>{statusLabel(status)}</Badge>;
}
const TRACK_STEPS = ['new', 'confirmed', 'vehicle-received', 'inspection', 'in-progress', 'completed'] as const;
export function StatusSteps({ status }: { status: string }) {
  if (status === 'cancelled') return <div className="flex items-center gap-2 rounded-xl bg-slate-100 px-4 py-3 text-sm text-ink-soft"><X size={16} />This booking was cancelled.</div>;
  const order = BOOKING_STATUSES.map((s) => s.id);
  const idx = order.indexOf(status as never);
  return (
    <ol className="grid grid-cols-3 gap-y-4 sm:grid-cols-6" aria-label="Service progress">
      {TRACK_STEPS.map((s, i) => {
        const done = order.indexOf(s) <= idx;
        const current = s === status || (status === 'under-review' && s === 'new') || (status === 'waiting-parts' && s === 'in-progress');
        return (
          <li key={s} className="relative flex flex-col items-center text-center">
            {i > 0 && <span className={cn('absolute right-1/2 top-4 hidden h-0.5 w-full sm:block', done ? 'bg-gold-500' : 'bg-line')} aria-hidden />}
            <span className={cn('relative z-[1] flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs', done ? 'border-gold-500 bg-gold-500 text-white' : 'border-line bg-white text-ink-faint', current && 'ring-4 ring-gold-200')}>
              {done ? <Check size={15} /> : i + 1}
            </span>
            <span className={cn('mt-1.5 text-[11.5px] leading-tight', done ? 'text-ink' : 'text-ink-faint')}>{statusLabel(s)}</span>
          </li>
        );
      })}
    </ol>
  );
}

// ---------------------------------------------------------------- prices
export function PriceTag({ value, suffix, unpublished = 'Final price after inspection', className }: { value: number | null | undefined; suffix?: string; unpublished?: string; className?: string }) {
  if (value === null || value === undefined) return <span className={cn('text-[13px] italic text-ink-soft', className)}>{unpublished}</span>;
  return <span className={cn('font-serif text-[20px] text-navy-900', className)}>{rupees(value)}{suffix && <span className="ml-1 font-sans text-xs text-ink-faint">{suffix}</span>}</span>;
}

export function BreakdownTable({ b, compact }: { b: PriceBreakdown; compact?: boolean }) {
  const rows: [string, number, string?][] = [
    ['Spare parts', b.parts, 'MRP-inclusive'],
    ['Labour charges', b.labour],
    ['Inspection charges', b.inspection],
    ['Service package charges', b.packages],
    ['Additional repair charges', b.additional],
  ];
  return (
    <div className="space-y-3">
      {!compact && b.lines.length > 0 && (
        <ul className="space-y-1.5 border-b border-line pb-3 text-[13px]">
          {b.lines.map((l, i) => <li key={i} className="flex justify-between gap-3"><span className="text-ink-soft">{l.label}</span><span className={l.amount === null ? 'italic text-ink-faint' : ''}>{rupees(l.amount)}</span></li>)}
        </ul>
      )}
      <dl className="space-y-1.5 text-sm">
        {rows.map(([l, v, note]) => (
          <div key={l} className="flex justify-between gap-3"><dt className="text-ink-soft">{l}{note && <span className="ml-1 text-[11px] text-ink-faint">({note})</span>}</dt><dd>{rupees(v)}</dd></div>
        ))}
        {b.gstApplied
          ? <div className="flex justify-between gap-3"><dt className="text-ink-soft">GST on service charges ({b.gstRate}%)</dt><dd>{rupees(b.gst)}</dd></div>
          : <div className="flex justify-between gap-3 text-[12px] text-ink-faint"><dt>GST</dt><dd>Not applicable</dd></div>}
        <div className="flex items-baseline justify-between gap-3 border-t border-line pt-2.5"><dt className="font-medium">Estimated total</dt><dd className="font-serif text-[24px] text-navy-900">{rupees(b.total)}{(b.unknown || b.needsInspection) && <span className="text-sm">*</span>}</dd></div>
      </dl>
      {(b.unknown || b.needsInspection) && (
        <p className="flex gap-2 rounded-xl bg-gold-50 px-3 py-2.5 text-[12.5px] text-gold-800"><Info size={15} className="mt-0.5 shrink-0" />
          {b.unknown ? 'Some prices are confirmed only after inspection. ' : ''}Final price after inspection — we share a quotation for your approval before any extra work.</p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- cards
export function ServiceCard({ s, selected, onToggle, bookHref }: { s: CatalogService; selected?: boolean; onToggle?: () => void; bookHref?: string }) {
  return (
    <article className={cn('group flex flex-col rounded-[20px] border bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift', selected ? 'border-gold-500 ring-2 ring-gold-200' : 'border-line')}>
      <div className="flex items-start justify-between gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-navy-900 text-gold-300"><Wrench size={18} /></span>
        <span className="font-caps text-[10.5px] text-gold-700">{GROUP_LABEL[s.service_group]}</span>
      </div>
      <h3 className="mt-4 font-serif text-[21px] leading-tight">{s.name}</h3>
      {s.description && <p className="mt-2 flex-1 text-[13.5px] leading-relaxed text-ink-soft">{s.description}</p>}
      <dl className="mt-4 space-y-1 border-t border-line pt-3 text-[13px]">
        <div className="flex justify-between"><dt className="text-ink-faint">Labour</dt><dd><PriceTag value={s.labour_charge} unpublished="After inspection" className="text-[15px]" /></dd></div>
        {s.inspection_charge !== null && <div className="flex justify-between"><dt className="text-ink-faint">Inspection</dt><dd>{rupees(s.inspection_charge)}</dd></div>}
        {s.parts_estimate !== null && <div className="flex justify-between"><dt className="text-ink-faint">Usual parts (est.)</dt><dd>{rupees(s.parts_estimate)}</dd></div>}
        {s.duration_hours !== null && <div className="flex justify-between"><dt className="text-ink-faint">Time</dt><dd className="flex items-center gap-1"><Clock size={12} />~{s.duration_hours} h</dd></div>}
      </dl>
      {s.requires_inspection && <p className="mt-2 text-[11.5px] text-gold-700">Final price after inspection</p>}
      <div className="mt-4 flex gap-2">
        {onToggle && <Button size="sm" variant={selected ? 'gold' : 'outline'} className="flex-1" onClick={onToggle} aria-pressed={selected}>{selected ? <><Check size={14} />Added</> : 'Add to estimate'}</Button>}
        {bookHref && <Link to={bookHref} className="btn btn-sm flex-1 bg-navy-900 text-white hover:bg-navy-800">Book</Link>}
      </div>
    </article>
  );
}

export function PackageCard({ p, categoryName, selected, onToggle, bookHref }: { p: ServicePackage; categoryName?: string; selected?: boolean; onToggle?: () => void; bookHref?: string }) {
  const offerActive = p.offer_price !== null && (!p.offer_valid_until || p.offer_valid_until >= new Date().toISOString().slice(0, 10));
  return (
    <article className={cn('relative flex flex-col overflow-hidden rounded-[22px] border bg-gradient-to-b from-white to-surface-muted p-6 shadow-card', selected ? 'border-gold-500 ring-2 ring-gold-200' : 'border-line')}>
      {offerActive && p.offer_text && <span className="absolute right-4 top-4 rounded-full bg-gold-500 px-3 py-1 text-[11px] font-medium text-white">{p.offer_text}</span>}
      <Package className="text-gold-600" size={22} />
      <h3 className="mt-3 pr-20 font-serif text-[23px] leading-tight">{p.name}</h3>
      {categoryName && <p className="text-[12px] text-ink-faint">{categoryName}</p>}
      {p.description && <p className="mt-2 text-[13.5px] text-ink-soft">{p.description}</p>}
      {p.inclusions.length > 0 && (
        <ul className="mt-4 flex-1 space-y-1.5 text-[13.5px]">
          {p.inclusions.map((x) => <li key={x} className="flex gap-2"><CheckCircle2 size={15} className="mt-0.5 shrink-0 text-navy-600" />{x}</li>)}
        </ul>
      )}
      <div className="mt-5 border-t border-line pt-4">
        {offerActive ? (
          <p><span className="font-serif text-[26px] text-navy-900">{rupees(p.offer_price)}</span> {p.price !== null && <s className="ml-1 text-sm text-ink-faint">{rupees(p.price)}</s>}
            {p.offer_valid_until && <span className="block text-[11.5px] text-gold-700">Offer valid till {fmtDate(p.offer_valid_until)}</span>}</p>
        ) : <PriceTag value={p.price} className="text-[26px]" unpublished="Price on request" />}
        {p.duration_hours !== null && <p className="mt-1 flex items-center gap-1 text-[12px] text-ink-faint"><Clock size={12} />About {p.duration_hours} hours</p>}
      </div>
      <div className="mt-4 flex gap-2">
        {onToggle && <Button size="sm" variant={selected ? 'gold' : 'outline'} className="flex-1" onClick={onToggle} aria-pressed={selected}>{selected ? 'Added' : 'Add to estimate'}</Button>}
        {bookHref && <Link to={bookHref} className="btn btn-sm flex-1 bg-navy-900 text-white hover:bg-navy-800">Book package</Link>}
      </div>
    </article>
  );
}

export function StockBadge({ status }: { status: SparePart['stock_status'] }) {
  return <Badge tone={status === 'in-stock' ? 'green' : status === 'low-stock' ? 'gold' : 'red'} dot>{STOCK_LABEL[status]}</Badge>;
}
export function PartImage({ part, className }: { part: SparePart; className?: string }) {
  const src = partImage(part);
  return src
    ? <img src={src} alt={part.name} loading="lazy" className={cn('h-full w-full object-contain', className)} />
    : <div className={cn('flex h-full w-full flex-col items-center justify-center gap-1 bg-[radial-gradient(circle_at_30%_20%,#f5eedb,#eef6f2)] text-navy-700/60', className)}><PackageSearch size={36} /><span className="text-[11px]">Photo coming soon</span></div>;
}
export function PartCard({ part, categoryName, onRequest }: { part: SparePart; categoryName?: string; onRequest: () => void }) {
  const price = partPrice(part);
  return (
    <article className="group flex flex-col overflow-hidden rounded-[20px] border border-line bg-white shadow-card transition hover:-translate-y-0.5 hover:shadow-lift">
      <Link to={`/parts/${part.id}`} className="relative block aspect-[4/3] overflow-hidden bg-surface-muted p-3">
        <PartImage part={part} className="transition duration-500 group-hover:scale-[1.04]" />
        {part.discount_pct > 0 && <span className="absolute left-3 top-3 rounded-full bg-navy-900 px-2.5 py-1 text-[11px] text-gold-200">{part.discount_pct}% off MRP</span>}
        {part.classification && <span className="absolute right-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[11px] text-navy-800 shadow-card">{part.classification === 'genuine' ? 'Genuine' : 'Aftermarket'}</span>}
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <p className="text-[11.5px] text-ink-faint">{[categoryName, part.brand].filter(Boolean).join(' · ')}</p>
        <Link to={`/parts/${part.id}`} className="mt-0.5 font-serif text-[18px] leading-snug hover:text-navy-700">{part.name}</Link>
        <p className="mt-0.5 text-[11.5px] text-ink-faint" data-no-translate>Part no. {part.sku}</p>
        <div className="mt-3 flex items-end justify-between gap-2">
          <div>
            {price !== null ? <span className="font-serif text-[21px] text-navy-900">{rupees(price)}</span> : <span className="text-[13px] italic text-ink-soft">Price on request</span>}
            {part.mrp !== null && part.selling_price !== null && part.selling_price < part.mrp && <s className="ml-1.5 text-[12px] text-ink-faint">{rupees(part.mrp)}</s>}
          </div>
          <StockBadge status={part.stock_status} />
        </div>
        <Button size="sm" variant="outline" className="mt-4" onClick={onRequest}>Request this part</Button>
      </div>
    </article>
  );
}

// ---------------------------------------------------------------- request part
export function RequestPartModal({ open, onClose, part, prefill }: { open: boolean; onClose: () => void; part?: SparePart | null; prefill?: { category?: string; brand?: string; model?: string } }) {
  const { state } = useStore();
  const [f, setF] = useState({ part_name: '', part_number: '', brand_name: prefill?.brand ?? '', model_name: prefill?.model ?? '', quantity: '1', name: '', phone: '', message: '' });
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [serverErr, setServerErr] = useState('');
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));
  const close = () => { onClose(); setTimeout(() => { setDone(null); setServerErr(''); setErr({}); }, 200); };

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!part && f.part_name.trim().length < 2) e.part_name = 'Enter the part name';
    const q = Number(f.quantity);
    if (!Number.isInteger(q) || q < 1 || q > 999) e.quantity = 'Enter a quantity from 1 to 999';
    if (f.name.trim().length < 2) e.name = 'Enter your name';
    if (!isValidMobile(f.phone)) e.phone = 'Enter a valid 10-digit mobile number';
    setErr(e); if (Object.keys(e).length) return;
    setBusy(true); setServerErr('');
    try {
      const ref = await requestPart({ part_id: part?.id, part_name: part?.name ?? f.part_name.trim(), part_number: part?.sku ?? (f.part_number.trim() || undefined), category: prefill?.category,
        brand_name: f.brand_name.trim() || undefined, model_name: f.model_name.trim() || undefined, quantity: q, name: f.name.trim(), phone: f.phone.replace(/\D/g, '').slice(-10), message: f.message.trim() || undefined });
      setDone(ref);
    } catch (x) { setServerErr(errMessage(x)); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={close} title={done ? 'Request received' : 'Request this part'} subtitle={done ? undefined : 'We check availability and send you a quotation. No payment is taken online.'}
      footer={done ? <Button onClick={close}>Done</Button> : <><Button variant="ghost" onClick={close}>Cancel</Button><Button variant="gold" data-lead-form="spare_part" onClick={submit} disabled={busy}>{busy ? <Loader2 size={15} className="animate-spin" /> : null}Send request</Button></>}>
      {done ? (
        <div className="space-y-3 text-center">
          <CheckCircle2 className="mx-auto text-navy-600" size={40} />
          <p>Your request number is <b className="font-serif text-[20px]" data-no-translate>{done}</b>.</p>
          <p className="text-sm text-ink-soft">Our parts desk will call or WhatsApp you with availability and price.</p>
          {state.settings.whatsapp && <a href={waText(state.settings.whatsapp, `Namaste, I sent spare part request ${done}.`)} target="_blank" rel="noreferrer" className="btn btn-md bg-[#25d366] text-[#063b2b]"><WaIcon size={16} />Follow up on WhatsApp</a>}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {part ? (
            <div className="rounded-xl bg-surface-muted p-3 sm:col-span-2"><p className="font-medium">{part.name}</p><p className="text-xs text-ink-faint" data-no-translate>Part no. {part.sku}{part.brand ? ` · ${part.brand}` : ''}</p></div>
          ) : (<>
            <Field label="Part name" required error={err.part_name}><Input value={f.part_name} onChange={(e) => set('part_name', e.target.value)} invalid={!!err.part_name} placeholder="e.g. Clutch plate" /></Field>
            <Field label="Part number (if known)"><Input value={f.part_number} onChange={(e) => set('part_number', e.target.value)} /></Field>
          </>)}
          <Field label="Vehicle brand"><Input value={f.brand_name} onChange={(e) => set('brand_name', e.target.value)} placeholder="e.g. Mahindra" /></Field>
          <Field label="Vehicle model"><Input value={f.model_name} onChange={(e) => set('model_name', e.target.value)} placeholder="e.g. 575 DI" /></Field>
          <Field label="Quantity" required error={err.quantity}><Input type="number" min={1} max={999} value={f.quantity} onChange={(e) => set('quantity', e.target.value)} invalid={!!err.quantity} /></Field>
          <Field label="Your name" required error={err.name}><Input value={f.name} onChange={(e) => set('name', e.target.value)} invalid={!!err.name} autoComplete="name" /></Field>
          <Field label="Mobile number" required error={err.phone} className="sm:col-span-2"><Input inputMode="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} invalid={!!err.phone} placeholder="98XXX XXXXX" autoComplete="tel" /></Field>
          <Field label="Message (optional)" className="sm:col-span-2"><Textarea rows={2} value={f.message} onChange={(e) => set('message', e.target.value)} /></Field>
          {serverErr && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{serverErr}</p>}
        </div>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------- quotation / invoice
export function QuotationView({ q, action }: { q: Pick<Quotation, 'ref' | 'kind' | 'status' | 'lines' | 'parts_total' | 'labour_total' | 'inspection_total' | 'package_total' | 'additional_total' | 'gst_total' | 'grand_total' | 'notes' | 'valid_until' | 'amount_paid' | 'paid_at' | 'created_at'>; action?: ReactNode }) {
  const kindLabel = (k: string) => ITEM_KINDS.find((x) => x.id === k)?.label ?? k;
  const tone = q.status === 'approved' || q.status === 'paid' ? 'green' : q.status === 'rejected' || q.status === 'void' ? 'red' : q.status === 'sent' || q.status === 'issued' ? 'gold' : 'gray';
  return (
    <div className="rounded-2xl border border-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <p className="flex items-center gap-2 font-medium"><FileText size={16} className="text-gold-600" />{q.kind === 'invoice' ? 'Invoice' : 'Quotation'} <span className="text-ink-faint" data-no-translate>{q.ref}</span></p>
        <div className="flex items-center gap-2"><Badge tone={tone}>{q.status === 'sent' ? 'Awaiting approval' : q.status === 'issued' ? 'Payment due' : q.status.charAt(0).toUpperCase() + q.status.slice(1)}</Badge><span className="text-xs text-ink-faint">{fmtDate(q.created_at)}</span></div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] text-[13px]">
          <thead className="text-left text-[11px] uppercase tracking-wider text-ink-faint"><tr><th className="px-4 py-2 font-normal">Item</th><th className="px-2 py-2 font-normal">Type</th><th className="px-2 py-2 text-right font-normal">Qty</th><th className="px-2 py-2 text-right font-normal">Rate</th><th className="px-4 py-2 text-right font-normal">Amount</th></tr></thead>
          <tbody>
            {q.lines.map((l, i) => (
              <tr key={i} className="border-t border-[#f0f2f5]"><td className="px-4 py-2">{l.description}{Number(l.gst_rate) > 0 && <span className="ml-1 text-[11px] text-ink-faint">+{Number(l.gst_rate)}% GST</span>}</td><td className="px-2 py-2 text-ink-soft">{kindLabel(l.kind)}</td><td className="px-2 py-2 text-right">{Number(l.quantity)}</td><td className="px-2 py-2 text-right">{rupees(Number(l.unit_price))}</td><td className="px-4 py-2 text-right">{rupees(Number(l.amount))}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="space-y-1 border-t border-line px-4 py-3 text-sm">
        {([['Spare parts', q.parts_total], ['Labour', q.labour_total], ['Inspection', q.inspection_total], ['Service package', q.package_total], ['Additional repairs', q.additional_total]] as const)
          .filter(([, v]) => Number(v) > 0).map(([l, v]) => <div key={l} className="flex justify-between"><dt className="text-ink-soft">{l}</dt><dd>{rupees(Number(v))}</dd></div>)}
        {Number(q.gst_total) > 0 && <div className="flex justify-between"><dt className="text-ink-soft">GST</dt><dd>{rupees(Number(q.gst_total))}</dd></div>}
        <div className="flex items-baseline justify-between border-t border-line pt-2"><dt className="font-medium">Total</dt><dd className="font-serif text-[22px] text-navy-900">{rupees(Number(q.grand_total))}</dd></div>
        {q.status === 'paid' && q.amount_paid !== null && <div className="flex justify-between text-navy-700"><dt className="flex items-center gap-1"><BadgeCheck size={14} />Paid{q.paid_at ? ` on ${fmtDate(q.paid_at)}` : ''}</dt><dd>{rupees(Number(q.amount_paid))}</dd></div>}
      </dl>
      {(q.notes || q.valid_until) && <p className="border-t border-line px-4 py-2.5 text-[12.5px] text-ink-soft">{q.notes}{q.valid_until && <span className="block text-ink-faint">Valid until {fmtDate(q.valid_until)}</span>}</p>}
      {action && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-4 py-3">{action}</div>}
    </div>
  );
}

// ---------------------------------------------------------------- tracking view (public page + customer dashboard)
export function TrackedBookingView({ data, phone, onChanged }: { data: TrackedBooking; phone?: string; onChanged: () => void }) {
  const { toast, state } = useStore();
  const [busy, setBusy] = useState('');
  const [rating, setRating] = useState(data.feedback?.rating ?? 0);
  const [comment, setComment] = useState(data.feedback?.comment ?? '');
  const respond = async (id: string, approve: boolean) => {
    setBusy(id + approve);
    try { await respondQuotation(data.ref, phone ?? '', id, approve); toast(approve ? 'Quotation approved — we will start the work' : 'Quotation declined. We will call you.', approve ? 'success' : 'info'); onChanged(); }
    catch (e) { toast(errMessage(e), 'error'); } finally { setBusy(''); }
  };
  const sendFeedback = async () => {
    if (!rating) { toast('Choose a star rating', 'error'); return; }
    setBusy('fb');
    try { await submitFeedback(data.ref, phone ?? '', rating, comment); toast('Thank you for your feedback!'); onChanged(); }
    catch (e) { toast(errMessage(e), 'error'); } finally { setBusy(''); }
  };
  const invoice = data.quotations.filter((q) => q.kind === 'invoice').slice(-1)[0];
  const quotes = data.quotations.filter((q) => q.kind === 'quotation');
  return (
    <div className="space-y-5">
      <div className="rounded-[22px] border border-line bg-white p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs text-ink-faint">Booking</p>
            <p className="font-serif text-[28px] leading-none" data-no-translate>{data.ref}</p>
            <p className="mt-1 text-sm text-ink-soft">{data.category} · {data.brand} {data.model}{data.registration_no ? ` · ${data.registration_no}` : ''}</p>
          </div>
          <StatusPill status={data.status} />
        </div>
        <div className="mt-6"><StatusSteps status={data.status} /></div>
        <dl className="mt-6 grid gap-3 text-sm sm:grid-cols-3">
          <div className="rounded-xl bg-surface-muted p-3"><dt className="text-[11.5px] text-ink-faint">Service requested</dt><dd className="mt-0.5">{data.service}</dd></div>
          <div className="rounded-xl bg-surface-muted p-3"><dt className="flex items-center gap-1 text-[11.5px] text-ink-faint"><CalendarDays size={12} />Preferred date</dt><dd className="mt-0.5">{fmtDate(data.preferred_date)}{data.preferred_time ? ` · ${data.preferred_time}` : ''}</dd></div>
          <div className="rounded-xl bg-surface-muted p-3"><dt className="flex items-center gap-1 text-[11.5px] text-ink-faint"><Clock size={12} />{data.completed_at ? 'Completed on' : 'Estimated completion'}</dt>
            <dd className="mt-0.5">{data.completed_at ? fmtDate(data.completed_at) : data.estimated_completion ? fmtDate(data.estimated_completion) : 'Shared after inspection'}</dd></div>
        </dl>
        {data.problem && <p className="mt-3 text-sm text-ink-soft"><span className="text-ink-faint">Problem described: </span>{data.problem}</p>}
        {data.cancelled_reason && <p className="mt-3 text-sm text-red-600">Reason: {data.cancelled_reason}</p>}
      </div>

      {data.inspections.length > 0 && (
        <section className="rounded-[22px] border border-line bg-white p-5 shadow-card">
          <h3 className="flex items-center gap-2 font-serif text-[20px]"><ShieldCheck size={18} className="text-gold-600" />Inspection report</h3>
          <div className="mt-3 space-y-3">
            {data.inspections.map((r, i) => (
              <div key={i} className="rounded-xl bg-surface-muted p-3.5 text-sm">
                <p className="text-[11.5px] text-ink-faint">{fmtDateTime(r.at)}{r.odometer ? ` · Odometer/hours: ${r.odometer}` : ''}</p>
                <p className="mt-1 whitespace-pre-line">{r.findings}</p>
                {r.recommendations && <p className="mt-2 whitespace-pre-line text-ink-soft"><b className="font-medium text-ink">Recommended: </b>{r.recommendations}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      {data.parts.length > 0 && (
        <section className="rounded-[22px] border border-line bg-white p-5 shadow-card">
          <h3 className="font-serif text-[20px]">Parts being replaced</h3>
          <ul className="mt-3 divide-y divide-[#f0f2f5] text-sm">{data.parts.map((p, i) => <li key={i} className="flex justify-between py-2"><span>{p.description}</span><span className="text-ink-faint">× {Number(p.quantity)}</span></li>)}</ul>
        </section>
      )}

      {quotes.map((q) => (
        <QuotationView key={q.id} q={q} action={q.status === 'sent' ? (<>
          <Button variant="outline" disabled={!!busy} onClick={() => respond(q.id, false)}>Decline</Button>
          <Button variant="gold" disabled={!!busy} onClick={() => respond(q.id, true)}>{busy === q.id + 'true' && <Loader2 size={14} className="animate-spin" />}Approve quotation</Button>
        </>) : undefined} />
      ))}
      {invoice && <QuotationView q={invoice} />}

      <section className="rounded-[22px] border border-line bg-white p-5 shadow-card">
        <h3 className="font-serif text-[20px]">Updates</h3>
        <ol className="mt-3 space-y-3 border-l border-line pl-5">
          {data.events.slice().reverse().map((e, i) => (
            <li key={i} className="relative text-sm">
              <span className="absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full bg-gold-500 ring-4 ring-white" aria-hidden />
              <p>{e.status ? statusLabel(e.status) : e.note}{e.status && e.note ? ` — ${e.note}` : ''}</p>
              <p className="text-[11.5px] text-ink-faint">{fmtDateTime(e.at)}</p>
            </li>
          ))}
        </ol>
      </section>

      {data.status === 'completed' && (
        <section className="rounded-[22px] border border-line bg-white p-5 shadow-card">
          <h3 className="flex items-center gap-2 font-serif text-[20px]"><Star size={18} className="text-gold-500" />{data.feedback ? 'Your feedback' : 'How was our service?'}</h3>
          <div className="mt-3 space-y-3">
            <Stars value={rating} size={24} onChange={setRating} />
            <Textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Tell us about your experience (optional)" />
            <Button variant="gold" onClick={sendFeedback} disabled={busy === 'fb'}>{data.feedback ? 'Update feedback' : 'Send feedback'}</Button>
          </div>
        </section>
      )}

      {state.settings.whatsapp && (
        <a href={waText(state.settings.whatsapp, `Namaste, I have a question about my service booking ${data.ref}.`)} target="_blank" rel="noreferrer" className="btn btn-md w-full bg-[#25d366] text-[#063b2b] sm:w-auto"><WaIcon size={16} />Ask about this booking on WhatsApp</a>
      )}
    </div>
  );
}
