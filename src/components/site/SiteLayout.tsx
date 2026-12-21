import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { WhatsAppButton } from './WhatsAppButton';

export function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

export function SiteLayout() {
  const { pathname } = useLocation();
  return (
    <div className="flex min-h-screen flex-col bg-brand-ivory">
      <Navbar />
      {/* the home hero runs under the transparent header, as in the template */}
      <main className={pathname === '/' ? 'relative -mt-[80px] flex-1' : 'flex-1'}><Outlet /></main>
      <Footer />
      <WhatsAppButton />
    </div>
  );
}

export function PageHero({ eyebrow, title, sub, children }: { eyebrow: string; title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="relative overflow-hidden bg-navy-900 text-white">
      <img src="/images/hero-banner.webp" alt="" aria-hidden className="absolute inset-y-0 right-0 h-full w-full object-cover object-right opacity-60 md:w-[70%]" />
      <div className="absolute inset-0 bg-gradient-to-r from-navy-900 from-35% via-navy-900/85 to-navy-900/20" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_0%_120%,rgba(23,107,80,.6),transparent_50%)]" />
      <svg className="pointer-events-none absolute -bottom-px right-0 h-24 w-[60%] text-brand-ivory" viewBox="0 0 600 100" preserveAspectRatio="none" aria-hidden>
        <path d="M0 100 C200 100 260 30 600 20 L600 100 Z" fill="currentColor" />
        <path d="M0 100 C200 100 260 30 600 20" fill="none" stroke="#C5A052" strokeWidth="3" />
      </svg>
      <div className="container-x relative pb-20 pt-14 md:pb-24 md:pt-20">
        <p className="eyebrow text-gold-300"><span className="h-px w-8 bg-current" />{eyebrow}</p>
        <h1 className="mt-4 max-w-3xl font-wide text-[38px] leading-[1.08] sm:text-[52px]">{title}</h1>
        {sub && <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-white/75">{sub}</p>}
        {children}
      </div>
    </section>
  );
}
