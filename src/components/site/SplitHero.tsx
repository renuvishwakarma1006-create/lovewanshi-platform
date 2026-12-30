import type { ReactNode } from 'react';
import { RoadLines } from './RoadLines';

/**
 * Page opening shared by the finance and service pages: words on a solid emerald area, the picture beside it (above it on
 * phones), so text never sits on top of a photo.
 */
export function SplitHero({ eyebrow, title, lead, actions, note, media, points }: {
  eyebrow?: ReactNode; title: ReactNode; lead?: ReactNode; actions?: ReactNode; note?: ReactNode; media: ReactNode;
  points?: { icon: ReactNode; title: string; sub: string }[];
}) {
  return (
    <section className="overflow-x-clip bg-white">
      <div data-spot className={`flex flex-col bg-navy-900 text-white lg:grid lg:grid-cols-[46fr_54fr] ${media ? 'lg:min-h-[440px]' : ''}`}>
        <div className={`${media ? 'hero-panel z-[1] ' : ''}order-2 lg:order-none`}>
          <span className="spot-light" aria-hidden />
          <RoadLines />
          <div className="m-seq relative flex h-full flex-col justify-center px-4 pb-8 pt-7 sm:px-6 lg:py-12 lg:pl-[max(2.5rem,calc((100vw-1480px)/2+2.5rem))] lg:pr-10">
          {eyebrow && <p className="mb-2 text-sm font-medium text-gold-300">{eyebrow}</p>}
          <h1 className="text-[2.1rem] leading-[1.14] sm:text-[2.8rem]">{title}</h1>
          {lead && <p className="mt-5 max-w-[52ch] text-base leading-relaxed text-white/85 sm:text-lg">{lead}</p>}
          {actions && <div className="mt-6 flex flex-wrap gap-3">{actions}</div>}
          {note && <div className="mt-5 text-sm text-white/80">{note}</div>}
          </div>
        </div>
        {media && <div className="relative order-1 h-[210px] overflow-hidden sm:h-[320px] lg:order-none lg:h-auto"><div className="hero-layer">{media}</div></div>}
      </div>
      {points && (
        <div className="border-b border-line">
          <ul className="container-x grid grid-cols-2 gap-x-6 gap-y-5 py-6 lg:grid-cols-4" data-m="draw">
            {points.map((p) => (
              <li key={p.title} className="flex items-start gap-3">
                <span className="mt-0.5 shrink-0 text-gold-700">{p.icon}</span>
                <span><span className="block text-base font-semibold text-ink">{p.title}</span><span className="block text-sm text-ink-faint">{p.sub}</span></span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
