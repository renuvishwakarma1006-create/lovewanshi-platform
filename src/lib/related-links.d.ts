/** [path, English label, Hindi label] */
export type RelatedLink = [string, string, string];
export const MAIN_CATEGORIES: { slug: string; category: string; en: { name: string }; hi: { name: string } }[];
export function categoryLinks(): RelatedLink[];
export function serviceNameHi(slug: string, name: string): string;
export function relatedLinks(path: string, vehicle?: { condition?: string; category?: string }): RelatedLink[];
