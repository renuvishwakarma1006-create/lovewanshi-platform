import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/format';
import type { FigureName } from './figures';

/**
 * A line drawing for a page or list that has nothing to show: `drawer` an empty list, `loupe` nothing found,
 * `basket` nothing chosen, `rail` nothing in stock, `plot` no figures yet, `plug` no connection, `query` no such page.
 * It answers the mouse and is otherwise still. Decoration only, so it is hidden from screen readers; the words beside it say everything.
 * Its place is kept free while it loads, and `icon` stands in if it cannot be loaded.
 */
export function Figure({ name, icon, className }: { name: FigureName; icon?: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'wait' | 'shown' | 'failed'>('wait');
  useEffect(() => {
    let gone = false, stop: (() => void) | undefined;
    import('./figures').then(({ FIGURES }) => {
      if (gone || !box.current) return;
      const f = FIGURES[name](box.current, { theme: 'light' });
      stop = () => f.destroy();
      setState('shown');
    }).catch(() => { if (!gone) setState('failed'); });
    return () => { gone = true; stop?.(); };
  }, [name]);
  return (
    <span aria-hidden className={cn('figure-art', className)} data-state={state}>
      <span ref={box} className="block" />
      {state === 'failed' && icon && <span className="absolute inset-0 flex items-center justify-center text-navy-700">{icon}</span>}
    </span>
  );
}
