import { Children, isValidElement, useState, type ReactNode } from 'react';
import { Banknote, Bell, CalendarClock, ClipboardList, FileText, MapPin, MessageCircle, Phone, SlidersHorizontal, StickyNote, Tag, Users } from 'lucide-react';
import type { Interaction } from '@/types';
import { fmtDateTime, relTime } from '@/lib/date';
import { cn, inr } from '@/lib/format';

const ICON: Record<Interaction['type'], typeof Phone> = { call: Phone, visit: MapPin, note: StickyNote, quote: Banknote, whatsapp: MessageCircle, status: Tag, reminder: CalendarClock, enquiry: ClipboardList };
const TONE: Record<Interaction['type'], string> = { call: 'bg-blue-50 text-blue-700', visit: 'bg-violet-50 text-violet-700', note: 'bg-slate-100 text-slate-700', quote: 'bg-gold-100 text-gold-800', whatsapp: 'bg-emerald-50 text-emerald-700', status: 'bg-teal-50 text-teal-700', reminder: 'bg-amber-50 text-amber-800', enquiry: 'bg-navy-100 text-navy-700' };

export function Timeline({ items, empty = 'No interactions yet.' }: { items: Interaction[]; empty?: string }) {
  const sorted = [...items].sort((a, b) => b.at.localeCompare(a.at));
  if (!sorted.length) return <p className="py-6 text-center text-sm text-ink-faint">{empty}</p>;
  return (
    <ol className="relative space-y-4 before:absolute before:bottom-2 before:left-[15px] before:top-2 before:w-px before:bg-line">
      {sorted.map((it) => {
        const I = ICON[it.type];
        return (
          <li key={it.id} className="relative flex gap-3">
            <span className={cn('relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-4 ring-white', TONE[it.type])}><I size={14} /></span>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-sm text-ink">{it.text}{it.amount ? <b className="ml-1">({inr(it.amount)})</b> : null}</p>
              <p className="mt-0.5 text-xs text-ink-faint">{it.by} · {fmtDateTime(it.at)} · {relTime(it.at)}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function InfoRow({ label, children, icon }: { label: string; children: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line/60 py-2.5 text-sm last:border-0">
      <span className="flex items-center gap-2 text-ink-faint">{icon}{label}</span>
      <span className="text-right font-medium text-ink">{children}</span>
    </div>
  );
}

export function TableWrap({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="table-wrap card overflow-hidden">
      <div className="scrollbar-thin overflow-x-auto">{children}</div>
      {footer && <div className="border-t border-line/70 px-4 py-3 text-xs text-ink-faint">{footer}</div>}
    </div>
  );
}

/**
 * Search, filters and buttons above a list. On phones only the search and `main` (the most used button) are visible; the
 * rest opens with "Filters", so the list starts on the first screen. `all`: nothing is folded away.
 */
export function FilterBar({ children, main, all, foot }: { children: ReactNode; main?: ReactNode; all?: boolean; /** the count and the smaller actions: a second row, count on the left and actions on the right */ foot?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [first, ...rest] = Children.toArray(children);
  // how many filters are set, so a folded filter is not forgotten ('on' is the normal choice of the employee list)
  const used = rest.filter((c) => { const v = isValidElement<{ value?: string }>(c) ? c.props.value : ''; return !!v && v !== 'on'; }).length;
  if (all) return <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">{children}</div>;
  const mainBox = main && <div className="sm:contents [&>*]:w-full sm:[&>*]:w-auto">{main}</div>;
  const bar = (
    <div className={cn('flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center', !foot && 'mb-4')}>
      <div className="flex gap-2 sm:contents">
        <div className="min-w-0 flex-1 sm:contents">{first}</div>
        {rest.length > 0 && <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className={cn('btn btn-md h-11 shrink-0 px-3.5 sm:hidden', open ? 'btn-navy' : 'btn-outline')}><SlidersHorizontal size={16} /><span>Filters</span>{used > 0 && <span className="rounded bg-gold-300 px-1.5 text-xs font-semibold tabular-nums text-navy-950">{used}</span>}</button>}
      </div>
      <div className={cn('flex-col gap-3 sm:contents', open ? 'flex' : 'hidden')}>{rest}</div>
      {!foot && mainBox}
    </div>
  );
  if (!foot) return bar;
  return (
    <div className="mb-4 flex flex-col gap-3">
      {bar}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className={cn('flex-col gap-3 sm:contents', open ? 'flex' : 'hidden')}>{foot}</div>
        {mainBox}
      </div>
    </div>
  );
}

export const KindIcon = { enquiry: ClipboardList, callback: CalendarClock, overdue: Bell, message: MessageCircle, finance: FileText, feedback: StickyNote, alert: Bell, activity: Users, document: FileText, service: Tag };
