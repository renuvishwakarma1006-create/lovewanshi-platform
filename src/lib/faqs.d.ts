// Types for faqs.js (shared with the build and tests, so it is plain JavaScript).
export type FaqItem = { en: [string, string]; hi: [string, string]; links?: [string, string, string][] };
export type FaqGroup = { id: string; en: string; hi: string; items: FaqItem[] };
export const FAQ_GROUPS: FaqGroup[];
export const FAQ_FOR_PAGE: Record<string, string[]>;
