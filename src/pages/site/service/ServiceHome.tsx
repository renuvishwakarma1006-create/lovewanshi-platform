import { useEffect, useMemo, useState } from 'react';
import { Pic } from '@/components/site/Pic';
import { FaqBlock } from '@/components/site/FaqList';
import { RelatedLinks } from '@/components/site/RelatedLinks';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarCheck, ClipboardCheck, FileSearch, PackageSearch, Search, ShieldCheck, Sparkles, Wrench } from 'lucide-react';
import { Stars } from '@/components/ui';
import { WaIcon } from '@/components/site/WhatsAppButton';
import { useStore } from '@/store/AppStore';
import {
  ErrorBlock, LoadingBlock, PackageCard, PartCard, RequestPartModal, SectionHead, ServiceCard,
} from '@/components/service/ServiceUi';
import { fetchParts, fetchTestimonials, useAsync, useCatalog, waText, type SparePart, type Testimonial } from '@/services/serviceCentre';
import { cn } from '@/lib/format';

export default function ServiceHome() {
  const { state } = useStore();
  const { data: cat, error, loading, reload } = useCatalog();
  const parts = useAsync(fetchParts, []);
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
      {/* ---------- hero ---------- */}
      <section className="relative overflow-hidden rounded-b-[32px] bg-navy-950 text-white">
        <Pic src="/images/showroom.webp" alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover opacity-45" />
        <div className="absolute inset-0 bg-[linear-gradient(100deg,#04261f_10%,rgba(4,38,31,.82)_45%,rgba(4,38,31,.35)_100%)]" />
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-gold-500/20 blur-3xl" aria-hidden />
        <div className="container-x relative grid gap-10 pb-16 pt-14 md:pb-24 md:pt-20 lg:grid-cols-[1.25fr_1fr] lg:items-end">
          <div className="animate-[fadeUp_.7s_ease-out_both]">
            <p className="font-caps inline-flex items-center gap-3 text-[12px] text-gold-300"><span className="h-px w-10 bg-gold-400" />Service centre & spare parts</p>
            <h1 className="mt-4 max-w-2xl text-[42px] leading-[1.02] sm:text-[62px]">Tractor, car &amp; JCB <span className="font-elegant italic text-gold-300">service</span> centre in Bawdikheda</h1>
            <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-white/80">Tractors, cars, harvesters, JCB and construction equipment, Matadors and pickups — book a service, see transparent charges, track the work and request spare parts in one place.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/service/book" className="btn btn-lg btn-gold"><CalendarCheck size={18} />Book a service</Link>
              <Link to="/service/track" className="btn btn-lg border border-white/30 bg-white/10 text-white backdrop-blur hover:bg-white/20"><FileSearch size={18} />Track my booking</Link>
              {wa && <a href={waText(wa, 'Namaste, I would like to book a vehicle service at Lovewanshi.')} target="_blank" rel="noreferrer" className="btn btn-lg bg-[#25d366] text-[#063b2b]"><WaIcon size={18} />WhatsApp</a>}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 animate-[fadeUp_.9s_ease-out_both]">
            {[[ClipboardCheck, 'Clear estimates', 'Parts, labour, inspection and GST shown separately'], [ShieldCheck, 'You approve first', 'Extra work only after you approve the quotation'],
              [FileSearch, 'Live tracking', 'Follow your vehicle from received to completed'], [PackageSearch, 'Spare parts desk', 'Search the catalogue or request any part']].map(([I, t, d]) => {
              const Icon = I as typeof Wrench;
              return (
                <div key={t as string} className="rounded-2xl border border-white/15 bg-white/[.07] p-4 backdrop-blur-md">
                  <Icon size={20} className="text-gold-300" />
                  <p className="mt-2 font-serif text-[17px]">{t as string}</p>
                  <p className="mt-1 text-[12.5px] leading-snug text-white/70">{d as string}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {loading && <LoadingBlock label="Loading the service centre…" />}
      {error && <div className="container-x py-12"><ErrorBlock message={error} onRetry={reload} /></div>}

      {cat && (<>
        {/* ---------- intro + categories ---------- */}
        <section className="py-16 md:py-20">
          <div className="container-x">
            <SectionHead eyebrow="Choose your vehicle" title={<>Service for <span className="font-elegant italic">every category</span></>}
              sub="Pick your vehicle type to see the services, packages, spare parts and estimated charges that apply to it." />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {cat.categories.filter((c) => c.published).map((c, i) => (
                <Link key={c.id} to={`/service/${c.slug}`} className="group relative block overflow-hidden rounded-[24px] bg-navy-950 shadow-card" style={{ animationDelay: `${i * 60}ms` }}>
                  {c.image_url && <img src={c.image_url} alt={c.name} loading="lazy" className="aspect-[16/10] w-full object-cover opacity-85 transition duration-700 group-hover:scale-[1.05] group-hover:opacity-100" />}
                  <div className="absolute inset-0 bg-gradient-to-t from-navy-950/95 via-navy-950/30 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                    <p className="font-serif text-[24px] leading-tight">{c.name}</p>
                    {c.tagline && <p className="text-[13px] text-white/75">{c.tagline}</p>}
                    <span className="mt-3 inline-flex items-center gap-1.5 text-[13px] text-gold-300">See services <ArrowRight size={14} className="transition group-hover:translate-x-1" /></span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- services ---------- */}
        <section className="bg-surface-muted py-16 md:py-20">
          <div className="container-x">
            <SectionHead eyebrow="What we do" title={<>Available <span className="font-elegant italic">services</span></>}
              sub="Charges that have been published are shown on each card. Where a price depends on the condition of the vehicle, it is confirmed after inspection — before any work starts."
              action={<Link to="/service/book" className="btn btn-md btn-navy">Book a service <ArrowRight size={15} /></Link>} />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {services.map((s) => <ServiceCard key={s.id} s={s} bookHref={`/service/book?service=${encodeURIComponent(s.name)}`} />)}
            </div>
          </div>
        </section>

        {/* ---------- packages & offers ---------- */}
        {packages.length > 0 && (
          <section className="py-16 md:py-20">
            <div className="container-x">
              <SectionHead eyebrow="Service packages" title={<>Planned maintenance, <span className="font-elegant italic">one price</span></>} />
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {packages.map((p) => <PackageCard key={p.id} p={p} categoryName={cat.categories.find((c) => c.id === p.category_id)?.name ?? 'All vehicles'} bookHref={`/service/book?package=${p.id}`} />)}
              </div>
            </div>
          </section>
        )}
        {(offers.length > 0 || discountedParts.length > 0) && (
          <section className="bg-[linear-gradient(135deg,#073B32,#0f5442)] py-14 text-white">
            <div className="container-x">
              <SectionHead light eyebrow="Special offers" title={<>Current <span className="font-elegant italic text-gold-300">offers</span></>} />
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                {offers.map((p) => (
                  <Link key={p.id} to={`/service/book?package=${p.id}`} className="rounded-2xl border border-white/15 bg-white/[.06] p-5 transition hover:bg-white/[.1]">
                    <Sparkles className="text-gold-300" size={18} /><p className="mt-2 font-serif text-[19px]">{p.name}</p><p className="text-sm text-gold-200">{p.offer_text}</p>
                  </Link>
                ))}
                {discountedParts.map((p) => (
                  <Link key={p.id} to={`/parts/${p.id}`} className="rounded-2xl border border-white/15 bg-white/[.06] p-5 transition hover:bg-white/[.1]">
                    <PackageSearch className="text-gold-300" size={18} /><p className="mt-2 font-serif text-[19px]">{p.name}</p><p className="text-sm text-gold-200">{p.discount_pct}% below MRP</p>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ---------- featured parts ---------- */}
        <section className="py-16 md:py-20">
          <div className="container-x">
            <SectionHead eyebrow="Spare parts" title={<>Featured <span className="font-elegant italic">spare parts</span></>}
              sub="Search our catalogue by vehicle, part number or category — or send us a request for any part you need."
              action={<Link to="/parts" className="btn btn-md btn-outline"><Search size={15} />Browse all parts</Link>} />
            {parts.loading ? <LoadingBlock /> : featuredParts.length ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {featuredParts.map((p) => <PartCard key={p.id} part={p} categoryName={cat.partCategories.find((c) => c.id === p.category_id)?.name} onRequest={() => { setRequesting(p); setRequestOpen(true); }} />)}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 rounded-[24px] border border-dashed border-line bg-surface-muted px-6 py-12 text-center">
                <PackageSearch className="text-gold-600" />
                <p className="font-serif text-[20px]">Our parts catalogue is being added</p>
                <p className="max-w-md text-sm text-ink-soft">Tell us the part you need and we will check availability and price for you.</p>
                <button type="button" className="btn btn-md btn-gold" onClick={() => { setRequesting(null); setRequestOpen(true); }}>Request a part</button>
              </div>
            )}
          </div>
        </section>

        {/* ---------- how it works ---------- */}
        <section className="bg-surface-muted py-16">
          <div className="container-x">
            <SectionHead eyebrow="How it works" title={<>From booking to <span className="font-elegant italic">handover</span></>} />
            <ol className="grid gap-4 md:grid-cols-4">
              {[['Book online', 'Choose your vehicle, the service and a preferred date. You get a booking ID straight away.'],
                ['We confirm', 'Our team confirms the slot by phone or WhatsApp.'],
                ['Inspection & quotation', 'We inspect the vehicle and send a quotation with parts, labour and GST shown separately.'],
                ['Work & handover', 'Track progress online. You receive the final invoice when the work is complete.']].map(([t, d], i) => (
                <li key={t} className="rounded-2xl border border-line bg-white p-5 shadow-card">
                  <span className="font-serif text-[34px] text-gold-500">{String(i + 1).padStart(2, '0')}</span>
                  <p className="mt-1 font-serif text-[19px]">{t}</p><p className="mt-1 text-[13.5px] text-ink-soft">{d}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ---------- testimonials ---------- */}
        {testimonials.length > 0 && (
          <section className="py-16 md:py-20">
            <div className="container-x">
              <SectionHead eyebrow="Customer feedback" title={<>What our <span className="font-elegant italic">customers say</span></>} />
              <div className="grid gap-4 md:grid-cols-3">
                {testimonials.map((t, i) => (
                  <figure key={i} className="rounded-[22px] border border-line bg-white p-6 shadow-card">
                    <Stars value={t.rating} />
                    <blockquote className="mt-3 text-[15px] leading-relaxed">“{t.comment}”</blockquote>
                    <figcaption className="mt-4 text-sm"><b className="font-medium">{t.name}</b><span className="block text-[12px] text-ink-faint">{t.vehicle} · {t.category}</span></figcaption>
                  </figure>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ---------- CTA ---------- */}
        <section className="pb-20 pt-4">
          <div className="container-x">
            <div className="relative overflow-hidden rounded-[30px] bg-navy-950 px-6 py-12 text-white sm:px-12">
              <div className="absolute -right-16 -top-20 h-72 w-72 rounded-full bg-gold-500/25 blur-3xl" aria-hidden />
              <div className="relative flex flex-wrap items-center justify-between gap-6">
                <div className="max-w-xl">
                  <h2 className="text-[32px] leading-tight sm:text-[40px]">Ready to book your <span className="font-elegant italic text-gold-300">service?</span></h2>
                  <p className="mt-2 text-white/75">It takes about two minutes. You will get a booking ID to track every step.{cat.settings.service_hours ? ` Workshop hours: ${cat.settings.service_hours}.` : ''}</p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Link to="/service/book" className="btn btn-lg btn-gold"><CalendarCheck size={18} />Book now</Link>
                  {wa && <a href={waText(wa, 'Namaste, I have a question about vehicle service.')} target="_blank" rel="noreferrer" className={cn('btn btn-lg bg-[#25d366] text-[#063b2b]')}><WaIcon size={18} />Ask on WhatsApp</a>}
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
