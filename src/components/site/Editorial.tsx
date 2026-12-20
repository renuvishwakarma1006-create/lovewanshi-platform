import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/format';

/** Hairline column grid with small square markers at the top and bottom intersections (Karst-style). */
export function HairGrid({ cols = 4, dark, className }: { cols?: number; dark?: boolean; className?: string }) {
  const line = dark ? 'border-white/[.07]' : 'border-black/[.06]';
  const dot = dark ? 'bg-white/40' : 'bg-black/30';
  return (
    <div className={cn('pointer-events-none absolute inset-0', className)} aria-hidden>
      <div className="container-x relative h-full">
        <div className={cn('absolute inset-y-0 left-4 right-4 grid sm:left-6 sm:right-6 lg:left-8 lg:right-8')} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }, (_, i) => (
            <div key={i} className={cn('relative h-full border-l', line, i === cols - 1 && 'border-r')}>
              <span className={cn('absolute -left-[2.5px] top-6 h-[5px] w-[5px]', dot)} />
              <span className={cn('absolute -left-[2.5px] bottom-6 h-[5px] w-[5px]', dot)} />
              {i === cols - 1 && <><span className={cn('absolute -right-[2.5px] top-6 h-[5px] w-[5px]', dot)} /><span className={cn('absolute -right-[2.5px] bottom-6 h-[5px] w-[5px]', dot)} /></>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Two-line editorial heading: roman first line, italic second line. */
export function SerifHeading({ a, b, dark, className, as: Tag = 'h2' }: { a: ReactNode; b?: ReactNode; dark?: boolean; className?: string; as?: 'h1' | 'h2' }) {
  return (
    <Tag className={cn('font-editorial text-[40px] leading-[1.02] sm:text-[56px]', dark ? 'text-white' : 'text-ink', className)}>
      {a}{b && <><br /><em className="italic">{b}</em></>}
    </Tag>
  );
}

export function WideTitle({ children, dark, className }: { children: ReactNode; dark?: boolean; className?: string }) {
  return <h2 className={cn('font-wide text-[15px] leading-[1.15] sm:text-[17px]', dark ? 'text-white' : 'text-ink', className)}>{children}</h2>;
}

export function Label({ children, dark, className }: { children: ReactNode; dark?: boolean; className?: string }) {
  return <p className={cn('text-[10.5px] font-semibold uppercase tracking-[.22em]', dark ? 'text-white/45' : 'text-ink-faint', className)}>{children}</p>;
}

export function ArrowButton({ to, children, dark, className }: { to: string; children: ReactNode; dark?: boolean; className?: string }) {
  return <Link to={to} className={cn('btn btn-md', dark ? 'btn-outline-dark' : 'btn-outline', className)}>{children}<ChevronRight size={14} /></Link>;
}
