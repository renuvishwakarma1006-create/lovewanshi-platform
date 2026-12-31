import { waMessage } from '@/lib/whatsapp';
import { useFlip } from '@/motion/motion';
import { useMemo, useState } from 'react';
import { FINANCE_PAGES } from '@/lib/finance-pages.js';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowRight, BadgeCheck, Building2, Bus, Car, ChevronRight, Clock, Construction, ExternalLink, FileText, Headset, Info, Phone, Search, ShieldAlert, Tractor, Truck, Wheat,
} from 'lucide-react';
import { Badge, Button, Modal, SearchBox, Select } from '@/components/ui';
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/service/ServiceUi';
import { FinanceEnquiryForm } from '@/components/finance/EnquiryForm';
import { WaIcon } from '@/components/site/WhatsAppButton';
import { useStore } from '@/store/AppStore';
import { useI18n } from '@/i18n/I18nProvider';
import { fmtDate } from '@/lib/date';
import { cn } from '@/lib/format';
import { usePageLd, useSeo, EXTRA_SEO } from '@/lib/seo';
import {
  DISCLAIMER, FIN_CATEGORIES, GENERAL_DOCUMENTS, catLabel, initials, isBankType, loadDirectory, money, rateText, tenureText, typeLabel, useAsync,
  type DirectoryPartner, type DirectoryProduct, type FinCategory,
} from '@/services/financePartners';
import { waText } from '@/services/serviceCentre';
import { lenderLogo } from '@/lib/partner-logos';

export const CAT_ICON: Record<string, typeof Tractor> = { tractor: Tractor, car: Car, harvester: Wheat, jcb: Construction, pickup: Truck, matador: Bus, commercial: Truck };

export function PartnerLogo({ p, size = 56 }: { p: Pick<DirectoryPartner, 'display_name' | 'logo_url'> & { slug?: string }; size?: number }) {
  const own = p.logo_url ? null : lenderLogo(p.slug); // these pictures are wide, so they get a wide box
  if (p.logo_url || own) return (
    <span className="flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-line bg-white p-1.5" style={{ width: own ? size * 2 : size, height: size }}>
      <img src={p.logo_url ?? own!} alt={`${p.display_name} logo`} loading="lazy" decoding="async" className="max-h-full max-w-full object-contain" />
    </span>
  );
  return <span aria-hidden className="flex shrink-0 items-center justify-center rounded-md bg-navy-900 font-display text-gold-200" style={{ width: size, height: size, fontSize: size * 0.34 }}>{initials(p.display_name)}</span>;
}

export function Disclaimer({ className }: { className?: string }) {
  return (
    <aside className={cn('flex gap-3 rounded-2xl border border-gold-200 bg-gold-50/60 p-4 text-xs leading-relaxed text-ink-soft', className)}>
      <ShieldAlert size={18} className="mt-0.5 shrink-0 text-gold-700" /><p>{DISCLAIMER}</p>
    </aside>
  );
}

function TypeBadge({ type }: { type: string }) {
  if (type === 'unverified') return <Badge tone="gray">Type to be verified</Badge>;
  return <Badge tone={isBankType(type) ? 'navy' : 'gold'}>{typeLabel(type)}</Badge>;
}

function CategoryChips({ cats, empty = 'Finance categories being confirmed' }: { cats: string[]; empty?: string }) {
  if (!cats.length) return <p className="text-xs text-ink-faint">{empty}</p>;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {cats.map((c) => { const I = CAT_ICON[c] ?? Truck; return <li key={c} className="chip bg-navy-50 text-navy-800"><I size={13} />{catLabel(c)}</li>; })}
    </ul>
  );
}

function EnquireModal({ partner, open, onClose }: { partner?: DirectoryPartner; open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} size="lg" title="Enquire for finance" subtitle={partner ? `Preferred partner: ${partner.display_name}` : 'Tell us what you need — we will suggest suitable partners'}>
      <FinanceEnquiryForm partnerId={partner?.id} />
    </Modal>
  );
}

// ================================================================ directory
export default function FinancePartnersDirectory() {
  const { lang } = useI18n();
  const dir = useAsync(() => loadDirectory(true), [], 'lenders');
  const [q, setQ] = useState('');
  const [type, setType] = useState<'' | 'bank' | 'nbfc' | 'other'>('');
  const [cat, setCat] = useState<'' | FinCategory>('');
  const [enquire, setEnquire] = useState<{ open: boolean; partner?: DirectoryPartner }>({ open: false });
  const listHidden = !dir.data || dir.data.some((p) => !p.official_partner);
  const listLd = usePageLd({ path: '/finance-partners', title: EXTRA_SEO['/finance-partners'].title, description: EXTRA_SEO['/finance-partners'].description, type: 'CollectionPage',
    crumbs: [['Vehicle finance', '/finance'], ['Banks & finance companies']], hiCrumbs: [['वाहन लोन', '/finance'], ['बैंक और फाइनेंस कंपनियाँ']],
    hiTitle: EXTRA_SEO['/finance-partners'].hi?.title, hiDescription: EXTRA_SEO['/finance-partners'].hi?.description });
  useSeo({
    title: EXTRA_SEO['/finance-partners'].title,
    description: EXTRA_SEO['/finance-partners'].description,
    path: '/finance-partners',
    hi: EXTRA_SEO['/finance-partners'].hi,
    // this list names lenders; it is kept out of Google while any of them is not a confirmed partner
    noindex: listHidden,
    jsonLd: listHidden ? null : listLd,
  });

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (dir.data ?? []).filter((p) => (!term || [p.display_name, p.legal_name].filter(Boolean).join(' ').toLowerCase().includes(term))
      && (!type || (type === 'bank' ? isBankType(p.company_type) : type === 'nbfc' ? p.company_type === 'nbfc' : !isBankType(p.company_type) && p.company_type !== 'nbfc'))
      && (!cat || p.categories.includes(cat)));
  }, [dir.data, q, type, cat]);
  const cards = useFlip<HTMLUListElement>(list.map((p) => p.id).join());

  return (
    <>
      <section className="border-b border-line bg-brand-cream">
        <div className="container-x grid gap-10 py-8 md:py-12 lg:grid-cols-[1.4fr_1fr] lg:items-center">
          <div className="m-seq">
            <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-sm text-ink-faint"><Link to="/finance" className="hover:text-ink">Finance</Link><ChevronRight size={13} /><span className="text-ink">Finance partners</span></nav>
            <p className="text-sm font-medium text-gold-700">Banks & finance companies</p>
            <h1 className="mt-3 max-w-2xl text-[2.1rem] leading-[1.14] sm:text-[2.8rem]">Banks & finance companies <span>for vehicle loans</span></h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-ink-soft">Compare banks and finance companies that offer tractor, car, loading vehicle, JCB, harvester and commercial vehicle loans. LOVEWANSHI ENTERPRISES AND AUTO DEALER helps you send the enquiry and prepare documents; each lender decides eligibility, rates and approval.</p>
            {/* transparency: a lender listed here is not a confirmed LOVEWANSHI partner unless it carries the "Official partner" badge */}
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-faint">Only lenders marked <b className="font-semibold text-ink-soft">“Official partner”</b> have a confirmed arrangement with LOVEWANSHI. Others are listed for information.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button size="lg" onClick={() => setEnquire({ open: true })}>Enquire for finance </Button>
              <Link to="/inventory" className="btn btn-lg btn-outline">Browse vehicles</Link>
            </div>
          </div>
          <ul data-m="logos" className="hidden grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line lg:grid" aria-hidden>
            {FIN_CATEGORIES.slice(0, 6).map((c) => { const I = CAT_ICON[c.id]; return (
              <li key={c.id} className="flex items-center gap-3 bg-white px-4 py-3.5 text-base"><I size={20} strokeWidth={1.75} className="text-gold-700" />{lang === 'hi' ? c.hi : c.label}</li>
            ); })}
          </ul>
        </div>
      </section>

      <section className="container-x py-10">
        <div className="mb-6 grid gap-3 rounded-xl border border-line bg-white p-4 shadow-card md:grid-cols-[1fr_200px_260px]">
          <SearchBox value={q} onChange={setQ} placeholder="Search by company name" />
          <Select className="h-11" aria-label="Company type" value={type} onChange={(e) => setType(e.target.value as typeof type)}><option value="">Banks & NBFCs</option><option value="bank">Banks</option><option value="nbfc">NBFCs</option><option value="other">Other / to be verified</option></Select>
          <Select className="h-11" aria-label="Vehicle category" value={cat} onChange={(e) => setCat(e.target.value as typeof cat)}><option value="">All vehicle categories</option>{FIN_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select>
        </div>
        {cat && <p className="mb-4 text-xs text-ink-soft">Showing partners confirmed by LOVEWANSHI for {catLabel(cat).toLowerCase()} finance.</p>}
        {dir.loading && <LoadingBlock label="Loading finance partners…" />}
        {dir.error && <ErrorBlock message={dir.error} onRetry={dir.reload} />}
        {dir.data && (list.length ? (
          <ul ref={cards} className="relative grid gap-3 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3">
            {list.map((p) => (
              <li key={p.id}>
                <article data-m="card" data-flip={p.id} className="lift group flex h-full flex-col rounded-xl border border-line bg-white p-4 shadow-card sm:p-5">
                  <div className="flex items-start gap-4">
                    <PartnerLogo p={p} />
                    <div className="min-w-0">
                      <h2 className="font-display text-xl leading-tight"><Link to={`/finance-partners/${p.slug}`} className="hover:text-navy-700">{p.display_name}</Link></h2>
                      <div className="mt-1.5 flex flex-wrap gap-1.5"><TypeBadge type={p.company_type} />{p.official_partner && <Badge tone="green"><BadgeCheck size={12} />Official partner</Badge>}</div>
                    </div>
                  </div>
                  {/* phones: what is still being confirmed is said once above the list, not on every card */}
                  <p className={cn('mt-4 flex-1 text-sm leading-relaxed text-ink-soft', !p.description && 'max-sm:hidden')}>{p.description ?? (p.info_verified ? '' : 'Company details are being verified with the lender. Ask us about finance options.')}</p>
                  <div className={cn('mt-4', !p.categories.length && 'max-sm:hidden')}><p className="mb-1.5 text-xs text-gold-700">Vehicle finance</p><CategoryChips cats={p.categories} /></div>
                  {p.official_website && (
                    <a href={p.official_website} target="_blank" rel="noopener noreferrer nofollow" className="mt-3 inline-flex min-h-8 items-center gap-1.5 text-sm text-navy-700 hover:underline sm:mt-4 sm:min-h-0">
                      <ExternalLink size={13} />Official website<span className="sr-only"> of {p.display_name} (opens in a new tab)</span>
                    </a>
                  )}
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:mt-5">
                    <Link to={`/finance-partners/${p.slug}`} className="btn btn-sm btn-outline">View details</Link>
                    <Button size="sm" onClick={() => setEnquire({ open: true, partner: p })}>Enquire for finance</Button>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        ) : <EmptyBlock figure="loupe" icon={<Search />} title="No partners match" text={cat ? 'No partner is confirmed for this vehicle category yet. Send an enquiry and we will check for you.' : 'Try another search.'} action={<Button size="sm" variant="gold" onClick={() => setEnquire({ open: true })}>Send an enquiry</Button>} />)}
        <Disclaimer className="mt-10" />
        <div className="mt-6 flex flex-wrap gap-3 text-sm">
          <Link to="/finance" className="inline-flex items-center gap-1.5 text-navy-700 hover:underline">EMI planner & finance <ArrowRight size={14} /></Link>
          <Link to="/inventory" className="inline-flex items-center gap-1.5 text-navy-700 hover:underline">Vehicle inventory <ArrowRight size={14} /></Link>
        </div>
      </section>
      <EnquireModal open={enquire.open} partner={enquire.partner} onClose={() => setEnquire({ open: false })} />
    </>
  );
}

// ================================================================ profile
function Row({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return <div className="flex justify-between gap-4 border-b border-line/60 py-2 text-sm last:border-0"><dt className="text-ink-faint">{label}</dt><dd className="text-right">{value}</dd></div>;
}
function ProductCard({ x }: { x: DirectoryProduct }) {
  const fee = x.processing_fee_pct !== null ? `${+x.processing_fee_pct}% of loan amount` : money(x.processing_fee_amount);
  return (
    <article data-m="card" className="lift rounded-2xl border border-line bg-white p-5 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-xl leading-tight">{x.product_name}</h3>
          <p className="text-xs text-ink-faint">{catLabel(x.vehicle_category)}{x.new_or_used !== 'na' ? ` · ${x.new_or_used === 'both' ? 'new & used' : x.new_or_used}` : ''}</p>
        </div>
        {x.available_through_lovewanshi ? <Badge tone="green"><BadgeCheck size={12} />Available through LOVEWANSHI</Badge> : <Badge tone="gray">Advertised by the lender</Badge>}
      </div>
      {x.product_description && <p className="mt-2 text-sm text-ink-soft">{x.product_description}</p>}
      <dl className="mt-3">
        <Row label="Lender's published interest rate" value={rateText(x) ? `${rateText(x)}${x.interest_rate_type ? ` (${x.interest_rate_type})` : ''}` : null} />
        <Row label="Loan amount" value={x.loan_amount_min !== null || x.loan_amount_max !== null ? [money(x.loan_amount_min), money(x.loan_amount_max)].filter(Boolean).join(' – ') : null} />
        <Row label="Maximum funding" value={x.max_funding_pct !== null ? `Up to ${+x.max_funding_pct}% of vehicle value` : null} />
        <Row label="Tenure" value={tenureText(x.min_tenure_months, x.maximum_tenure_months)} />
        <Row label="Processing fee" value={fee} />
        <Row label="Documentation charges" value={money(x.documentation_charges)} />
        <Row label="Prepayment / foreclosure" value={x.foreclosure_terms} />
        <Row label="Other charges" value={x.other_charges} />
        <Row label="Eligibility" value={x.eligibility} />
      </dl>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-faint">
        {x.last_verified_at && <span className="flex items-center gap-1"><Clock size={12} />Verified {fmtDate(x.last_verified_at)}</span>}
        {x.official_product_url && <a href={x.official_product_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-navy-700 hover:underline"><ExternalLink size={12} />Official product page</a>}
      </div>
    </article>
  );
}

export function FinancePartnerProfile() {
  const { slug = '' } = useParams();
  const { state } = useStore();
  const dir = useAsync(() => loadDirectory(true), [slug], 'lenders');
  const [enquire, setEnquire] = useState<{ open: boolean; callback?: boolean }>({ open: false });
  const p = dir.data?.find((x) => x.slug === slug);
  const profileLd = usePageLd(p ? { path: `/finance-partners/${p.slug}`, title: p.display_name, description: `Vehicle loan information: ${p.display_name}.`,
    crumbs: [['Banks & finance companies', '/finance-partners'], [p.display_name]], hiCrumbs: [['बैंक और फाइनेंस कंपनियाँ', '/finance-partners'], [p.display_name]], hiTitle: p.display_name } : null);
  useSeo({
    title: p ? `${p.display_name} — ${p.official_partner ? 'Vehicle Finance Partner' : 'Vehicle Loan Information'}` : 'Finance company',
    description: p ? (p.official_partner
      ? `${p.display_name}${p.company_type !== 'unverified' ? ` (${typeLabel(p.company_type)})` : ''} — vehicle finance through LOVEWANSHI ENTERPRISES AND AUTO DEALER, Bawdikheda (MP). Eligibility, rates and terms are decided by the lender.`
      : `${p.display_name}${p.company_type !== 'unverified' ? ` (${typeLabel(p.company_type)})` : ''} — information about vehicle loans and how LOVEWANSHI, Bawdikheda (MP) can help you enquire. Partnership not yet confirmed; the lender decides eligibility, rates and terms.`) : 'Finance company information from LOVEWANSHI ENTERPRISES AND AUTO DEALER.',
    path: `/finance-partners/${slug}`,
    image: p?.logo_url ?? null,
    // lenders whose identity is not confirmed yet are kept out of Google until the owner confirms them
    // a lender is shown in Google only when the owner has confirmed the partnership
    noindex: !!p && !p.official_partner,
    hi: p ? { title: `${p.display_name} — ${p.official_partner ? 'वाहन लोन पार्टनर' : 'वाहन लोन जानकारी'}`, description: p.official_partner ? `${p.display_name} — लववंशी एंटरप्राइजेज एंड ऑटो डीलर के माध्यम से उपलब्ध लोन विकल्प। पात्रता, ब्याज दर और शर्तें बैंक/कंपनी तय करती है।` : `${p.display_name} — वाहन लोन की जानकारी और लववंशी, बावड़ीखेड़ा से पूछताछ में मदद। साझेदारी अभी पुष्ट नहीं; पात्रता, ब्याज दर और शर्तें बैंक/कंपनी तय करती है।` } : null,
    jsonLd: p?.official_partner ? profileLd : null,
  });

  if (dir.loading) return <LoadingBlock className="py-32" />;
  if (dir.error) return <div className="container-x py-24"><ErrorBlock message={dir.error} onRetry={dir.reload} /></div>;
  if (!p) return <div className="container-x py-24"><EmptyBlock figure="query" title="Finance partner not found" action={<Link to="/finance-partners" className="btn btn-md btn-navy">All finance partners</Link>} /></div>;

  const has = (c: string) => p.products.some((x) => x.vehicle_category === c);
  const solutions = [
    { label: 'New vehicle finance', ok: p.products.some((x) => x.new_or_used === 'new' || x.new_or_used === 'both') },
    { label: 'Used vehicle finance', ok: p.products.some((x) => x.new_or_used === 'used' || x.new_or_used === 'both') },
    { label: 'Commercial vehicle finance', ok: has('commercial') || has('pickup') || has('matador') },
    { label: 'Tractor finance', ok: has('tractor') },
    { label: 'Construction equipment finance', ok: has('jcb') },
  ].filter((s) => s.ok);
  const wa = state.settings.whatsapp;
  const el = p.eligibility ?? {};

  return (
    <>
      <section className="border-b border-line bg-brand-cream">
        <div className="container-x relative pb-12 pt-10">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-ink-faint"><Link to="/finance-partners" className="hover:text-ink">Finance partners</Link><ChevronRight size={13} /><span className="text-ink">{p.display_name}</span></nav>
          <div className="mt-6 flex flex-wrap items-start gap-5">
            <PartnerLogo p={p} size={84} />
            <div className="min-w-0 flex-1">
              <h1 className="text-[2.1rem] leading-tight sm:text-[2.8rem]">{p.display_name}</h1>
              {p.legal_name && p.legal_name !== p.display_name && <p className="text-sm text-ink-soft">{p.legal_name}</p>}
              <div className="mt-2 flex flex-wrap gap-1.5"><TypeBadge type={p.company_type} />{p.official_partner && <Badge tone="green"><BadgeCheck size={12} />Official LOVEWANSHI partner</Badge>}</div>
              {!p.official_partner && <p className="mt-3 max-w-2xl rounded-xl bg-white/70 px-3 py-2 text-sm leading-relaxed text-ink-soft">A partnership between LOVEWANSHI and {p.display_name} is not confirmed yet. This page is for information; {p.display_name} alone decides eligibility, interest rates, terms and approval.</p>}
            </div>
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button variant="gold" onClick={() => setEnquire({ open: true })}>Apply for finance</Button>
            <Button variant="outline" icon={<Phone size={15} />} onClick={() => setEnquire({ open: true, callback: true })}>Request a callback</Button>
            {wa && <a href={waText(wa, waMessage.lender(p.display_name))} target="_blank" rel="noreferrer" className="btn btn-md btn-outline"><WaIcon size={15} />Contact LOVEWANSHI</a>}
            {p.official_website && <a href={p.official_website} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-md btn-outline"><ExternalLink size={15} />Official website</a>}
          </div>
        </div>
      </section>

      <div className="container-x grid gap-8 py-10 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-8">
          {/* A. introduction */}
          <section>
            <h2 className="flex items-center gap-2 text-2xl"><Building2 size={20} className="text-gold-600" />About the company</h2>
            {p.description ? <p className="mt-3 whitespace-pre-line leading-relaxed text-ink-soft">{p.description}</p>
              : <p className="mt-3 flex gap-2 rounded-2xl bg-surface-muted p-4 text-sm text-ink-soft"><Info size={16} className="mt-0.5 shrink-0" />Company information is being verified from official sources and will appear here once confirmed. Contact us for current finance options.</p>}
            <dl className="mt-4 rounded-2xl border border-line bg-white px-4">
              <Row label="Official name" value={p.legal_name} />
              <Row label="Company category" value={p.company_type === 'unverified' ? 'To be verified' : typeLabel(p.company_type)} />
            </dl>
            {(p.official_website || p.customer_support_url || p.official_contact_url) && (
              <div className="mt-3 flex flex-wrap gap-4 text-sm">
                {p.official_website && <a href={p.official_website} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1.5 text-navy-700 hover:underline"><ExternalLink size={14} />Official website</a>}
                {p.customer_support_url && <a href={p.customer_support_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1.5 text-navy-700 hover:underline"><Headset size={14} />Customer support</a>}
                {p.official_contact_url && <a href={p.official_contact_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1.5 text-navy-700 hover:underline"><Phone size={14} />Contact page</a>}
              </div>
            )}
          </section>

          {/* services and schemes entered by the owner and the managers */}
          {(['service', 'scheme'] as const).map((kind) => { const offers = (p.services ?? []).filter((x) => x.kind === kind); return offers.length > 0 && (
            <section key={kind}>
              <h2 className="text-2xl">{kind === 'service' ? 'Services' : 'Schemes'}</h2>
              <ul className="mt-4 grid gap-4 sm:grid-cols-2">{offers.map((x) => (
                <li key={x.id} data-m="card" className="overflow-hidden rounded-xl border border-line bg-white shadow-card">
                  {x.photo_url && <a href={x.photo_url} target="_blank" rel="noopener noreferrer" aria-label={`Open the picture of ${x.name}`} className="flex h-44 items-center justify-center bg-surface-muted"><img src={x.photo_url} alt={x.name} loading="lazy" decoding="async" className="max-h-full max-w-full object-contain" /></a>}
                  <div className="p-4">
                    <h3 className="text-lg leading-snug" data-no-translate>{x.name}</h3>
                    {x.valid_until && <p className="mt-1 text-xs text-gold-700">Valid until {fmtDate(x.valid_until)}</p>}
                    {x.details && <p className="mt-1.5 whitespace-pre-line break-words text-sm leading-relaxed text-ink-soft" data-no-translate>{x.details}</p>}
                  </div>
                </li>
              ))}</ul>
            </section>
          ); })}

          {/* B. financing solutions */}
          <section>
            <h2 className="text-2xl">Financing solutions</h2>
            <p className="mt-1 text-sm text-ink-soft">Vehicle categories confirmed by LOVEWANSHI for finance through {p.display_name}:</p>
            <div className="mt-3"><CategoryChips cats={p.categories} empty="Not confirmed yet — send an enquiry and our team will check for your vehicle." /></div>
            {solutions.length > 0 && <ul className="mt-4 flex flex-wrap gap-2 text-sm">{solutions.map((s) => <li key={s.label} className="chip bg-gold-50 text-gold-800"><BadgeCheck size={13} />{s.label}</li>)}</ul>}
            {p.products.length > 0 ? <div className="mt-5 grid gap-4 md:grid-cols-2">{p.products.map((x) => <ProductCard key={x.id} x={x} />)}</div>
              : !p.services?.length && <p className="mt-4 text-sm text-ink-faint">Product details are published here only after they are verified on the lender’s official website.</p>}
          </section>

          {/* C. eligibility */}
          <section>
            <h2 className="text-2xl">Eligibility</h2>
            {Object.keys(el).length ? (
              <dl className="mt-3 rounded-2xl border border-line bg-white px-4">
                <Row label="Customer categories" value={el.customer_categories ?? null} /><Row label="Business requirements" value={el.business ?? null} />
                <Row label="Age" value={el.age ?? null} /><Row label="Credit assessment" value={el.credit ?? null} /><Row label="Location availability" value={el.locations ?? null} />
              </dl>
            ) : <p className="mt-2 text-sm text-ink-soft">Eligibility is assessed by the lender for each application. Our finance desk can explain the current criteria.</p>}
          </section>

          {/* D. documents */}
          <section>
            <h2 className="flex items-center gap-2 text-2xl"><FileText size={20} className="text-gold-600" />Documents usually required</h2>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">{(p.documents.length ? p.documents.map((d) => d.document_name) : GENERAL_DOCUMENTS).map((d) => <li key={d} className="flex items-center gap-2 rounded-xl bg-surface-muted px-3 py-2 text-sm"><FileText size={14} className="text-gold-600" />{d}</li>)}</ul>
            <p className="mt-2 text-xs text-ink-faint">{p.documents.length ? '' : 'General checklist. '}Final requirements depend on the lender and the individual application. Do not send documents with an enquiry — we request them securely when needed.</p>
          </section>

          {/* E. loan information */}
          {p.last_verified_at && <p className="flex items-center gap-1.5 text-xs text-ink-faint"><Clock size={13} />Information last verified on {fmtDate(p.last_verified_at)}</p>}
          <Disclaimer />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-xl border border-line bg-white p-5 shadow-card">
            <p className="font-display text-xl">Interested in finance through {p.display_name}?</p>
            <p className="mt-1 text-sm text-ink-soft">Send one enquiry. Our finance desk helps with the application and follows up with the lender.</p>
            <Button variant="gold" className="mt-4 w-full" onClick={() => setEnquire({ open: true })}>Apply for finance</Button>
            <Button variant="outline" className="mt-2 w-full" icon={<Phone size={15} />} onClick={() => setEnquire({ open: true, callback: true })}>Request a callback</Button>
            <Link to="/contact" className="mt-3 block text-center text-sm text-navy-700 hover:underline">Contact LOVEWANSHI</Link>
          </div>
          <div className="rounded-xl border border-line bg-white p-5 text-sm">
            <p className="font-medium">Explore vehicles</p>
            <ul className="mt-2 space-y-1.5">{FIN_CATEGORIES.slice(0, 6).map((c) => <li key={c.id}><Link to={`/inventory?category=${c.id === 'matador' ? 'matador' : c.id}`} className="text-navy-700 hover:underline">{c.label}</Link></li>)}</ul>
          </div>
        </aside>
      </div>
      <Modal open={enquire.open} onClose={() => setEnquire({ open: false })} size="lg" title={enquire.callback ? 'Request a callback' : 'Apply for finance'} subtitle={`Preferred partner: ${p.display_name}`}>
        <FinanceEnquiryForm partnerId={p.id} callback={enquire.callback} />
      </Modal>
    </>
  );
}

/** Vehicle page block: only partners the owner confirmed and enabled for this vehicle's category. */
/** The finance help page for each kind of vehicle (src/lib/finance-pages.js). */
const FIN_LINK: Partial<Record<string, string>> = Object.fromEntries(FINANCE_PAGES.filter((f) => f.category).map((f) => [f.category, `/finance/${f.slug}`]));

export function VehicleFinancePartners({ category, onEnquire }: { category: string; onEnquire: () => void }) {
  const dir = useAsync(() => loadDirectory(true), [category], 'lenders');
  const fin = (['tractor', 'car', 'harvester', 'jcb', 'pickup', 'matador'].includes(category) ? category : 'commercial') as FinCategory;
  // only lenders the owner has confirmed as partners are named on vehicle pages
  const list = (dir.data ?? []).filter((p) => p.official_partner && p.categories.includes(fin));
  const label = ({ tractor: 'Tractor', car: 'Car', harvester: 'Harvester', jcb: 'Construction Equipment', pickup: 'Loading Vehicle', matador: 'Commercial Vehicle', commercial: 'Commercial Vehicle' } as Record<FinCategory, string>)[fin];
  return (
    <section className="rounded-xl border border-line bg-white p-5 shadow-card">
      <h2 className="font-display text-2xl">Explore {label} Finance Options</h2>
      {dir.loading ? <LoadingBlock className="py-6" /> : list.length ? (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {list.map((p) => (
            <li key={p.id}><Link to={`/finance-partners/${p.slug}`} className="flex items-center gap-3 rounded-xl border border-line p-3 hover:border-gold-400"><PartnerLogo p={p} size={40} /><span className="min-w-0"><span className="block truncate font-medium">{p.display_name}</span><span className="text-xs text-ink-faint">{p.company_type === 'unverified' ? '' : typeLabel(p.company_type)}</span></span></Link></li>
          ))}
        </ul>
      ) : <p className="mt-2 text-sm text-ink-soft">After your enquiry, our finance desk suggests banks or finance companies that offer this type of loan.</p>}
      <div className="mt-4 flex flex-wrap gap-2"><Button size="sm" variant="gold" onClick={onEnquire}>Enquire for finance</Button><Link to={FIN_LINK[fin] ?? '/finance'} className="btn btn-sm btn-outline">{label} finance help</Link></div>
      <p className="mt-3 text-xs text-ink-faint">Approval, rates and terms are decided by the lender.</p>
    </section>
  );
}
