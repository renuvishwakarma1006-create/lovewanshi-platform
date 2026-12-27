import { Link } from 'react-router-dom';
import { MessageCircle, Phone } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import { useStore } from '@/store/AppStore';
import { PageHero } from '@/components/site/SiteLayout';
import { FaqList } from '@/components/site/FaqList';
import { waLink } from '@/components/site/WhatsAppButton';
import { FAQ_GROUPS } from '@/lib/faqs.js';

/** All frequently asked questions, in English or Hindi (title, description and structured data come from seo-routes.json). */
export default function Faq() {
  const { lang } = useI18n();
  const { state } = useStore();
  const hi = lang === 'hi';
  return (
    <>
      <div className="border-b border-line/70 bg-white">
        <nav aria-label="Breadcrumb" className="container-x flex items-center gap-2 py-3 text-sm text-ink-faint">
          <Link to="/" className="hover:text-ink">{hi ? 'होम' : 'Home'}</Link>/<span className="text-ink">{hi ? 'अक्सर पूछे जाने वाले प्रश्न' : 'FAQ'}</span>
        </nav>
      </div>
      {/* fixed line break: the heading does not re-wrap when the web font arrives (layout shift) */}
      {/* phones: two lines, space kept for both; larger screens: one line that cannot wrap */}
      <PageHero eyebrow={hi ? 'मदद' : 'Help'} titleLines={typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches ? 2 : undefined} title={hi ? 'अक्सर पूछे जाने वाले प्रश्न' : <span data-no-translate className="sm:whitespace-nowrap"><span>Frequently asked</span><br className="sm:hidden" /> <span className="inline-block">questions</span></span>}
        sub={hi ? 'वाहन खरीदने-बेचने, लोन सहायता, गोल्ड लोन, सर्विस और दस्तावेज़ों के बारे में सीधे जवाब।' : 'Straight answers about buying and selling vehicles, finance help, gold loans, servicing and documents.'} />
      <section className="container-x grid gap-10 py-12 lg:grid-cols-[240px_1fr]">
        <nav aria-label={hi ? 'विषय' : 'Topics'} className="lg:sticky lg:top-28 lg:self-start">
          <ul data-m="list" className="flex flex-wrap gap-2 lg:flex-col">
            {FAQ_GROUPS.map((g) => <li key={g.id}><a href={`#${g.id}`} className="inline-flex rounded-md border border-line bg-white px-4 py-2 text-sm font-medium text-navy-900 hover:border-gold-400 lg:w-full lg:rounded-xl">{hi ? g.hi : g.en}</a></li>)}
          </ul>
        </nav>
        <div>
          <FaqList />
          <div data-m="up" className="mt-10 rounded-xl border border-line bg-surface-muted p-6">
            <h2 className="font-display text-xl font-semibold">{hi ? 'आपका प्रश्न यहाँ नहीं है?' : 'Didn’t find your question?'}</h2>
            <p className="mt-1.5 text-sm text-ink-soft">{hi ? 'हमें कॉल या व्हाट्सऐप करें, या संदेश भेजें।' : 'Call or WhatsApp us, or send a message.'}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <a href={`tel:${(state.settings.phone || '+917697272905').replace(/\s/g, '')}`} className="btn btn-md btn-navy"><Phone size={15} />{hi ? 'कॉल करें' : 'Call'}</a>
              <a href={waLink(state.settings.whatsapp || '917697272905')} target="_blank" rel="noreferrer" className="btn btn-md btn-outline"><MessageCircle size={15} />WhatsApp</a>
              <Link to="/contact" className="btn btn-md btn-outline">{hi ? 'संदेश भेजें' : 'Send a message'}</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
