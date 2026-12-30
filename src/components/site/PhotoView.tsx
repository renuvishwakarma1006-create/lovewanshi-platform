/** One gallery photo in full size, with the way to the next and the previous one (buttons, arrow keys, swipe). */
import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Modal } from '@/components/ui';
import { fmtDate } from '@/lib/date';
import { kindLabel, type GalleryPhoto } from '@/services/gallery';

export function PhotoView({ photos, at, onGo, onClose }: { photos: GalleryPhoto[]; at: number; onGo: (i: number) => void; onClose: () => void }) {
  const p = photos[at], n = photos.length, x0 = useRef<number | null>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') onGo((at + 1) % n); if (e.key === 'ArrowLeft') onGo((at - 1 + n) % n); };
    document.addEventListener('keydown', key); return () => document.removeEventListener('keydown', key);
  }, [at, n, onGo]);
  if (!p) return null;
  const arrow = 'absolute top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-navy-900 shadow-card transition hover:bg-white';
  return (
    <Modal open onClose={onClose} size="xl" title={<span data-no-translate>{p.title}</span>} subtitle={<><span>{kindLabel(p.kind)}</span>{p.happened_on && <> · <span>{fmtDate(p.happened_on)}</span></>}</>}>
      <div className="relative -mx-2 touch-pan-y select-none sm:mx-0" onPointerDown={(e) => { x0.current = e.clientX; }}
        onPointerUp={(e) => { const d = x0.current === null ? 0 : e.clientX - x0.current; x0.current = null; if (n > 1 && Math.abs(d) > 45) onGo((at + (d < 0 ? 1 : n - 1)) % n); }}>
        <img key={p.id} src={p.photo_url} alt={p.title} width={p.width} height={p.height} draggable={false} className="mx-auto max-h-[62vh] w-auto max-w-full animate-fadeUp rounded-xl object-contain" />
        {n > 1 && <><button type="button" aria-label="Previous photo" className={`${arrow} left-2`} onClick={() => onGo((at - 1 + n) % n)}><ChevronLeft size={20} /></button>
          <button type="button" aria-label="Next photo" className={`${arrow} right-2`} onClick={() => onGo((at + 1) % n)}><ChevronRight size={20} /></button></>}
      </div>
      {p.caption && <p className="mt-4 whitespace-pre-line text-base text-ink-soft" data-no-translate>{p.caption}</p>}
      {n > 1 && <p className="mt-3 text-sm tabular-nums text-ink-faint" aria-live="polite">{at + 1} / {n}</p>}
    </Modal>
  );
}
