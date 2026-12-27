import { useMemo, useState } from 'react';
import { useSeo, usePageLd } from '@/lib/seo';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarCheck, Calculator, ChevronRight, PackageSearch } from 'lucide-react';
import { Field, Select } from '@/components/ui';
import { RelatedLinks } from '@/components/site/RelatedLinks';
import { serviceNameHi } from '@/lib/related-links.js';
import {
  BreakdownTable, EmptyBlock, ErrorBlock, LoadingBlock, PackageCard, PartCard, RequestPartModal, SectionHead, ServiceCard,
} from '@/components/service/ServiceUi';
import {
  GROUP_LABEL, brandsFor, estimate, fetchParts, packagesFor, partFits, servicesFor, useAsync, useCatalog, type ServiceGroup, type SparePart,
} from '@/services/serviceCentre';

export default function ServiceCategory() {
  const { slug } = useParams();
  const { data: cat, error, loading, reload } = useCatalog();
  const parts = useAsync(fetchParts, []);
  const [brandId, setBrandId] = useState('');
  const [modelId, setModelId] = useState('');
  const [picked, setPicked] = useState<{ services: string[]; packages: string[]; parts: Record<string, number> }>({ services: [], packages: [], parts: {} });
  const [request, setRequest] = useState<{ open: boolean; part: SparePart | null }>({ open: false, part: null });

  const category = cat?.categories.find((c) => c.slug === slug && c.published);
  const nameHi = category ? serviceNameHi(category.slug, category.name) : '';
  // a very short text in the catalogue (e.g. "Tractors service") is replaced by a useful description
  const seoDesc = category ? ((category.description || category.tagline || '').length >= 70 ? (category.description || category.tagline)!.slice(0, 300)
    : `Servicing and repairs for ${category.name.toLowerCase()} at the LOVEWANSHI service centre, Bawdikheda (MP): periodic service, repairs and spare parts. Book online and track your booking.`) : '';
  const seoLd = usePageLd(category ? { path: `/service/${category.slug}`, title: `${category.name} service & repair`, description: seoDesc, image: category.image_url,
    crumbs: [['Service centre', '/service'], [category.name]], hiCrumbs: [['सर्विस सेंटर', '/service'], [nameHi]], hiTitle: `${nameHi} सर्विस और रिपेयर`,
    service: { name: `${category.name} service and repair`, serviceType: 'Vehicle servicing and repair' } } : null);
  useSeo({
    skip: !category,
    title: category ? `${category.name} Service & Repair` : 'Vehicle service',
    description: seoDesc,
    path: `/service/${slug}`,
    image: category?.image_url ?? null,
    hi: category ? { title: `${nameHi} सर्विस और रिपेयर`, description: `लववंशी सर्विस सेंटर, बावड़ीखेड़ा (म.प्र.) में ${nameHi} की सर्विस और रिपेयर: नियमित सर्विस, रिपेयर और स्पेयर पार्ट्स। ऑनलाइन बुक करें और अपनी बुकिंग ट्रैक करें।` } : null,
    jsonLd: seoLd,
  });
  const brands = useMemo(() => (cat && category ? brandsFor(cat, category.id).filter((b) => b.published) : []), [cat, category]);
  const models = useMemo(() => (cat && category ? cat.models.filter((m) => m.category_id === category.id && m.published && (!brandId || m.brand_id === brandId)) : []), [cat, category, brandId]);
  const services = useMemo(() => (cat && category ? servicesFor(cat, category.id, modelId || null).filter((s) => s.published) : []), [cat, category, modelId]);
  const packages = useMemo(() => (cat && category ? packagesFor(cat, category.id).filter((p) => p.published) : []), [cat, category]);
  const compatibleParts = useMemo(() => {
    if (!parts.data || !category) return [];
    return parts.data.parts.filter((p) => p.published && partFits(parts.data!.compat, p.id, { categoryId: category.id, brandId: brandId || undefined, modelId: modelId || undefined }));
  }, [parts.data, category, brandId, modelId]);
  const grouped = useMemo(() => {
    const m = new Map<ServiceGroup, typeof services>();
    services.forEach((s) => m.set(s.service_group, [...(m.get(s.service_group) ?? []), s]));
    return [...m.entries()];
  }, [services]);

  if (loading) return <LoadingBlock label="Loading services…" className="py-32" />;
  if (error) return <div className="container-x py-24"><ErrorBlock message={error} onRetry={reload} /></div>;
  if (!cat || !category) return <div className="container-x py-24"><EmptyBlock title="Vehicle category not found" text="It may have been renamed or removed." action={<Link to="/service" className="btn btn-md btn-navy">Back to the service centre</Link>} /></div>;

  const brand = brands.find((b) => b.id === brandId);
  const model = models.find((m) => m.id === modelId);
  const breakdown = estimate(cat.settings, {
    services: services.filter((s) => picked.services.includes(s.id)),
    packages: packages.filter((p) => picked.packages.includes(p.id)),
    parts: compatibleParts.filter((p) => picked.parts[p.id]).map((p) => ({ part: p, qty: picked.parts[p.id] })),
  });
  const anyPicked = picked.services.length + picked.packages.length + Object.keys(picked.parts).length > 0;
  const toggle = (k: 'services' | 'packages', id: string) => setPicked((x) => ({ ...x, [k]: x[k].includes(id) ? x[k].filter((y) => y !== id) : [...x[k], id] }));
  const bookHref = (extra = '') => {
    const q = new URLSearchParams({ category: category.slug });
    if (brandId) q.set('brand', brandId); if (modelId) q.set('model', modelId);
    const chosen = services.filter((s) => picked.services.includes(s.id)).map((s) => s.id);
    if (chosen.length) q.set('services', chosen.join(','));
    if (picked.packages[0]) q.set('package', picked.packages[0]);
    return `/service/book?${q.toString()}${extra}`;
  };

  return (
    <>
      <section className="relative overflow-hidden rounded-b-[32px] bg-navy-950 text-white">
        {category.image_url && <img src={category.image_url} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover opacity-50" />}
        <div className="absolute inset-0 bg-gradient-to-r from-navy-950 via-navy-950/80 to-navy-950/20" />
        <div className="container-x relative pb-14 pt-10 md:pb-20 md:pt-14">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13px] text-white/70"><Link to="/service" className="hover:text-white">Service centre</Link><ChevronRight size={13} /><span className="text-white">{category.name}</span></nav>
          <h1 className="mt-4 max-w-2xl text-[40px] leading-[1.04] sm:text-[56px]">{category.name} <span className="font-elegant italic text-gold-300">service &amp; repair</span></h1>
          <p className="mt-3 max-w-xl text-white/80">{category.description ?? category.tagline ?? 'Repairs, maintenance and spare parts.'}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link to={bookHref()} className="btn btn-lg btn-gold"><CalendarCheck size={18} />Book an appointment</Link>
            <a href="#estimate" className="btn btn-lg border border-white/30 bg-white/10 text-white hover:bg-white/20"><Calculator size={18} />Estimate charges</a>
          </div>
        </div>
      </section>

      {/* ---------- vehicle picker ---------- */}
      <section className="relative z-[1] -mt-8">
        <div className="container-x">
          <div className="grid gap-4 rounded-[24px] border border-line bg-white p-5 shadow-lift sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <Field label="Vehicle brand">
              <Select value={brandId} onChange={(e) => { setBrandId(e.target.value); setModelId(''); }} disabled={!brands.length}>
                <option value="">{brands.length ? 'All brands' : 'Brands not listed yet'}</option>
                {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </Field>
            <Field label="Vehicle model">
              <Select value={modelId} onChange={(e) => setModelId(e.target.value)} disabled={!models.length}>
                <option value="">{models.length ? 'All models' : 'Choose a brand first'}</option>
                {models.map((m) => <option key={m.id} value={m.id}>{m.name}{m.year_from ? ` (${m.year_from}${m.year_to ? `–${m.year_to}` : '+'})` : ''}</option>)}
              </Select>
            </Field>
            <p className="pb-2.5 text-[12.5px] text-ink-soft sm:max-w-[220px]">{model ? <>Showing services and parts for <b>{brand?.name} {model.name}</b>.</> : brands.length ? 'Select your model to see what fits it.' : 'Your model not listed? You can type it when booking.'}</p>
          </div>
        </div>
      </section>

      <div className="container-x grid gap-10 py-14 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-14">
          {/* services by group */}
          <section>
            <SectionHead eyebrow="Available services" title="Repairs & maintenance" sub="Add services to the estimate to see a breakdown. Prices not yet published are confirmed after inspection." />
            {grouped.length === 0 ? <EmptyBlock title="Services are being added" text="Call or WhatsApp us — we service this category." /> : (
              <div className="space-y-8">
                {grouped.map(([g, list]) => (
                  <div key={g}>
                    <h3 className="mb-3 font-caps text-[12px] text-gold-700">{GROUP_LABEL[g]}</h3>
                    <div className="grid gap-4 sm:grid-cols-2">{list.map((s) => <ServiceCard key={s.id} s={s} selected={picked.services.includes(s.id)} onToggle={() => toggle('services', s.id)} />)}</div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {packages.length > 0 && (
            <section>
              <SectionHead eyebrow="Packages" title="Service packages" />
              <div className="grid gap-4 sm:grid-cols-2">{packages.map((p) => <PackageCard key={p.id} p={p} categoryName={p.category_id ? category.name : 'All vehicles'} selected={picked.packages.includes(p.id)} onToggle={() => toggle('packages', p.id)} />)}</div>
            </section>
          )}

          <section>
            <SectionHead eyebrow="Replacement parts" title="Compatible spare parts" sub="Only parts the workshop has confirmed for this vehicle are listed."
              action={<Link to={`/parts?category=${category.slug}`} className="btn btn-sm btn-outline">All parts</Link>} />
            {parts.loading ? <LoadingBlock /> : compatibleParts.length ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {compatibleParts.slice(0, 9).map((p) => (
                  <div key={p.id} className="space-y-2">
                    <PartCard part={p} categoryName={cat.partCategories.find((c) => c.id === p.category_id)?.name} onRequest={() => setRequest({ open: true, part: p })} />
                    {p.selling_price !== null || p.mrp !== null ? (
                      <label className="flex items-center justify-between gap-2 rounded-xl bg-surface-muted px-3 py-2 text-[12.5px]">Add to estimate
                        <input type="number" min={0} max={20} value={picked.parts[p.id] ?? 0} aria-label={`Quantity of ${p.name} for the estimate`} className="w-16 rounded-lg border border-line bg-white px-2 py-1 text-right"
                          onChange={(e) => { const n = Math.max(0, Math.min(20, Number(e.target.value) || 0)); setPicked((x) => { const parts2 = { ...x.parts }; if (n) parts2[p.id] = n; else delete parts2[p.id]; return { ...x, parts: parts2 }; }); }} />
                      </label>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <EmptyBlock icon={<PackageSearch />} title="No parts listed for this vehicle yet" text="Request the part and we will check availability."
                action={<button type="button" className="btn btn-sm btn-gold" onClick={() => setRequest({ open: true, part: null })}>Request a part</button>} />
            )}
          </section>
        </div>

        {/* ---------- estimate ---------- */}
        <aside id="estimate" className="scroll-mt-24 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-[24px] border border-line bg-white p-5 shadow-card">
            <h2 className="flex items-center gap-2 font-serif text-[22px]"><Calculator size={19} className="text-gold-600" />Estimated charges</h2>
            <p className="mt-1 text-[12.5px] text-ink-soft">{brand && model ? `${brand.name} ${model.name}` : category.name}</p>
            <div className="mt-4">
              {anyPicked ? <BreakdownTable b={breakdown} /> : <p className="rounded-xl bg-surface-muted p-4 text-sm text-ink-soft">Add services, a package or parts to see the breakdown of parts, labour, inspection and GST.</p>}
            </div>
            <Link to={bookHref()} className="btn btn-md btn-gold mt-5 w-full"><CalendarCheck size={16} />{anyPicked ? 'Book with this selection' : 'Book an appointment'}</Link>
            {anyPicked && <button type="button" className="mt-2 w-full text-center text-[12.5px] text-ink-faint underline" onClick={() => setPicked({ services: [], packages: [], parts: {} })}>Clear estimate</button>}
          </div>
          <Link to="/service" className="mt-4 flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink"><ArrowLeft size={14} />All vehicle categories</Link>
        </aside>
      </div>
      <RelatedLinks path={`/service/${category.slug}`} />
      <RequestPartModal key={`${brandId}-${modelId}`} open={request.open} onClose={() => setRequest({ open: false, part: null })} part={request.part}
        prefill={{ category: category.slug, brand: brand?.name, model: model?.name }} />
    </>
  );
}
