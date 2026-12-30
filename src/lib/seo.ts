import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import SEO from './seo-routes.json';
import { useI18n } from '@/i18n/I18nProvider';
import { pageGraph } from './seo-schema.js';

export const SITE_URL = SEO.site.url;
const SITE_NAME = SEO.site.name;
const DEFAULT_IMAGE = `${SITE_URL}${SEO.site.image}`;

export type HiMeta = { title: string; description: string; crumb?: string };
type RouteMeta = { title: string; description: string; noindex?: boolean; hi?: HiMeta; crumb?: string; parent?: string; type?: string; service?: { name: string; serviceType: string } };
export const ROUTE_SEO = SEO.routes as Record<string, RouteMeta>;
export const EXTRA_SEO = SEO.extra as Record<string, RouteMeta>;

function setMeta(attr: 'name' | 'property', key: string, content: string | null) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!content) { el?.remove(); return; }
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
  el.setAttribute('content', content);
}
const absolute = (src?: string | null) => (!src ? DEFAULT_IMAGE : /^https?:\/\//.test(src) ? src : `${SITE_URL}${src.startsWith('/') ? '' : '/'}${src}`);
// short brand suffix keeps titles inside what Google shows (about 60 characters)
export const fullTitle = (title: string) => (/lovewanshi/i.test(title) ? title : `${title} | ${SEO.site.shortName}`);
const fullTitleHi = (title: string) => (title.includes('लववंशी') ? title : `${title} | ${SEO.site.shortNameHi}`);

/** Hindi pages live under /hi (for example /hi/finance). These helpers convert between the two addresses. */
export const isHindiPath = (pathname: string) => pathname === '/hi' || pathname.startsWith('/hi/');
export const stripHindi = (pathname: string) => (isHindiPath(pathname) ? pathname.slice(3) || '/' : pathname);
export const toHindi = (pathname: string) => (pathname === '/' ? '/hi' : `/hi${pathname}`);
/** Public website pages that have a Hindi address (dashboards and sign-in pages do not). */
const SITE_PREFIXES = ['/inventory', '/vehicle', '/vehicles', '/finance', '/finance-partners', '/privacy', '/service', '/parts', '/gold-loan', '/reviews', '/gallery', '/contact', '/faq', '/about', '/terms'];
export const hasHindiPage = (pathname: string) => pathname === '/' || SITE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));

/**
 * Page title, meta description, canonical URL, Open Graph / Twitter tags, robots and (optional) JSON-LD.
 * The static HTML for each page (written at build time by scripts/seo-build.mjs) already carries the
 * same tags for crawlers and link previews; this keeps them right while people navigate in the app.
 */
export function useSeo({ title, description, path, image, jsonLd, noindex, skip, hi }: { title: string; description: string; path: string; image?: string | null; jsonLd?: object | object[] | null; noindex?: boolean; skip?: boolean; hi?: HiMeta | null }) {
  const { lang } = useI18n();
  const ld = jsonLd ? JSON.stringify(jsonLd) : null;
  const hiTitle = hi?.title ?? null; const hiDesc = hi?.description ?? null;
  useEffect(() => {
    if (skip) return;
    const prevTitle = document.title;
    const clean = stripHindi(path === '/' ? '/' : path.replace(/\/$/, ''));
    const base = `${SITE_URL}${clean}`;
    const hiUrl = `${SITE_URL}${toHindi(clean)}`;
    // each language has its own address and points to itself: English /finance, Hindi /hi/finance
    const inHindi = lang === 'hi' && !!hiTitle;
    const url = noindex ? null : inHindi ? hiUrl : base;
    const t = inHindi ? fullTitleHi(hiTitle!) : fullTitle(title);
    const d = inHindi ? (hiDesc ?? description) : description;
    document.title = t;
    setMeta('name', 'description', d);
    setMeta('property', 'og:locale', inHindi ? 'hi_IN' : 'en_IN');
    document.head.querySelectorAll('link[rel="alternate"][hreflang]').forEach((l) => l.remove());
    if (hiTitle && !noindex) {
      for (const [hl, href] of [['en', base], ['hi', hiUrl], ['x-default', base]]) {
        const l = document.createElement('link'); l.rel = 'alternate'; l.hreflang = hl; l.href = href; document.head.appendChild(l);
      }
    }
    setMeta('name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large');
    setMeta('property', 'og:title', t);
    setMeta('property', 'og:description', d);
    setMeta('property', 'og:url', url ?? base);
    setMeta('property', 'og:image', absolute(image));
    setMeta('name', 'twitter:title', t);
    setMeta('name', 'twitter:description', d);
    setMeta('name', 'twitter:image', absolute(image));
    // pages hidden from Google (sign-in, account, 404) get no canonical address
    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!url) link?.remove();
    else {
      if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.appendChild(link); }
      link.href = url;
    }
    let script: HTMLScriptElement | null = null;
    // the page's own HTML may already carry the same data (written at build time): do not add it twice
    const already = ld && [...document.head.querySelectorAll('script[type="application/ld+json"]')].some((x) => x.textContent === ld);
    // the page's own data replaces the build-time copy (which may belong to the page the visitor opened first);
    // a page hidden from Google keeps no structured data at all
    if ((ld && !already) || noindex) document.head.querySelectorAll('script[type="application/ld+json"]:not([data-seo])').forEach((x) => x.remove());
    if (ld && !already && !noindex) {
      script = document.createElement('script');
      script.type = 'application/ld+json';
      script.dataset.seo = 'page';
      script.textContent = ld;
      document.head.appendChild(script);
    }
    return () => { document.title = prevTitle; script?.remove(); };
  }, [title, description, path, image, ld, noindex, skip, lang, hiTitle, hiDesc]);
}

/** Applies the shared title/description for fixed pages (see seo-routes.json). Pages with their own useSeo are not listed there. */
export function RouteSeo() {
  const { pathname } = useLocation();
  const path = stripHindi(pathname === '/' ? '/' : pathname.replace(/\/$/, ''));
  const meta = ROUTE_SEO[path];
  const { lang } = useI18n();
  // after the first page, build-time structured data in the HTML no longer matches what is on screen
  const first = useRef(pathname);
  useEffect(() => {
    if (pathname !== first.current) document.head.querySelectorAll('script[type="application/ld+json"]:not([data-seo])').forEach((x) => x.remove());
  }, [pathname]);
  // pages that are not listed (vehicle, partner, part and service-category pages, privacy) set their own tags;
  // pages whose indexing depends on live content (reviews, spare parts) call useFixedPageSeo themselves
  useSeo({ title: meta?.title ?? SITE_NAME, description: meta?.description ?? '', path, noindex: meta?.noindex, skip: !meta || OWN_SEO.includes(path), hi: meta?.hi,
    jsonLd: meta && !meta.noindex ? routeLd(path, meta, lang) : null });
  return null;
}

/** Fixed pages that decide their own robots rule: they are kept out of Google while they have no content to show. */
const OWN_SEO = ['/reviews', '/parts', '/gallery'];
/** The seo-routes.json tags of a fixed page, plus `empty` = noindex (no reviews / no parts / no gallery photos published yet). */
export function useFixedPageSeo(path: string, empty: boolean) {
  const meta = ROUTE_SEO[path];
  const { lang } = useI18n();
  useSeo({ title: meta.title, description: meta.description, path, hi: meta.hi, noindex: empty || meta.noindex, jsonLd: empty ? null : routeLd(path, meta, lang) });
}

/** Structured data for a fixed page (seo-routes.json): page, breadcrumb, and for service pages the service. */
function routeLd(path: string, meta: RouteMeta, lang: string) {
  const hi = lang === 'hi' && !!meta.hi;
  const parent = meta.parent ? ROUTE_SEO[meta.parent] ?? EXTRA_SEO[meta.parent] : null;
  const crumb = (m: RouteMeta) => (hi ? m.hi?.crumb : undefined) ?? m.crumb ?? m.title;
  const crumbs: Array<[string, string?]> = [...(parent && meta.parent ? [[crumb(parent), meta.parent] as [string, string]] : []), [crumb(meta)]];
  return pageGraph({ site: SEO.site, path, lang: hi ? 'hi' : 'en', title: hi ? meta.hi!.title : meta.title, description: hi ? meta.hi!.description : meta.description,
    type: meta.type, crumbs, service: meta.service });
}

/** Structured data for any other page, in the visitor's language (see seo-schema.js). */
export function usePageLd(o: { path: string; title: string; description: string; type?: string; crumbs: Array<[string, string?]>; hiCrumbs?: Array<[string, string?]>; hiTitle?: string; hiDescription?: string; extra?: object[]; image?: string | null; service?: { name: string; serviceType: string } } | null) {
  const { lang } = useI18n();
  if (!o) return null;
  const hi = lang === 'hi' && !!o.hiTitle;
  return pageGraph({ site: SEO.site, path: o.path, lang: hi ? 'hi' : 'en', title: hi ? o.hiTitle! : o.title, description: hi ? o.hiDescription ?? o.description : o.description,
    type: o.type, crumbs: hi && o.hiCrumbs ? o.hiCrumbs : o.crumbs, extra: o.extra, image: o.image, service: o.service });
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
