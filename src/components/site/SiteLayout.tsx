import { lazy, Suspense, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { stripHindi } from '@/lib/seo';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { WhatsAppButton } from './WhatsAppButton';
import { MixTitle } from '@/components/ui/MixTitle';
import { analyticsEnabled } from '@/lib/track';

const AnalyticsConsent = lazy(() => import('./AnalyticsConsent'));

export function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) { window.scrollTo(0, 0); return; }
    // links such as /finance#apply: wait for the lazy page, then scroll to the target
    let tries = 0;
    const id = window.setInterval(() => {
      const el = document.getElementById(hash.slice(1));
      if (el || ++tries > 30) { window.clearInterval(id); el?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    }, 100);
    return () => window.clearInterval(id);
  }, [pathname, hash]);
  return null;
}

export function SiteLayout() {
  const { pathname } = useLocation();
  return (
    <div className="flex min-h-screen flex-col bg-brand-ivory">
      <Navbar />
      {/* the home hero runs under the transparent header, as in the template */}
      {/* at least one screen tall: while a page is still loading its content, the footer stays below the fold
          instead of showing and then being pushed down (layout shift) */}
      <main className={stripHindi(pathname) === '/' ? 'relative -mt-[80px] min-h-[100svh] flex-1' : 'min-h-[100svh] flex-1'}><Outlet /></main>
      <Footer />
      <WhatsAppButton />
      {analyticsEnabled && <Suspense fallback={null}><AnalyticsConsent /></Suspense>}
    </div>
  );
}

/** 1×1 transparent image: the placeholder a <picture> shows where its photo is not needed. */
export const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/** `titleLines`: space kept for that many heading lines, so the text below does not move when the web font arrives and the heading re-wraps (layout shift). */
export function PageHero({ eyebrow, title, sub, children, titleLines }: { eyebrow: string; title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode; titleLines?: number }) {
  return (
    <section className="relative overflow-hidden rounded-b-[28px] bg-[linear-gradient(180deg,#b6d4ec_0%,#dbe7ef_45%,#f6e6d2_85%,#faf3ea_100%)]">
      {/* banner photo on the right, fading into the sky like the home hero */}
      {/* <picture>: phones (where it is hidden) do not download the 100 KB photo at all */}
      <picture>
        <source media="(min-width: 768px)" srcSet="/images/hero-banner.webp" />
        <img src={BLANK} alt="" aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-[62%] object-cover object-right md:block"
          style={{ WebkitMaskImage: 'linear-gradient(90deg, transparent, #000 38%)', maskImage: 'linear-gradient(90deg, transparent, #000 38%)' }} />
      </picture>
      <div className="absolute inset-0 bg-gradient-to-r from-white/40 via-white/10 to-transparent md:via-transparent" />
      <div className="container-x relative pb-14 pt-10 md:pb-16 md:pt-14">
        <p className="font-caps inline-flex items-center gap-3 text-[12px] text-gold-700"><span className="h-px w-10 bg-gold-500" />{eyebrow}</p>
        <h1 className="mt-3 max-w-2xl text-[40px] leading-[1.04] sm:text-[58px]" style={titleLines ? { minHeight: `${titleLines * 1.04}em` } : undefined}><MixTitle>{title}</MixTitle></h1>
        <span className="mt-4 block h-px w-32 bg-gradient-to-r from-gold-500 to-transparent" aria-hidden />
        {sub && <p className="mt-4 max-w-xl text-[16px] font-normal leading-relaxed text-ink-soft">{sub}</p>}
        {children}
      </div>
    </section>
  );
}
