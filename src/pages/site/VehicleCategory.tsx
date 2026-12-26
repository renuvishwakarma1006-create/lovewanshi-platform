import { useMemo, useRef, useState } from 'react';
import { FaqBlock } from '@/components/site/FaqList';
import { FAQ_FOR_PAGE } from '@/lib/faqs.js';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, Banknote, RefreshCcw, Wrench } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import { useStore } from '@/store/AppStore';
import { PageHero } from '@/components/site/SiteLayout';
import { VehicleCard } from '@/components/site/VehicleCard';
import { MobileCtaBar } from '@/components/site/MobileCtaBar';
import { Card, EmptyState, Modal } from '@/components/ui';
import { EnquiryForm, FinanceForm } from '@/components/shared/Forms';
import { usePageLd, useSeo, SITE_URL } from '@/lib/seo';
import { VEHICLE_CATEGORIES, inCategory, vehiclePath } from '@/lib/vehicle-url.js';
import { financePathFor } from '@/lib/finance-pages.js';
import type { Vehicle } from '@/types';

/**
 * Landing page for one kind of vehicle (/vehicles/tractors, /vehicles/used-cars …): the matching stock,
 * a short factual introduction, finance / exchange / service links and contact buttons.
 * It is shown in Google only while it has at least one vehicle; an empty category is noindex (no thin pages).
 * Individual vehicles keep their own pages and titles, so this page targets the category search
 * ("used tractors for sale") and the vehicle page targets the exact model.
 */
export default function VehicleCategory() {
  const { slug } = useParams();
  const c = VEHICLE_CATEGORIES.find((x) => x.slug === slug);
  const { state, publicReady } = useStore();
  const { lang } = useI18n();
  const [financeFor, setFinanceFor] = useState<Vehicle | null>(null);
  const [enquire, setEnquire] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const items = useMemo(() => (c ? state.vehicles.filter((v) => inCategory(c, v)) : []), [c, state.vehicles]);
  const t = c ? (lang === 'hi' ? c.hi : c.en) : null;
  const empty = publicReady && items.length === 0;

  const ld = usePageLd(c ? {
    path: `/vehicles/${c.slug}`, title: c.en.h1, description: c.en.description, type: 'CollectionPage',
    crumbs: [['Vehicles for sale', '/inventory'], [c.en.crumb]], hiCrumbs: [['बिक्री के लिए वाहन', '/inventory'], [c.hi.crumb]], hiTitle: c.hi.h1, hiDescription: c.hi.description,
    // the list of vehicles on the page (each has its own page with the full Product data)
    extra: items.length ? [{ '@type': 'ItemList', '@id': `${SITE_URL}/vehicles/${c.slug}#list`, numberOfItems: items.length,
      itemListElement: items.slice(0, 30).map((v, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}${vehiclePath(v)}`, name: `${v.brand} ${v.model}` })) }] : [],
  } : null);
  useSeo({
    skip: !c, title: c?.en.title ?? '', description: c?.en.description ?? '', path: `/vehicles/${slug}`,
    hi: c ? { title: c.hi.title, description: c.hi.description } : null, noindex: empty, jsonLd: empty ? null : ld,
  });
  if (!c || !t) return null; // unknown category: the server answers 404 and the app shows its not-found page

  // "… for sale" always starts its own line on phones: the web font is wider than the fallback font, and a heading that
  // re-wraps when the font arrives moves the words (layout shift). Same look as the other page headings.
  const heading = lang !== 'hi' && t.h1.endsWith(' for sale')
    ? <span data-no-translate><span className="font-soft-serif text-navy-900/85">{t.h1.slice(0, -9)}</span><br className="sm:hidden" /> <span className="relative inline-block font-elegant text-navy-900">for sale</span></span>
    : t.h1;
  const others = VEHICLE_CATEGORIES.filter((x) => x.slug !== c.slug && (x.category === c.category || !x.condition));
  const ask = () => setEnquire(true);
  return (
    <>
      <div className="border-b border-[#eef0f4] bg-white">
        <nav aria-label="Breadcrumb" className="container-x flex items-center gap-2 py-3 text-[13px] text-ink-faint">
          <Link to="/" className="hover:text-ink">{lang === 'hi' ? 'होम' : 'Home'}</Link>/<Link to="/inventory" className="hover:text-ink">{lang === 'hi' ? 'बिक्री के लिए वाहन' : 'Vehicles for sale'}</Link>/<span className="text-ink">{t.crumb}</span>
        </nav>
      </div>
      {/* the hero text stays the same while the stock loads and the web fonts arrive (no layout shift); the longer introduction is below the vehicles */}
      <PageHero eyebrow="Bawdikheda, Madhya Pradesh" titleLines={t.h1.length > 24 ? 3 : 2} title={heading} sub={lang === 'hi' ? 'असली फोटो और कीमत के साथ, लोन सहायता उपलब्ध।' : 'Real photos and prices, with finance help.'}>
        <div className="mt-7 hidden flex-wrap gap-3 sm:flex">
          <button type="button" onClick={ask} className="btn btn-lg btn-navy">{lang === 'hi' ? 'पूछताछ भेजें' : 'Send an enquiry'} <ArrowRight size={16} /></button>
          <Link to={financePathFor(c.category)} className="btn btn-lg btn-outline">{lang === 'hi' ? 'लोन सहायता' : 'Finance help'}</Link>
        </div>
      </PageHero>

      <section className="bg-surface-muted py-10">
        <div className="container-x">
          {!publicReady && items.length === 0 ? (
            <div className="grid min-h-[420px] gap-5 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="card h-[380px] animate-pulse bg-white" />)}</div>
          ) : items.length === 0 ? (
            <div ref={formRef} className="grid gap-6 lg:grid-cols-[1fr_420px]">
              <Card><EmptyState title={lang === 'hi' ? `अभी कोई ${t.name} उपलब्ध नहीं` : `No ${t.name.toLowerCase()} in stock right now`}
                text={lang === 'hi' ? 'बताइए आपको क्या चाहिए — नया स्टॉक आते ही हम आपको कॉल करेंगे। आप सभी उपलब्ध वाहन भी देख सकते हैं।' : 'Tell us what you are looking for and we will call you when a matching vehicle arrives. You can also see all vehicles in stock.'}
                action={<Link to="/inventory" className="btn btn-md btn-outline">{lang === 'hi' ? 'सभी वाहन देखें' : 'See all vehicles'}</Link>} /></Card>
              <Card title={lang === 'hi' ? 'पूछताछ भेजें' : 'Send an enquiry'}><EnquiryForm compact /></Card>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              <h2 className="sr-only">{lang === 'hi' ? 'उपलब्ध वाहन' : 'Vehicles in stock'}</h2>
              {items.map((v, i) => <VehicleCard key={v.id} v={v} onFinance={setFinanceFor} priority={i < 2} />)}
            </div>
          )}
        </div>
      </section>

      <section className="container-x pt-12">
        <h2 className="font-display text-[22px] font-semibold">{publicReady ? (lang === 'hi' ? `${items.length} उपलब्ध — ${t.name}` : `${items.length} ${t.name.toLowerCase()} in stock`) : t.name}</h2>
        <p className="mt-3 max-w-3xl text-[15.5px] leading-relaxed text-ink-soft">{t.intro}</p>
      </section>
      <section className="container-x grid gap-5 py-10 md:grid-cols-3">
        {[
          { icon: Banknote, to: financePathFor(c.category), h: lang === 'hi' ? 'लोन सहायता' : 'Finance help', p: lang === 'hi' ? 'बैंकों और फाइनेंस कंपनियों से लोन के आवेदन और दस्तावेज़ों में मदद। मंज़ूरी और शर्तें लेंडर तय करता है।' : 'Help applying with banks and finance companies, and with the documents. The lender decides approval and terms.' },
          { icon: RefreshCcw, to: '/contact?topic=sell', h: lang === 'hi' ? 'पुराना वाहन बेचें या एक्सचेंज करें' : 'Sell or exchange your vehicle', p: lang === 'hi' ? 'अपने पुराने वाहन के बारे में बताइए, हमारी टीम आपको कॉल करेगी।' : 'Tell us about your current vehicle and our team will call you.' },
          { icon: Wrench, to: `/service/${c.service}`, h: lang === 'hi' ? 'सर्विस और रिपेयर' : 'Service and repair', p: lang === 'hi' ? 'हमारे बावड़ीखेड़ा सर्विस सेंटर में सर्विस बुक करें।' : 'Book servicing at our Bawdikheda service centre.' },
        ].map(({ icon: I, to, h, p }) => (
          <Link key={to} to={to} className="card group flex gap-4 p-5 transition hover:-translate-y-0.5 hover:shadow-lift">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-navy-50 text-navy-800"><I size={19} /></span>
            <span><span className="block font-display text-[17px] font-semibold text-ink group-hover:text-navy-700">{h}</span><span className="mt-1 block text-[14px] leading-relaxed text-ink-soft">{p}</span></span>
          </Link>
        ))}
      </section>

      <nav aria-label={lang === 'hi' ? 'अन्य वाहन' : 'Other vehicles'} className="container-x pb-14">
        <h2 className="font-display text-[20px] font-semibold">{lang === 'hi' ? 'अन्य वाहन देखें' : 'Browse other vehicles'}</h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {others.map((x) => <li key={x.slug}><Link to={`/vehicles/${x.slug}`} className="inline-flex rounded-full border border-line bg-white px-4 py-2 text-[13.5px] font-medium text-navy-900 hover:border-gold-400">{lang === 'hi' ? x.hi.name : x.en.name}</Link></li>)}
          <li><Link to="/inventory" className="inline-flex rounded-full border border-line bg-white px-4 py-2 text-[13.5px] font-medium text-navy-900 hover:border-gold-400">{lang === 'hi' ? 'सभी नए और पुराने वाहन' : 'All new and used vehicles'}</Link></li>
        </ul>
      </nav>

      {FAQ_FOR_PAGE[`/vehicles/${c.slug}`] && <FaqBlock groups={FAQ_FOR_PAGE[`/vehicles/${c.slug}`]} />}
      <MobileCtaBar message={`Namaste, I am looking for ${t.name.toLowerCase()} at Lovewanshi Enterprises. ${SITE_URL}/vehicles/${c.slug}`} onEnquire={ask} />
      <Modal open={enquire} onClose={() => setEnquire(false)} title={lang === 'hi' ? 'पूछताछ भेजें' : 'Send an enquiry'} subtitle={t.name}><EnquiryForm compact onDone={() => undefined} /></Modal>
      <Modal open={!!financeFor} onClose={() => setFinanceFor(null)} title="Finance enquiry" subtitle={financeFor ? `${financeFor.brand} ${financeFor.model}` : ''} size="lg">{financeFor && <FinanceForm vehicle={financeFor} />}</Modal>
    </>
  );
}
