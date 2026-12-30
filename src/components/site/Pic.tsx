import type { ImgHTMLAttributes } from 'react';

/** Site images that also exist as AVIF (11–47 % smaller; made in Stage G, the WebP originals are unchanged). */
const AVIF = new Set(['/images/hero-banner-mobile.webp', '/images/hero-banner.webp', '/images/finance-hero-mobile.webp', '/images/finance-hero.webp', '/images/gold-jewellery.webp', '/images/showroom.webp', '/brand/lw-logo-sm.webp']);
export const avifOf = (src: string) => (AVIF.has(src) ? src.replace(/\.webp$/, '.avif') : null);

/**
 * <img> for a site image: browsers that support AVIF download the smaller AVIF copy, all others the original WebP.
 * Same look, same size; pass width/height to reserve the space (no layout shift).
 */
export function Pic({ src, ...img }: ImgHTMLAttributes<HTMLImageElement> & { src: string }) {
  const avif = avifOf(src);
  if (!avif) return <img src={src} {...img} />;
  return <picture><source type="image/avif" srcSet={avif} /><img src={src} {...img} /></picture>;
}
