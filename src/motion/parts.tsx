import { useRef, type HTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/format';
import { useGhostExit } from './motion';

/** A floating part (menu, window, drawer, message) that enters with its own movement and fades away when it is closed. */
export function Pop({ kind, className, children, ...rest }: HTMLAttributes<HTMLDivElement> & { kind: 'menu' | 'dialog' | 'drawer' | 'sheet' | 'toast' | 'veil' }) {
  const ref = useRef<HTMLDivElement>(null);
  useGhostExit(ref, kind === 'drawer' || kind === 'dialog' ? 260 : 180);
  return <div ref={ref} data-pop={kind} className={className} {...rest}>{children}</div>;
}

const FIGURE = /^[₹+\-−\s\d.,%]+(\s?(Cr|L|K|km|hrs))?$/;

/**
 * A figure whose digits roll into place. The text is the real, final value from the first moment: no in-between amounts
 * are ever written, so nobody can read a wrong figure while it moves. When the value changes, the changed digits roll again.
 */
export function Roll({ children }: { children: ReactNode }) {
  const s = typeof children === 'number' ? String(children) : children;
  if (typeof s !== 'string' || !FIGURE.test(s)) return <>{children}</>;
  let n = 0;
  return (
    <span className="m-roll" role="img" aria-label={s} data-no-translate>
      {[...s].map((c, i) => (/\d/.test(c) ? <span key={`${s.length - i}${c}`} className="m-digit"><i style={{ animationDelay: `${80 + Math.min(n++, 10) * 16}ms` }}>{c}</i></span> : <span key={`${s.length - i}s`}>{c}</span>))}
    </span>
  );
}

/** Words of a headline that rise one after another from behind a line. Only for text that is already in the visitor's language. */
export function Words({ children, className, scroll }: { children: string; className?: string; scroll?: boolean }) {
  return (
    <span className={cn(scroll ? 'm-lit' : 'm-words', className)} data-no-translate>
      {children.split(' ').map((w, i, a) => <span key={i}><span className="w" style={{ ['--i' as string]: i }}><i>{w}</i></span>{i < a.length - 1 ? ' ' : ''}</span>)}
    </span>
  );
}
