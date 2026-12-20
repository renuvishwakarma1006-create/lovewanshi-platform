/**
 * Lightweight 3D / motion primitives (CSS transforms only — no extra libraries).
 * All effects switch off for touch devices and for visitors who prefer reduced motion.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { cn } from '@/lib/format';

const canAnimate = () =>
  typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Card that tilts in 3D toward the pointer, with a soft moving glare. */
export function Tilt({ children, className, max = 7, scale = 1.015 }: { children: ReactNode; className?: string; max?: number; scale?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const move = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el || !canAnimate()) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    el.style.transform = `perspective(900px) rotateX(${(0.5 - py) * max * 2}deg) rotateY(${(px - 0.5) * max * 2}deg) scale(${scale})`;
    el.style.setProperty('--gx', `${px * 100}%`);
    el.style.setProperty('--gy', `${py * 100}%`);
  };
  const leave = () => { if (ref.current) ref.current.style.transform = ''; };
  return (
    <div ref={ref} onPointerMove={move} onPointerLeave={leave} className={cn('tilt relative', className)}>
      {children}
      <span className="tilt-glare" aria-hidden />
    </div>
  );
}

/** Fades and rotates content into place in 3D when it scrolls into view. */
export function Reveal({ children, className, delay = 0, as: Tag = 'div' }: { children: ReactNode; className?: string; delay?: number; as?: 'div' | 'section' | 'li' }) {
  const ref = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!('IntersectionObserver' in window)) { setInView(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setInView(true); io.disconnect(); } }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const El = Tag as 'div';
  return <El ref={ref as React.RefObject<HTMLDivElement>} className={cn('reveal', inView && 'in', className)} style={{ transitionDelay: `${delay}ms` }}>{children}</El>;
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
