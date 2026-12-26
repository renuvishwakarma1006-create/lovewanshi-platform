import { useMemo, useState } from 'react';
import { useSeo, usePageLd, useFixedPageSeo } from '@/lib/seo';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BadgeCheck, ChevronRight, PackageSearch, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { Button, SearchBox, Select } from '@/components/ui';
import { EmptyBlock, ErrorBlock, LoadingBlock, PartCard, PartImage, RequestPartModal, StockBadge } from '@/components/service/ServiceUi';
import { compatText, fetchParts, partFits, partPrice, rupees, useAsync, useCatalog, type SparePart } from '@/services/serviceCentre';
import { cn } from '@/lib/format';

type Sort = 'relevance' | 'price-asc' | 'price-desc' | 'name' | 'discount' | 'newest';

export default function Parts() {
  const [params, setParams] = useSearchParams();
  const cat = useCatalog();
  const parts = useAsync(fetchParts, []);
  const [q, setQ] = useState(params.get('q') ?? '');
  const [sort, setSort] = useState<Sort>('relevance');
  const [showFilters, setShowFilters] = useState(false);
  const [request, setRequest] = useState<{ open: boolean; part: SparePart | null }>({ open: false, part: null });
  const f = {
    partCat: params.get('type') ?? '', category: params.get('category') ?? '', brand: params.get('brand') ?? '', model: params.get('model') ?? '',
    stock: params.get('stock') ?? '', kind: params.get('kind') ?? '', partBrand: params.get('make') ?? '',
  };
  const setFilter = (k: string, v: string) => { const n = new URLSearchParams(params); if (v) n.set(k, v); else n.delete(k); if (k === 'category') { n.delete('brand'); n.delete('model'); } if (k === 'brand') n.delete('model'); setParams(n, { replace: true }); };

  const c = cat.data;
  const vehicleCat = c?.categories.find((x) => x.slug === f.category);
  const brandOpts = useMemo(() => (c ? c.brands.filter((b) => b.published && (!vehicleCat || c.models.some((m) => m.brand_id === b.id && m.category_id === vehicleCat.id))) : []), [c, vehicleCat]);
  const modelOpts = useMemo(() => (c ? c.models.filter((m) => m.published && (!vehicleCat || m.category_id === vehicleCat.id) && (!f.brand || m.brand_id === f.brand)) : []), [c, vehicleCat, f.brand]);
  const partBrands = useMemo(() => [...new Set((parts.data?.parts ?? []).filter((p) => p.published && p.brand).map((p) => p.brand!))].sort(), [parts.data]);
  // kept out of Google while the catalogue has no published part (an empty catalogue is not useful in search)
  useFixedPageSeo('/parts', !!parts.data && !parts.data.parts.some((p) => p.published));

  const list = useMemo(() => {
    if (!parts.data || !c) return [];
    const term = q.trim().toLowerCase();
    let out = parts.data.parts.filter((p) => p.published);
    if (term) out = out.filter((p) => [p.name, p.sku, p.brand, p.description, c.partCategories.find((x) => x.id === p.category_id)?.name].filter(Boolean).join(' ').toLowerCase().includes(term));
    if (f.partCat) out = out.filter((p) => c.partCategories.find((x) => x.id === p.category_id)?.slug === f.partCat);
    if (vehicleCat || f.brand || f.model) out = out.filter((p) => partFits(parts.data!.compat, p.id, { categoryId: vehicleCat?.id, brandId: f.brand || undefined, modelId: f.model || undefined }));
    if (f.stock === 'in') out = out.filter((p) => p.stock_status !== 'out-of-stock');
    if (f.kind) out = out.filter((p) => p.classification === f.kind);
    if (f.partBrand) out = out.filter((p) => p.brand === f.partBrand);
    const price = (p: SparePart) => partPrice(p) ?? Number.POSITIVE_INFINITY;
    const sorted = [...out];
    if (sort === 'price-asc') sorted.sort((a, b) => price(a) - price(b));
    if (sort === 'price-desc') sorted.sort((a, b) => (partPrice(b) ?? -1) - (partPrice(a) ?? -1));
    if (sort === 'name') sorted.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'discount') sorted.sort((a, b) => b.discount_pct - a.discount_pct);
    if (sort === 'newest') sorted.sort((a, b) => b.created_at.localeCompare(a.created_at));
    return sorted;
  }, [parts.data, c, q, f.partCat, vehicleCat, f.brand, f.model, f.stock, f.kind, f.partBrand, sort]);

  const activeCount = Object.values(f).filter(Boolean).length;
  const filters = c && (
    <div className="space-y-5">
      <div>
        <p className="mb-2 font-caps text-[11px] text-gold-700">Part category</p>
        <div className="flex flex-wrap gap-1.5 lg:flex-col lg:items-stretch">
          <button type="button" onClick={() => setFilter('type', '')} className={cn('rounded-full px-3 py-1.5 text-left text-[13px] lg:rounded-lg', !f.partCat ? 'bg-navy-900 text-white' : 'bg-white hover:bg-gold-50')}>All parts</button>
          {c.partCategories.filter((x) => x.published).map((x) => (
            <button key={x.id} type="button" onClick={() => setFilter('type', x.slug)} className={cn('rounded-full px-3 py-1.5 text-left text-[13px] lg:rounded-lg', f.partCat === x.slug ? 'bg-navy-900 text-white' : 'bg-white hover:bg-gold-50')}>{x.name}</button>
          ))}
        </div>
      </div>
      <div className="space-y-2.5">
        <p className="font-caps text-[11px] text-gold-700">Fits my vehicle</p>
        <Select aria-label="Vehicle category" value={f.category} onChange={(e) => setFilter('category', e.target.value)}><option value="">Any vehicle</option>{c.categories.filter((x) => x.published).map((x) => <option key={x.id} value={x.slug}>{x.name}</option>)}</Select>
        <Select aria-label="Vehicle brand" value={f.brand} onChange={(e) => setFilter('brand', e.target.value)} disabled={!brandOpts.length}><option value="">Any brand</option>{brandOpts.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>
        <Select aria-label="Vehicle model" value={f.model} onChange={(e) => setFilter('model', e.target.value)} disabled={!modelOpts.length}><option value="">Any model</option>{modelOpts.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select>
      </div>
      <div className="space-y-2.5">
        <p className="font-caps text-[11px] text-gold-700">More</p>
        <Select aria-label="Part type" value={f.kind} onChange={(e) => setFilter('kind', e.target.value)}><option value="">Genuine & aftermarket</option><option value="genuine">Genuine only</option><option value="aftermarket">Aftermarket only</option></Select>
        {partBrands.length > 0 && <Select aria-label="Part brand" value={f.partBrand} onChange={(e) => setFilter('make', e.target.value)}><option value="">Any part brand</option>{partBrands.map((b) => <option key={b} value={b}>{b}</option>)}</Select>}
        <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" className="accent-[#C5A052]" checked={f.stock === 'in'} onChange={(e) => setFilter('stock', e.target.checked ? 'in' : '')} />In stock only</label>
      </div>
      {activeCount > 0 && <button type="button" className="text-[13px] text-ink-soft underline" onClick={() => setParams(new URLSearchParams(), { replace: true })}>Clear all filters</button>}
    </div>
  );

  return (
    <>
      <section className="relative overflow-hidden rounded-b-[32px] bg-navy-950 text-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_10%,rgba(197,160,82,.28),transparent_45%),linear-gradient(120deg,#04261f,#0b4639)]" />
        <div className="container-x relative pb-12 pt-10 md:pb-16 md:pt-14">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13px] text-white/70"><Link to="/service" className="hover:text-white">Service centre</Link><ChevronRight size={13} /><span className="text-white">Spare parts</span></nav>
          <h1 className="mt-4 text-[40px] leading-[1.04] sm:text-[56px]">Spare parts <span className="font-elegant italic text-gold-300">catalogue</span></h1>
          <p className="mt-3 max-w-xl text-white/80">Search by part name, part number or vehicle. Prices shown are MRP-inclusive. Can’t find a part? Send a request and the parts desk will tell you whether it can be supplied.</p>
          <div className="mt-6 max-w-xl"><SearchBox value={q} onChange={setQ} placeholder="Search e.g. oil filter, clutch plate, part number…" className="[&_input]:h-12 [&_input]:bg-white [&_input]:text-ink" /></div>
        </div>
      </section>

      <div className="container-x grid gap-8 py-10 lg:grid-cols-[250px_1fr]">
        <aside className="hidden lg:block">{filters}</aside>
        <div className="min-w-0">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-soft">{parts.loading ? 'Loading…' : `${list.length} part${list.length === 1 ? '' : 's'}`}</p>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" className="lg:hidden" icon={<SlidersHorizontal size={14} />} onClick={() => setShowFilters(true)}>Filters{activeCount ? ` (${activeCount})` : ''}</Button>
              <Select aria-label="Sort parts" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="w-auto">
                <option value="relevance">Featured</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option>
                <option value="discount">Biggest discount</option><option value="name">Name A–Z</option><option value="newest">Newest</option>
              </Select>
            </div>
          </div>
          {(cat.loading || parts.loading) && <LoadingBlock />}
          {(cat.error || parts.error) && <ErrorBlock message={cat.error || parts.error} onRetry={() => { void cat.reload(); void parts.reload(); }} />}
          {c && parts.data && (list.length ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {list.map((p) => <PartCard key={p.id} part={p} categoryName={c.partCategories.find((x) => x.id === p.category_id)?.name} onRequest={() => setRequest({ open: true, part: p })} />)}
            </div>
          ) : (
            <EmptyBlock icon={<PackageSearch />} title={parts.data.parts.some((p) => p.published) ? 'No parts match your search' : 'Our parts catalogue is being added'}
              text="Tell us what you need — we will check availability and send a quotation."
              action={<Button variant="gold" size="sm" onClick={() => setRequest({ open: true, part: null })}>Request a part</Button>} />
          ))}
        </div>
      </div>

      {showFilters && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowFilters(false)} />
          <div className="absolute inset-y-0 right-0 w-[85%] max-w-sm overflow-y-auto bg-surface-muted p-5 shadow-lift">
            <div className="mb-4 flex items-center justify-between"><p className="font-serif text-[20px]">Filters</p><button type="button" aria-label="Close filters" onClick={() => setShowFilters(false)}><X /></button></div>
            {filters}
            <Button className="mt-6 w-full" onClick={() => setShowFilters(false)}>Show {list.length} parts</Button>
          </div>
        </div>
      )}
      <RequestPartModal open={request.open} onClose={() => setRequest({ open: false, part: null })} part={request.part} prefill={{ category: f.category || undefined }} />
    </>
  );
}

export function PartDetail() {
  const { id } = useParams();
  const cat = useCatalog();
  const parts = useAsync(fetchParts, []);
  const [img, setImg] = useState(0);
  const [requestOpen, setRequestOpen] = useState(false);
  const seoPart = parts.data?.parts.find((p) => p.id === id && p.published);
  const partLd = usePageLd(seoPart ? { path: `/parts/${seoPart.id}`, title: seoPart.name, description: `${seoPart.name}${seoPart.brand ? ` by ${seoPart.brand}` : ''} at the LOVEWANSHI parts desk, Bawdikheda (MP).`, type: 'ItemPage', image: seoPart.images?.[0] ?? null,
    crumbs: [['Spare parts', '/parts'], [seoPart.name]], hiCrumbs: [['स्पेयर पार्ट्स', '/parts'], [seoPart.name]], hiTitle: seoPart.name } : null);
  useSeo({
    skip: !seoPart,
    title: seoPart ? `${seoPart.name}${seoPart.brand ? ` (${seoPart.brand})` : ''} — Spare Part` : 'Spare part',
    description: seoPart ? `${seoPart.name}${seoPart.brand ? ` by ${seoPart.brand}` : ''}${seoPart.sku ? `, part no. ${seoPart.sku}` : ''}. ${seoPart.stock_status === 'out-of-stock' ? 'Ask for availability' : 'Available'} at the LOVEWANSHI parts desk, Bawdikheda (MP).` : '',
    path: `/parts/${id}`,
    image: seoPart?.images?.[0] ?? null,
    hi: seoPart ? { title: `${seoPart.name}${seoPart.brand ? ` (${seoPart.brand})` : ''} — स्पेयर पार्ट`, description: `${seoPart.name}${seoPart.brand ? `, ${seoPart.brand}` : ''}${seoPart.sku ? `, पार्ट नंबर ${seoPart.sku}` : ''}। लववंशी पार्ट्स डेस्क, बावड़ीखेड़ा (म.प्र.) पर ${seoPart.stock_status === 'out-of-stock' ? 'उपलब्धता पूछें' : 'उपलब्ध'}।` } : null,
    jsonLd: partLd,
  });
  if (cat.loading || parts.loading) return <LoadingBlock className="py-32" />;
  if (cat.error || parts.error) return <div className="container-x py-24"><ErrorBlock message={cat.error || parts.error} onRetry={() => { void cat.reload(); void parts.reload(); }} /></div>;
  const part = parts.data!.parts.find((p) => p.id === id && p.published);
  if (!part) return <div className="container-x py-24"><EmptyBlock title="Part not found" text="It may no longer be listed." action={<Link to="/parts" className="btn btn-md btn-navy">Back to spare parts</Link>} /></div>;
  const c = cat.data!;
  const compat = compatText(c, parts.data!.compat.filter((r) => r.part_id === part.id));
  const price = partPrice(part);
  const category = c.partCategories.find((x) => x.id === part.category_id);
  return (
    <section className="container-x py-10">
      <Link to="/parts" className="inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink"><ArrowLeft size={14} />All spare parts</Link>
      <div className="mt-5 grid gap-8 lg:grid-cols-2">
        <div>
          <div className="aspect-square overflow-hidden rounded-[24px] border border-line bg-white p-6 shadow-card">
            {part.images.length ? <img src={part.images[img]} alt={part.name} className="h-full w-full object-contain" /> : <PartImage part={part} />}
          </div>
          {part.images.length > 1 && (
            <div className="mt-3 flex gap-2">{part.images.map((src, i) => (
              <button key={src} type="button" aria-label={`Photo ${i + 1}`} onClick={() => setImg(i)} className={cn('h-16 w-16 overflow-hidden rounded-xl border bg-white p-1', i === img ? 'border-gold-500' : 'border-line')}><img src={src} alt="" className="h-full w-full object-contain" /></button>
            ))}</div>
          )}
        </div>
        <div>
          <p className="text-sm text-ink-faint">{[category?.name, part.brand].filter(Boolean).join(' · ')}</p>
          <h1 className="mt-1 text-[34px] leading-tight sm:text-[42px]">{part.name}</h1>
          <p className="mt-1 text-sm text-ink-soft" data-no-translate>Part number / SKU: <b>{part.sku}</b></p>
          <div className="mt-5 flex flex-wrap items-end gap-3">
            {price !== null ? <span className="font-serif text-[38px] leading-none text-navy-900">{rupees(price)}</span> : <span className="text-lg italic text-ink-soft">Price on request</span>}
            {part.mrp !== null && part.selling_price !== null && part.selling_price < part.mrp && <><s className="text-ink-faint">MRP {rupees(part.mrp)}</s><span className="rounded-full bg-gold-100 px-2.5 py-1 text-[12px] text-gold-800">{part.discount_pct}% off</span></>}
          </div>
          {price !== null && <p className="mt-1 text-[12px] text-ink-faint">Inclusive of all taxes · per {part.unit}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <StockBadge status={part.stock_status} />
            {part.classification && <span className="chip bg-navy-100 text-navy-700"><BadgeCheck size={13} />{part.classification === 'genuine' ? 'Genuine part' : 'Aftermarket part'}</span>}
            {part.warranty && <span className="chip bg-slate-100 text-slate-700"><ShieldCheck size={13} />{part.warranty}</span>}
          </div>
          {part.description && <p className="mt-5 whitespace-pre-line leading-relaxed text-ink-soft">{part.description}</p>}
          <div className="mt-6 rounded-2xl border border-line bg-surface-muted p-4">
            <p className="font-medium">Compatible vehicles</p>
            {compat.length ? <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-soft">{compat.map((x) => <li key={x}>{x}</li>)}</ul>
              : <p className="mt-1 text-sm text-ink-soft">Compatibility not listed yet — share your vehicle model in the request and we will confirm it fits.</p>}
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl border border-line p-3"><dt className="text-[11.5px] text-ink-faint">Warranty</dt><dd>{part.warranty ?? 'Ask our parts desk'}</dd></div>
            <div className="rounded-xl border border-line p-3"><dt className="text-[11.5px] text-ink-faint">Type</dt><dd>{part.classification ? (part.classification === 'genuine' ? 'Genuine' : 'Aftermarket') : 'Ask our parts desk'}</dd></div>
          </dl>
          <Button variant="gold" size="lg" className="mt-6 w-full sm:w-auto" onClick={() => setRequestOpen(true)}>Request this part</Button>
          <p className="mt-2 text-[12px] text-ink-faint">Online ordering and payment are not available. We confirm availability and price by phone or WhatsApp.</p>
        </div>
      </div>
      <RequestPartModal open={requestOpen} onClose={() => setRequestOpen(false)} part={part} />
    </section>
  );
}
