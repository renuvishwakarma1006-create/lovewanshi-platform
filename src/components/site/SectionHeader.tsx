import type { ReactNode } from 'react';
import { cn } from '@/lib/format';
import { MixTitle } from '@/components/ui/MixTitle';

export function SectionHeader({ eyebrow, title, sub, action, dark, center }: { eyebrow?: string; title: ReactNode; sub?: ReactNode; action?: ReactNode; dark?: boolean; center?: boolean }) {
  return (
    <div data-m="up" className={cn('mb-6 flex flex-col gap-4 md:mb-8', center ? 'items-center text-center' : 'md:flex-row md:items-end md:justify-between')}>
      <div className={cn('max-w-3xl', center && 'mx-auto')}>
        {eyebrow && <p className={cn('mb-1 text-sm font-medium', dark ? 'text-gold-300' : 'text-gold-700')}>{eyebrow}</p>}
        <h2 className={cn('m-dash text-3xl sm:text-4xl', dark ? 'text-white' : 'text-ink', center && 'mid')}>{dark ? title : <MixTitle>{title}</MixTitle>}</h2>
        {sub && <p className={cn('mt-2 text-base', dark ? 'text-white/75' : 'text-ink-soft')}>{sub}</p>}
      </div>
      {action}
    </div>
  );
}
