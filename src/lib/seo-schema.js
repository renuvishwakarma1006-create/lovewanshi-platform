// Structured data (schema.org JSON-LD) for the public website: one source for both the app (src/lib/seo.ts)
// and the build-time HTML files (scripts/seo-build.mjs). Plain JavaScript so Node can use it without a build step.
//
// Rules (see docs/SEO_IMPLEMENTATION_REPORT.md):
//  - only facts from src/lib/seo-routes.json, the live catalogue, or the page itself; nothing invented
//  - no ratings or reviews markup (there are no published reviews)
//  - opening hours only once the owner has confirmed them (site.hoursConfirmed)
//  - no map coordinates (not supplied), no "partner" claims for lenders that are not confirmed

const hiPath = (p) => (p === '/' ? '/hi' : `/hi${p}`);

/** The business: an automotive dealer (schema.org AutoDealer, a kind of LocalBusiness). */
export function businessNode(site) {
  const node = {
    '@type': 'AutoDealer',
    '@id': `${site.url}/#business`,
    name: site.name,
    alternateName: [site.short, site.nameHi],
    ...(site.about ? { description: site.about } : {}),
    url: `${site.url}/`,
    logo: { '@type': 'ImageObject', url: `${site.url}/brand/icon-512.png`, width: 512, height: 512 },
    image: `${site.url}${site.image}`,
    telephone: site.phone,
    email: site.email,
    address: { '@type': 'PostalAddress', streetAddress: site.street, addressLocality: site.locality, addressRegion: site.region, addressCountry: site.country },
    areaServed: { '@type': 'State', name: site.areaServed || site.region },
    knowsLanguage: ['en', 'hi'],
    ...(site.sameAs?.length ? { sameAs: site.sameAs } : {}),
  };
  if (site.hoursConfirmed && site.hours?.length) {
    node.openingHoursSpecification = site.hours.map((h) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: h.days, opens: h.opens, closes: h.closes }));
  }
  return node;
}

export function websiteNode(site) {
  return { '@type': 'WebSite', '@id': `${site.url}/#website`, name: site.name, alternateName: site.short, url: `${site.url}/`, inLanguage: ['en-IN', 'hi-IN'], publisher: { '@id': `${site.url}/#business` } };
}

/**
 * The JSON-LD for one page, as a single @graph:
 *   WebPage (or CollectionPage / ContactPage) + BreadcrumbList (+ the business and website on the home page)
 *   (+ a Service run by the business, for service pages) (+ any extra nodes such as a Product).
 * @param {object} o
 * @param {object} o.site       seo-routes.json "site"
 * @param {string} o.path       English address, e.g. /finance
 * @param {'en'|'hi'} [o.lang]
 * @param {string} o.title      page title (without the site name)
 * @param {string} o.description
 * @param {string} [o.type]     schema.org page type
 * @param {Array<[string, string?]>} [o.crumbs] breadcrumb after "Home": [name, path?]; the last item is this page
 * @param {{name: string, serviceType: string}} [o.service]
 * @param {object[]} [o.extra]  extra nodes (they may reference the page as `${url}#webpage`)
 * @param {string} [o.image]
 */
export function pageGraph({ site, path, lang = 'en', title, description, type = 'WebPage', crumbs, service, extra = [], image }) {
  const hi = lang === 'hi';
  const own = (p) => `${site.url}${hi ? hiPath(p) : p}`;
  const url = own(path);
  const graph = [];
  const isHome = path === '/';
  if (isHome) graph.push(businessNode(site), websiteNode(site));
  const page = {
    '@type': type, '@id': `${url}#webpage`, url, name: title, description, inLanguage: hi ? 'hi-IN' : 'en-IN',
    isPartOf: { '@id': `${site.url}/#website` }, about: { '@id': `${site.url}/#business` },
    ...(image ? { primaryImageOfPage: { '@type': 'ImageObject', url: /^https?:/.test(image) ? image : `${site.url}${image}` } } : {}),
  };
  if (!isHome && crumbs?.length) {
    page.breadcrumb = { '@id': `${url}#breadcrumb` };
    const items = [[hi ? 'होम' : 'Home', '/'], ...crumbs.map(([n, p], i) => [n, i === crumbs.length - 1 ? path : p])];
    graph.push({ '@type': 'BreadcrumbList', '@id': `${url}#breadcrumb`, itemListElement: items.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, ...(p ? { item: own(p) } : {}) })) });
  }
  graph.unshift(page);
  if (service) {
    graph.push({ '@type': 'Service', '@id': `${url}#service`, name: service.name, serviceType: service.serviceType, provider: { '@id': `${site.url}/#business` }, areaServed: { '@type': 'State', name: site.areaServed || site.region }, url });
  }
  graph.push(...extra);
  return { '@context': 'https://schema.org', '@graph': graph };
}
