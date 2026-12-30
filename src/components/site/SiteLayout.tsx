import { lazy, Suspense, useEffect, useRef } from 'react';
import { motionOk } from '@/motion/motion';
import { Outlet, useLocation } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { WhatsAppButton } from './WhatsAppButton';
import { PhoneBar } from './PhoneBar';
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

/** Opening another page: the new page fades in, its parts settle one after the other, and a thin gold line crosses the top. The routing itself is untouched. */
function usePageEntrance() {
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const last = useRef(pathname);
  useEffect(() => {
    if (last.current === pathname) return;
    last.current = pathname;
    if (!motionOk()) return;
    // opacity only: a transform here would move the fixed Call / WhatsApp / Enquire bar
    main.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: 'ease-out' });
    [...(main.current?.children ?? [])].slice(0, 4).forEach((el, i) => {
      if (el.querySelector('.fixed') || el.classList.contains('fixed')) return;
      el.animate([{ transform: 'translate3d(0,14px,0)' }, { transform: 'none' }], { duration: 520, delay: i * 45, easing: 'cubic-bezier(.16,.84,.28,1)', fill: 'backwards' });
    });
    line.current?.animate([{ transform: 'translate3d(-100%,0,0)' }, { transform: 'translate3d(100%,0,0)' }], { duration: 760, easing: 'cubic-bezier(.62,.02,.12,1)' });
  }, [pathname]);
  return { main, line };
}

export function SiteLayout() {
  const { main, line } = usePageEntrance();
  return (
    <div className="flex min-h-screen flex-col bg-brand-ivory">
      <div ref={line} className="route-line" aria-hidden />
      <Navbar />
      {/* at least one screen tall: while a page is still loading its content, the footer stays below the fold
          instead of showing and then being pushed down (layout shift) */}
      <main ref={main} className="site min-h-[100svh] flex-1"><Outlet /></main>
      <Footer />
      <WhatsAppButton />
      <PhoneBar />
      {analyticsEnabled && <Suspense fallback={null}><AnalyticsConsent /></Suspense>}
    </div>
  );
}

/** 1×1 transparent image: the placeholder a <picture> shows where its photo is not needed. */
export const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/** `titleLines`: space kept for that many heading lines, so the text below does not move when the web font arrives and the heading re-wraps (layout shift). */
export function PageHero({ eyebrow, title, sub, children, titleLines }: { eyebrow: string; title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode; titleLines?: number }) {
  return (
    <section className="border-b border-line bg-brand-cream">
      <div className="m-seq container-x py-8 md:py-12">
        <p className="text-sm font-medium text-gold-700">{eyebrow}</p>
        <h1 className="mt-2 max-w-3xl text-[2.1rem] leading-[1.14] sm:text-[2.8rem]" style={titleLines ? { minHeight: `${titleLines * 1.1}em` } : undefined}><MixTitle>{title}</MixTitle></h1>
        {sub && <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-soft sm:text-lg">{sub}</p>}
        {children}
      </div>
    </section>
  );
}
