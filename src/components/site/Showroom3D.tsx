import { useEffect, useRef, useState } from 'react';
import { vehiclePath } from '@/lib/vehicle-url.js';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Hand } from 'lucide-react';
import type { Vehicle } from '@/types';
import { VehicleArt } from './VehicleArt';
import { inr, cn } from '@/lib/format';

/**
 * 3D turntable: vehicles on a ring in CSS 3D space.
 *
 * Built to stay smooth on phones:
 * - the ring is moved by writing transforms straight to the DOM inside
 *   requestAnimationFrame (no React re-render per frame);
 * - touch drags rotate horizontally while vertical swipes still scroll the
 *   page (touch-action: pan-y), with momentum and a snap to the nearest car;
 * - auto-rotation pauses while touching/hovering, resumes a few seconds
 *   later, and stops when the carousel is off-screen or the tab is hidden;
 * - tapping a side car brings it to the front, tapping the front car opens it.
 */
export function Showroom3D({ vehicles }: { vehicles: Vehicle[] }) {
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 1200 : window.innerWidth));
  const mobile = width < 640;
  const items = vehicles.slice(0, mobile ? 6 : 8);
  const n = Math.max(items.length, 1);
  const step = 360 / n;
  const card = mobile ? Math.min(220, Math.round(width * 0.6)) : 260;
  const radius = Math.round(card / 2 / Math.tan(Math.PI / n)) + (mobile ? 24 : 70);

  const nav = useNavigate();
  const ringRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const angle = useRef(0);
  const target = useRef<number | null>(null); // snap destination
  const vel = useRef(0); // deg per ms after a fling
  const drag = useRef<{ x: number; y: number; a: number; t: number; lastX: number; lastT: number; horizontal: boolean | null } | null>(null);
  const moved = useRef(false);
  const holdUntil = useRef(0); // auto-rotate resumes after this time
  const visible = useRef(true);
  const [front, setFront] = useState(0);
  const frontRef = useRef(0);
  const canHover = typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    const f = () => setWidth(window.innerWidth);
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);

  // write the current angle to the DOM
  const paint = () => {
    const a = angle.current;
    if (ringRef.current) ringRef.current.style.transform = `translateZ(-${radius}px) rotateY(${a}deg)`;
    cardRefs.current.forEach((el, i) => {
      if (!el) return;
      const rel = ((((i * step + a) % 360) + 540) % 360) - 180;
      const vis = Math.cos((rel * Math.PI) / 180);
      el.style.opacity = String(0.2 + 0.8 * Math.max(0, (vis + 1) / 2));
      el.style.filter = vis < 0.3 ? 'saturate(.55) brightness(.97)' : 'none';
    });
    const f = ((Math.round(-a / step) % n) + n) % n;
    if (f !== frontRef.current) { frontRef.current = f; setFront(f); }
  };

  useEffect(() => {
    paint();
    let raf = 0;
    let last = performance.now();
    const tick = (t: number) => {
      const dt = Math.min(48, t - last);
      last = t;
      if (!drag.current && visible.current) {
        if (target.current !== null) {
          // ease to the snapped position
          const d = target.current - angle.current;
          angle.current += d * Math.min(1, dt * 0.012);
          if (Math.abs(d) < 0.05) { angle.current = target.current; target.current = null; }
          paint();
        } else if (Math.abs(vel.current) > 0.002) {
          // momentum after a fling, then snap
          angle.current += vel.current * dt;
          vel.current *= Math.pow(0.992, dt);
          if (Math.abs(vel.current) <= 0.002) target.current = Math.round(angle.current / step) * step;
          paint();
        } else if (!reduce && t > holdUntil.current) {
          angle.current -= dt * (mobile ? 0.006 : 0.008);
          paint();
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [radius, step, n, mobile, reduce]);

  // stop work when off-screen or in a background tab
  const wrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(([e]) => { visible.current = e.isIntersecting && !document.hidden; }, { threshold: 0.05 });
    io.observe(el);
    const vis = () => { if (document.hidden) visible.current = false; };
    document.addEventListener('visibilitychange', vis);
    return () => { io.disconnect(); document.removeEventListener('visibilitychange', vis); };
  }, []);

  const hold = (ms = 3500) => { holdUntil.current = performance.now() + ms; };
  const goTo = (a: number) => { vel.current = 0; target.current = a; hold(); };
  const snap = (dir: number) => goTo(Math.round(angle.current / step) * step - dir * step);
  const bringToFront = (i: number) => {
    // shortest rotation that puts card i at the front
    const cur = angle.current;
    const want = -i * step;
    const diff = ((((want - cur) % 360) + 540) % 360) - 180;
    goTo(cur + diff);
  };

  const onDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, a: angle.current, t: performance.now(), lastX: e.clientX, lastT: performance.now(), horizontal: null };
    moved.current = false;
    vel.current = 0;
    target.current = null;
    hold(1e9);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (d.horizontal === null && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
      d.horizontal = Math.abs(dx) > Math.abs(dy);
      if (d.horizontal) (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    }
    if (!d.horizontal) return;
    moved.current = true;
    const now = performance.now();
    const sens = mobile ? 0.45 : 0.3;
    angle.current = d.a + dx * sens;
    vel.current = ((e.clientX - d.lastX) * sens) / Math.max(1, now - d.lastT);
    d.lastX = e.clientX; d.lastT = now;
    paint();
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!moved.current) { vel.current = 0; hold(); return; }
    vel.current = Math.max(-0.6, Math.min(0.6, vel.current));
    if (Math.abs(vel.current) < 0.02) { vel.current = 0; target.current = Math.round(angle.current / step) * step; }
    hold();
  };

  return (
    <div ref={wrapRef} className="relative select-none overflow-x-clip" onMouseEnter={() => { if (canHover) hold(1e9); }} onMouseLeave={() => { if (canHover) hold(1200); }}>
      <div className="stage relative mx-auto h-[330px] sm:h-[420px]" style={{ perspective: mobile ? 1000 : 1400, touchAction: 'pan-y' }}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        tabIndex={0} role="region" aria-roledescription="3D carousel" aria-label="Showroom vehicles in 3D"
        onKeyDown={(e) => { if (e.key === 'ArrowLeft') snap(-1); if (e.key === 'ArrowRight') snap(1); }}>
        {/* floor disc */}
        <div className="pointer-events-none absolute left-1/2 top-[64%] h-[200px] w-[min(1000px,100%)] rounded-[50%] bg-[radial-gradient(ellipse_at_center,rgba(214,196,154,.55),rgba(214,196,154,.12)_45%,transparent_70%)] sm:h-[260px]" style={{ transform: 'translateX(-50%) rotateX(78deg)' }} aria-hidden />
        <div ref={ringRef} className="preserve-3d absolute left-1/2 top-[44%] h-0 w-0" style={{ willChange: 'transform' }}>
          {items.map((v, i) => (
            <button key={v.id} type="button" ref={(el) => { cardRefs.current[i] = el; }} draggable={false}
              onClick={() => { if (moved.current) return; if (i === front) nav(vehiclePath(v)); else bringToFront(i); }}
              className={cn('absolute block rounded-2xl border border-line bg-white p-3 text-left [backface-visibility:hidden]', mobile ? 'shadow-card' : 'shadow-lift')}
              style={{ width: card, left: -card / 2, top: -card * 0.5, transform: `rotateY(${i * step}deg) translateZ(${radius}px)` }}
              tabIndex={i === front ? 0 : -1} aria-hidden={i !== front} aria-label={i === front ? `${v.brand} ${v.model} — open details` : `Show ${v.brand} ${v.model}`}>
              <div className="aspect-[16/10] overflow-hidden rounded-xl"><VehicleArt category={v.category} color={v.color} src={v.photos?.[0]} scene="day" label={`${v.brand} ${v.model}`} /></div>
              <div className="px-1 pb-1 pt-3">
                <p className="font-caps text-[10px] text-gold-700">{v.brand}</p>
                <p className="truncate font-wide text-[16px] text-navy-900 sm:text-[17px]">{v.model}</p>
                <p className="mt-0.5 text-[12.5px] text-ink-soft sm:text-[13px]">{inr(v.price)} · {v.condition === 'new' ? 'New' : `Used ${v.year}`}</p>
              </div>
            </button>
          ))}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-center gap-4">
        <button onClick={() => snap(-1)} className="flex h-11 w-11 items-center justify-center rounded-full border-[1.5px] border-gold-500 text-navy-900 transition hover:bg-gold-50" aria-label="Previous vehicle"><ChevronLeft size={18} /></button>
        <div className="flex items-center gap-1.5" aria-hidden>
          {items.map((v, i) => <span key={v.id} className={cn('h-1.5 rounded-full transition-all duration-300', i === front ? 'w-5 bg-navy-900' : 'w-1.5 bg-gold-300')} />)}
        </div>
        <button onClick={() => snap(1)} className="flex h-11 w-11 items-center justify-center rounded-full bg-navy-900 text-white transition hover:bg-navy-800" aria-label="Next vehicle"><ChevronRight size={18} /></button>
      </div>
      <p className="mt-2 flex items-center justify-center gap-2 text-xs text-ink-faint"><Hand size={14} />{mobile ? 'Swipe to rotate · tap a car to open' : 'Drag to rotate · click a car to open'}</p>
      <p className="sr-only" aria-live="polite">{items[front] ? `${items[front].brand} ${items[front].model}` : ''}</p>
    </div>
  );
}
