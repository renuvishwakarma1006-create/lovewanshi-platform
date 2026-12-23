import { useEffect } from 'react';

export const SITE_URL = 'https://lovewanshi-platform.vercel.app';
const DEFAULT_TITLE = 'LOVEWANSHI ENTERPRISES AND AUTO DEALER';

function setMeta(attr: 'name' | 'property', key: string, content: string | null) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!content) { el?.remove(); return; }
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
  el.setAttribute('content', content);
}

/**
 * Page title, meta description, canonical URL, Open Graph tags and (optional) JSON-LD for a page.
 * Values are restored when the page unmounts so other pages keep their defaults.
 */
export function useSeo({ title, description, path, image, jsonLd }: { title: string; description: string; path: string; image?: string | null; jsonLd?: object | null }) {
  const ld = jsonLd ? JSON.stringify(jsonLd) : null;
  useEffect(() => {
    const prevTitle = document.title;
    const url = `${SITE_URL}${path}`;
    document.title = title.includes('LOVEWANSHI') ? title : `${title} | ${DEFAULT_TITLE}`;
    setMeta('name', 'description', description);
    setMeta('property', 'og:title', document.title);
    setMeta('property', 'og:description', description);
    setMeta('property', 'og:url', url);
    setMeta('property', 'og:type', 'website');
    setMeta('property', 'og:image', image ?? `${SITE_URL}/images/finance-hero.webp`);
    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.appendChild(link); }
    link.href = url;
    let script: HTMLScriptElement | null = null;
    if (ld) {
      script = document.createElement('script');
      script.type = 'application/ld+json';
      script.dataset.seo = 'page';
      script.textContent = ld;
      document.head.appendChild(script);
    }
    return () => {
      document.title = prevTitle;
      script?.remove();
      link?.remove();
      ['og:title', 'og:description', 'og:url', 'og:image'].forEach((k) => setMeta('property', k, null));
    };
  }, [title, description, path, image, ld]);
}

/** Breadcrumbs are the only structured data we publish: they are always accurate. */
export const breadcrumbLd = (items: { name: string; path: string }[]) => ({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: items.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, item: `${SITE_URL}${x.path}` })),
});
