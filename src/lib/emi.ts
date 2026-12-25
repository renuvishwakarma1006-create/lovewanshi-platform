import type { Bank } from '@/types';

/** Small EMI helpers shared by the home page, stock list and finance page (kept out of the EMI planner bundle). */
export type Freq = 1 | 3 | 6;

export const minRate = (b: Bank) => parseFloat(b.rate.match(/[\d.]+/)?.[0] ?? 'NaN');
/** Only partners with a verified, published rate take part in rate comparisons. */
export const hasRate = (b: Bank) => Number.isFinite(minRate(b));

/** Equal instalment for a loan repaid every `freq` months over `months`. */
export function instalment(loan: number, ratePa: number, months: number, freq: Freq = 1) {
  const n = Math.max(1, Math.round(months / freq));
  const r = (ratePa / 100) * (freq / 12);
  if (loan <= 0) return 0;
  if (r === 0) return loan / n;
  const f = Math.pow(1 + r, n);
  return (loan * r * f) / (f - 1);
}
