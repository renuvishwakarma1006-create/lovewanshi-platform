import { Link } from 'react-router-dom';
import { cn } from '@/lib/format';

/** Compact square mark (dashboards, favicons, tight spaces). */
export function LogoMark({ size = 36 }: { size?: number; dark?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <rect width="48" height="48" rx="11" fill="#073B32" />
      <path d="M8 22 Q24 6 40 22" fill="none" stroke="#D6C49A" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M16.5 17h5.5v17h10v5H16.5z" fill="#C5A052" />
    </svg>
  );
}

/** Wordmark from the brand reference: arc swoosh over a serif LOVEWANSHI, with a gold-ruled tagline. */
export function Logo({ dark, to = '/', compact }: { dark?: boolean; to?: string; compact?: boolean }) {
  if (compact) return <Link to={to} aria-label="Lovewanshi home"><LogoMark /></Link>;
  return (
    <Link to={to} className="group inline-flex flex-col items-center leading-none" aria-label="Lovewanshi Enterprises and Auto Dealer — home">
      <svg viewBox="0 0 220 18" className="-mb-1 h-[14px] w-[168px] sm:w-[188px]" aria-hidden>
        <path d="M10 16 Q110 -6 210 16" fill="none" stroke={dark ? '#D6C49A' : '#073B32'} strokeWidth="2.2" strokeLinecap="round" />
        <path d="M60 10 Q110 0 160 10" fill="none" stroke="#C5A052" strokeWidth="1.2" strokeLinecap="round" opacity=".9" />
      </svg>
      <span className={cn('font-wide text-[24px] tracking-[.04em] sm:text-[27px]', dark ? 'text-white' : 'text-navy-900')}>LOVEWANSHI</span>
      <span className={cn('mt-1 flex items-center gap-1.5 whitespace-nowrap text-[8.5px] font-bold tracking-[.14em] sm:text-[9.5px]', dark ? 'text-gold-300' : 'text-navy-900')}>
        <span className="h-px w-3 bg-gold-500" />ENTERPRISES AND AUTO DEALER<span className="h-px w-3 bg-gold-500" />
      </span>
    </Link>
  );
}
