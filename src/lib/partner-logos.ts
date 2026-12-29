/**
 * Logos of the banks and finance companies LOVEWANSHI works with, supplied by the owner (one picture, cut into single files).
 * Showing a logo says nothing about an official partnership: that is only the "Official partner" badge, set by the owner.
 * A logo uploaded in the dashboard always wins over these files.
 */
export const LENDER_LOGOS: { slug: string; name: string }[] = [
  { slug: 'sk-finance', name: 'SK Finance' }, { slug: 'axis-bank', name: 'Axis Bank' }, { slug: 'au-small-finance-bank', name: 'AU Small Finance Bank' }, { slug: 'cholamandalam', name: 'Cholamandalam (Chola)' },
  { slug: 'kogta-finance', name: 'Kogta Financial' }, { slug: 'indostar', name: 'IndoStar Capital Finance' }, { slug: 'kotak-mahindra-bank', name: 'Kotak Mahindra Bank' }, { slug: 'tvs-credit', name: 'TVS Credit' },
  { slug: 'tiger-finance', name: 'Tiger Finance' }, { slug: 'vastu-finance', name: 'Vastu Finserv' }, { slug: 'dugar-finance', name: 'Dugar Finance' }, { slug: 'icici-bank', name: 'ICICI Bank' }, { slug: 'baid-finance', name: 'Baid Finserv' },
];
export const lenderLogo = (slug?: string | null) => (slug && LENDER_LOGOS.some((l) => l.slug === slug) ? `/images/partners/${slug}.webp` : null);
