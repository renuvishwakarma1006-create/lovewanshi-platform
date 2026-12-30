import { Pic } from './Pic';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/format';

/** The client's "LE" monogram (gold arc, green L, gold E) cut out from the brand logo. */
export function LogoMark({ size = 36, className }: { size?: number; dark?: boolean; className?: string }) {
  // a 222×150 copy (19 KB instead of 37 KB) is sharp up to 50 px tall on 3× phone screens
  return <img src={size <= 50 ? '/brand/lw-mark-sm.webp' : '/brand/lw-mark.webp'} alt="" aria-hidden width={Math.round(size * 1.48)} height={size} className={cn('shrink-0 object-contain', className)} style={{ height: size, width: 'auto' }} />;
}

/**
 * Horizontal lockup of the brand logo: LE monogram, then LOVEWANSHI in the
 * logo's engraved serif, spaced ENTERPRISES, and the green "AND AUTO DEALER" plate.
 * `dark` re-colours the words for green backgrounds (footer, dashboard sidebar).
 */
export function Logo({ dark, to = '/', compact, stacked, small }: { dark?: boolean; to?: string; compact?: boolean; stacked?: boolean; small?: boolean }) {
  if (compact) return <Link to={to} aria-label="Lovewanshi home"><LogoMark /></Link>;
  if (stacked) {
    return (
      <Link to={to} aria-label="Lovewanshi Enterprises and Auto Dealer — home" className="inline-block">
        <Pic src="/brand/lw-logo-sm.webp" width={560} height={417} alt="Lovewanshi Enterprises and Auto Dealer" className="h-auto w-[260px]" />
      </Link>
    );
  }
  return (
    <Link to={to} className="group inline-flex items-center gap-2.5 leading-none" aria-label="Lovewanshi Enterprises and Auto Dealer — home" data-no-translate>
      <LogoMark size={small ? 40 : 50} className="transition duration-500 group-hover:scale-105" />
      <span className="flex flex-col items-center">
        <span className={cn('font-brand font-bold tracking-[.02em]', small ? 'text-[18px]' : 'text-[21px] sm:text-[24px]', dark ? 'text-gold-200' : 'text-[#0b4a22]')}>LOVEWANSHI</span>{' '}
        <span className="mt-[3px] flex w-full items-center gap-1.5">
          <span className="h-px flex-1 bg-gradient-to-r from-transparent to-gold-500" />
          <span className={cn('font-brand font-semibold tracking-[.38em]', small ? 'text-[7.5px]' : 'text-[8.5px] sm:text-[9.5px]', dark ? 'text-white/85' : 'text-[#0b4a22]')}>{' '}ENTERPRISES{' '}</span>
          <span className="h-px flex-1 bg-gradient-to-l from-transparent to-gold-500" />
        </span>
        <span className={cn('keep-tracking mt-[3px] rounded-full border px-2 py-[2px] font-display font-bold tracking-[.16em]', small ? 'text-[6.5px]' : 'text-[7px] sm:text-[7.5px]', dark ? 'border-gold-400/70 bg-navy-950 text-gold-300' : 'border-gold-500 bg-[#0b4a22] text-[#f1cf72]')}>AND AUTO DEALER</span>
      </span>
    </Link>
  );
}
