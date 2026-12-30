/**
 * Small gallery section of the home page: the photos stand in a ring that turns by itself, one photo after the other, so
 * every photo comes to the front. It stops while somebody points at it, uses the keyboard, has pressed Pause, looks at
 * another part of the page, or has asked the device for less movement. Nothing is shown while there are no photos.
 */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Images, Pause, Play } from 'lucide-react';
import { MixTitle } from '@/components/ui/MixTitle';
import { motionOk } from '@/motion/motion';
import { cn } from '@/lib/format';
import { kindLabel, loadGallery, type GalleryPhoto } from '@/services/gallery';
import { PhotoView } from './PhotoView';

export function GalleryRing() {
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [cur, setCur] = useState(0);
  const [stopped, setStopped] = useState(() => !motionOk());
  const [hold, setHold] = useState(false);
  const [seen, setSeen] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null), x0 = useRef<number | null>(null), moved = useRef(false);
  const n = photos.length;
  useEffect(() => { let on = true; loadGallery().then((p) => on && setPhotos(p)).catch(() => undefined); return () => { on = false; }; }, []);
  useEffect(() => { const el = box.current; if (!el) return; const o = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.35 }); o.observe(el); return () => o.disconnect(); }, [n]);
  const turning = n > 1 && seen && !stopped && !hold && open === null;
  useEffect(() => { if (!turning) return; const t = window.setInterval(() => { if (!document.hidden) setCur((c) => (c + 1) % n); }, 3200); return () => window.clearInterval(t); }, [turning, n]);
  if (!n) return null;
  const go = (d: number) => setCur((c) => (c + d + n) % n);
  /** how many places a photo is away from the front, the short way round */
  const away = (i: number) => { const d = (i - cur + n) % n; return d > n / 2 ? d - n : d; };
  const btn = 'flex h-11 w-11 items-center justify-center rounded-md border border-line bg-white text-navy-900 transition hover:border-navy-300';
  return (
    <section className="overflow-hidden border-b border-line bg-brand-ivory py-10 lg:py-12" aria-label="Photo gallery">
      <div className="container-x grid items-center gap-7 lg:grid-cols-[minmax(0,320px)_1fr] lg:gap-10">
        <div>
          <h2 className="text-3xl sm:text-4xl"><MixTitle>Our proud moments</MixTitle></h2>
          <p className="mt-3 text-base text-ink-soft">Vehicles we have handed over, awards and days we like to remember.</p>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Link to="/gallery" className="btn btn-md btn-navy"><Images size={16} />See all photos</Link>
            {n > 1 && <><button type="button" className={btn} aria-label="Previous photo" onClick={() => go(-1)}><ChevronLeft size={18} /></button>
              <button type="button" className={btn} aria-label="Next photo" onClick={() => go(1)}><ChevronRight size={18} /></button>
              <button type="button" className={btn} aria-label={stopped ? 'Play' : 'Pause'} onClick={() => setStopped(!stopped)}>{stopped ? <Play size={16} /> : <Pause size={16} />}</button></>}
          </div>
        </div>
        <div ref={box} className="gallery-ring relative h-[248px] touch-pan-y select-none sm:h-[300px]" role="group" aria-roledescription="carousel" aria-label="Photos"
          onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}
          onPointerDown={(e) => { x0.current = e.clientX; moved.current = false; }}
          onPointerUp={(e) => { const d = x0.current === null ? 0 : e.clientX - x0.current; x0.current = null; if (Math.abs(d) > 40) { moved.current = true; go(d < 0 ? 1 : -1); } }}>
          {photos.map((p, i) => {
            const d = away(i), far = Math.abs(d) > 2;
            return (
              <button key={p.id} type="button" tabIndex={d === 0 ? 0 : -1} aria-hidden={d !== 0} aria-label={`${p.title}, ${i + 1} / ${n}`} style={{ ['--d' as string]: d, ['--a' as string]: Math.abs(d), zIndex: 10 - Math.abs(d) }}
                className={cn('gallery-card', far && 'is-far', d === 0 && 'is-front')} onClick={() => { if (moved.current) return; if (d === 0) setOpen(i); else setCur(i); }}>
                {/* the photos near the front are loaded; the others when their turn comes */}
                {Math.abs(d) <= 3 && <img src={p.thumb_url} alt="" width={p.width} height={p.height} loading="lazy" decoding="async" draggable={false} />}
                <span className="gallery-text"><b data-no-translate>{p.title}</b><small>{kindLabel(p.kind)}</small></span>
              </button>
            );
          })}
        </div>
      </div>
      {open !== null && <PhotoView photos={photos} at={open} onGo={(i) => { setOpen(i); setCur(i); }} onClose={() => setOpen(null)} />}
    </section>
  );
}
