import { useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Calculator, CheckCircle2, Coins, ShieldAlert, Wrench } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import { useStore } from '@/store/AppStore';
import { PageHero } from '@/components/site/SiteLayout';
import { MobileCtaBar } from '@/components/site/MobileCtaBar';
import { FinanceDocuments, FinanceSteps } from '@/components/site/FinanceSteps';
import { Card } from '@/components/ui';
import { FinanceForm } from '@/components/shared/Forms';
import { usePageLd, useSeo, SITE_URL } from '@/lib/seo';
import { FINANCE_PAGES } from '@/lib/finance-pages.js';
import { VEHICLE_CATEGORIES, inCategory } from '@/lib/vehicle-url.js';
import { DISCLAIMER, type FinCategory } from '@/services/financePartners';

/**
 * Finance help page for one kind of loan (/finance/tractor-loan, /finance/car-loan, /finance/jcb-loan,
 * /finance/used-vehicle-loan). It explains what LOVEWANSHI does (enquiry, documents, sending the application,
 * follow-up), shows the enquiry form for that kind of vehicle and links to the matching stock. No rates, fees,
 * amounts, eligibility rules, times or lender names (no lender partnership is confirmed yet).
 */
export default function FinanceTopic() {
  const { slug } = useParams();
  const pg = FINANCE_PAGES.find((x) => x.slug === slug);
  const { lang } = useI18n();
  const { state } = useStore();
  const formRef = useRef<HTMLDivElement>(null);
  const t = pg ? (lang === 'hi' ? pg.hi : pg.en) : null;
  const hiLang = lang === 'hi';
  const ld = usePageLd(pg ? {
    path: `/finance/${pg.slug}`, title: pg.en.h1, description: pg.en.description,
    crumbs: [['Vehicle finance', '/finance'], [pg.en.crumb]], hiCrumbs: [['वाहन लोन', '/finance'], [pg.hi.crumb]], hiTitle: pg.hi.h1, hiDescription: pg.hi.description,
    service: { name: `${pg.en.name} assistance`, serviceType: 'Loan application assistance (LOVEWANSHI is not a lender)' },
  } : null);
  useSeo({ skip: !pg, title: pg?.en.title ?? '', description: pg?.en.description ?? '', path: `/finance/${slug}`, hi: pg ? { title: pg.hi.title, description: pg.hi.description } : null, jsonLd: ld });
  if (!pg || !t) return null; // unknown page: the server answers 404 and the app shows its not-found page

  const stock = VEHICLE_CATEGORIES.filter((c) => pg.vehicles.includes(c.slug));
  const inStock = (slugName: string) => { const c = VEHICLE_CATEGORIES.find((x) => x.slug === slugName); return c ? state.vehicles.filter((v) => inCategory(c, v)).length : 0; };
  const others = FINANCE_PAGES.filter((x) => x.slug !== pg.slug);
  // long headings break before the last word on phones, so the web font arriving does not re-wrap them (layout shift)
  const words = t.h1.split(' ');
  const heading = !hiLang && t.h1.length > 18 && t.h1.length <= 28
    ? <span data-no-translate><span className="font-soft-serif text-navy-900/85">{words.slice(0, -1).join(' ')}</span><br className="sm:hidden" /> <span className="relative inline-block font-elegant text-navy-900">{words[words.length - 1]}</span></span>
    : t.h1;
  const toForm = () => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const hi = lang === 'hi';
  return (
    <>
      <div className="border-b border-[#eef0f4] bg-white">
        <nav aria-label="Breadcrumb" className="container-x flex items-center gap-2 py-3 text-[13px] text-ink-faint">
          <Link to="/" className="hover:text-ink">{hi ? 'होम' : 'Home'}</Link>/<Link to="/finance" className="hover:text-ink">{hi ? 'वाहन लोन' : 'Vehicle finance'}</Link>/<span className="text-ink">{t.crumb}</span>
        </nav>
      </div>
      <PageHero eyebrow={hi ? 'लोन सहायता · बावड़ीखेड़ा, मध्य प्रदेश' : 'Finance help · Bawdikheda, Madhya Pradesh'} titleLines={t.h1.length > 18 ? 2 : undefined} title={heading} sub={hi ? 'लेंडर ही मंज़ूरी, ब्याज दर और शर्तें तय करता है।' : 'The lender decides approval, the interest rate and the terms.'}>
        <div className="mt-7 hidden flex-wrap gap-3 sm:flex">
          <button type="button" onClick={toForm} className="btn btn-lg btn-navy">{hi ? 'लोन पूछताछ भेजें' : 'Send a finance enquiry'}</button>
          <Link to="/finance#emi" className="btn btn-lg btn-outline"><Calculator size={16} />{hi ? 'ईएमआई का उदाहरण' : 'EMI example'}</Link>
        </div>
      </PageHero>

      <section className="container-x grid gap-8 py-12 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <h2 className="font-display text-[24px] font-semibold">{hi ? 'हम किसमें मदद करते हैं' : 'What we help with'}</h2>
          <p className="mt-3 text-[15.5px] leading-relaxed text-ink-soft">{t.intro}</p>
          <ul className="mt-5 space-y-2.5">
            {t.points.map((p) => <li key={p} className="flex items-start gap-2.5 text-[15px]"><CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" />{p}</li>)}
          </ul>
        </div>
        <Card>
          <h2 className="flex items-center gap-2 font-display text-[19px] font-semibold"><ShieldAlert size={18} className="text-gold-700" />{hi ? 'ज़रूरी जानकारी' : 'Please note'}</h2>
          <ul className="mt-3 space-y-2 text-[14px] leading-relaxed text-ink-soft">
            {(hi
              ? ['लववंशी लेंडर नहीं है। हम आपकी पूछताछ और दस्तावेज़ों में मदद करते हैं।', 'लोन की मंज़ूरी, राशि, ब्याज दर, शुल्क और अवधि केवल बैंक या फाइनेंस कंपनी तय करती है।', 'हम मंज़ूरी, किसी तय ब्याज दर या समय का वादा नहीं करते।', 'ईएमआई कैलकुलेटर सिर्फ़ एक उदाहरण है, लेंडर का कोटेशन नहीं।']
              : ['LOVEWANSHI is not a lender. We help with your enquiry and the documents.', 'Approval, the loan amount, the interest rate, fees and tenure are decided only by the bank or finance company.', 'We do not promise approval, a fixed rate or a timeline.', 'The EMI calculator shows an example only, not a lender’s quote.']
            ).map((x) => <li key={x} className="flex items-start gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-500" aria-hidden />{x}</li>)}
          </ul>
        </Card>
      </section>

      <section className="bg-surface-muted py-12">
        <div className="container-x">
          <h2 className="font-display text-[24px] font-semibold">{hi ? 'लोन पूछताछ कैसे काम करती है' : 'How a finance enquiry works'}</h2>
          <div className="mt-5"><FinanceSteps /></div>
          <div className="mt-6"><FinanceDocuments /></div>
        </div>
      </section>

      <section ref={formRef} id="apply" className="container-x grid scroll-mt-24 gap-8 py-12 lg:grid-cols-[1.4fr_1fr]">
        <Card title={hi ? `${t.name} — पूछताछ` : `${t.name} enquiry`} subtitle={hi ? 'लगभग 2 मिनट · यह पूछताछ है, लोन आवेदन नहीं' : 'Takes about 2 minutes · this is an enquiry, not a loan application'}>
          <FinanceForm category={(pg.category ?? 'tractor') as FinCategory} condition={pg.condition ?? undefined} />
        </Card>
        <div className="space-y-5">
          {stock.length > 0 && (
            <Card title={hi ? 'हमारे स्टॉक में वाहन' : 'Vehicles in our stock'}>
              <ul className="space-y-2">
                {stock.map((c) => <li key={c.slug}><Link to={`/vehicles/${c.slug}`} className="flex items-center justify-between rounded-xl border border-line px-4 py-3 text-[14.5px] font-medium text-navy-900 hover:border-gold-400">{hi ? c.hi.name : c.en.name}<span className="text-[12.5px] text-ink-faint">{inStock(c.slug)} {hi ? 'उपलब्ध' : 'in stock'}</span></Link></li>)}
              </ul>
            </Card>
          )}
          <Card title={hi ? 'यह भी देखें' : 'Also useful'}>
            <ul className="space-y-2 text-[14.5px]">
              <li><Link to="/finance#emi" className="flex items-center gap-2 text-navy-800 hover:underline"><Calculator size={15} />{hi ? 'ईएमआई का उदाहरण देखें' : 'See an EMI example'}</Link></li>
              <li><Link to="/gold-loan" className="flex items-center gap-2 text-navy-800 hover:underline"><Coins size={15} />{hi ? 'गोल्ड लोन सहायता' : 'Gold loan assistance'}</Link></li>
              {pg.service && <li><Link to={`/service/${pg.service}`} className="flex items-center gap-2 text-navy-800 hover:underline"><Wrench size={15} />{hi ? 'सर्विस और रिपेयर' : 'Service and repair'}</Link></li>}
              {others.map((o) => <li key={o.slug}><Link to={`/finance/${o.slug}`} className="text-navy-800 hover:underline">{hi ? o.hi.h1 : o.en.h1}</Link></li>)}
            </ul>
          </Card>
        </div>
      </section>
      <div className="container-x pb-14"><p className="rounded-2xl border border-line bg-white p-4 text-[12.5px] leading-relaxed text-ink-soft">{DISCLAIMER}</p></div>

      <MobileCtaBar message={`Namaste, I would like help with a ${t.name.toLowerCase()} enquiry. ${SITE_URL}/finance/${pg.slug}`} onEnquire={toForm} />
    </>
  );
}
