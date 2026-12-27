/** Small helpers for movement. The timing and the movements themselves are in src/motion/motion.ts and src/styles/motion.css. */
import { useCallback, useRef, type CSSProperties, type ReactNode } from 'react';
import { cn } from '@/lib/format';

const canAnimate = () =>
  typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Card wrapper that leans a few degrees towards the mouse (src/motion/motion.ts moves it; phones and reduced motion: flat). */
export function Tilt({ children, className }: { children: ReactNode; className?: string; max?: number; scale?: number }) {
  return <div data-tilt className={cn('tilt relative', className)}>{children}</div>;
}

/** Plays an entrance once when it scrolls into view. `kind` picks the movement (see src/styles/motion.css); `delay` in ms. */
export function Reveal({ children, className, delay, kind = 'up' }: { children: ReactNode; className?: string; delay?: number; kind?: 'up' | 'card' | 'turn' | 'fade' | 'title' | 'draw' }) {
  return <div data-m={kind} className={className} style={delay === undefined ? undefined : { ['--d' as string]: `${delay}ms` }}>{children}</div>;
}

/** A picture that is uncovered when it comes into view and then drifts slightly while the page scrolls. */
export function Frame({ children, className, kind = 'wipe' }: { children: ReactNode; className?: string; kind?: 'wipe' | 'wipe-right' | 'wipe-up' }) {
  return <div data-m={kind} data-loop={className?.includes('glint') ? '' : undefined} className={cn('overflow-hidden', className)}><div className="par"><div className="h-full">{children}</div></div></div>;
}

/** Tracks the pointer over an area and exposes --mx / --my (−1 … 1) for depth-layer parallax. */
export function ParallaxStage({ children, className, style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const move = useCallback((e: React.PointerEvent) => {
    if (!canAnimate()) return;
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const mx = ((e.clientX - r.left) / r.width) * 2 - 1, my = ((e.clientY - r.top) / r.height) * 2 - 1;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => { el.style.setProperty('--mx', mx.toFixed(3)); el.style.setProperty('--my', my.toFixed(3)); });
  }, []);
  const leave = () => { ref.current?.style.setProperty('--mx', '0'); ref.current?.style.setProperty('--my', '0'); };
  return <div ref={ref} onPointerMove={move} onPointerLeave={leave} className={className} style={{ ['--mx' as string]: 0, ['--my' as string]: 0, ...style }}>{children}</div>;
}

/** A layer that moves with the pointer by `depth` pixels (larger = closer to the viewer). */
export function Layer({ depth, children, className, style }: { depth: number; children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <div className={cn('transition-transform duration-300 ease-out will-change-transform', className)}
      style={{ transform: `translate3d(calc(var(--mx) * ${depth}px), calc(var(--my) * ${depth * 0.6}px), 0)`, ...style }}>
      {children}
    </div>
  );
}
