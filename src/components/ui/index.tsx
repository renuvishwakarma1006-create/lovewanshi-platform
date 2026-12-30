import { createContext, forwardRef, useContext, useEffect, useId, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { Pop, Roll } from '@/motion/parts';
import { useGlide } from '@/motion/motion';
import { CheckCircle2, Info, Star, X, AlertCircle, Inbox } from 'lucide-react';
import { LOCATIONS } from '@/data/catalog';
import { yearProblem } from '@/lib/date';
import { cn, initials } from '@/lib/format';
import { useStore } from '@/store/AppStore';
import { Figure } from './Figure';
import type { FigureName } from './figures';

// ---------- Button ----------
type BtnVariant = 'gold' | 'navy' | 'outline' | 'ghost' | 'ghost-dark' | 'outline-dark' | 'danger';
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { variant?: BtnVariant; size?: 'sm' | 'md' | 'lg'; icon?: ReactNode; iconRight?: ReactNode }
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant = 'navy', size = 'md', icon, iconRight, className, children, type = 'button', ...rest }, ref) {
  return (
    <button ref={ref} type={type} className={cn('btn', `btn-${size}`, `btn-${variant}`, className)} {...rest}>
      {icon}
      {children}
      {iconRight}
    </button>
  );
});

// ---------- Badge ----------
const TONES = {
  gray: 'bg-slate-100 text-slate-700', navy: 'bg-navy-100 text-navy-800', gold: 'bg-gold-100 text-gold-800', green: 'bg-emerald-50 text-emerald-700',
  red: 'bg-red-50 text-red-700', amber: 'bg-amber-50 text-amber-800', blue: 'bg-blue-50 text-blue-700', violet: 'bg-violet-50 text-violet-700', teal: 'bg-teal-50 text-teal-700',
} as const;
export type Tone = keyof typeof TONES;
export function Badge({ tone = 'gray', children, dot, className }: { tone?: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cn('chip', TONES[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />}
      {children}
    </span>
  );
}

const STATUS_TONE: Record<string, Tone> = {
  new: 'blue', contacted: 'violet', negotiation: 'gold', pending: 'amber', converted: 'green', lost: 'gray',
  submitted: 'blue', 'under-review': 'violet', 'documents-required': 'amber', approved: 'green', rejected: 'red', completed: 'teal',
  requested: 'blue', scheduled: 'violet', 'in-progress': 'gold', cancelled: 'gray', referred: 'violet', disbursed: 'green', closed: 'gray',
  rescheduled: 'amber', overdue: 'red', active: 'green', 'on-leave': 'amber', inactive: 'gray', lead: 'blue', customer: 'teal',
  available: 'green', reserved: 'amber', sold: 'gray', hidden: 'gray', high: 'red', medium: 'amber', low: 'gray',
  verified: 'green', received: 'blue',
};
export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const label = status.replace(/-/g, ' ');
  return <Badge tone={STATUS_TONE[status] ?? 'gray'} dot className={cn('capitalize', className)}>{label}</Badge>;
}

// ---------- Card ----------
export function Card({ children, className, title, action, subtitle, bodyClass }: { children: ReactNode; className?: string; title?: ReactNode; subtitle?: ReactNode; action?: ReactNode; bodyClass?: string }) {
  return (
    <section className={cn('card', className)}>
      {(title || action) && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line/70 px-5 py-4">
          <div className="min-w-0">
            {title && <h3 className="plain text-lg text-ink">{title}</h3>}
            {subtitle && <p className="mt-1 text-sm text-ink-faint">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={cn(!/(^|\s)p-0\b/.test(bodyClass ?? '') && 'p-5', bodyClass)}>{children}</div>
    </section>
  );
}

// ---------- Form fields ----------
/** Links a Field's label (and its error/hint text) to the first control inside it. */
const FieldCtx = createContext<{ claim: (id: string) => void; described?: string } | null>(null);
function useFieldControl(ownId?: string) {
  const ctx = useContext(FieldCtx);
  const auto = useId();
  const id = ownId ?? auto;
  useEffect(() => { ctx?.claim(id); }, [ctx, id]);
  return { id, describedBy: ctx?.described };
}
export function Field({ label, error, hint, children, className, required }: { label?: string; error?: string; hint?: string; children: ReactNode; className?: string; required?: boolean }) {
  const [forId, setForId] = useState<string>();
  const msgId = useId();
  const [ctx] = useState(() => ({ claim: (id: string) => setForId((cur) => cur ?? id), described: msgId }));
  return (
    <div className={className}>
      {label && <label className="label" htmlFor={forId}>{label}{required && <span className="text-gold-600"> *</span>}</label>}
      <FieldCtx.Provider value={ctx}>{children}</FieldCtx.Provider>
      {error ? <p id={msgId} role="alert" className="mt-1.5 flex items-center gap-1 text-xs text-red-600"><AlertCircle size={12} />{error}</p> : hint ? <p id={msgId} className="mt-1.5 text-xs text-ink-faint">{hint}</p> : null}
    </div>
  );
}
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean; leading?: ReactNode }>(function Input({ className, invalid, leading, id: ownId, ...props }, ref) {
  // a last possible date keeps the year box at four digits (otherwise a year like 20266 can be typed)
  const rest = props.type === 'date' ? { ...props, max: props.max ?? '2099-12-31' } : props;
  const { id, describedBy } = useFieldControl(ownId);
  const ctl = { id, 'aria-describedby': describedBy };
  if (leading) return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-ink-faint">{leading}</span>
      <input ref={ref} className={cn('input pl-10', invalid && 'input-error', className)} aria-invalid={invalid || undefined} {...ctl} {...rest} />
    </div>
  );
  return <input ref={ref} className={cn('input', invalid && 'input-error', className)} aria-invalid={invalid || undefined} {...ctl} {...rest} />;
});
/** A date that is saved when the box is left, so that the year can be typed digit by digit. A wrong year is not saved. */
export function DateBox({ value, onSave, from, className = 'input', ...rest }: { value: string; onSave: (v: string) => void; from?: number } & Pick<InputHTMLAttributes<HTMLInputElement>, 'className' | 'aria-label'>) {
  const { toast } = useStore();
  const { id, describedBy } = useFieldControl();
  const [d, setD] = useState(value);
  const save = () => {
    if (d === value) return;
    const wrong = yearProblem(d, from);
    if (wrong) { toast(wrong, 'error'); setD(value); } else onSave(d);
  };
  return <input type="date" max="2099-12-31" id={id} aria-describedby={describedBy} value={d} onChange={(e) => setD(e.target.value)} onBlur={save} className={className} {...rest} />;
}
/** Choosing files, with the label of its field. */
export function FileInput({ onFiles, className, ...rest }: { onFiles: (files: File[]) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'>) {
  const { id, describedBy } = useFieldControl();
  return <input type="file" id={id} aria-describedby={describedBy} className={cn('block w-full min-w-0 text-sm file:mr-3 file:min-h-10 file:rounded-md file:border file:border-solid file:border-line file:bg-white file:px-3.5 file:text-sm file:font-medium file:text-ink', className)} onChange={(e) => onFiles([...(e.target.files ?? [])])} {...rest} />;
}
/** A village or town: typed freely, with a few suggestions, because no list can hold every village. */
export function PlaceInput({ places = LOCATIONS, ...rest }: InputHTMLAttributes<HTMLInputElement> & { places?: readonly string[]; invalid?: boolean }) {
  const list = useId();
  return <><Input list={list} maxLength={80} autoComplete="address-level2" placeholder="Village or town" {...rest} /><datalist id={list} data-no-translate>{places.map((l) => <option key={l} value={l} />)}</datalist></>;
}
export function Select({ className, invalid, children, id: ownId, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) {
  const { id, describedBy } = useFieldControl(ownId);
  const ctl = { id, 'aria-describedby': describedBy };
  return (
    <select className={cn('input select', invalid && 'input-error', className)} aria-invalid={invalid || undefined} {...ctl} {...rest}>
      {children}
    </select>
  );
}
export function Textarea({ className, invalid, id: ownId, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  const { id, describedBy } = useFieldControl(ownId);
  const ctl = { id, 'aria-describedby': describedBy };
  return <textarea className={cn('input h-auto min-h-[96px] py-3 leading-relaxed', invalid && 'input-error', className)} aria-invalid={invalid || undefined} {...ctl} {...rest} />;
}
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={cn('relative h-6 w-11 shrink-0 rounded-full transition', checked ? 'bg-navy-700' : 'bg-slate-300')}>
      <span className={cn('knob absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow', checked && 'translate-x-5')} />
    </button>
  );
}

// ---------- Modal / Drawer ----------
export function Modal({ open, onClose, title, children, footer, size = 'md', subtitle }: { open: boolean; onClose: () => void; title?: ReactNode; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  const w = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }[size];
  return createPortal(
    <Pop kind="dialog" className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
      <div className="absolute inset-0 bg-navy-950/55" onClick={onClose} />
      <div className={cn('m-panel relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-lift sm:rounded-2xl', w)}>
        {title && (
          <div className="flex items-start justify-between gap-4 border-b border-line/70 px-6 py-4">
            <div>
              <h2 className="text-2xl">{title}</h2>
              {subtitle && <p className="mt-0.5 text-sm text-ink-faint">{subtitle}</p>}
            </div>
            <button onClick={onClose} className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-ink-faint hover:bg-slate-100" aria-label="Close"><X size={18} /></button>
          </div>
        )}
        <div className="scrollbar-thin overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line/70 bg-brand-ivory px-6 py-3.5 max-sm:[&>.btn]:flex-auto">{footer}</div>}
      </div>
    </Pop>,
    document.body,
  );
}

// ---------- Tabs ----------
export function Tabs<T extends string>({ tabs, value, onChange, className, dark }: { tabs: { id: T; label: ReactNode; count?: number }[]; value: T; onChange: (v: T) => void; className?: string; dark?: boolean }) {
  const { box, bar } = useGlide<HTMLDivElement>(value);
  return (
    <div ref={box} className={cn('no-scrollbar relative flex gap-6 overflow-x-auto border-b', dark ? 'border-white/20' : 'border-line', className)} role="tablist">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={cn('flex min-h-11 shrink-0 items-center gap-1.5 text-sm transition-colors',
            value === t.id ? (dark ? 'font-semibold text-white' : 'font-semibold text-navy-900') : dark ? 'text-white/75 hover:text-white' : 'text-ink-faint hover:text-ink')}>
          {t.label}
          {t.count !== undefined && <span className="text-xs font-medium tabular-nums opacity-80">{t.count}</span>}
        </button>
      ))}
      <span ref={bar} className="glide" aria-hidden />
    </div>
  );
}

// ---------- Avatar ----------
/** Quiet brand tones; the name still picks which one, so a person keeps their colour. */
const AVATAR = ['#073B32', '#176B50', '#654f22', '#2f3632', '#1f5049', '#5a412d'];
export function Avatar({ name, hue, size = 36, ring, src }: { name: string; hue?: number; size?: number; ring?: boolean; src?: string | null }) {
  const h = hue ?? [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  if (src) return <img src={src} alt="" aria-hidden width={size} height={size} referrerPolicy="no-referrer" className={cn('shrink-0 rounded-full object-cover', ring && 'ring-2 ring-white')} style={{ width: size, height: size }} />;
  return (
    <span className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white', ring && 'ring-2 ring-white')}
      style={{ width: size, height: size, fontSize: size * 0.36, background: AVATAR[h % AVATAR.length] }} aria-hidden>
      {initials(name)}
    </span>
  );
}

// ---------- Stat card ----------
export function StatCard({ label, value, icon, delta, hint, onClick }: { label: string; value: ReactNode; icon?: ReactNode; delta?: number; hint?: string; tone?: 'navy' | 'gold' | 'green' | 'red' | 'blue' | 'violet'; onClick?: () => void }) {
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp onClick={onClick} className={cn('card flex flex-col gap-1.5 p-4 text-left sm:p-5', onClick && 'transition-colors hover:border-navy-700')}>
      <span className="flex items-start justify-between gap-2 text-sm text-ink-faint">{label}{icon && <span className="shrink-0 text-navy-700/60">{icon}</span>}</span>
      <span className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="figure text-2xl text-navy-900 sm:text-3xl"><Roll>{value}</Roll></span>
        {delta !== undefined && <span className={cn('text-xs font-semibold', delta >= 0 ? 'text-emerald-700' : 'text-red-700')}>{delta >= 0 ? '▲' : '▼'} {Math.abs(delta)}%</span>}
      </span>
      {hint && <span className="text-xs text-ink-faint">{hint}</span>}
    </Comp>
  );
}

/** Secondary figures in one panel, so they do not compete with the main cards above them. */
export function StatStrip({ items }: { items: { label: string; value: ReactNode; hint?: string; onClick?: () => void }[] }) {
  return (
    <div className="card grid grid-cols-2 gap-px overflow-hidden bg-line md:grid-cols-3 xl:grid-cols-6">
      {items.map((x) => {
        const Comp = x.onClick ? 'button' : 'div';
        return (
          <Comp key={x.label} onClick={x.onClick} className={cn('flex flex-col bg-white px-4 py-3.5 text-left', x.onClick && 'transition-colors hover:bg-brand-ivory')}>
            <span className="text-sm text-ink-faint">{x.label}</span>
            <span className="figure text-xl text-ink"><Roll>{x.value}</Roll></span>
            {x.hint && <span className="text-xs text-ink-faint">{x.hint}</span>}
          </Comp>
        );
      })}
    </div>
  );
}

// ---------- Misc ----------
/** Nothing to show here. `figure` is the drawing (see Figure.tsx); with only an `icon` it stays small, for a pane beside a list. */
export function EmptyState({ title, text, action, icon, figure, compact }: { title: string; text?: string; action?: ReactNode; icon?: ReactNode; figure?: FigureName; compact?: boolean }) {
  const drawing = figure ?? (icon ? undefined : 'drawer');
  return (
    <div className={cn('flex flex-col items-center justify-center gap-2 px-6 text-center', compact ? 'py-6' : 'py-10')}>
      {drawing ? <Figure name={drawing} icon={icon ?? <Inbox size={22} />} className={compact ? 'w-28' : 'w-40'} />
        : <span className="mb-1 flex h-12 w-12 items-center justify-center rounded-md bg-brand-cream text-navy-700">{icon}</span>}
      <p className={cn('font-semibold text-ink', compact ? 'text-base' : 'text-lg')}>{title}</p>
      {text && <p className="max-w-sm text-sm text-ink-faint">{text}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
export function Stars({ value, size = 14, onChange }: { value: number; size?: number; onChange?: (v: number) => void }) {
  const [hover, setHover] = useState(0);
  const v = hover || value;
  return (
    <div className="flex items-center gap-0.5" onMouseLeave={() => setHover(0)} role={onChange ? 'radiogroup' : 'img'} aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const s = <Star size={size} className={i <= v ? 'fill-gold-500 text-gold-500' : 'fill-slate-200 text-slate-200'} />;
        return onChange ? (
          <button key={i} type="button" role="radio" aria-checked={value === i} aria-label={`${i} star`} onMouseEnter={() => setHover(i)} onClick={() => onChange(i)} className="p-0.5 transition">{s}</button>
        ) : <span key={i}>{s}</span>;
      })}
    </div>
  );
}
export function Progress({ value, tone = 'gold', className }: { value: number; tone?: 'gold' | 'navy' | 'green' | 'red'; className?: string }) {
  const c = { gold: 'bg-gold-500', navy: 'bg-navy-900', green: 'bg-navy-600', red: 'bg-red-700' }[tone];
  return <div className={cn('h-2 overflow-hidden rounded-sm bg-[#dfe7e2]', className)}><div className={cn('h-full origin-left animate-fillX transition-[width] duration-500', c)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} /></div>;
}
export function SearchBox({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  const id = useId();
  return (
    <div className={cn('relative', className)}>
      <label htmlFor={id} className="sr-only">{placeholder}</label>
      <svg aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="input h-11 pl-10" />
    </div>
  );
}

export function Toaster() {
  const { toasts, dismissToast } = useStore();
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 bottom-[76px] z-[100] flex flex-col items-center gap-2 px-4 sm:bottom-6 sm:right-6 sm:items-end" aria-live="polite">
      {toasts.map((t) => (
        <Pop kind="toast" key={t.id} className="pointer-events-auto flex max-w-sm items-start gap-3 rounded-xl bg-navy-900 px-4 py-3 text-sm text-white shadow-lift">
          {t.kind === 'success' ? <CheckCircle2 size={18} className="m-check mt-0.5 shrink-0 text-gold-400" /> : t.kind === 'error' ? <AlertCircle size={18} className="mt-0.5 shrink-0 text-red-400" /> : <Info size={18} className="mt-0.5 shrink-0 text-blue-300" />}
          <span className="flex-1">{t.text}</span>
          <button onClick={() => dismissToast(t.id)} className="text-white/50 hover:text-white" aria-label="Dismiss"><X size={14} /></button>
        </Pop>
      ))}
    </div>,
    document.body,
  );
}

/** A small highlighted note (disclaimers, notices). */
export function InfoNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start gap-2 rounded-xl border border-line bg-brand-cream/60 px-3.5 py-2.5 text-sm text-ink-soft', className)}>
      <Info size={14} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </div>
  );
}
