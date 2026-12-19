import { useId } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/format';

export function LogoMark({ size = 36 }: { size?: number }) {
  const g = `lwg${useId().replace(/:/g, '')}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <defs>
        <linearGradient id={g} x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#f4dc93" /><stop offset="1" stopColor="#d4961c" /></linearGradient>
      </defs>
      <path d="M24 2 L44 10 V24 C44 36 35 43 24 46 C13 43 4 36 4 24 V10 Z" fill="#0d1730" stroke={`url(#${g})`} strokeWidth="2" />
      <path d="M16 13 h6 v18 h11 v5 H16 Z" fill={`url(#${g})`} />
      <path d="M26 13 h6 v12 h-6 Z" fill={`url(#${g})`} opacity=".55" />
    </svg>
  );
}

export function Logo({ dark, to = '/', compact }: { dark?: boolean; to?: string; compact?: boolean }) {
  return (
    <Link to={to} className="flex items-center gap-2.5" aria-label="Lovewanshi home">
      <LogoMark />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className={cn('font-display text-[17px] font-bold tracking-[.14em]', dark ? 'text-white' : 'text-navy-900')}>LOVEWANSHI</span>
          <span className={cn('mt-1 whitespace-nowrap text-[9.5px] font-semibold uppercase tracking-[.2em]', dark ? 'text-gold-300' : 'text-gold-600')}>Enterprises &amp; Auto Dealer</span>
        </span>
      )}
    </Link>
  );
}
