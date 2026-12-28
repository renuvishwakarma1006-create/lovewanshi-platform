import { Link } from 'react-router-dom';
import SEO from '@/lib/seo-routes.json';
import { useI18n } from '@/i18n/I18nProvider';
import { PageHero } from '@/components/site/SiteLayout';
import { fmtDate } from '@/lib/date';

/** Date of the last change to the text below. */
const UPDATED = '2026-12-28';

/** [English heading, English text, Hindi heading, Hindi text]. Describes how this website works; owner to review with their adviser. */
const TERMS: [string, string, string, string][] = [
  ['Using this website', 'This website belongs to LOVEWANSHI ENTERPRISES AND AUTO DEALER, Main Pachore Road, Bawdikheda, Madhya Pradesh. By using it you accept these terms. If you do not agree with them, please do not use the website; you can still call or visit us.',
    'इस वेबसाइट का उपयोग', 'यह वेबसाइट लववंशी एंटरप्राइजेज एंड ऑटो डीलर, मेन पचोर रोड, बावड़ीखेड़ा, मध्य प्रदेश की है। इसका उपयोग करके आप इन शर्तों को स्वीकार करते हैं। यदि आप सहमत नहीं हैं, तो कृपया वेबसाइट का उपयोग न करें; आप हमें कॉल कर सकते हैं या मिलने आ सकते हैं।'],
  ['Vehicle listings and prices', 'We try to keep photos, details, prices and availability correct, but they can change or contain mistakes. A listing is an invitation to enquire, not a final offer. Please see the vehicle, check its papers and confirm the price with us before you decide.',
    'वाहन सूची और कीमतें', 'हम फोटो, जानकारी, कीमत और उपलब्धता सही रखने की कोशिश करते हैं, लेकिन ये बदल सकती हैं या इनमें गलती हो सकती है। सूची पूछताछ का निमंत्रण है, अंतिम प्रस्ताव नहीं। फैसला करने से पहले वाहन देखें, उसके कागज़ात जाँचें और कीमत हमसे पक्की करें।'],
  ['Enquiries', 'Sending a form does not buy or reserve a vehicle. This website does not take payments. A purchase is agreed directly with us, and its price, papers, delivery and any warranty are what is written in your sale documents.',
    'पूछताछ', 'फॉर्म भेजने से वाहन न खरीदा जाता है, न आरक्षित होता है। यह वेबसाइट भुगतान नहीं लेती। खरीद सीधे हमसे तय होती है, और कीमत, कागज़ात, डिलीवरी और कोई भी वारंटी वही होती है जो आपके बिक्री दस्तावेज़ों में लिखी हो।'],
  ['Service bookings and spare parts', 'A service booking or a part request is a request until our team confirms it. The date and the cost depend on the vehicle, the work and the parts needed.',
    'सर्विस बुकिंग और स्पेयर पार्ट्स', 'सर्विस बुकिंग या पार्ट की माँग तब तक केवल अनुरोध है जब तक हमारी टीम उसकी पुष्टि न करे। तारीख और खर्च वाहन, काम और ज़रूरी पार्ट्स पर निर्भर करते हैं।'],
  ['Vehicle finance and gold loans', 'We are not a bank or a finance company and we do not lend money. We help you send an enquiry. The bank or finance company decides whether to give a loan, how much, at what rate and on what terms, and its own agreement applies. The EMI figures on this website are examples to help you plan.',
    'वाहन लोन और गोल्ड लोन', 'हम बैंक या फाइनेंस कंपनी नहीं हैं और पैसा उधार नहीं देते। हम पूछताछ भेजने में मदद करते हैं। लोन देना है या नहीं, कितना, किस दर पर और किन शर्तों पर, यह बैंक या फाइनेंस कंपनी तय करती है और उसका अपना समझौता लागू होता है। वेबसाइट पर दिखाई गई ईएमआई योजना बनाने के लिए उदाहरण हैं।'],
  ['The information you give us', 'Please give correct details and only your own, or those of someone who has agreed. Do not send false enquiries, harmful files or anything unlawful.',
    'आपकी दी गई जानकारी', 'कृपया सही जानकारी दें, और केवल अपनी या उस व्यक्ति की जिसने सहमति दी हो। झूठी पूछताछ, हानिकारक फ़ाइलें या कोई गैरकानूनी सामग्री न भेजें।'],
  ['Your account', 'Keep your password to yourself and tell us if someone else has used your account. We may close an account that is misused.',
    'आपका खाता', 'अपना पासवर्ड किसी को न बताएँ, और यदि किसी और ने आपका खाता इस्तेमाल किया हो तो हमें बताएँ। गलत उपयोग होने पर हम खाता बंद कर सकते हैं।'],
  ['Reviews', 'Write about your own experience, truthfully and politely. We check reviews before they appear and may leave out those that are false, abusive or show personal details.',
    'समीक्षाएँ', 'अपने अनुभव के बारे में सच और शालीनता से लिखें। समीक्षाएँ दिखने से पहले हम उन्हें जाँचते हैं, और झूठी, अपमानजनक या निजी जानकारी वाली समीक्षाएँ हटा सकते हैं।'],
  ['Names, pictures and other websites', 'Brand and lender names belong to their owners and are used only to describe vehicles and services. Some pictures on this website are illustrations. Other websites we link to have their own terms.',
    'नाम, चित्र और दूसरी वेबसाइटें', 'ब्रांड और लेंडर के नाम उनके मालिकों के हैं और केवल वाहनों व सेवाओं का वर्णन करने के लिए हैं। इस वेबसाइट के कुछ चित्र केवल दर्शाने के लिए हैं। जिन दूसरी वेबसाइटों के लिंक हम देते हैं, उनकी अपनी शर्तें हैं।'],
  ['Changes', 'We may change these terms. The date of the last change is shown below.', 'बदलाव', 'हम इन शर्तों को बदल सकते हैं। आख़िरी बदलाव की तारीख नीचे दी गई है।'],
];

export default function Terms() {
  const { lang } = useI18n();
  const hi = lang === 'hi';
  const link = 'text-navy-700 underline';
  return (
    <>
      <PageHero eyebrow={hi ? 'नियम' : 'Terms'} title={hi ? 'नियम और शर्तें' : 'Terms and conditions'} sub={hi ? 'इस वेबसाइट के उपयोग की शर्तें, सरल शब्दों में।' : 'The terms for using this website, in plain words.'} />
      <article className="container-x max-w-3xl space-y-6 py-12 text-base leading-relaxed text-ink-soft" data-no-translate>
        {TERMS.map(([h, p, hHi, pHi]) => <section key={h}><h2 className="text-2xl text-ink">{hi ? hHi : h}</h2><p className="mt-2">{hi ? pHi : p}</p></section>)}
        <section><h2 className="text-2xl text-ink">{hi ? 'गोपनीयता और संपर्क' : 'Privacy and contact'}</h2>
          <p className="mt-2">{hi
            ? <>हम आपकी जानकारी का उपयोग कैसे करते हैं, यह <Link to="/privacy" className={link}>गोपनीयता नीति</Link> में लिखा है। किसी भी प्रश्न के लिए <a href={`tel:${SEO.site.phone.replace(/\s/g, '')}`} className={link}>{SEO.site.phone}</a> पर कॉल करें या <Link to="/contact" className={link}>संपर्क पेज</Link> देखें।</>
            : <>How we use your information is described in our <Link to="/privacy" className={link}>privacy policy</Link>. For any question, call <a href={`tel:${SEO.site.phone.replace(/\s/g, '')}`} className={link}>{SEO.site.phone}</a> or see our <Link to="/contact" className={link}>contact page</Link>.</>}</p></section>
        <p className="text-sm text-ink-faint">{hi ? 'आख़िरी बदलाव:' : 'Last updated:'} {fmtDate(UPDATED, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}</p>
      </article>
    </>
  );
}
