// Types for vehicle-url.js (shared with the build, middleware and tests, so it is plain JavaScript).
type VehicleLike = { id: string; brand: string; model: string; year: number | string; condition: string; category: string; status?: string };
type Lang = { name: string; title: string; h1: string; crumb: string; description: string; intro: string };
export type VehicleCategoryPage = { slug: string; category: string; condition: 'new' | 'used' | null; service: string; en: Lang; hi: Lang };
export const CATEGORY_WORD: Record<string, string>;
/** Hours or km for visitors; '' when nothing was stated or the value is only a zero ("0 hrs"). */
export function usageText(u: unknown): string;
export function vehicleSlug(v: VehicleLike): string;
export function vehiclePath(v: VehicleLike): string;
export function vehicleIdFrom(param: string | undefined | null): string | null;
export const VEHICLE_CATEGORIES: VehicleCategoryPage[];
export function inCategory(c: VehicleCategoryPage, v: VehicleLike): boolean;
export function categoryFor(v: VehicleLike): VehicleCategoryPage | undefined;
export function photoSrcSet(url: string | undefined | null): string | undefined;
export const VARIANT_WIDTHS: number[];
export function photoVariant(url: string | undefined | null, width: number): string | null;
