import { useId } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/format';

export function LogoMark({ size = 34, dark = true }: { size?: number; dark?: boolean }) {
  const g = `lwg${useId().replace(/:/g, '')}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <defs>
        <linearGradient id={g} x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#efece4" /><stop offset="1" stopColor="#a8997a" /></linearGradient>
      </defs>
      <path d="M24 3 L43 10.5 V24 C43 35.5 34.5 42.5 24 45 C13.5 42.5 5 35.5 5 24 V10.5 Z" fill={dark ? '#0f0f0f' : '#0f0f0f'} stroke={`url(#${g})`} strokeWidth="1.6" />
      <path d="M16.5 13.5 h5.5 v17.5 h10.5 v5 H16.5 Z" fill={`url(#${g})`} />
      <path d="M26 13.5 h5.5 v11.5 H26 Z" fill={`url(#${g})`} opacity=".5" />
    </svg>
  );
}

export function Logo({ dark, to = '/', compact }: { dark?: boolean; to?: string; compact?: boolean }) {
  return (
    <Link to={to} className="flex items-center gap-2.5" aria-label="Lovewanshi home">
      <LogoMark dark={dark} />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className={cn('font-wide text-[15px] tracking-[.06em]', dark ? 'text-white' : 'text-ink')}>Lovewanshi</span>
          <span className={cn('mt-1 whitespace-nowrap text-[8.5px] font-semibold uppercase tracking-[.26em]', dark ? 'text-white/50' : 'text-ink-faint')}>Enterprises &amp; Auto Dealer</span>
        </span>
      )}
    </Link>
  );
}
