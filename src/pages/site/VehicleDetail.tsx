import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BadgeCheck, Banknote, Calendar, ChevronLeft, ChevronRight, Fuel, Gauge, Heart, MapPin, MessageCircle, Phone, Share2, ShieldCheck, Users, Zap } from 'lucide-react';
import { useStore } from '@/store/AppStore';
import { useI18n } from '@/i18n/I18nProvider';
import { VehicleArt, type Scene } from '@/components/site/VehicleArt';
import { VehicleCard } from '@/components/site/VehicleCard';
import { Badge, Card, EmptyState, Modal, Tabs } from '@/components/ui';
import { EnquiryForm, FinanceForm } from '@/components/shared/Forms';
import { VehicleFinancePartners } from '@/pages/site/partners/FinancePartners';
import { inr, cn } from '@/lib/format';
import { fmtDate } from '@/lib/date';
import { CATEGORIES } from '@/data/catalog';
import { useSeo, usePageLd, SITE_URL } from '@/lib/seo';

const VIEWS: { scene: Scene; flip?: boolean; zoom?: boolean; label: string }[] = [
  { scene: 'studio', label: 'Studio view' }, { scene: 'day', flip: true, label: 'Left side' }, { scene: 'dusk', label: 'Evening' }, { scene: 'studio', zoom: true, label: 'Detail' }, { scene: 'field', flip: true, label: 'On site' },
];

export default function VehicleDetail() {
  const { id } = useParams();
  const { state, actions, toast, publicReady } = useStore();
  const { t } = useI18n();
  const v = state.vehicles.find((x) => x.id === id);
  const [img, setImg] = useState(0);
  const [tab, setTab] = useState<'specs' | 'desc' | 'finance'>('specs');
  const [financeOpen, setFinanceOpen] = useState(false);
  const kind = v ? ({ tractor: 'Tractor', car: 'Car', pickup: 'Pickup', jcb: 'JCB / Backhoe loader', harvester: 'Harvester', matador: 'Matador' }[v.category] ?? v.category) : '';
  // the model text sometimes already contains the year ("605 NOVO 2025"): do not repeat it
  const vName = v ? (String(v.model).includes(String(v.year)) ? `${v.brand} ${v.model}` : `${v.year} ${v.brand} ${v.model}`) : '';
  // listings saved before the wording fix carry an automatic "Certified pre-owned" text: not a verified claim
  const vDesc = v?.description ? v.description.replace(/^Certified pre-owned\b/i, 'Used') : '';
  const ld = usePageLd(v ? {
    path: `/vehicle/${v.id}`, title: vName, description: vDesc || vName, type: 'ItemPage', image: v.photos?.[0] ?? null,
    crumbs: [['Vehicles for sale', '/inventory'], [vName]], hiCrumbs: [['बिक्री के लिए वाहन', '/inventory'], [vName]], hiTitle: vName,
    extra: [{ '@type': 'Product', '@id': `${SITE_URL}/vehicle/${v.id}#product`, name: vName, category: kind, brand: { '@type': 'Brand', name: v.brand }, model: v.model,
        description: vDesc || `${v.condition === 'new' ? 'New' : 'Used'} ${vName} ${kind.toLowerCase()} in ${v.location}.`,
        ...(v.photos?.length ? { image: v.photos } : {}),
        offers: { '@type': 'Offer', price: v.price, priceCurrency: 'INR', url: `${SITE_URL}/vehicle/${v.id}`,
          availability: v.status === 'sold' ? 'https://schema.org/SoldOut' : v.status === 'reserved' ? 'https://schema.org/LimitedAvailability' : 'https://schema.org/InStock',
          itemCondition: v.condition === 'new' ? 'https://schema.org/NewCondition' : 'https://schema.org/UsedCondition',
          seller: { '@id': `${SITE_URL}/#business` } } }],
  } : null);
  useSeo({
    skip: !v,
    title: v ? `${vName} — ${v.condition === 'new' ? 'New' : 'Used'} ${kind} for Sale in ${v.location}` : 'Vehicle',
    description: v ? `${v.condition === 'new' ? 'New' : 'Used'} ${vName} ${kind.toLowerCase()} at ${inr(v.price)} in ${v.location}, Madhya Pradesh.${v.fuel ? ` ${v.fuel}` : ''}${v.power ? `, ${v.power}` : ''}${v.usage && v.condition === 'used' ? `, ${v.usage}` : ''}. Photos, details and easy finance at LOVEWANSHI.` : '',
    path: `/vehicle/${id}`,
    image: v?.photos?.[0] ?? null,
    hi: v ? (() => {
      const k = ({ tractor: 'ट्रैक्टर', car: 'कार', pickup: 'पिकअप', jcb: 'जेसीबी', harvester: 'हार्वेस्टर', matador: 'मेटाडोर' } as Record<string, string>)[v.category] ?? kind;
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
      <div className="border-b border-[#eef0f4] bg-white"><div className="container-x py-3 text-[13px] text-ink-faint">Loading vehicle…</div></div>
      <section className="bg-surface-muted py-8 md:py-12">
        <div className="container-x grid gap-8 lg:grid-cols-[1.5fr_1fr]">
          <div className="card p-2"><div className="aspect-[16/10] animate-pulse rounded-xl bg-navy-900/10" /></div>
          <div className="card h-[420px] animate-pulse bg-white" />
        </div>
      </section>
    </div>
  );
  if (!v) return <div className="container-x min-h-[70vh] py-24"><Card><EmptyState title="This vehicle is no longer available" text="It has been sold or removed. See the vehicles we have now, or tell us what you are looking for." action={<div className="flex flex-wrap justify-center gap-3"><Link to="/inventory" className="btn btn-md btn-navy">See available vehicles</Link><Link to="/contact" className="btn btn-md btn-outline">Contact us</Link></div>} /></Card></div>;
  const saved = state.saved.includes(v.id);
  const related = state.vehicles.filter((x) => x.category === v.category && x.id !== v.id).slice(0, 3);
  const emi = Math.round((v.price * 0.8 * 0.0207) / 100) * 100;
  const cat = CATEGORIES.find((c) => c.id === v.category)!;
  // real photos when the listing has them; otherwise the illustrated views
  const photos = v.photos ?? [];
  const count = photos.length || VIEWS.length;
  const cur = img % count;
  return (
    <>
      <div className="border-b border-[#eef0f4] bg-white">
        <div className="container-x flex items-center gap-2 py-3 text-[13px] text-ink-faint">
          <Link to="/" className="hover:text-ink">Home</Link>/<Link to="/inventory" className="hover:text-ink">Vehicles</Link>/<Link to={`/inventory?category=${v.category}`} className="hover:text-ink">{cat.en}</Link>/<span className="truncate text-ink">{v.brand} {v.model}</span>
        </div>
      </div>
      <section className="bg-surface-muted py-8 md:py-12">
        <div className="container-x grid gap-8 lg:grid-cols-[1.5fr_1fr]">
          <div className="min-w-0 space-y-6">
            <div className="card overflow-hidden p-2">
              <div className="relative aspect-[16/10] overflow-hidden rounded-xl bg-navy-900">
                {photos.length
                  ? <img key={cur} src={photos[cur]} alt={`${v.brand} ${v.model} — photo ${cur + 1}`} className="h-full w-full animate-fadeUp object-cover" />
                  : <VehicleArt key={cur} category={v.category} color={v.color} {...VIEWS[cur]} className="animate-fadeUp" label={`${v.brand} ${v.model} — ${VIEWS[cur].label}`} />}
                <div className="absolute left-4 top-4 flex gap-2"><Badge tone={v.condition === 'new' ? 'gold' : 'navy'}>{v.condition === 'new' ? 'New' : `Used · ${v.year}`}</Badge>{v.financeAvailable && <Badge tone="green">Finance available</Badge>}</div>
                <button onClick={() => setImg((cur - 1 + count) % count)} className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-navy-900 shadow" aria-label="Previous image"><ChevronLeft size={18} /></button>
                <button onClick={() => setImg((cur + 1) % count)} className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-navy-900 shadow" aria-label="Next image"><ChevronRight size={18} /></button>
                <span className="absolute bottom-3 right-3 rounded-full bg-navy-950/70 px-2.5 py-1 text-xs text-white">{cur + 1} / {count}</span>
              </div>
              <div className="mt-2 grid grid-cols-5 gap-2">
                {photos.length ? photos.map((src, i) => (
                  <button key={src} onClick={() => setImg(i)} className={cn('aspect-[16/10] overflow-hidden rounded-lg ring-2 transition', cur === i ? 'ring-gold-400' : 'ring-transparent opacity-70 hover:opacity-100')} aria-label={`Photo ${i + 1}`}>
                    <img src={src} alt="" className="h-full w-full object-cover" loading="lazy" />
                  </button>
                )) : VIEWS.map((vw, i) => (
                  <button key={i} onClick={() => setImg(i)} className={cn('aspect-[16/10] overflow-hidden rounded-lg ring-2 transition', cur === i ? 'ring-gold-400' : 'ring-transparent opacity-70 hover:opacity-100')} aria-label={vw.label}>
                    <VehicleArt category={v.category} color={v.color} {...vw} />
                  </button>
                ))}
              </div>
            </div>

            <div className="card p-5 sm:p-6">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[[Calendar, 'Year', v.year], [Zap, 'Power', v.power], [Fuel, 'Fuel', v.fuel], [Gauge, 'Usage', v.usage]].map(([I, l, val]) => {
                  const Icon = I as typeof Zap;
                  return <div key={l as string} className="rounded-xl bg-[#f5f6f8] p-3.5"><Icon size={16} className="text-gold-600" /><p className="mt-2 text-xs text-ink-faint">{l as string}</p><p className="font-semibold">{String(val)}</p></div>;
                })}
              </div>
              <Tabs className="mt-6 w-fit" value={tab} onChange={setTab} tabs={[{ id: 'specs', label: 'Specifications' }, { id: 'desc', label: 'Description' }, { id: 'finance', label: 'Finance' }]} />
              <div className="mt-5">
                {tab === 'specs' && (
                  <dl className="grid gap-x-8 sm:grid-cols-2">
                    {Object.entries({ Brand: v.brand, Model: v.model, Category: cat.en, Condition: v.condition === 'new' ? 'New' : 'Used', ...v.specs, Location: `${v.location}, MP` }).map(([k, val]) => (
                      <div key={k} className="flex justify-between gap-4 border-b border-[#eef0f4] py-3 text-sm"><dt className="text-ink-faint">{k}</dt><dd className="text-right font-medium">{val}</dd></div>
                    ))}
                  </dl>
                )}
                {tab === 'desc' && (
                  <div className="space-y-4 text-[15px] leading-relaxed text-ink-soft">
                    <p>{vDesc}</p>
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {['RC & insurance verified', v.condition === 'new' ? 'Manufacturer warranty' : '120-point inspection', 'Free first service', 'Exchange accepted'].map((x) => <li key={x} className="flex items-center gap-2 text-sm"><BadgeCheck size={16} className="text-emerald-600" />{x}</li>)}
                    </ul>
                    <p className="text-xs text-ink-faint">Listed on {fmtDate(v.listedAt)} · Stock ID {v.id.toUpperCase()}</p>
                  </div>
                )}
                {tab === 'finance' && (
                  <div className="grid gap-4 sm:grid-cols-3">
                    {[['Down payment (20%)', inr(Math.round(v.price * 0.2))], ['Loan amount (80%)', inr(Math.round(v.price * 0.8))], ['EMI · 60 months', `${inr(emi)}/mo*`]].map(([l, val]) => (
                      <div key={l} className="rounded-xl border border-[#eef0f4] p-4"><p className="text-xs text-ink-faint">{l}</p><p className="mt-1 font-display text-lg font-semibold">{val}</p></div>
                    ))}
                    <p className="text-xs text-ink-faint sm:col-span-2">*Example EMI at 9.5% p.a. — not a lender quote. The rate, eligibility and terms are decided by the lender.</p>
                    <Link to={`/finance?vehicle=${v.id}#emi`} className="btn btn-sm btn-navy justify-self-start sm:justify-self-end">Plan my EMI</Link>
                    <button onClick={() => setFinanceOpen(true)} className="btn btn-md btn-gold w-fit sm:col-span-3"><Banknote size={16} />Apply for finance on this vehicle</button>
                  </div>
                )}
              </div>
            </div>
            <VehicleFinancePartners category={v.category} onEnquire={() => setFinanceOpen(true)} />
          </div>

          <aside className="space-y-5 lg:sticky lg:top-28 lg:self-start">
            <div className="card p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-caps text-[11.5px] text-gold-700">{v.brand}</p>
                  <h1 className="mt-1 font-display text-2xl font-semibold leading-tight">{v.brand} {v.model}</h1>
                  <p className="mt-1.5 flex items-center gap-1.5 text-sm text-ink-faint"><MapPin size={14} />{v.location}, Madhya Pradesh</p>
                </div>
                <div className="flex gap-1.5">
                  <button onClick={() => actions.toggleSaved(v.id)} className={cn('flex h-10 w-10 items-center justify-center rounded-full border', saved ? 'border-gold-400 bg-gold-400 text-navy-900' : 'border-[#e4e7ee]')} aria-label="Save"><Heart size={16} className={saved ? 'fill-current' : ''} /></button>
                  <button onClick={() => { navigator.clipboard?.writeText(window.location.href); toast('Link copied to clipboard', 'info'); }} className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e4e7ee]" aria-label="Share"><Share2 size={16} /></button>
                </div>
              </div>
              <div className="mt-5 rounded-xl bg-navy-900 p-4 text-white">
                <p className="text-xs text-white/60">{v.condition === 'new' ? 'Ex-showroom price' : 'Asking price'}</p>
                <p className="font-display text-3xl font-semibold">{inr(v.price)}</p>
                {v.financeAvailable && <p className="mt-1 text-xs text-gold-300">EMI from {inr(emi)}/month* · finance available</p>}
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs text-ink-soft">
                <div className="rounded-lg bg-[#f5f6f8] p-2"><ShieldCheck size={16} className="mx-auto mb-1 text-emerald-600" />Verified</div>
                <div className="rounded-lg bg-[#f5f6f8] p-2"><Users size={16} className="mx-auto mb-1 text-navy-600" />{v.owners === 0 ? 'First owner' : `${v.owners} owner${v.owners > 1 ? 's' : ''}`}</div>
                <div className="rounded-lg bg-[#f5f6f8] p-2"><Banknote size={16} className="mx-auto mb-1 text-gold-600" />Loan ready</div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <a href={`tel:${state.settings.phone.replace(/\s/g, '')}`} className="btn btn-md btn-navy"><Phone size={15} />{t('common.call')}</a>
                <a href={`https://wa.me/${state.settings.whatsapp}?text=${encodeURIComponent(`Hi, I'm interested in ${v.brand} ${v.model} (${v.id.toUpperCase()}).`)}`} target="_blank" rel="noreferrer" className="btn btn-md bg-[#25d366] text-white hover:bg-[#1fb857]"><MessageCircle size={15} />{t('common.whatsapp')}</a>
              </div>
            </div>
            <div className="card p-6">
              <h2 className="font-display text-lg font-semibold">Send an enquiry</h2>
              <p className="mb-4 mt-1 text-sm text-ink-faint">Get the best price, exchange value and finance options.</p>
              <EnquiryForm vehicle={v} compact />
            </div>
          </aside>
        </div>
        {related.length > 0 && (
          <div className="container-x mt-14">
            <h2 className="mb-6 font-display text-2xl font-semibold">Related vehicles</h2>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{related.map((r) => <VehicleCard key={r.id} v={r} />)}</div>
          </div>
        )}
      </section>
      <Modal open={financeOpen} onClose={() => setFinanceOpen(false)} title={t('form.finance.title')} subtitle={`${v.brand} ${v.model}`} size="lg"><FinanceForm vehicle={v} /></Modal>
    </>
  );
}
