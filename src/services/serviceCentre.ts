// Service centre & spare parts — Supabase data layer.
// Public pages read only published rows (RLS); staff/owner writes go through RLS-checked
// table calls or the security-definer RPCs in migration 20261223000008_service_centre.sql.
import { useCallback, useEffect, useState } from 'react';
import { trackLead } from '@/lib/track';
import { publicError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { guarded } from '@/lib/formPass';

// ---------------------------------------------------------------- types
export interface ServiceCategory { id: string; slug: string; vehicle_category: string | null; name: string; tagline: string | null; description: string | null; image_url: string | null; sort: number; published: boolean }
export interface VehicleBrand { id: string; name: string; logo_url: string | null; sort: number; published: boolean }
export interface VehicleModel { id: string; brand_id: string; category_id: string; name: string; year_from: number | null; year_to: number | null; published: boolean }
export type ServiceGroup = 'preventive' | 'engine' | 'electrical' | 'brake-clutch' | 'transmission' | 'battery' | 'tyre-wheel' | 'hydraulics' | 'body' | 'inspection' | 'other';
export interface CatalogService {
  id: string; category_id: string | null; name: string; service_group: ServiceGroup; description: string | null;
  labour_charge: number | null; inspection_charge: number | null; parts_estimate: number | null; requires_inspection: boolean;
  duration_hours: number | null; featured: boolean; sort: number; published: boolean;
}
export interface ServicePackage {
  id: string; name: string; category_id: string | null; description: string | null; inclusions: string[]; price: number | null; duration_hours: number | null;
  offer_text: string | null; offer_price: number | null; offer_valid_until: string | null; sort: number; published: boolean;
}
export interface PartCategory { id: string; slug: string; name: string; sort: number; published: boolean }
export interface SparePart {
  id: string; sku: string; name: string; category_id: string; brand: string | null; description: string | null; images: string[];
  mrp: number | null; selling_price: number | null; discount_pct: number; stock_qty: number; low_stock_at: number;
  stock_status: 'in-stock' | 'low-stock' | 'out-of-stock'; warranty: string | null; classification: 'genuine' | 'aftermarket' | null;
  unit: string; featured: boolean; published: boolean; created_at: string; updated_at: string;
}
export interface PartCompatibility { id: string; part_id: string; category_id: string; brand_id: string | null; model_id: string | null; notes: string | null }
export interface PricingSettings { gst_registered: boolean; gstin: string | null; service_gst_rate: number; service_hours: string | null; whatsapp: string; phone: string }

export type BookingStatus = 'new' | 'under-review' | 'confirmed' | 'vehicle-received' | 'inspection' | 'in-progress' | 'waiting-parts' | 'completed' | 'cancelled';
export const BOOKING_STATUSES: { id: BookingStatus; label: string; tone: 'gray' | 'blue' | 'gold' | 'green' | 'red' | 'navy' }[] = [
  { id: 'new', label: 'New Request', tone: 'blue' },
  { id: 'under-review', label: 'Under Review', tone: 'gold' },
  { id: 'confirmed', label: 'Confirmed', tone: 'navy' },
  { id: 'vehicle-received', label: 'Vehicle Received', tone: 'navy' },
  { id: 'inspection', label: 'Inspection', tone: 'gold' },
  { id: 'in-progress', label: 'Work in Progress', tone: 'gold' },
  { id: 'waiting-parts', label: 'Waiting for Parts', tone: 'red' },
  { id: 'completed', label: 'Completed', tone: 'green' },
  { id: 'cancelled', label: 'Cancelled', tone: 'gray' },
];
export const statusLabel = (s: string) => BOOKING_STATUSES.find((x) => x.id === s)?.label ?? s;
export const statusTone = (s: string) => BOOKING_STATUSES.find((x) => x.id === s)?.tone ?? 'gray';
export const OPEN_STATUSES: BookingStatus[] = ['new', 'under-review', 'confirmed', 'vehicle-received', 'inspection', 'in-progress', 'waiting-parts'];

export const GROUP_LABEL: Record<ServiceGroup, string> = {
  preventive: 'Preventive maintenance', engine: 'Engine', electrical: 'Electrical', 'brake-clutch': 'Brakes & clutch', transmission: 'Transmission',
  battery: 'Battery', 'tyre-wheel': 'Tyres & wheels', hydraulics: 'Hydraulics', body: 'Body work', inspection: 'Inspection', other: 'Other',
};
export const TIME_SLOTS = [{ id: 'morning', label: 'Morning (9 am – 12 pm)' }, { id: 'afternoon', label: 'Afternoon (12 – 4 pm)' }, { id: 'evening', label: 'Evening (4 – 7 pm)' }] as const;

export interface Booking {
  id: string; ref: string; customer_id: string; employee_id: string | null; name: string; phone: string; email: string | null;
  category_id: string; brand_id: string | null; brand_name: string; model_id: string | null; model_name: string; registration_no: string | null;
  service_id: string | null; package_id: string | null; service_summary: string; preferred_date: string; preferred_time: string | null;
  problem: string; photos: string[]; location: string | null; source: string; status: BookingStatus; estimated_completion: string | null;
  cancelled_reason: string | null; completed_at: string | null; created_at: string; updated_at: string;
}
export type ItemKind = 'part' | 'labour' | 'inspection' | 'package' | 'additional';
export const ITEM_KINDS: { id: ItemKind; label: string }[] = [
  { id: 'part', label: 'Spare part' }, { id: 'labour', label: 'Labour' }, { id: 'inspection', label: 'Inspection' }, { id: 'package', label: 'Service package' }, { id: 'additional', label: 'Additional repair' },
];
export interface BookingItem { id: string; booking_id: string; kind: ItemKind; part_id: string | null; service_id: string | null; package_id: string | null; description: string; quantity: number; unit_price: number; gst_rate: number; amount: number; stock_deducted: boolean; created_at: string }
export interface BookingEvent { id: string; booking_id: string; status: BookingStatus | null; note: string | null; visible_to_customer: boolean; actor: string | null; created_at: string }
export interface InspectionReport { id: string; booking_id: string; odometer: string | null; findings: string; recommendations: string | null; visible_to_customer: boolean; inspector_name: string | null; created_at: string }
export interface QuoteLine { kind: ItemKind; description: string; quantity: number; unit_price: number; gst_rate: number; amount: number; gst: number }
export interface Quotation {
  id: string; booking_id: string; ref: string; kind: 'quotation' | 'invoice'; lines: QuoteLine[]; parts_total: number; labour_total: number; inspection_total: number;
  package_total: number; additional_total: number; gst_total: number; grand_total: number; notes: string | null; valid_until: string | null;
  status: 'draft' | 'sent' | 'approved' | 'rejected' | 'issued' | 'paid' | 'void'; amount_paid: number | null; payment_method: string | null; paid_at: string | null; created_at: string;
}
export interface PartEnquiry {
  id: string; ref: string; part_id: string | null; part_name: string; part_number: string | null; category_id: string | null; brand_name: string | null; model_name: string | null;
  quantity: number; name: string; phone: string; message: string | null; customer_id: string | null; status: 'new' | 'available' | 'quoted' | 'unavailable' | 'closed';
  availability: string | null; quoted_price: number | null; response: string | null; responded_by: string | null; responded_at: string | null; created_at: string;
}
export interface ServiceFeedback { id: string; booking_id: string; customer_id: string | null; rating: number; comment: string | null; published: boolean; reply: string | null; created_at: string }
export interface Testimonial { name: string; rating: number; comment: string; category: string; vehicle: string; created_at: string }

/** What the tracking RPC returns. */
export interface TrackedBooking {
  ref: string; status: BookingStatus; name: string; created_at: string; category: string; brand: string; model: string; registration_no: string | null;
  service: string; problem: string; preferred_date: string; preferred_time: string | null; estimated_completion: string | null; completed_at: string | null; cancelled_reason: string | null;
  events: { status: BookingStatus | null; note: string | null; at: string }[];
  inspections: { findings: string; recommendations: string | null; odometer: string | null; at: string }[];
  parts: { description: string; quantity: number }[];
  quotations: (Omit<Quotation, 'booking_id' | 'payment_method'>)[];
  feedback: { rating: number; comment: string | null } | null;
}

// ---------------------------------------------------------------- errors
export function errMessage(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e ?? '');
  if (/Failed to fetch|NetworkError|network/i.test(m)) return 'Could not reach the server. Check your internet connection and try again.';
  if (/row-level security|permission denied/i.test(m)) return 'You do not have permission to do that.';
  if (/duplicate key.*sku/i.test(m)) return 'Another part already uses this part number / SKU.';
  if (/duplicate key.*vehicle_brands/i.test(m)) return 'That brand already exists.';
  if (/duplicate key.*vehicle_models/i.test(m)) return 'That model already exists for this brand and category.';
  if (/violates foreign key.*spare_part_categories|restrict/i.test(m)) return 'This item is still in use and cannot be deleted.';
  if (/selling_price.*mrp|spare_parts_check/i.test(m)) return 'Selling price cannot be more than the MRP.';
  if (/offer_price/i.test(m)) return 'Offer price cannot be more than the package price.';
  return publicError(m);
}
const ok = <T,>(r: { data: T | null; error: unknown }): T => { if (r.error) throw r.error; return r.data as T; };

// ---------------------------------------------------------------- public catalogue
export interface Catalog {
  categories: ServiceCategory[]; brands: VehicleBrand[]; models: VehicleModel[]; services: CatalogService[]; serviceModels: { service_id: string; model_id: string }[];
  packages: ServicePackage[]; partCategories: PartCategory[]; settings: PricingSettings;
}
let catalogPromise: Promise<Catalog> | null = null;
export function loadCatalog(force = false): Promise<Catalog> {
  if (!catalogPromise || force) {
    catalogPromise = (async () => {
      const [cats, brands, models, services, sm, packs, pcats, settings] = await Promise.all([
        supabase.from('service_categories').select('*').order('sort'),
        supabase.from('vehicle_brands').select('*').order('sort').order('name'),
        supabase.from('vehicle_models').select('*').order('name'),
        supabase.from('service_catalog').select('*').order('sort').order('name'),
        supabase.from('service_catalog_models').select('*'),
        supabase.from('service_packages').select('*').order('sort'),
        supabase.from('spare_part_categories').select('*').order('sort'),
        supabase.from('settings').select('gst_registered, gstin, service_gst_rate, service_hours, whatsapp, phone').maybeSingle(),
      ]);
      const first = [cats, brands, models, services, sm, packs, pcats].find((r) => r.error);
      if (first?.error) throw first.error;
      const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
      return {
        categories: cats.data as ServiceCategory[], brands: brands.data as VehicleBrand[], models: models.data as VehicleModel[],
        services: (services.data as CatalogService[]).map((s) => ({ ...s, labour_charge: num(s.labour_charge), inspection_charge: num(s.inspection_charge), parts_estimate: num(s.parts_estimate), duration_hours: num(s.duration_hours) })),
        serviceModels: sm.data as { service_id: string; model_id: string }[],
        packages: (packs.data as ServicePackage[]).map((p) => ({ ...p, price: num(p.price), offer_price: num(p.offer_price), duration_hours: num(p.duration_hours) })),
        partCategories: pcats.data as PartCategory[],
        settings: { gst_registered: !!settings.data?.gst_registered, gstin: settings.data?.gstin ?? null, service_gst_rate: Number(settings.data?.service_gst_rate ?? 18), service_hours: settings.data?.service_hours ?? null, whatsapp: settings.data?.whatsapp ?? '', phone: settings.data?.phone ?? '' },
      };
    })();
    catalogPromise.catch(() => { catalogPromise = null; });
  }
  return catalogPromise;
}

/** Generic loader hook with loading / error / reload. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);
  const reload = useCallback(async () => {
    setLoading(true); setError('');
    try { setData(await run()); } catch (e) { setError(errMessage(e)); } finally { setLoading(false); }
  }, [run]);
  useEffect(() => { void reload(); }, [reload]);
  return { data, error, loading, reload, setData };
}
export const useCatalog = () => useAsync(() => loadCatalog(), []);

/** Services that apply to a category (and model, when one is chosen and the service is model-specific). */
export function servicesFor(c: Catalog, categoryId: string, modelId?: string | null) {
  return c.services.filter((s) => {
    if (s.category_id && s.category_id !== categoryId) return false;
    const limited = c.serviceModels.filter((m) => m.service_id === s.id);
    if (!limited.length || !modelId) return true;
    return limited.some((m) => m.model_id === modelId);
  });
}
export function packagesFor(c: Catalog, categoryId: string | null) {
  return c.packages.filter((p) => !p.category_id || !categoryId || p.category_id === categoryId);
}
export function brandsFor(c: Catalog, categoryId: string) {
  const ids = new Set(c.models.filter((m) => m.category_id === categoryId).map((m) => m.brand_id));
  return c.brands.filter((b) => ids.has(b.id));
}

// ---------------------------------------------------------------- parts
export async function fetchParts(): Promise<{ parts: SparePart[]; compat: PartCompatibility[] }> {
  const [p, c] = await Promise.all([
    supabase.from('spare_parts').select('*').order('featured', { ascending: false }).order('name'),
    supabase.from('spare_part_compatibility').select('*'),
  ]);
  const parts = ok(p) as SparePart[];
  return { parts: parts.map(normalizePart), compat: ok(c) as PartCompatibility[] };
}
export function normalizePart(p: SparePart): SparePart {
  return { ...p, mrp: p.mrp === null ? null : Number(p.mrp), selling_price: p.selling_price === null ? null : Number(p.selling_price), discount_pct: Number(p.discount_pct ?? 0) };
}
export const partPrice = (p: SparePart) => p.selling_price ?? p.mrp;
export const partImage = (p: SparePart) => p.images?.[0] ?? null;
export const STOCK_LABEL = { 'in-stock': 'In stock', 'low-stock': 'Only a few left', 'out-of-stock': 'Out of stock' } as const;

/** Compatibility lines in words, built only from what the owner entered. */
export function compatText(c: Catalog, rows: PartCompatibility[]) {
  return rows.map((r) => {
    const cat = c.categories.find((x) => x.id === r.category_id)?.name ?? '';
    const brand = r.brand_id ? c.brands.find((x) => x.id === r.brand_id)?.name : null;
    const model = r.model_id ? c.models.find((x) => x.id === r.model_id)?.name : null;
    return [cat, brand, model].filter(Boolean).join(' · ') + (r.notes ? ` (${r.notes})` : '');
  });
}
export function partFits(rows: PartCompatibility[], partId: string, f: { categoryId?: string; brandId?: string; modelId?: string }) {
  const mine = rows.filter((r) => r.part_id === partId);
  if (!f.categoryId && !f.brandId && !f.modelId) return true;
  return mine.some((r) => (!f.categoryId || r.category_id === f.categoryId)
    && (!f.brandId || !r.brand_id || r.brand_id === f.brandId)
    && (!f.modelId || !r.model_id || r.model_id === f.modelId));
}

// ---------------------------------------------------------------- pricing
export interface PriceLine { label: string; kind: ItemKind | 'parts-estimate'; amount: number | null; taxable: boolean }
export interface PriceBreakdown {
  parts: number; labour: number; inspection: number; packages: number; additional: number; gst: number; total: number;
  unknown: boolean; needsInspection: boolean; gstApplied: boolean; gstRate: number; lines: PriceLine[];
}
/**
 * Estimate from catalogue prices. Spare-part prices are MRP-inclusive (no GST added);
 * labour, inspection, package and additional charges get GST only when the business is GST-registered.
 */
export function estimate(settings: PricingSettings, sel: { services?: CatalogService[]; packages?: ServicePackage[]; parts?: { part: SparePart; qty: number }[]; additional?: number }): PriceBreakdown {
  const lines: PriceLine[] = [];
  let unknown = false; let needsInspection = false;
  for (const s of sel.services ?? []) {
    if (s.requires_inspection) needsInspection = true;
    if (s.labour_charge === null) unknown = true;
    lines.push({ label: `${s.name} — labour`, kind: 'labour', amount: s.labour_charge, taxable: true });
    if (s.inspection_charge !== null) lines.push({ label: `${s.name} — inspection`, kind: 'inspection', amount: s.inspection_charge, taxable: true });
    if (s.parts_estimate !== null) lines.push({ label: `${s.name} — usual parts (estimate)`, kind: 'parts-estimate', amount: s.parts_estimate, taxable: false });
  }
  for (const p of sel.packages ?? []) {
    const price = p.offer_price ?? p.price;
    if (price === null) unknown = true;
    lines.push({ label: `${p.name} package`, kind: 'package', amount: price, taxable: true });
  }
  for (const { part, qty } of sel.parts ?? []) {
    const price = partPrice(part);
    if (price === null) unknown = true;
    lines.push({ label: `${part.name} × ${qty}`, kind: 'part', amount: price === null ? null : price * qty, taxable: false });
  }
  if (sel.additional) lines.push({ label: 'Additional repairs', kind: 'additional', amount: sel.additional, taxable: true });
  const sum = (k: PriceLine['kind'][]) => lines.filter((l) => k.includes(l.kind)).reduce((a, l) => a + (l.amount ?? 0), 0);
  const parts = sum(['part', 'parts-estimate']); const labour = sum(['labour']); const inspection = sum(['inspection']); const packages = sum(['package']); const additional = sum(['additional']);
  const gstApplied = settings.gst_registered && settings.service_gst_rate > 0;
  const gst = gstApplied ? round2((labour + inspection + packages + additional) * settings.service_gst_rate / 100) : 0;
  return { parts, labour, inspection, packages, additional, gst, total: round2(parts + labour + inspection + packages + additional + gst), unknown, needsInspection, gstApplied, gstRate: settings.service_gst_rate, lines };
}
export const round2 = (n: number) => Math.round(n * 100) / 100;
export const rupees = (n: number | null | undefined, fallback = 'On inspection') =>
  n === null || n === undefined ? fallback : `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: Number(n) % 1 ? 2 : 0 })}`;
export const lineTotals = (items: Pick<BookingItem, 'kind' | 'amount' | 'gst_rate'>[]) => {
  const by = (k: ItemKind) => items.filter((i) => i.kind === k).reduce((a, i) => a + Number(i.amount), 0);
  const gst = round2(items.reduce((a, i) => a + Number(i.amount) * Number(i.gst_rate) / 100, 0));
  const sub = items.reduce((a, i) => a + Number(i.amount), 0);
  return { parts: by('part'), labour: by('labour'), inspection: by('inspection'), packages: by('package'), additional: by('additional'), gst, total: round2(sub + gst) };
};

// ---------------------------------------------------------------- public actions
export async function uploadBookingPhotos(files: File[]): Promise<string[]> {
  const folder = crypto.randomUUID();
  const out: string[] = [];
  for (const f of files.slice(0, 6)) {
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) throw new Error(`${f.name}: use JPG, PNG or WebP photos`);
    if (f.size > 5 * 1024 * 1024) throw new Error(`${f.name} is larger than 5 MB`);
    const ext = f.type === 'image/png' ? 'png' : f.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `uploads/${folder}/photo-${out.length + 1}.${ext}`;
    const { error } = await supabase.storage.from('booking-photos').upload(path, f, { contentType: f.type, upsert: false });
    if (error) throw new Error(/row-level security|403/i.test(error.message) ? 'Photos cannot be uploaded right now. Please remove them and send the booking, then share the photos on WhatsApp.' : error.message);
    out.push(path);
  }
  return out;
}
export interface BookingInput {
  name: string; phone: string; email?: string; category: string; brand_id?: string; brand_name?: string; model_id?: string; model_name?: string;
  registration_no?: string; service_id?: string; package_id?: string; service_summary: string; preferred_date: string; preferred_time?: string;
  problem?: string; photos?: string[]; location?: string; source?: string;
}
export async function submitBooking(b: BookingInput): Promise<string> {
  const ref = ok(await guarded('service_booking', supabase.rpc('submit_service_booking', { p: b }))) as string;
  trackLead('service_booking', b.category);
  return ref;
}
export async function trackBooking(ref: string, phone?: string): Promise<TrackedBooking> {
  return ok(await supabase.rpc('track_service_booking', { p_ref: ref.trim().toUpperCase(), p_phone: phone ?? null })) as TrackedBooking;
}
export async function respondQuotation(ref: string, phone: string, quotationId: string, approve: boolean) {
  ok(await supabase.rpc('respond_service_quotation', { p_ref: ref, p_phone: phone, p_quotation: quotationId, p_approve: approve }));
}
export async function submitFeedback(ref: string, phone: string, rating: number, comment: string) {
  ok(await guarded('service_feedback', supabase.rpc('submit_service_feedback', { p_ref: ref, p_phone: phone, p_rating: rating, p_comment: comment })));
}
export async function requestPart(p: { part_id?: string; part_name: string; part_number?: string; category?: string; brand_name?: string; model_name?: string; quantity: number; name: string; phone: string; message?: string }): Promise<string> {
  const ref = ok(await guarded('spare_part', supabase.rpc('request_spare_part', { p }))) as string;
  trackLead('spare_part', p.category);
  return ref;
}
export async function fetchTestimonials(): Promise<Testimonial[]> {
  const { data, error } = await supabase.rpc('service_testimonials', { p_limit: 9 });
  if (error) return [];
  return data as Testimonial[];
}

// ---------------------------------------------------------------- staff / owner
export async function uploadCatalogImage(file: File, folder: 'parts' | 'categories' | 'brands'): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Use a JPG, PNG or WebP image');
  if (file.size > 5 * 1024 * 1024) throw new Error('Images must be 5 MB or smaller');
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from('catalog-media').upload(path, file, { contentType: file.type });
  if (error) throw error;
  return supabase.storage.from('catalog-media').getPublicUrl(path).data.publicUrl;
}
export async function bookingPhotoUrls(paths: string[]): Promise<string[]> {
  if (!paths.length) return [];
  const { data, error } = await supabase.storage.from('booking-photos').createSignedUrls(paths, 60 * 30);
  if (error) return [];
  return (data ?? []).map((d) => d.signedUrl).filter(Boolean) as string[];
}

export interface StaffData { bookings: Booking[]; employees: { id: string; name: string; code: string; manager_id: string | null; status: string }[] }
export async function fetchBookings(): Promise<StaffData> {
  const [b, e] = await Promise.all([
    supabase.from('service_bookings').select('*').order('created_at', { ascending: false }).limit(2000),
    supabase.from('employees').select('id, name, code, manager_id, status').order('name'),
  ]);
  return { bookings: ok(b) as Booking[], employees: (e.data ?? []) as StaffData['employees'] };
}
export interface BookingBundle { booking: Booking; items: BookingItem[]; events: BookingEvent[]; reports: InspectionReport[]; quotations: Quotation[]; feedback: ServiceFeedback | null }
export async function fetchBookingBundle(id: string): Promise<BookingBundle> {
  const [b, i, ev, r, q, f] = await Promise.all([
    supabase.from('service_bookings').select('*').eq('id', id).maybeSingle(),
    supabase.from('service_booking_items').select('*').eq('booking_id', id).order('created_at'),
    supabase.from('service_booking_events').select('*').eq('booking_id', id).order('created_at'),
    supabase.from('service_inspection_reports').select('*').eq('booking_id', id).order('created_at'),
    supabase.from('service_quotations').select('*').eq('booking_id', id).order('created_at'),
    supabase.from('service_feedback').select('*').eq('booking_id', id).maybeSingle(),
  ]);
  const booking = ok(b) as Booking | null;
  if (!booking) throw new Error('This booking was not found, or you do not have access to it.');
  return {
    booking,
    items: (ok(i) as BookingItem[]).map((x) => ({ ...x, quantity: Number(x.quantity), unit_price: Number(x.unit_price), gst_rate: Number(x.gst_rate), amount: Number(x.amount) })),
    events: ok(ev) as BookingEvent[], reports: ok(r) as InspectionReport[],
    quotations: (ok(q) as Quotation[]).map(numQuote), feedback: (f.data ?? null) as ServiceFeedback | null,
  };
}
export const numQuote = (q: Quotation): Quotation => ({
  ...q, parts_total: +q.parts_total, labour_total: +q.labour_total, inspection_total: +q.inspection_total, package_total: +q.package_total,
  additional_total: +q.additional_total, gst_total: +q.gst_total, grand_total: +q.grand_total, amount_paid: q.amount_paid === null ? null : +q.amount_paid,
});
export async function updateBooking(id: string, patch: Partial<Booking>) { ok(await supabase.from('service_bookings').update(patch).eq('id', id)); }
export async function addItem(item: Omit<BookingItem, 'id' | 'amount' | 'stock_deducted' | 'created_at'> & { created_by?: string }) { ok(await supabase.from('service_booking_items').insert(item)); }
export async function removeItem(id: string) { ok(await supabase.from('service_booking_items').delete().eq('id', id)); }
export async function addReport(r: { booking_id: string; findings: string; recommendations?: string; odometer?: string; visible_to_customer: boolean; inspector_name?: string }) { ok(await supabase.from('service_inspection_reports').insert(r)); }
export async function removeReport(id: string) { ok(await supabase.from('service_inspection_reports').delete().eq('id', id)); }
export async function addNote(bookingId: string, note: string, visible: boolean, actor: string) { ok(await supabase.from('service_booking_events').insert({ booking_id: bookingId, note, visible_to_customer: visible, actor })); }
export async function createQuotation(bookingId: string, kind: 'quotation' | 'invoice', notes: string, validUntil: string | null, send: boolean): Promise<string> {
  return ok(await supabase.rpc('create_service_quotation', { p_booking: bookingId, p_kind: kind, p_notes: notes || null, p_valid_until: validUntil, p_send: send })) as string;
}
export async function quotationAction(id: string, action: 'send' | 'void' | 'paid', amount?: number, method?: string) {
  ok(await supabase.rpc('update_service_quotation', { p_quotation: id, p_action: action, p_amount: amount ?? null, p_method: method ?? null }));
}

/** Generic owner CRUD for catalogue tables (RLS enforces owner-only writes). */
export type CatalogTable = 'service_categories' | 'vehicle_brands' | 'vehicle_models' | 'service_catalog' | 'service_packages' | 'spare_part_categories' | 'spare_parts' | 'spare_part_compatibility' | 'service_catalog_models';
export async function saveRow<T extends { id?: string }>(table: CatalogTable, row: T): Promise<T> {
  const { id, ...rest } = row as { id?: string } & Record<string, unknown>;
  const q = supabase.from(table) as unknown as { update: (v: unknown) => { eq: (k: string, v: string) => { select: () => { single: () => Promise<{ data: unknown; error: unknown }> } } }; insert: (v: unknown) => { select: () => { single: () => Promise<{ data: unknown; error: unknown }> } } };
  const r = id ? await q.update(rest).eq('id', id).select().single() : await q.insert(rest).select().single();
  return ok(r) as T;
}
export async function deleteRow(table: CatalogTable, id: string) { ok(await supabase.from(table).delete().eq('id', id)); }

export async function fetchEnquiries(): Promise<PartEnquiry[]> {
  return ((ok(await supabase.from('spare_part_enquiries').select('*').order('created_at', { ascending: false }).limit(1000)) as PartEnquiry[])).map((e) => ({ ...e, quoted_price: e.quoted_price === null ? null : Number(e.quoted_price) }));
}
export async function answerEnquiry(id: string, patch: Partial<PartEnquiry>) { ok(await supabase.from('spare_part_enquiries').update(patch).eq('id', id)); }
export async function fetchFeedback(): Promise<ServiceFeedback[]> { return ok(await supabase.from('service_feedback').select('*').order('created_at', { ascending: false })) as ServiceFeedback[]; }
export async function moderateFeedback(id: string, patch: Partial<ServiceFeedback>) { ok(await supabase.from('service_feedback').update(patch).eq('id', id)); }
export async function fetchPaidInvoices(): Promise<Quotation[]> {
  return (ok(await supabase.from('service_quotations').select('*').eq('status', 'paid').order('paid_at', { ascending: false }).limit(5000)) as Quotation[]).map(numQuote);
}
export async function fetchAllItems(): Promise<Pick<BookingItem, 'booking_id' | 'kind' | 'part_id' | 'service_id' | 'description' | 'quantity'>[]> {
  return ok(await supabase.from('service_booking_items').select('booking_id, kind, part_id, service_id, description, quantity').limit(10000)) as Pick<BookingItem, 'booking_id' | 'kind' | 'part_id' | 'service_id' | 'description' | 'quantity'>[];
}
export async function savePricingSettings(p: { gst_registered: boolean; gstin: string | null; service_gst_rate: number; service_hours: string | null }) {
  ok(await supabase.from('settings').update(p).eq('id', true));
  catalogPromise = null;
}
export const invalidateCatalog = () => { catalogPromise = null; };

export const waText = (num: string, text: string) => { const d = (num || '').replace(/\D/g, ''); return `https://wa.me/${d.length === 10 ? `91${d}` : d}?text=${encodeURIComponent(text)}`; };
