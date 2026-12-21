import type { ReactNode } from 'react';
import { cn } from '@/lib/format';
import { MixTitle } from '@/components/ui/MixTitle';

export function SectionHeader({ eyebrow, title, sub, action, dark, center }: { eyebrow?: string; title: ReactNode; sub?: ReactNode; action?: ReactNode; dark?: boolean; center?: boolean }) {
  return (
    <div className={cn('mb-9 flex flex-col gap-4 md:mb-12', center ? 'items-center text-center' : 'md:flex-row md:items-end md:justify-between')}>
      <div className={cn('max-w-2xl', center && 'mx-auto')}>
        {eyebrow && <p className={cn('eyebrow mb-3', dark && 'text-gold-300')}><span className="h-px w-6 bg-current" />{eyebrow}</p>}
        <h2 className={cn('font-display text-[28px] leading-[1.12] tracking-tight sm:text-4xl', dark ? 'text-white' : 'text-ink')}>{dark ? title : <MixTitle>{title}</MixTitle>}</h2>
        {sub && <p className={cn('mt-3 text-[15px] leading-relaxed', dark ? 'text-white/65' : 'text-ink-soft')}>{sub}</p>}
      </div>
      {action}
    </div>
  );
}
