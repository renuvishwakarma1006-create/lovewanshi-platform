import { useMemo, useState } from 'react';
import { PageHero } from '@/components/site/SiteLayout';
import { PhotoView } from '@/components/site/PhotoView';
import { useAsync } from '@/services/serviceCentre';
import { useFixedPageSeo } from '@/lib/seo';
import { cn } from '@/lib/format';
import { GALLERY_KINDS, kindLabel, loadGallery, type GalleryKind } from '@/services/gallery';

export default function Gallery() {
  const data = useAsync(loadGallery, []);
  const [kind, setKind] = useState<'all' | GalleryKind>('all');
  const [open, setOpen] = useState<number | null>(null);
  const all = useMemo(() => data.data ?? [], [data.data]);
  const list = useMemo(() => all.filter((p) => kind === 'all' || p.kind === kind), [all, kind]);
  const kinds = GALLERY_KINDS.filter((k) => all.some((p) => p.kind === k.id));
  // kept out of Google until there are photos
  useFixedPageSeo('/gallery', !!data.data && all.length === 0);
  return (
    <>
      <PageHero eyebrow="Lovewanshi Enterprises" title="Photo gallery" sub="Vehicles we have handed over, proud moments and achievements." />
      <section className="bg-surface-muted py-10 lg:py-12">
        <div className="container-x">
          {kinds.length > 1 && <div className="mb-6 flex flex-wrap gap-2" role="tablist" aria-label="Show">{[{ id: 'all' as const, many: 'All photos' }, ...kinds].map((k) => (
            <button key={k.id} type="button" role="tab" aria-selected={kind === k.id} onClick={() => setKind(k.id)} className={cn('min-h-11 rounded-md border px-4 text-sm font-medium transition', kind === k.id ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-white text-ink-soft hover:border-navy-300')}>{k.many}</button>
          ))}</div>}
          {data.error ? <p className="card p-8 text-center text-sm text-ink-soft">The photos cannot be shown right now. Please try again later.</p> : !data.data ? <div className="h-[420px]" aria-hidden /> : list.length === 0 ? <p className="card p-8 text-center text-sm text-ink-soft">New photos will appear here soon.</p> : (
            <ul className="gap-4 [column-fill:_balance] sm:columns-2 lg:columns-3">{list.map((p, i) => (
              <li key={p.id} data-m="up" className="mb-4 break-inside-avoid">
                <button type="button" onClick={() => setOpen(i)} className="group block w-full overflow-hidden rounded-2xl border border-line bg-white text-left shadow-card transition hover:border-gold-400">
                  <span className="block overflow-hidden bg-brand-cream" style={{ aspectRatio: `${p.width} / ${p.height}` }}><img src={p.thumb_url} alt={p.title} width={p.width} height={p.height} loading={i < 3 ? 'eager' : 'lazy'} decoding="async" className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.03]" /></span>
                  <span className="block px-4 py-3"><b className="block text-base font-semibold text-ink" data-no-translate>{p.title}</b><span className="text-xs text-ink-faint">{kindLabel(p.kind)}</span></span>
                </button>
              </li>
            ))}</ul>
          )}
        </div>
      </section>
      {open !== null && <PhotoView photos={list} at={open} onGo={setOpen} onClose={() => setOpen(null)} />}
    </>
  );
}
