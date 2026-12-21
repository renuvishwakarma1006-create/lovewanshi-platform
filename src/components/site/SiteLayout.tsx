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
    <section className="relative overflow-hidden rounded-b-[28px] bg-[linear-gradient(180deg,#b6d4ec_0%,#dbe7ef_45%,#f6e6d2_85%,#faf3ea_100%)]">
      {/* banner photo on the right, fading into the sky like the home hero */}
      <img src="/images/hero-banner.webp" alt="" aria-hidden
        className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-[62%] object-cover object-right md:block"
        style={{ WebkitMaskImage: 'linear-gradient(90deg, transparent, #000 38%)', maskImage: 'linear-gradient(90deg, transparent, #000 38%)' }} />
      <div className="absolute inset-0 bg-gradient-to-r from-white/40 via-white/10 to-transparent md:via-transparent" />
      <div className="container-x relative pb-14 pt-10 md:pb-16 md:pt-14">
        <p className="inline-flex items-center gap-2.5 font-display text-[14.5px] font-semibold text-navy-900"><span className="h-[18px] w-[3px] rounded-full bg-gold-500" />{eyebrow}</p>
        <h1 className="mt-3 max-w-2xl font-hero text-[36px] leading-[1.06] text-navy-900 sm:text-[50px]">{title}</h1>
        {sub && <p className="mt-4 max-w-xl text-[15.5px] leading-relaxed text-ink">{sub}</p>}
        {children}
      </div>
    </section>
  );
}
