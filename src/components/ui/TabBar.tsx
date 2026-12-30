/**
 * The bar at the bottom of the screen on phones, like in an app: the most used pages are one tap away with the thumb.
 * Used on the website and in the dashboards; hidden on tablets and computers, and while somebody types (the keyboard is open).
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/format';

/** True while a form field has the focus: with the phone keyboard open, a fixed bar would cover the field. */
export function useTyping() {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const isField = (t: EventTarget | null) => t instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !/^(checkbox|radio|range|file)$/.test((t as HTMLInputElement).type);
    const on = (e: FocusEvent) => { if (isField(e.target)) setTyping(true); };
    const off = (e: FocusEvent) => { if (isField(e.target)) setTyping(false); };
    document.addEventListener('focusin', on); document.addEventListener('focusout', off);
    return () => { document.removeEventListener('focusin', on); document.removeEventListener('focusout', off); };
  }, []);
  return typing;
}

export interface Tab { label: string; icon: ReactNode; to?: string; href?: string; onClick?: () => void; active?: boolean; badge?: number; strong?: boolean }
export function TabBar({ tabs, label, className }: { tabs: Tab[]; label: string; className?: string }) {
  const typing = useTyping();
  return (
    <nav aria-label={label} className={cn('fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] transition-transform', typing && 'translate-y-full', className)}>
      <ul className="flex">
        {tabs.map((x) => {
          const inside = (
            <>
              <span className={cn('relative flex h-7 min-w-[48px] items-center justify-center rounded-full px-3 transition-colors', x.strong ? 'bg-[#25d366] text-[#063b2b]' : x.active && 'bg-navy-900 text-white')}>
                {x.icon}{!!x.badge && <i className="absolute -top-1 left-[calc(50%+6px)] min-w-[17px] rounded-full bg-red-600 px-1 text-center text-[11px] font-bold not-italic leading-[17px] text-white">{x.badge > 99 ? '99+' : x.badge}</i>}
              </span>
              <span className="mt-0.5 block w-full truncate px-0.5 text-center text-[12px] leading-4">{x.label}</span>
            </>
          );
          const cls = cn('flex h-[60px] w-full flex-col items-center justify-center font-medium', x.active ? 'text-navy-900' : 'text-ink-soft');
          return (
            <li key={x.label} className="min-w-0 flex-1">
              {x.to !== undefined ? <Link to={x.to} aria-current={x.active ? 'page' : undefined} className={cls}>{inside}</Link>
                : x.href ? <a href={x.href} target="_blank" rel="noreferrer" className={cls}>{inside}</a>
                  : <button type="button" onClick={x.onClick} className={cls}>{inside}</button>}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
