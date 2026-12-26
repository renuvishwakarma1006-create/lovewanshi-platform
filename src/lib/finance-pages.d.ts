// Types for finance-pages.js (shared with the build, middleware and tests, so it is plain JavaScript).
type Lang = { name: string; crumb: string; title: string; h1: string; description: string; intro: string; points: string[] };
export type FinancePage = { slug: string; category: string | null; condition: 'used' | null; vehicles: string[]; service: string | null; en: Lang; hi: Lang };
export const FINANCE_PAGES: FinancePage[];
export const FINANCE_STEPS: { en: [string, string][]; hi: [string, string][] };
export function financePathFor(category: string): string;
