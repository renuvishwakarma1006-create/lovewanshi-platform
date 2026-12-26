// Types for seo-schema.js (shared with scripts/seo-build.mjs, so it is plain JavaScript).
type Site = Record<string, unknown> & { url: string };
export function businessNode(site: Site): Record<string, unknown>;
export function websiteNode(site: Site): Record<string, unknown>;
export function pageGraph(o: {
  site: Site; path: string; lang?: 'en' | 'hi'; title: string; description: string; type?: string;
  crumbs?: Array<[string, string?]>; service?: { name: string; serviceType: string }; extra?: object[]; image?: string | null;
}): { '@context': string; '@graph': object[] };
