import { Link } from 'react-router-dom';
import { LENDER_LOGOS, lenderLogo } from '@/lib/partner-logos';

/** Logos of the banks and finance companies we work with. No claim of approval or official partnership is made here. */
export function LenderLogos({ className, heading = true }: { className?: string; heading?: boolean }) {
  return (
    <div className={className}>
      {heading && (
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-5">
          <h2 className="text-2xl">Banks & finance companies we work with</h2>
          <Link to="/finance-partners" className="btn btn-md btn-outline">See all lenders</Link>
        </div>
      )}
      <ul data-m="logos" className="flex flex-wrap justify-center gap-2 sm:gap-3">
        {LENDER_LOGOS.map((l) => (
          <li key={l.slug} className="w-[calc(33.333%-0.34rem)] sm:w-[calc(33.333%-0.5rem)] md:w-[calc(25%-0.6rem)] lg:w-[calc(20%-0.6rem)]">
            <Link to={`/finance-partners/${l.slug}`} className="flex h-[60px] items-center justify-center rounded-xl border border-line bg-white p-2 transition-colors hover:border-gold-400 sm:h-24 sm:p-4">
              <img src={lenderLogo(l.slug)!} alt={l.name} width={340} height={130} loading="lazy" decoding="async" className="max-h-full w-auto max-w-full object-contain" />
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs leading-relaxed text-ink-faint">LOVEWANSHI is not a lender. Each bank or finance company decides approval, interest rate and terms itself. Names and logos belong to their owners.</p>
    </div>
  );
}
