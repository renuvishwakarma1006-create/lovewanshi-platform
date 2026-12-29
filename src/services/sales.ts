/**
 * The list of single sales (public.sales). The owner sees all, a manager the own team's, an employee the own ones. Written only through save_sale / cancel_sale, which keep the
 * monthly totals in step. While the database does not have the list yet, every function here answers null and the
 * website keeps working with monthly totals only.
 */
import { supabase } from '@/lib/supabase';

export type PaymentType = 'cash' | 'upi' | 'bank' | 'cheque' | 'finance' | 'mixed';
export const PAYMENT_TYPES: { id: PaymentType; label: string }[] = [
  { id: 'cash', label: 'Cash' }, { id: 'upi', label: 'UPI' }, { id: 'bank', label: 'Bank transfer' }, { id: 'cheque', label: 'Cheque' },
  { id: 'finance', label: 'Vehicle finance' }, { id: 'mixed', label: 'More than one way' },
];
export const paymentLabel = (t: PaymentType | null) => PAYMENT_TYPES.find((x) => x.id === t)?.label ?? '';

/** What kind of thing was sold. Only vehicles count in "vehicles sold". */
export type SaleKind = 'vehicle' | 'part' | 'other';
export const SALE_KINDS: { id: SaleKind; label: string }[] = [{ id: 'vehicle', label: 'Vehicle' }, { id: 'part', label: 'Spare part' }, { id: 'other', label: 'Something else' }];
export type SoldVia = 'showroom' | 'website' | 'other';
export const SOLD_VIA: { id: SoldVia; label: string }[] = [{ id: 'showroom', label: 'Showroom' }, { id: 'website', label: 'Website' }, { id: 'other', label: 'Phone or other' }];
export const soldViaLabel = (v: string | null) => SOLD_VIA.find((x) => x.id === v)?.label ?? '';
export const saleKindLabel = (k: string) => SALE_KINDS.find((x) => x.id === k)?.label ?? '';

export interface Sale {
  id: string; ref: string; date: string; vehicleId: string | null; title: string; customerId: string | null; buyer: string; price: number; received: number;
  paymentType: PaymentType | null; employeeId: string | null; notes: string; inTotals: boolean; cancelled: boolean; cancelReason: string;
  kind: SaleKind; via: SoldVia | null; enquiryId: string | null;
}
export interface SaleInput {
  date: string; title: string; price: number; received: number; paymentType: PaymentType | ''; customerId: string; buyer: string; employeeId: string; notes: string; kind: SaleKind; via: SoldVia | '';
  /** only when a sale is recorded, not when it is corrected */
  vehicleId?: string; inTotals?: boolean; enquiryId?: string;
}

type Row = Record<string, unknown>;
const COLS = 'id, ref, sale_date, vehicle_id, title, customer_id, buyer_name, price, received, payment_type, employee_id, notes, in_totals, status, cancel_reason, item_kind, sold_via, enquiry_id';
const map = (r: Row): Sale => ({
  id: r.id as string, ref: r.ref as string, date: r.sale_date as string, vehicleId: r.vehicle_id as string | null, title: r.title as string, customerId: r.customer_id as string | null,
  buyer: (r.buyer_name as string) ?? '', price: Number(r.price), received: Number(r.received), paymentType: r.payment_type as PaymentType | null, employeeId: r.employee_id as string | null,
  notes: (r.notes as string) ?? '', inTotals: r.in_totals !== false, cancelled: r.status === 'cancelled', cancelReason: (r.cancel_reason as string) ?? '',
  kind: (r.item_kind as SaleKind) ?? 'vehicle', via: (r.sold_via as SoldVia | null) ?? null, enquiryId: (r.enquiry_id as string | null) ?? null,
});

const PAGE = 1000;
/** Every sale this person may see, newest first; null when the database has no sales list. */
export async function fetchSales(): Promise<Sale[] | null> {
  const out: Sale[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from('sales').select(COLS).order('sale_date', { ascending: false }).order('created_at', { ascending: false }).order('id').range(from, from + PAGE - 1);
    if (error?.code === 'PGRST205' || error?.code === '42P01') return null;
    if (error) throw error;
    out.push(...(data as Row[]).map(map));
    if (data.length < PAGE) return out;
  }
}

/** Saves a new or corrected sale and returns its number; null when the database has no sales list. */
export async function saveSale(id: string, x: SaleInput, isNew: boolean): Promise<string | null> {
  const { data, error } = await supabase.rpc('save_sale', { p_id: id, p_new: isNew, p: {
    sale_date: x.date, title: x.title, price: x.price, received: x.received, payment_type: x.paymentType, customer_id: x.customerId, buyer_name: x.buyer,
    employee_id: x.employeeId, notes: x.notes, item_kind: x.kind, sold_via: x.via, ...(isNew ? { vehicle_id: x.vehicleId ?? '', in_totals: x.inTotals !== false, enquiry_id: x.enquiryId ?? '' } : {}),
  } });
  if (isNew && error?.code === 'PGRST202') return null;
  if (error) throw error;
  return data as string;
}

export async function cancelSale(id: string, reason: string, available: boolean): Promise<void> {
  const { error } = await supabase.rpc('cancel_sale', { p_id: id, p_reason: reason, p_available: available });
  if (error) throw error;
}
