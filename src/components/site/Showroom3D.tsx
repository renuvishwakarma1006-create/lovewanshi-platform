import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Hand } from 'lucide-react';
import type { Vehicle } from '@/types';
import { VehicleArt } from './VehicleArt';
import { inr, cn } from '@/lib/format';

/**
 * 3D turntable: vehicles arranged on a ring in CSS 3D space. Rotates slowly on its own,
 * pauses on hover, and can be dragged or stepped with the arrows / keyboard.
 */
export function Showroom3D({ vehicles }: { vehicles: Vehicle[] }) {
  const items = vehicles.slice(0, 8);
  const n = Math.max(items.length, 1);
  const step = 360 / n;
  const [angle, setAngle] = useState(0);
  const [paused, setPaused] = useState(false);
  const [width, setWidth] = useState(1200);
  const drag = useRef<{ x: number; a: number } | null>(null);
  const moved = useRef(false);
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    const f = () => setWidth(window.innerWidth);
    f();
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  useEffect(() => {
    if (paused || reduce) return;
    let raf = 0, last = performance.now();
    const tick = (t: number) => { setAngle((a) => a - (t - last) * 0.008); last = t; raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [paused, reduce]);

  const card = width < 640 ? 200 : 260;
  const radius = Math.round((card / 2) / Math.tan(Math.PI / n)) + (width < 640 ? 30 : 70);
  const front = ((Math.round(-angle / step) % n) + n) % n;
  const snap = (dir: number) => setAngle((a) => Math.round(a / step) * step - dir * step);

  return (
    <div className="relative select-none" onMouseEnter={() => setPaused(true)} onMouseLeave={() => { setPaused(false); drag.current = null; }}>
      <div className="stage relative mx-auto h-[360px] sm:h-[420px]" style={{ perspective: 1400 }}
        onPointerDown={(e) => { drag.current = { x: e.clientX, a: angle }; moved.current = false; setPaused(true); }}
        onPointerMove={(e) => { if (!drag.current) return; const dx = e.clientX - drag.current.x; if (Math.abs(dx) > 5) moved.current = true; setAngle(drag.current.a + dx * 0.3); }}
        onClickCapture={(e) => { if (moved.current) { e.preventDefault(); e.stopPropagation(); moved.current = false; } }}
        onPointerUp={() => { drag.current = null; }}
        tabIndex={0} role="region" aria-roledescription="3D carousel" aria-label="Showroom vehicles in 3D"
        onKeyDown={(e) => { if (e.key === 'ArrowLeft') snap(-1); if (e.key === 'ArrowRight') snap(1); }}>
        {/* floor disc */}
        <div className="absolute left-1/2 top-[64%] h-[260px] w-[min(1000px,140vw)] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(ellipse_at_center,rgba(214,196,154,.55),rgba(214,196,154,.12)_45%,transparent_70%)]" style={{ transform: 'translateX(-50%) rotateX(78deg)' }} aria-hidden />
        <div className="preserve-3d absolute left-1/2 top-[44%] h-0 w-0" style={{ transform: `translateZ(-${radius}px) rotateY(${angle}deg)` }}>
          {items.map((v, i) => {
            const rel = ((((i * step + angle) % 360) + 540) % 360) - 180; // −180…180, 0 = front
            const vis = Math.cos((rel * Math.PI) / 180);
            return (
              <Link key={v.id} to={`/vehicle/${v.id}`} draggable={false}
                className="absolute block rounded-2xl border border-line bg-white p-3 shadow-lift transition-[filter] duration-300"
                style={{ width: card, left: -card / 2, top: -card * 0.5, transform: `rotateY(${i * step}deg) translateZ(${radius}px)`, opacity: 0.25 + 0.75 * Math.max(0, (vis + 1) / 2), filter: vis < 0.2 ? 'saturate(.6)' : 'none', pointerEvents: Math.abs(rel) < step / 2 ? 'auto' : 'none' }}
                tabIndex={i === front ? 0 : -1} aria-hidden={i !== front}>
                <div className="aspect-[16/10] overflow-hidden rounded-xl"><VehicleArt category={v.category} color={v.color} scene="day" label={`${v.brand} ${v.model}`} /></div>
                <div className="px-1 pb-1 pt-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-gold-600">{v.brand}</p>
                  <p className="truncate font-wide text-[17px] text-navy-900">{v.model}</p>
                  <p className="mt-0.5 text-[13px] font-semibold text-ink-soft">{inr(v.price)} · {v.condition === 'new' ? 'New' : `Used ${v.year}`}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-center gap-4">
        <button onClick={() => snap(-1)} className="flex h-11 w-11 items-center justify-center rounded-full border-[1.5px] border-gold-500 text-navy-900 transition hover:bg-gold-50" aria-label="Previous vehicle"><ChevronLeft size={18} /></button>
        <span className="flex items-center gap-2 text-xs text-ink-faint"><Hand size={14} />Drag to rotate</span>
        <button onClick={() => snap(1)} className="flex h-11 w-11 items-center justify-center rounded-full bg-navy-900 text-white transition hover:bg-navy-800" aria-label="Next vehicle"><ChevronRight size={18} /></button>
      </div>
      <p className={cn('sr-only')} aria-live="polite">{items[front] ? `${items[front].brand} ${items[front].model}` : ''}</p>
    </div>
  );
}
