/** The customer details asked at the office and in the customer's own profile. All of them may stay empty. */
import type { Customer } from '@/types';

export type CustomerField = 'fatherName' | 'address' | 'village' | 'tehsil' | 'district' | 'state' | 'pincode' | 'otherDetails';
export type CustomerFields = Partial<Record<CustomerField, string>>;

export const CUSTOMER_FIELDS: { key: CustomerField; col: string; label: string; max: number; wide?: boolean; hint?: string; /** written by the team, not asked in the customer's own profile */ team?: boolean }[] = [
  { key: 'fatherName', col: 'father_name', label: 'Father’s name', max: 100, wide: true },
  { key: 'address', col: 'address', label: 'House number or landmark', max: 200, wide: true },
  { key: 'village', col: 'village', label: 'Village or town', max: 80 },
  { key: 'tehsil', col: 'tehsil', label: 'Tehsil', max: 80 },
  { key: 'district', col: 'district', label: 'District', max: 80 },
  { key: 'state', col: 'state', label: 'State', max: 60 },
  { key: 'pincode', col: 'pincode', label: 'PIN code', max: 6 },
  { key: 'otherDetails', col: 'other_details', label: 'Other details', max: 500, wide: true, team: true, hint: 'For example a second mobile number, land or work. Write only what the customer may read too.' },
];

/** What every enquiry on the website asks for, next to name and mobile number. All of them have to be filled in. */
export const ASKED = ['fatherName', 'address', 'village', 'tehsil', 'district', 'pincode'] as const satisfies readonly CustomerField[];
export type AskedField = (typeof ASKED)[number];
export const askedValues = (c?: Partial<Customer>) => Object.fromEntries(ASKED.map((k) => [k, c?.[k] ?? ''])) as Record<AskedField, string>;
/** The sentence for a box that is still empty or wrong, or undefined. */
export const askedProblem = (k: AskedField, v: string) => (k === 'pincode' ? (/^[1-9]\d{5}$/.test(v.trim()) ? undefined : 'Enter the 6-digit PIN code') : v.trim().length < 2 ? ASK[k] : undefined);
const ASK: Record<Exclude<AskedField, 'pincode'>, string> = { fatherName: 'Enter your father’s name', address: 'Enter your house number or a landmark', village: 'Enter your village or town', tehsil: 'Enter your tehsil', district: 'Enter your district' };

/** An empty form, or the details already saved. */
export const detailValues = (c?: Partial<Customer>) => Object.fromEntries(CUSTOMER_FIELDS.map((f) => [f.key, c?.[f.key] ?? ''])) as Record<CustomerField, string>;
export const pinProblem = (pin: string) => (pin && !/^[1-9]\d{5}$/.test(pin) ? 'Enter the 6-digit PIN code, or leave it empty' : undefined);
/** For the database: tidy text, empty boxes as null. onlyFilled leaves empty boxes out, so nothing already saved is erased. */
export const detailRow = (v: CustomerFields, onlyFilled = false): Record<string, string | null> =>
  Object.fromEntries(CUSTOMER_FIELDS.map((f) => [f.col, (v[f.key] ?? '').trim().replace(/\s+/g, ' ').slice(0, f.max) || null]).filter(([, x]) => !onlyFilled || x));
/** "House 4, Khujner, Tehsil Khujner, District Rajgarh, Madhya Pradesh 465687", or empty. */
export const fullAddress = (c?: CustomerFields) => (c ? [c.address, c.village, c.tehsil && `Tehsil ${c.tehsil}`, c.district && `District ${c.district}`, [c.state, c.pincode].filter(Boolean).join(' ')].filter(Boolean).join(', ') : '');
