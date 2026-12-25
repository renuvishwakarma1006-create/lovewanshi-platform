import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import SEO from './seo-routes.json';

export const SITE_URL = SEO.site.url;
const SITE_NAME = SEO.site.name;
const DEFAULT_IMAGE = `${SITE_URL}${SEO.site.image}`;

type RouteMeta = { title: string; description: string; noindex?: boolean };
export const ROUTE_SEO = SEO.routes as Record<string, RouteMeta>;

function setMeta(attr: 'name' | 'property', key: string, content: string | null) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!content) { el?.remove(); return; }
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
  el.setAttribute('content', content);
}
const absolute = (src?: string | null) => (!src ? DEFAULT_IMAGE : /^https?:\/\//.test(src) ? src : `${SITE_URL}${src.startsWith('/') ? '' : '/'}${src}`);
export const fullTitle = (title: string) => (title.includes('LOVEWANSHI') || title.includes('Lovewanshi') ? title : `${title} | ${SITE_NAME}`);

/**
 * Page title, meta description, canonical URL, Open Graph / Twitter tags, robots and (optional) JSON-LD.
 * The static HTML for each page (written at build time by scripts/seo-build.mjs) already carries the
 * same tags for crawlers and link previews; this keeps them right while people navigate in the app.
 */
export function useSeo({ title, description, path, image, jsonLd, noindex, skip }: { title: string; description: string; path: string; image?: string | null; jsonLd?: object | object[] | null; noindex?: boolean; skip?: boolean }) {
  const ld = jsonLd ? JSON.stringify(jsonLd) : null;
  useEffect(() => {
    if (skip) return;
    const prevTitle = document.title;
    const url = `${SITE_URL}${path === '/' ? '/' : path.replace(/\/$/, '')}`;
    const t = fullTitle(title);
    document.title = t;
    setMeta('name', 'description', description);
    setMeta('name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large');
    setMeta('property', 'og:title', t);
    setMeta('property', 'og:description', description);
    setMeta('property', 'og:url', url);
    setMeta('property', 'og:image', absolute(image));
    setMeta('name', 'twitter:title', t);
    setMeta('name', 'twitter:description', description);
    setMeta('name', 'twitter:image', absolute(image));
    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.appendChild(link); }
    link.href = url;
    let script: HTMLScriptElement | null = null;
    // the page's own HTML may already carry the same data (written at build time): do not add it twice
    const already = ld && [...document.head.querySelectorAll('script[type="application/ld+json"]')].some((x) => x.textContent === ld);
    if (ld && !already) {
      script = document.createElement('script');
      script.type = 'application/ld+json';
      script.dataset.seo = 'page';
      script.textContent = ld;
      document.head.appendChild(script);
    }
    return () => { document.title = prevTitle; script?.remove(); };
  }, [title, description, path, image, ld, noindex, skip]);
}

/** Applies the shared title/description for fixed pages (see seo-routes.json). Pages with their own useSeo are not listed there. */
export function RouteSeo() {
  const { pathname } = useLocation();
  const path = pathname === '/' ? '/' : pathname.replace(/\/$/, '');
  const meta = ROUTE_SEO[path];
  // pages that are not listed (vehicle, partner, part and service-category pages, privacy) set their own tags
  useSeo({ title: meta?.title ?? SITE_NAME, description: meta?.description ?? '', path, noindex: meta?.noindex, skip: !meta,
    jsonLd: path === '/' ? businessLd() : null });
  return null;
}

/** The business itself (shown on the home page). Details come from seo-routes.json — update them there if they change. */
export const businessLd = () => ({
  '@context': 'https://schema.org', '@type': 'AutoDealer', '@id': `${SITE_URL}/#business`,
  name: SITE_NAME, url: `${SITE_URL}/`, image: DEFAULT_IMAGE, logo: `${SITE_URL}/brand/icon-512.png`,
  telephone: SEO.site.phone, email: SEO.site.email,
  address: { '@type': 'PostalAddress', streetAddress: SEO.site.street, addressLocality: SEO.site.locality, addressRegion: SEO.site.region, addressCountry: SEO.site.country },
  areaServed: SEO.site.region,
});

export const breadcrumbLd = (items: { name: string; path: string }[]) => ({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: items.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, item: `${SITE_URL}${x.path}` })),
});
