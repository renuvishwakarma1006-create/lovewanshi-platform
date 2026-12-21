import { useId } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/format';

/** Compact square mark (dashboards, favicons, tight spaces). */
export function LogoMark({ size = 36 }: { size?: number; dark?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <rect width="48" height="48" rx="11" fill="#073B32" />
      <path d="M7 27 C14 15 27 11 41 18 C30 15 19 17 11 27 Z" fill="#D6A93F" />
      <path d="M16.5 19h5.5v15h10v5H16.5z" fill="#F2EBDD" />
    </svg>
  );
}

/** Car-silhouette swoosh drawn in gold, curling round the "L" of LOVEWANSHI (brand template). */
function Swoosh({ dark }: { dark?: boolean }) {
  const id = `lw-sw${useId().replace(/:/g, '')}`;
  return (
    <svg viewBox="0 0 220 64" className="absolute -left-[10px] -top-[19px] h-[52px] w-[178px] sm:-top-[22px] sm:h-[60px] sm:w-[206px]" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#B88A2E" /><stop offset=".45" stopColor="#F1CB6A" /><stop offset="1" stopColor="#C5952F" />
        </linearGradient>
      </defs>
      {/* dark under-stroke of the roofline */}
      <path d="M30 40 C62 22 104 15 146 18 C170 20 188 26 204 34 C186 29 166 26 146 25.5 C108 24.5 70 29 38 43 Z" fill={dark ? '#F2EBDD' : '#202522'} opacity={dark ? 0.55 : 1} />
      {/* gold roofline */}
      <path d="M14 46 C36 20 86 6 132 9 C162 11 188 20 210 32 C186 24 160 17 132 16 C92 15 52 24 24 46 Z" fill={`url(#${id})`} />
      {/* curl round the L */}
      <path d="M26 36 C12 40 6 50 12 58 C16 62 24 63 30 62" fill="none" stroke={`url(#${id})`} strokeWidth="5.5" strokeLinecap="round" />
    </svg>
  );
}

/** Wordmark from the brand template: gold car swoosh over a bold LOVEWANSHI and the dealer tagline. */
export function Logo({ dark, to = '/', compact }: { dark?: boolean; to?: string; compact?: boolean }) {
  if (compact) return <Link to={to} aria-label="Lovewanshi home"><LogoMark /></Link>;
  return (
    <Link to={to} className="group relative inline-flex flex-col pl-[14px] pt-[14px] leading-none sm:pt-[16px]" aria-label="Lovewanshi Enterprises and Auto Dealer — home">
      <Swoosh dark={dark} />
      <span className={cn('relative font-hero text-[21px] !font-extrabold !tracking-[-.01em] sm:text-[25px]', dark ? 'text-white' : 'text-ink')}>LOVEWANSHI</span>
      <span className={cn('relative mt-[3px] whitespace-nowrap font-display text-[7.6px] font-bold tracking-[.02em] sm:text-[9px]', dark ? 'text-gold-300' : 'text-ink')}>ENTERPRISES AND AUTO DEALER</span>
    </Link>
  );
}
