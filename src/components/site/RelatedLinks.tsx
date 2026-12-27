import { Link } from 'react-router-dom';
import { useI18n } from '@/i18n/I18nProvider';
import { relatedLinks } from '@/lib/related-links.js';

/** "You may also need": links from a service page to the matching vehicles and finance help (src/lib/related-links.js). */
export function RelatedLinks({ path }: { path: string }) {
  const hi = useI18n().lang === 'hi';
  const links = relatedLinks(path);
  if (!links.length) return null;
  return (
    <nav aria-labelledby="related-links" className="container-x pb-12" data-no-translate>
      <h2 id="related-links" className="font-display text-xl font-semibold">{hi ? 'वाहन और लोन सहायता' : 'Vehicles and finance help'}</h2>
      <ul data-m="logos" className="mt-3 flex flex-wrap gap-2">
        {links.map(([to, en, hiLabel]) => <li key={to}><Link to={to} className="inline-flex rounded-md border border-line bg-white px-4 py-2 text-sm font-medium text-navy-900 hover:border-gold-400">{hi ? hiLabel : en}</Link></li>)}
      </ul>
    </nav>
  );
}
