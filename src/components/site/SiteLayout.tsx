import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { WhatsAppButton } from './WhatsAppButton';
import { HairGrid } from './Editorial';

export function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

export function SiteLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Navbar />
      <main className="flex-1"><Outlet /></main>
      <Footer />
      <WhatsAppButton />
    </div>
  );
}

export function PageHero({ eyebrow, title, sub, children }: { eyebrow: string; title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="relative overflow-hidden border-b border-white/10 bg-navy-900 text-white">
      <HairGrid cols={4} dark />
      <div className="container-x relative pb-14 pt-16 md:pb-20 md:pt-24">
        <p className="text-[10.5px] font-semibold uppercase tracking-[.26em] text-white/45">{eyebrow}</p>
        <h1 className="mt-5 max-w-4xl font-editorial text-[44px] leading-[1.02] sm:text-[64px]">{title}</h1>
        {sub && <p className="mt-5 max-w-xl text-[14px] leading-relaxed text-white/60">{sub}</p>}
        {children}
      </div>
    </section>
  );
}
