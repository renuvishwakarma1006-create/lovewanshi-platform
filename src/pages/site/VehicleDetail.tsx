import { waMessage } from '@/lib/whatsapp';
import { useEffect, useRef, useState } from 'react';
import { waNumber } from '@/components/site/WhatsAppButton';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { BadgeCheck, Banknote, Calendar, ChevronLeft, ChevronRight, Fuel, Gauge, Heart, MapPin, MessageCircle, Phone, Share2, ShieldCheck, Users, Zap } from 'lucide-react';
import { useStore } from '@/store/AppStore';
import { useI18n } from '@/i18n/I18nProvider';
import { trackVehicleView } from '@/lib/track';
import { VehicleArt, type Scene } from '@/components/site/VehicleArt';
import { VehicleCard } from '@/components/site/VehicleCard';
import { Badge, Card, EmptyState, Modal, Tabs } from '@/components/ui';
import { EnquiryForm, FinanceForm } from '@/components/shared/Forms';
import { VehicleFinancePartners } from '@/pages/site/partners/FinancePartners';
import { inr, cn } from '@/lib/format';
import { fmtDate } from '@/lib/date';
import { CATEGORIES } from '@/data/catalog';
import { useSeo, usePageLd, SITE_URL, isHindiPath } from '@/lib/seo';
import { categoryFor, photoSrcSet, photoVariant, vehicleIdFrom, vehiclePath } from '@/lib/vehicle-url.js';
import { ownersLabel } from '@/lib/owners';
import { MobileCtaBar } from '@/components/site/MobileCtaBar';
import { financePathFor } from '@/lib/finance-pages.js';

const VIEWS: { scene: Scene; flip?: boolean; zoom?: boolean; label: string }[] = [
  { scene: 'white', label: 'Studio view' }, { scene: 'day', flip: true, label: 'Left side' }, { scene: 'dusk', label: 'Evening' }, { scene: 'white', zoom: true, label: 'Detail' }, { scene: 'field', flip: true, label: 'On site' },
];

export default function VehicleDetail() {
  const { id } = useParams();
  const { state, actions, toast, publicReady } = useStore();
  const { t, lang } = useI18n();
  // addresses are /vehicle/<readable-name>-<id>; old links with only the id still work
  const vid = vehicleIdFrom(id) ?? id;
  const v = state.vehicles.find((x) => x.id === vid);
  const path = v ? vehiclePath(v) : `/vehicle/${id}`;
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  // one address per vehicle: an old or out-of-date address is replaced by the current one (the server sends a 301)
  useEffect(() => {
    if (!v) return;
    const want = `${isHindiPath(pathname) ? '/hi' : ''}${path}`;
    if (decodeURIComponent(pathname).replace(/\/$/, '') !== want) navigate(`${want}${search}${hash}`, { replace: true });
  }, [v, path, pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (v && v.status !== 'sold') trackVehicleView(v.id); }, [v?.id, pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  const enquiryRef = useRef<HTMLDivElement>(null);
  const [img, setImg] = useState(0);
  // which photo was shown before, so the new one can slide over it in the right direction
  const [from, setFrom] = useState<{ i: number; dir: 1 | -1 } | null>(null);
  const [tab, setTab] = useState<'specs' | 'desc' | 'finance'>('specs');
  const [financeOpen, setFinanceOpen] = useState(false);
  const kind = v ? ({ tractor: 'Tractor', car: 'Car', pickup: 'Loading Vehicle', jcb: 'JCB / Backhoe loader', harvester: 'Harvester', matador: 'Matador' }[v.category] ?? v.category) : '';
  // the model text sometimes already contains the year ("605 NOVO 2025"): do not repeat it
  const vName = v ? (String(v.model).includes(String(v.year)) ? `${v.brand} ${v.model}` : `${v.year} ${v.brand} ${v.model}`) : '';
  // listings saved before the wording fix carry an automatic "Certified pre-owned" text: not a verified claim
  const vDesc = v?.description ? v.description.replace(/^Certified pre-owned\b/i, 'Used') : '';
  // Product data only when the listing has what Google needs and it is on sale: a real price and at least one real photo
  const productOk = !!v && v.price > 0 && (v.photos?.length ?? 0) > 0 && v.status !== 'sold';
  const ld = usePageLd(v ? {
    path, title: vName, description: vDesc || vName, type: 'ItemPage', image: v.photos?.[0] ?? null,
    crumbs: [['Vehicles for sale', '/inventory'], ...(categoryFor(v) ? [[categoryFor(v)!.en.crumb, `/vehicles/${categoryFor(v)!.slug}`] as [string, string]] : []), [vName]],
    hiCrumbs: [['बिक्री के लिए वाहन', '/inventory'], ...(categoryFor(v) ? [[categoryFor(v)!.hi.crumb, `/vehicles/${categoryFor(v)!.slug}`] as [string, string]] : []), [vName]], hiTitle: vName,
    extra: !productOk ? [] : [{ '@type': 'Product', '@id': `${SITE_URL}${path}#product`, name: vName, category: kind, brand: { '@type': 'Brand', name: v.brand }, model: v.model,
        description: vDesc || `${v.condition === 'new' ? 'New' : 'Used'} ${vName} ${kind.toLowerCase()} in ${v.location}.`,
        ...(v.photos?.length ? { image: v.photos } : {}),
        offers: { '@type': 'Offer', price: v.price, priceCurrency: 'INR', url: `${SITE_URL}${path}`,
          availability: v.status === 'sold' ? 'https://schema.org/SoldOut' : v.status === 'reserved' ? 'https://schema.org/LimitedAvailability' : 'https://schema.org/InStock',
          itemCondition: v.condition === 'new' ? 'https://schema.org/NewCondition' : 'https://schema.org/UsedCondition',
          seller: { '@id': `${SITE_URL}/#business` } } }],
  } : null);
  useSeo({
    skip: !v,
    title: v ? `${vName} — ${v.condition === 'new' ? 'New' : 'Used'} ${kind} for Sale in ${v.location}` : 'Vehicle',
    description: v ? `${v.condition === 'new' ? 'New' : 'Used'} ${vName} ${kind.toLowerCase()} at ${inr(v.price)} in ${v.location}, Madhya Pradesh.${v.fuel ? ` ${v.fuel}` : ''}${v.power ? `, ${v.power}` : ''}${v.usage && v.condition === 'used' ? `, ${v.usage}` : ''}. Photos, details and easy finance at LOVEWANSHI.` : '',
    path,
    image: v?.photos?.[0] ?? null,
    hi: v ? (() => {
      const k = ({ tractor: 'ट्रैक्टर', car: 'कार', pickup: 'लोडिंग वाहन', jcb: 'जेसीबी', harvester: 'हार्वेस्टर', matador: 'मेटाडोर' } as Record<string, string>)[v.category] ?? kind;
      const c = v.condition === 'new' ? 'नया' : 'पुराना';
      return { title: `${vName} — ${c} ${k} बिक्री के लिए, ${v.location}`, description: `${v.location}, मध्य प्रदेश में ${inr(v.price)} में ${c} ${vName} ${k}।${v.fuel ? ` ${v.fuel}` : ''}${v.power ? `, ${v.power}` : ''}। फोटो, पूरी जानकारी और आसान लोन — लववंशी।` };
    })() : null,
    noindex: v?.status === 'sold',
    jsonLd: ld,
  });
  // a vehicle that no longer exists is hidden from Google (the server also answers 404 for it: see middleware.js)
  useSeo({ skip: !!v || !publicReady, title: 'Vehicle no longer available', description: 'This vehicle has been sold or removed. See the vehicles available now at LOVEWANSHI, Bawdikheda (MP).', path: `/vehicle/${id}`, noindex: true });
  // While the stock loads, the placeholder has the same shape as the page, so nothing jumps when it arrives (layout shift)
  if (!v && !publicReady) return (
    <div className="min-h-screen" aria-busy="true">
      <div className="border-b border-line/70 bg-white"><div className="container-x py-3 text-sm text-ink-faint">Loading vehicle…</div></div>
      <section className="bg-surface-muted py-8 md:py-12">
        <div className="container-x grid gap-8 lg:grid-cols-[1.5fr_1fr]">
          <div className="card p-2"><div className="aspect-[16/10] animate-pulse rounded-xl bg-navy-900/10" /></div>
          <div className="card h-[420px] animate-pulse bg-white" />
        </div>
      </section>
    </div>
  );
  if (!v) return <div className="container-x min-h-[70vh] py-24"><Card><EmptyState figure="rail" title="This vehicle is no longer available" text="It has been sold or removed. See the vehicles we have now, or tell us what you are looking for." action={<div className="flex flex-wrap justify-center gap-3"><Link to="/inventory" className="btn btn-md btn-navy">See available vehicles</Link><Link to="/contact" className="btn btn-md btn-outline">Contact us</Link></div>} /></Card></div>;
  const saved = state.saved.includes(v.id);
  const related = state.vehicles.filter((x) => x.category === v.category && x.id !== v.id && x.status !== 'sold').slice(0, 3);
  const emi = Math.round((v.price * 0.8 * 0.0207) / 100) * 100;
  const cat = CATEGORIES.find((c) => c.id === v.category)!;
  const catPage = categoryFor(v);
  const cond = v.condition === 'new' ? 'New' : 'Used';
  const alt = (i: number) => `${cond} ${v.brand} ${v.model} ${kind.toLowerCase()}${v.condition === 'used' ? ` (${v.year})` : ''} – photo ${i + 1} of ${photos.length}`;
  // real photos when the listing has them; otherwise the illustrated views
  const photos = v.photos ?? [];
  const count = photos.length || VIEWS.length;
  const cur = img % count;
  const show = (i: number, dir: 1 | -1) => { if (i !== cur) { setFrom({ i: cur, dir }); setImg(i); } };
  const photo = (i: number) => (photos.length
    ? <img srcSet={photoSrcSet(photos[i])} sizes="(min-width: 1024px) 760px, 100vw" src={photos[i]} alt={alt(i)} fetchPriority={i === 0 ? 'high' : 'auto'} decoding="async" className="h-full w-full object-cover" />
    : <VehicleArt category={v.category} color={v.color} {...VIEWS[i]} label={`${v.brand} ${v.model} — ${VIEWS[i].label}`} />);
  return (
    <>
      <div className="border-b border-line/70 bg-white">
        <nav aria-label="Breadcrumb" className="container-x flex items-center gap-2 overflow-hidden whitespace-nowrap py-3 text-sm text-ink-faint">
          <Link to="/" className="hover:text-ink">Home</Link>/<Link to="/inventory" className="hover:text-ink">Vehicles for sale</Link>/<Link to={catPage ? `/vehicles/${catPage.slug}` : `/inventory?category=${v.category}`} className="hover:text-ink">{catPage ? (lang === 'hi' ? catPage.hi.crumb : catPage.en.crumb) : cat.en}</Link>/<span className="truncate text-ink">{v.brand} {v.model}</span>
        </nav>
      </div>
      <section className="bg-surface-muted py-8 md:py-12">
        {/* phones: photos, then name and price, then the details, then the enquiry form */}
        <div className="container-x grid gap-5 lg:grid-cols-[1.5fr_1fr] lg:gap-8">
          <div className="min-w-0 max-lg:contents lg:space-y-6">
            <div className="card order-1 min-w-0 overflow-hidden p-2">
              <div className="relative aspect-[16/10] overflow-hidden rounded-xl bg-white">
                {from && from.i !== cur && from.i < count && <div key={`was-${from.i}`} className="absolute inset-0" aria-hidden>{photo(from.i)}</div>}
                <div key={cur} className="gal" data-dir={from?.dir}>{photo(cur)}</div>
                <div className="absolute left-4 top-4 flex gap-2"><Badge tone={v.condition === 'new' ? 'gold' : 'navy'}>{v.condition === 'new' ? 'New' : `Used · ${v.year}`}</Badge>{v.financeAvailable && <Badge tone="green">Finance available</Badge>}</div>
                <button onClick={() => show((cur - 1 + count) % count, -1)} className="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md bg-white text-navy-900" aria-label="Previous image"><ChevronLeft size={18} /></button>
                <button onClick={() => show((cur + 1) % count, 1)} className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md bg-white text-navy-900" aria-label="Next image"><ChevronRight size={18} /></button>
                <span className="absolute bottom-3 right-3 rounded-md bg-navy-950/70 px-2.5 py-1 text-xs text-white">{cur + 1} / {count}</span>
              </div>
              <div className="mt-2 grid grid-cols-5 gap-2 max-sm:flex max-sm:overflow-x-auto max-sm:p-0.5 max-sm:[&>*]:w-[76px] max-sm:[&>*]:shrink-0">
                {photos.length ? photos.map((src, i) => (
                  <button key={src} onClick={() => show(i, i > cur ? 1 : -1)} className={cn('aspect-[16/10] overflow-hidden rounded-lg ring-2 transition duration-300', cur === i ? 'ring-gold-400' : 'ring-transparent opacity-70 hover:opacity-100')} aria-label={`Photo ${i + 1}`}>
                    <img src={photoVariant(src, 480) ?? src} alt={alt(i)} className="h-full w-full object-cover" loading="lazy" decoding="async" />
                  </button>
                )) : VIEWS.map((vw, i) => (
                  <button key={i} onClick={() => show(i, i > cur ? 1 : -1)} className={cn('aspect-[16/10] overflow-hidden rounded-lg ring-2 transition duration-300', cur === i ? 'ring-gold-400' : 'ring-transparent opacity-70 hover:opacity-100')} aria-label={vw.label}>
                    <VehicleArt category={v.category} color={v.color} {...vw} />
                  </button>
                ))}
              </div>
            </div>

            <div className="card order-3 min-w-0 p-5 sm:p-6">
              <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
                {[[Calendar, 'Year', v.year], [Zap, 'Power', v.power], [Fuel, 'Fuel', v.fuel], [Gauge, 'Usage', v.usage]].filter(([, , val]) => String(val ?? '').trim()).map(([I, l, val]) => {
                  const Icon = I as typeof Zap;
                  return <div key={l as string} className="border-l-2 border-gold-300 pl-3"><p className="flex items-center gap-1.5 text-sm text-ink-faint"><Icon size={15} className="text-gold-700" />{l as string}</p><p className="font-semibold">{String(val)}</p></div>;
                })}
              </div>
              <Tabs className="mt-6 w-fit max-w-full" value={tab} onChange={setTab} tabs={[{ id: 'specs', label: 'Specifications' }, { id: 'desc', label: 'Description' }, { id: 'finance', label: 'Finance' }]} />
              <div className="mt-5">
                {tab === 'specs' && (
                  <dl className="grid gap-x-8 sm:grid-cols-2">
                    {Object.entries({ Brand: v.brand, Model: v.model, Category: cat.en, Condition: v.condition === 'new' ? 'New' : 'Used', ...v.specs, Location: `${v.location}, MP` }).filter(([, val]) => String(val ?? '').trim()).map(([k, val]) => (
                      <div key={k} className="flex justify-between gap-4 border-b border-line/70 py-3 text-sm"><dt className="text-ink-faint">{k}</dt><dd className="text-right font-medium">{val}</dd></div>
                    ))}
                  </dl>
                )}
                {tab === 'desc' && (
                  <div className="space-y-4 text-base leading-relaxed text-ink-soft">
                    <p>{vDesc}</p>
                    {/* only facts true for every listing; vehicle-specific promises (inspection, warranty, free service) are not shown unless recorded */}
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {['Exchange of your old vehicle: ask us', 'Finance help with banks and finance companies'].map((x) => <li key={x} className="flex items-center gap-2 text-sm"><BadgeCheck size={16} className="text-emerald-600" />{x}</li>)}
                    </ul>
                    <p className="text-xs text-ink-faint">Listed on {fmtDate(v.listedAt)} · Stock ID {v.id.toUpperCase()}</p>
                  </div>
                )}
                {tab === 'finance' && (
                  <div className="grid gap-4 sm:grid-cols-3">
                    {[['Down payment (20%)', inr(Math.round(v.price * 0.2))], ['Loan amount (80%)', inr(Math.round(v.price * 0.8))], ['EMI · 60 months', `${inr(emi)}/mo*`]].map(([l, val]) => (
                      <div key={l} className="rounded-xl border border-line/70 p-4"><p className="text-xs text-ink-faint">{l}</p><p className="figure mt-1 text-lg">{val}</p></div>
                    ))}
                    <p className="text-xs text-ink-faint sm:col-span-2">*Example EMI at 9.5% p.a. — not a lender quote. The rate, eligibility and terms are decided by the lender.</p>
                    <Link to={`/finance?vehicle=${v.id}#emi`} className="btn btn-sm btn-navy justify-self-start sm:justify-self-end">Plan my EMI</Link>
                    <button onClick={() => setFinanceOpen(true)} className="btn btn-md btn-gold w-fit sm:col-span-3"><Banknote size={16} />Apply for finance on this vehicle</button>
                  </div>
                )}
              </div>
            </div>
            <div className="order-4 min-w-0 empty:hidden"><VehicleFinancePartners category={v.category} onEnquire={() => setFinanceOpen(true)} /></div>
          </div>

          <aside className="max-lg:contents lg:sticky lg:top-28 lg:space-y-5 lg:self-start">
            <div className="card order-2 p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-gold-700">{v.brand}</p>
                  <h1 className="mt-0.5 text-3xl leading-tight">{v.brand} {v.model}</h1>
                  <p className="mt-1.5 flex items-center gap-1.5 text-sm text-ink-faint"><MapPin size={14} />{v.location}, Madhya Pradesh</p>
                </div>
                <div className="flex gap-1.5">
                  <button onClick={() => actions.toggleSaved(v.id)} className={cn('flex h-11 w-11 items-center justify-center rounded-md border', saved ? 'border-gold-400 bg-gold-400 text-navy-900' : 'border-line')} aria-label="Save"><Heart size={16} className={saved ? 'fill-current' : ''} /></button>
                  <button onClick={() => { navigator.clipboard?.writeText(window.location.href); toast('Link copied to clipboard', 'info'); }} className="flex h-11 w-11 items-center justify-center rounded-md border border-line" aria-label="Share"><Share2 size={16} /></button>
                </div>
              </div>
              <div className="mt-5 border-y border-line py-4">
                <p className="text-sm text-ink-faint">{v.condition === 'new' ? 'Ex-showroom price' : 'Asking price'}</p>
                <p className="figure text-4xl text-navy-900">{inr(v.price)}</p>
                {v.financeAvailable && <p className="mt-1 text-sm text-ink-soft">EMI from {inr(emi)}/month* · finance available</p>}
              </div>
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-soft">
                <div className="flex items-center gap-1.5"><ShieldCheck size={16} className="shrink-0 text-emerald-700" />{v.status === 'reserved' ? 'Reserved' : 'Available'}</div>
                {ownersLabel(v) && <div className="flex items-center gap-1.5"><Users size={16} className="shrink-0 text-navy-700" />{ownersLabel(v)}</div>}
                <div className="flex items-center gap-1.5"><Banknote size={16} className="shrink-0 text-gold-700" />Finance help</div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <a href={`tel:${state.settings.phone.replace(/\s/g, '')}`} className="btn btn-md btn-navy"><Phone size={15} />{t('common.call')}</a>
                <a href={`https://wa.me/${waNumber(state.settings.whatsapp)}?text=${encodeURIComponent(waMessage.vehicle(vName, `${SITE_URL}${path}`))}`} target="_blank" rel="noreferrer" className="btn btn-md btn-outline"><MessageCircle size={15} />{t('common.whatsapp')}</a>
              </div>
            </div>
            <div ref={enquiryRef} className="card order-5 scroll-mt-24 p-5 sm:p-6">
              <h2 className="font-display text-lg font-semibold">Send an enquiry</h2>
              <p className="mb-4 mt-1 text-sm text-ink-faint">Ask for the price, exchange value and finance options.</p>
              <EnquiryForm vehicle={v} compact />
            </div>
          </aside>
        </div>
        <div className="container-x mt-14">
          {related.length > 0 && <>
            <h2 className="mb-6 font-display text-2xl font-semibold">More {catPage ? catPage.en.name.toLowerCase() : 'vehicles'} for sale</h2>
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">{related.map((r) => <VehicleCard key={r.id} v={r} />)}</div>
          </>}
          <p className="mt-6 flex flex-wrap gap-2 text-sm">
            {catPage && <Link to={`/vehicles/${catPage.slug}`} className="inline-flex rounded-md border border-line bg-white px-4 py-2 font-medium text-navy-900 hover:border-gold-400">All {catPage.en.name.toLowerCase()}</Link>}
            <Link to="/inventory" className="inline-flex rounded-md border border-line bg-white px-4 py-2 font-medium text-navy-900 hover:border-gold-400">All vehicles for sale</Link>
            <Link to={financePathFor(v.category)} className="inline-flex rounded-md border border-line bg-white px-4 py-2 font-medium text-navy-900 hover:border-gold-400">Finance help</Link>
            {v.condition === 'used' && <Link to="/finance/used-vehicle-loan" className="inline-flex rounded-md border border-line bg-white px-4 py-2 font-medium text-navy-900 hover:border-gold-400">Used vehicle loan help</Link>}
          </p>
        </div>
      </section>
      <MobileCtaBar message={waMessage.vehicle(vName, `${SITE_URL}${path}`)} onEnquire={() => enquiryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })} />
      <Modal open={financeOpen} onClose={() => setFinanceOpen(false)} title={t('form.finance.title')} subtitle={`${v.brand} ${v.model}`} size="lg"><FinanceForm vehicle={v} /></Modal>
    </>
  );
}
