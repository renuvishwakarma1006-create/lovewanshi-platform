import { waMessage } from '@/lib/whatsapp';
import { useEffect, useMemo, useState } from 'react';
import { Pic } from '@/components/site/Pic';
import { FaqBlock } from '@/components/site/FaqList';
import { RelatedLinks } from '@/components/site/RelatedLinks';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarCheck, ClipboardCheck, FileSearch, PackageSearch, Search, ShieldCheck, Sparkles } from 'lucide-react';
import { Stars } from '@/components/ui';
import { WaIcon } from '@/components/site/WhatsAppButton';
import { useStore } from '@/store/AppStore';
import {
  ErrorBlock, LoadingBlock, PackageCard, PartCard, RequestPartModal, SectionHead, ServiceCard,
} from '@/components/service/ServiceUi';
import { fetchParts, fetchTestimonials, useAsync, useCatalog, waText, type SparePart, type Testimonial } from '@/services/serviceCentre';
import { RoadLines } from '@/components/site/RoadLines';
import { LineArt, lineKind } from '@/components/site/LineArt';
import { SplitHero } from '@/components/site/SplitHero';

export default function ServiceHome() {
  const { state } = useStore();
  const { data: cat, error, loading, reload } = useCatalog();
  const parts = useAsync(fetchParts, [], 'parts');
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [requesting, setRequesting] = useState<SparePart | null>(null);
  const [requestOpen, setRequestOpen] = useState(false);
  useEffect(() => { void fetchTestimonials().then(setTestimonials); }, []);

  const services = useMemo(() => {
    if (!cat) return [];
    // one card per service type, preferring owner-featured ones
    const seen = new Set<string>();
    return cat.services.filter((s) => s.published).sort((a, b) => Number(b.featured) - Number(a.featured) || a.sort - b.sort)
      .filter((s) => (seen.has(s.service_group) ? false : (seen.add(s.service_group), true))).slice(0, 8);
  }, [cat]);
  const packages = useMemo(() => (cat?.packages ?? []).filter((p) => p.published), [cat]);
  const offers = useMemo(() => packages.filter((p) => p.offer_price !== null && p.offer_text && (!p.offer_valid_until || p.offer_valid_until >= new Date().toISOString().slice(0, 10))), [packages]);
  const featuredParts = useMemo(() => (parts.data?.parts ?? []).filter((p) => p.published).sort((a, b) => Number(b.featured) - Number(a.featured)).slice(0, 4), [parts.data]);
  const discountedParts = useMemo(() => (parts.data?.parts ?? []).filter((p) => p.published && p.discount_pct > 0).slice(0, 4), [parts.data]);
  const wa = state.settings.whatsapp;

  return (
    <>
      <SplitHero
        eyebrow="Service centre & spare parts"
        title={<>Tractor, car &amp; JCB <span>service</span> centre in Bawdikheda</>}
        lead="Tractors, cars, harvesters, JCB and construction equipment, Matadors and loading vehicles — book a service, see transparent charges, track the work and request spare parts in one place."
        actions={<>
          <Link to="/service/book" className="btn btn-lg btn-gold flex-1 sm:flex-none"><CalendarCheck size={18} />Book a service</Link>
          <Link to="/service/track" className="btn btn-lg btn-outline-dark flex-1 sm:flex-none"><FileSearch size={18} />Track my booking</Link>
          {wa && <a href={waText(wa, waMessage.service)} target="_blank" rel="noreferrer" className="btn btn-lg btn-outline-dark flex-1 sm:flex-none"><WaIcon size={18} />WhatsApp</a>}
        </>}
        media={<Pic src="/images/showroom.webp" alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" />}
        points={[
          { icon: <ClipboardCheck size={22} strokeWidth={1.75} />, title: 'Clear estimates', sub: 'Parts, labour, inspection and GST shown separately' },
          { icon: <ShieldCheck size={22} strokeWidth={1.75} />, title: 'You approve first', sub: 'Extra work only after you approve the quotation' },
          { icon: <FileSearch size={22} strokeWidth={1.75} />, title: 'Live tracking', sub: 'Follow your vehicle from received to completed' },
          { icon: <PackageSearch size={22} strokeWidth={1.75} />, title: 'Spare parts desk', sub: 'Search the catalogue or request any part' },
        ]}
      />

      {loading && <LoadingBlock label="Loading the service centre…" />}
      {error && <div className="container-x py-12"><ErrorBlock message={error} onRetry={reload} /></div>}

      {cat && (<>
        {/* ---------- intro + categories ---------- */}
        <section className="py-12 md:py-16">
          <div className="container-x">
            <SectionHead eyebrow="Choose your vehicle" title={<>Service for <span>every category</span></>}
              sub="Pick your vehicle type to see the services, packages, spare parts and estimated charges that apply to it." />
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
              {cat.categories.filter((c) => c.published).map((c) => (
                <Link key={c.id} to={`/service/${c.slug}`} data-m="card" data-tilt className="tilt card group block overflow-hidden hover:border-gold-500">
                  {c.image_url && <span className="lift-edge block overflow-hidden"><img src={c.image_url} alt={c.name} loading="lazy" className="lift-img aspect-[16/9] w-full object-cover" /></span>}
                  <div className="relative p-3 sm:p-5 sm:pr-28">
                    {lineKind(c.vehicle_category) && <LineArt kind={lineKind(c.vehicle_category)!} className="absolute bottom-4 right-4 hidden h-12 w-auto text-gold-700 sm:block" />}
                    <p className="font-display text-base leading-snug text-ink sm:text-xl">{c.name}</p>
                    {c.tagline && <p className="mt-1 hidden text-sm text-ink-faint sm:block">{c.tagline}</p>}
                    <span className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-semibold sm:mt-3 text-navy-900 group-hover:underline">See services <ArrowRight size={14} /></span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- services ---------- */}
        <section className="bg-surface-muted py-12 md:py-16">
          <div className="container-x">
            <SectionHead eyebrow="What we do" title={<>Available <span>services</span></>}
              sub="Charges that have been published are shown on each card. Where a price depends on the condition of the vehicle, it is confirmed after inspection — before any work starts."
              action={<Link to="/service/book" className="btn btn-md btn-navy">Book a service <ArrowRight size={15} /></Link>} />
            <div className="swipe grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {services.map((s) => <ServiceCard key={s.id} s={s} bookHref={`/service/book?service=${encodeURIComponent(s.name)}`} />)}
            </div>
          </div>
        </section>

        {/* ---------- packages & offers ---------- */}
        {packages.length > 0 && (
          <section className="py-12 md:py-16">
            <div className="container-x">
              <SectionHead eyebrow="Service packages" title={<>Planned maintenance, <span>one price</span></>} />
              <div className="swipe grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {packages.map((p) => <PackageCard key={p.id} p={p} categoryName={cat.categories.find((c) => c.id === p.category_id)?.name ?? 'All vehicles'} bookHref={`/service/book?package=${p.id}`} />)}
              </div>
            </div>
          </section>
        )}
        {(offers.length > 0 || discountedParts.length > 0) && (
          <section className="bg-navy-900 py-14 text-white">
            <div className="container-x">
              <SectionHead light eyebrow="Special offers" title={<>Current <span>offers</span></>} />
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                {offers.map((p) => (
                  <Link key={p.id} to={`/service/book?package=${p.id}`} data-m="card" className="rounded-md border border-white/20 p-5 transition-colors hover:border-gold-300">
                    <Sparkles className="text-gold-300" size={18} /><p className="mt-2 font-display text-xl">{p.name}</p><p className="text-sm text-gold-200">{p.offer_text}</p>
                  </Link>
                ))}
                {discountedParts.map((p) => (
                  <Link key={p.id} to={`/parts/${p.id}`} data-m="card" className="rounded-md border border-white/20 p-5 transition-colors hover:border-gold-300">
                    <PackageSearch className="text-gold-300" size={18} /><p className="mt-2 font-display text-xl">{p.name}</p><p className="text-sm text-gold-200">{p.discount_pct}% below MRP</p>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ---------- featured parts ---------- */}
        <section className="py-12 md:py-16">
          <div className="container-x">
            <SectionHead eyebrow="Spare parts" title={<>Featured <span>spare parts</span></>}
              sub="Search our catalogue by vehicle, part number or category — or send us a request for any part you need."
              action={<Link to="/parts" className="btn btn-md btn-outline"><Search size={15} />Browse all parts</Link>} />
            {parts.loading ? <LoadingBlock /> : featuredParts.length ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {featuredParts.map((p) => <PartCard key={p.id} part={p} categoryName={cat.partCategories.find((c) => c.id === p.category_id)?.name} onRequest={() => { setRequesting(p); setRequestOpen(true); }} />)}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line bg-surface-muted px-6 py-12 text-center">
                <PackageSearch className="text-gold-600" />
                <p className="font-display text-xl">Our parts catalogue is being added</p>
                <p className="max-w-md text-sm text-ink-soft">Tell us the part you need and we will check availability and price for you.</p>
                <button type="button" className="btn btn-md btn-gold" onClick={() => { setRequesting(null); setRequestOpen(true); }}>Request a part</button>
              </div>
            )}
          </div>
        </section>

        {/* ---------- how it works ---------- */}
        <section className="bg-surface-muted py-16">
          <div className="container-x">
            <SectionHead eyebrow="How it works" title={<>From booking to <span>handover</span></>} />
            {/* a tractor drives along the four steps while the page scrolls */}
            <div className="job-road mb-6 hidden md:block" aria-hidden><span /><i><LineArt still kind="tractor" className="h-16 w-auto text-navy-900" /></i></div>
            <ol data-m="steps" className="swipe grid gap-4 md:grid-cols-4">
              {[['Book online', 'Choose your vehicle, the service and a preferred date. You get a booking ID straight away.'],
                ['We confirm', 'Our team confirms the slot by phone or WhatsApp.'],
                ['Inspection & quotation', 'We inspect the vehicle and send a quotation with parts, labour and GST shown separately.'],
                ['Work & handover', 'Track progress online. You receive the final invoice when the work is complete.']].map(([t, d], i) => (
                <li key={t} className="m-rule card p-5">
                  <span className="figure text-lg text-gold-700">{i + 1}</span>
                  <p className="mt-1 text-lg font-semibold text-ink">{t}</p><p className="mt-1 text-sm text-ink-soft">{d}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ---------- testimonials ---------- */}
        {testimonials.length > 0 && (
          <section className="py-12 md:py-16">
            <div className="container-x">
              <SectionHead eyebrow="Customer feedback" title={<>What our <span>customers say</span></>} />
              <div className="swipe grid gap-4 md:grid-cols-3">
                {testimonials.map((t, i) => (
                  <figure key={i} data-m="turn" className="card p-6">
                    <Stars value={t.rating} />
                    <blockquote className="mt-3 text-base leading-relaxed">“{t.comment}”</blockquote>
                    <figcaption className="mt-4 text-sm"><b className="font-medium">{t.name}</b><span className="block text-xs text-ink-faint">{t.vehicle} · {t.category}</span></figcaption>
                  </figure>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ---------- CTA ---------- */}
        <section className="pb-20 pt-4">
          <div className="container-x">
            <div data-m="up" data-spot className="relative overflow-hidden rounded-xl bg-navy-900 px-6 py-12 text-white sm:px-12">
              <span className="spot-light" aria-hidden /><RoadLines />
              <div className="relative flex flex-wrap items-center justify-between gap-6">
                <div className="max-w-xl">
                  <h2 className="text-3xl leading-tight sm:text-4xl">Ready to book your <span>service?</span></h2>
                  <p className="mt-2 text-white/85">It takes about two minutes. You will get a booking ID to track every step.{cat.settings.service_hours ? ` Workshop hours: ${cat.settings.service_hours}.` : ''}</p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Link to="/service/book" className="btn btn-lg btn-gold"><CalendarCheck size={18} />Book now</Link>
                  {wa && <a href={waText(wa, waMessage.serviceQuestion)} target="_blank" rel="noreferrer" className="btn btn-lg btn-outline-dark"><WaIcon size={18} />Ask on WhatsApp</a>}
                </div>
              </div>
            </div>
          </div>
        </section>
      </>)}
      <RequestPartModal open={requestOpen} onClose={() => setRequestOpen(false)} part={requesting} />
      {/* shown once the service catalogue above has loaded, so it is not pushed down the page while visible (layout shift) */}
      {!loading && !parts.loading && <><FaqBlock groups={['service']} /><RelatedLinks path="/service" /></>}
    </>
  );
}
