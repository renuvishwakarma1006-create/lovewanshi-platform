import { Link } from 'react-router-dom';
import { ArrowRight, Banknote, Clock, Coins, Cog, MapPin, MessageCircle, Phone, Tractor, Wrench } from 'lucide-react';
import SEO from '@/lib/seo-routes.json';
import { useI18n } from '@/i18n/I18nProvider';
import { useStore } from '@/store/AppStore';
import { Pic } from '@/components/site/Pic';
import { SplitHero } from '@/components/site/SplitHero';
import { waLink } from '@/components/site/WhatsAppButton';

/** What the business does: only services the website already offers. [icon, address, English, Hindi] */
const WORK = [
  [Tractor, '/inventory', ['Buying and selling vehicles', 'New and used tractors, cars, loading vehicles, JCB and construction equipment, harvesters and matadors. You can also ask us about selling or exchanging your old vehicle.'],
    ['वाहन खरीदना और बेचना', 'नए और पुराने ट्रैक्टर, कार, लोडिंग वाहन, जेसीबी और कंस्ट्रक्शन उपकरण, हार्वेस्टर और मेटाडोर। अपना पुराना वाहन बेचने या एक्सचेंज करने के बारे में भी पूछ सकते हैं।']],
  [Wrench, '/service', ['Service centre', 'Ask for a service or repair online, and follow your booking with its number.'], ['सर्विस सेंटर', 'सर्विस या रिपेयर के लिए ऑनलाइन अनुरोध करें और बुकिंग नंबर से उसकी स्थिति देखें।']],
  [Cog, '/parts', ['Spare parts', 'Tell us which part you need and for which vehicle. We check and call you back.'], ['स्पेयर पार्ट्स', 'बताइए कौन-सा पार्ट किस वाहन के लिए चाहिए। हम जाँच कर आपको कॉल करेंगे।']],
  [Banknote, '/finance', ['Help with vehicle finance', 'We help you send a finance enquiry to banks and finance companies. The lender decides the loan, the rate and the terms.'],
    ['वाहन लोन में मदद', 'हम बैंकों और फाइनेंस कंपनियों को आपकी लोन पूछताछ भेजने में मदद करते हैं। लोन, ब्याज दर और शर्तें लेंडर तय करता है।']],
  [Coins, '/gold-loan', ['Help with gold loans', 'We pass on your gold-loan enquiry. The lender values the gold and decides the loan.'], ['गोल्ड लोन में मदद', 'हम आपकी गोल्ड लोन पूछताछ आगे भेजते हैं। सोने का मूल्यांकन और लोन का फैसला लेंडर करता है।']],
] as const;

/** Who LOVEWANSHI is. Every statement here is already confirmed elsewhere on the website (seo-routes.json "site"). */
export default function About() {
  const { lang } = useI18n();
  const { state } = useStore();
  const hi = lang === 'hi'; const i = hi ? 1 : 0;
  const S = SEO.site;
  const phone = state.settings.phone || S.phone;
  const map = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${S.name}, ${S.street}, ${S.locality}, ${S.region}`)}`;
  return (
    <>
      <SplitHero eyebrow={hi ? 'हमारे बारे में' : 'About us'} title={hi ? 'बावड़ीखेड़ा में आपका वाहन डीलर' : 'Your vehicle dealer in Bawdikheda'}
        lead={hi ? 'एक ही जगह पर वाहन, सर्विस, स्पेयर पार्ट्स और लोन की पूछताछ में मदद।' : 'Vehicles, servicing, spare parts and help with finance enquiries, in one place.'}
        actions={<><Link to="/inventory" className="btn btn-md btn-gold">{hi ? 'वाहन देखें' : 'See our vehicles'}</Link><Link to="/contact" className="btn btn-md border border-white/40 text-white hover:bg-white/10">{hi ? 'संपर्क करें' : 'Contact us'}</Link></>}
        media={<Pic src="/images/showroom.webp" alt={hi ? 'लववंशी शोरूम' : 'Lovewanshi showroom'} className="absolute inset-0 h-full w-full object-cover" />} />
      <section className="container-x grid gap-10 py-12 lg:grid-cols-[1.5fr_1fr] lg:gap-16 lg:py-16">
        <div>
          <h2 className="text-3xl text-ink">{hi ? 'हम क्या करते हैं' : 'What we do'}</h2>
          <p className="mt-3 max-w-[65ch] text-base leading-relaxed text-ink-soft">{hi ? S.aboutHi : S.about}</p>
          <ul className="mt-8 border-t border-line" data-m="list">
            {WORK.map(([Icon, to, en, hiText]) => {
              const [name, text] = i ? hiText : en;
              return (
                <li key={to} className="border-b border-line">
                  <Link to={to} className="group flex items-start gap-4 py-5">
                    <Icon size={24} strokeWidth={1.6} className="mt-0.5 shrink-0 text-gold-700" aria-hidden />
                    <span className="min-w-0 flex-1"><span className="block text-lg font-semibold text-ink group-hover:text-navy-700">{name}</span><span className="mt-1 block text-base leading-relaxed text-ink-soft">{text}</span></span>
                    <ArrowRight size={18} className="mt-1 shrink-0 text-navy-700 transition-transform group-hover:translate-x-1" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="rounded-xl border border-line bg-surface-muted p-6">
            <h2 className="text-2xl text-ink">{hi ? 'हमसे मिलिए' : 'Visit us'}</h2>
            <ul className="mt-4 space-y-4 text-base text-ink-soft">
              <li className="flex gap-3"><MapPin size={18} className="mt-1 shrink-0 text-gold-700" aria-hidden /><span>{hi ? `${S.streetHi}, ${S.localityHi}, ${S.regionHi}` : `${S.street}, ${S.locality}, ${S.region}`}<br /><a href={map} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold text-navy-700 hover:underline">{hi ? 'गूगल मैप्स में खोजें' : 'Find us on Google Maps'}</a></span></li>
              <li className="flex gap-3"><Clock size={18} className="mt-1 shrink-0 text-gold-700" aria-hidden /><span>{hi ? S.hoursTextHi : S.hoursText}</span></li>
              <li className="flex gap-3"><Phone size={18} className="mt-1 shrink-0 text-gold-700" aria-hidden /><a href={`tel:${phone.replace(/\s/g, '')}`} className="font-semibold text-navy-900 hover:underline">{phone}</a></li>
            </ul>
            <div className="mt-6 grid grid-cols-2 gap-2">
              <a href={`tel:${phone.replace(/\s/g, '')}`} className="btn btn-md btn-navy"><Phone size={15} />{hi ? 'कॉल करें' : 'Call'}</a>
              <a href={waLink(state.settings.whatsapp || S.whatsapp)} target="_blank" rel="noreferrer" className="btn btn-md btn-outline"><MessageCircle size={15} />WhatsApp</a>
            </div>
          </div>
          <p className="mt-5 text-base"><Link to="/reviews" className="font-semibold text-navy-700 hover:underline">{hi ? 'ग्राहकों की समीक्षाएँ' : 'Customer reviews'} →</Link></p>
        </aside>
      </section>
    </>
  );
}
