import type { ReactNode } from 'react';
import { cn } from '@/lib/format';

export function SectionHeader({ eyebrow, title, sub, action, dark, center }: { eyebrow?: string; title: ReactNode; sub?: ReactNode; action?: ReactNode; dark?: boolean; center?: boolean }) {
  return (
    <div className={cn('mb-9 flex flex-col gap-4 md:mb-12', center ? 'items-center text-center' : 'md:flex-row md:items-end md:justify-between')}>
      <div className={cn('max-w-2xl', center && 'mx-auto')}>
        {eyebrow && <p className={cn('eyebrow mb-3', dark && 'text-gold-300')}><span className="h-px w-6 bg-current" />{eyebrow}</p>}
        <h2 className={cn('text-[28px] font-semibold leading-[1.15] sm:text-4xl', dark ? 'text-white' : 'text-ink')}>{title}</h2>
        {sub && <p className={cn('mt-3 text-[15px] leading-relaxed', dark ? 'text-white/65' : 'text-ink-soft')}>{sub}</p>}
      </div>
      {action}
    </div>
  );
}
