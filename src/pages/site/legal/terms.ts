import type { LegalDoc, LegalSection } from '@/components/site/LegalPage';

/** Date of the last change to the text below. */
export const TERMS_UPDATED = '2026-12-29';

export const TERMS_DOC: Record<'en' | 'hi', LegalDoc> = {
  en: {
    eyebrow: 'Terms', title: 'Terms and conditions', sub: 'The terms for using this website, in plain words.', other: ['/privacy', 'Privacy policy'],
    short: [
      'Sending a form is an enquiry. It does not buy, book or reserve a vehicle.',
      'Prices and details can change. See the vehicle and its papers before you decide.',
      'This website does not take payments. Ask for a written receipt for any money you pay.',
      'We are not a lender. The bank or finance company decides every loan.',
    ],
  },
  hi: {
    eyebrow: 'नियम', title: 'नियम और शर्तें', sub: 'इस वेबसाइट के उपयोग की शर्तें, सरल शब्दों में।', other: ['/privacy', 'गोपनीयता नीति'],
    short: [
      'फॉर्म भेजना केवल पूछताछ है। इससे वाहन न खरीदा जाता है, न बुक या आरक्षित होता है।',
      'कीमत और जानकारी बदल सकती है। फैसला करने से पहले वाहन और उसके कागज़ात देखें।',
      'यह वेबसाइट भुगतान नहीं लेती। आप जो भी पैसा दें, उसकी लिखित रसीद लें।',
      'हम लोन देने वाली कंपनी नहीं हैं। हर लोन का फैसला बैंक या फाइनेंस कंपनी करती है।',
    ],
  },
};

/** Describes how this website works. It does not set refund periods, warranties or charges: those are the owner's to decide. */
export const TERMS: LegalSection[] = [
  { id: 'using', en: { h: 'Using this website', body: [
    'This website belongs to LOVEWANSHI ENTERPRISES AND AUTO DEALER (“we”, “us”), Main Pachore Road, Bawdikheda, Madhya Pradesh, India.',
    'By using it you accept these terms. If you do not agree with them, please do not use the website. You can still call or visit us.',
    'If you are under 18, please ask a parent or guardian to contact us for you.'] },
  hi: { h: 'इस वेबसाइट का उपयोग', body: [
    'यह वेबसाइट लववंशी एंटरप्राइजेज एंड ऑटो डीलर (“हम”), मेन पचोर रोड, बावड़ीखेड़ा, मध्य प्रदेश, भारत की है।',
    'इसका उपयोग करके आप इन शर्तों को स्वीकार करते हैं। यदि आप सहमत नहीं हैं, तो कृपया वेबसाइट का उपयोग न करें। आप हमें कॉल कर सकते हैं या मिलने आ सकते हैं।',
    'यदि आपकी उम्र 18 वर्ष से कम है, तो कृपया अपने माता-पिता या अभिभावक से हमसे संपर्क करने को कहें।'] } },
  { id: 'listings', en: { h: 'Vehicle listings and prices', body: [
    'We try to keep photos, details, prices and availability correct, but they can change or contain mistakes. A listing is an invitation to enquire, not a final offer.',
    'The price shown is the asking price. Please ask us what it includes, for example registration, insurance, transfer or accessories.'] },
  hi: { h: 'वाहन सूची और कीमतें', body: [
    'हम फोटो, जानकारी, कीमत और उपलब्धता सही रखने की कोशिश करते हैं, लेकिन ये बदल सकती हैं या इनमें गलती हो सकती है। सूची पूछताछ का निमंत्रण है, अंतिम प्रस्ताव नहीं।',
    'दिखाई गई कीमत माँगी गई कीमत है। कृपया पूछ लें कि इसमें क्या शामिल है, जैसे रजिस्ट्रेशन, बीमा, ट्रांसफर या एक्सेसरीज़।'] } },
  { id: 'buying', en: { h: 'Buying a vehicle', body: [
    'A purchase is agreed directly with us, not on this website. Before you decide, please:',
    ['see the vehicle, and have a mechanic you trust check it if you wish', 'check the registration certificate, insurance, and any loan, tax or challan still due', 'confirm the final price with us'],
    'The price, papers, delivery and any warranty are what is written in your sale documents. If you pay an advance, ask us to write on the receipt when it can be returned.',
    'After a sale, the ownership must be transferred at the transport office (RTO). Please sign and submit the transfer papers without delay.'] },
  hi: { h: 'वाहन खरीदना', body: [
    'खरीद सीधे हमसे तय होती है, इस वेबसाइट पर नहीं। फैसला करने से पहले कृपया:',
    ['वाहन देखें, और चाहें तो अपने भरोसे के मैकेनिक से जाँच कराएँ', 'रजिस्ट्रेशन प्रमाणपत्र (आरसी), बीमा, और बकाया लोन, टैक्स या चालान जाँचें', 'अंतिम कीमत हमसे पक्की करें'],
    'कीमत, कागज़ात, डिलीवरी और कोई भी वारंटी वही होती है जो आपके बिक्री दस्तावेज़ों में लिखी हो। यदि आप एडवांस देते हैं, तो रसीद पर लिखवा लें कि वह कब वापस हो सकता है।',
    'बिक्री के बाद परिवहन कार्यालय (आरटीओ) में मालिकाना हक ट्रांसफर कराना ज़रूरी है। कृपया ट्रांसफर के कागज़ात पर बिना देरी हस्ताक्षर करें और उन्हें जमा करें।'] } },
  { id: 'selling', en: { h: 'Selling or exchanging your vehicle', body: [
    'Offer us only a vehicle that you own or have permission to sell. Tell us honestly about its condition, accidents, ownership and any loan on it.',
    'A value given on the phone or by message is an estimate. The final value is agreed after the vehicle and its papers have been seen.'] },
  hi: { h: 'अपना वाहन बेचना या एक्सचेंज करना', body: [
    'हमें केवल वही वाहन दिखाएँ जो आपका हो या जिसे बेचने की आपको अनुमति हो। उसकी हालत, दुर्घटना, मालिक और उस पर चल रहे लोन के बारे में सच बताएँ।',
    'फोन या मैसेज पर बताई गई कीमत केवल अनुमान है। अंतिम कीमत वाहन और कागज़ात देखने के बाद तय होती है।'] } },
  { id: 'service', en: { h: 'Service bookings and spare parts', body: [
    'A service booking or a part request is a request until our team confirms it. The date and the cost depend on the vehicle, the work and the parts needed.',
    'Please ask for an estimate before the work starts, and take your valuables out of the vehicle before you leave it with us.'] },
  hi: { h: 'सर्विस बुकिंग और स्पेयर पार्ट्स', body: [
    'सर्विस बुकिंग या पार्ट की माँग तब तक केवल अनुरोध है जब तक हमारी टीम उसकी पुष्टि न करे। तारीख और खर्च वाहन, काम और ज़रूरी पार्ट्स पर निर्भर करते हैं।',
    'कृपया काम शुरू होने से पहले अनुमानित खर्च पूछ लें, और वाहन हमारे पास छोड़ने से पहले अपना कीमती सामान निकाल लें।'] } },
  { id: 'finance', en: { h: 'Vehicle finance and gold loans', body: [
    'We are not a bank or a finance company and we do not lend money. We help you send an enquiry.',
    'The bank or finance company decides whether to give a loan, how much, at what rate and on what terms. For a gold loan, it also values the gold. Read its agreement and charges before you sign, because that agreement applies to your loan.',
    'The EMI figures on this website are examples to help you plan. They are not an offer.'] },
  hi: { h: 'वाहन लोन और गोल्ड लोन', body: [
    'हम बैंक या फाइनेंस कंपनी नहीं हैं और पैसा उधार नहीं देते। हम पूछताछ भेजने में आपकी मदद करते हैं।',
    'लोन देना है या नहीं, कितना, किस दर पर और किन शर्तों पर, यह बैंक या फाइनेंस कंपनी तय करती है। गोल्ड लोन में सोने का मूल्यांकन भी वही करती है। हस्ताक्षर करने से पहले उसका समझौता और शुल्क पढ़ें, क्योंकि आपके लोन पर वही समझौता लागू होता है।',
    'इस वेबसाइट पर दिखाई गई ईएमआई योजना बनाने के लिए उदाहरण है, कोई प्रस्ताव नहीं।'] } },
  { id: 'payments', en: { h: 'Payments and staying safe', body: [
    'This website does not take payments. Before you pay anyone in our name, call the number shown on this website to confirm, and always take a written receipt.',
    'Never share a password, OTP, card number or bank PIN with anyone, even if they say they are calling from LOVEWANSHI.'] },
  hi: { h: 'भुगतान और सुरक्षा', body: [
    'यह वेबसाइट भुगतान नहीं लेती। हमारे नाम पर किसी को पैसा देने से पहले इस वेबसाइट पर दिए नंबर पर कॉल करके पुष्टि करें, और हमेशा लिखित रसीद लें।',
    'पासवर्ड, ओटीपी, कार्ड नंबर या बैंक पिन कभी किसी को न बताएँ, चाहे वह कहे कि वह लववंशी से बोल रहा है।'] } },
  { id: 'information', en: { h: 'The information you give us', body: [
    'Please give correct details, and only your own or those of someone who has agreed. Do not send false enquiries, harmful files or anything unlawful.'] },
  hi: { h: 'आपकी दी गई जानकारी', body: [
    'कृपया सही जानकारी दें, और केवल अपनी या उस व्यक्ति की जिसने सहमति दी हो। झूठी पूछताछ, हानिकारक फ़ाइलें या कोई गैरकानूनी सामग्री न भेजें।'] } },
  { id: 'account', en: { h: 'Your account', body: [
    'Keep your password to yourself and tell us if someone else has used your account. We may close an account that is misused. You can ask us to close your account at any time.'] },
  hi: { h: 'आपका खाता', body: [
    'अपना पासवर्ड किसी को न बताएँ, और यदि किसी और ने आपका खाता इस्तेमाल किया हो तो हमें बताएँ। गलत उपयोग होने पर हम खाता बंद कर सकते हैं। आप कभी भी हमसे अपना खाता बंद करने को कह सकते हैं।'] } },
  { id: 'reviews', en: { h: 'Reviews', body: [
    'Write about your own experience, truthfully and politely. We check reviews before they appear and may leave out those that are false, abusive or show personal details.',
    'Your review appears with the name and place you enter.'] },
  hi: { h: 'समीक्षाएँ', body: [
    'अपने अनुभव के बारे में सच और शालीनता से लिखें। समीक्षाएँ दिखने से पहले हम उन्हें जाँचते हैं, और झूठी, अपमानजनक या निजी जानकारी वाली समीक्षाएँ हटा सकते हैं।',
    'आपकी समीक्षा आपके लिखे नाम और स्थान के साथ दिखती है।'] } },
  { id: 'fair-use', en: { h: 'Fair use of this website', body: [
    'Please do not try to break into this website, slow it down, collect its data automatically, or copy its photos and text for another business without our permission.'] },
  hi: { h: 'वेबसाइट का सही उपयोग', body: [
    'कृपया इस वेबसाइट में सेंध लगाने, इसे धीमा करने या इसका डेटा अपने आप इकट्ठा करने की कोशिश न करें, और हमारी अनुमति के बिना इसके फोटो और लेख किसी दूसरे व्यवसाय के लिए न लें।'] } },
  { id: 'names', en: { h: 'Names, pictures and other websites', body: [
    'Brand and lender names and logos belong to their owners. They are used to describe vehicles, services and events. They do not mean that the company recommends us, unless we say so clearly.',
    'Some pictures on this website are illustrations. Other websites we link to have their own terms.'] },
  hi: { h: 'नाम, चित्र और दूसरी वेबसाइटें', body: [
    'ब्रांड और लेंडर के नाम व लोगो उनके मालिकों के हैं। वे वाहनों, सेवाओं और कार्यक्रमों का वर्णन करने के लिए हैं। जब तक हम साफ़ न लिखें, इनका यह मतलब नहीं कि वह कंपनी हमारी सिफ़ारिश करती है।',
    'इस वेबसाइट के कुछ चित्र केवल दर्शाने के लिए हैं। जिन दूसरी वेबसाइटों के लिंक हम देते हैं, उनकी अपनी शर्तें हैं।'] } },
  { id: 'responsibility', en: { h: 'Our responsibility', body: [
    'We work to keep this website correct and available, but we cannot promise that it will always be free of mistakes or interruptions. Please confirm important details with us before you act on them.',
    'As far as the law allows, we are not responsible for a loss that comes only from relying on website information that was not confirmed with us, or from the decision of a lender or another company.',
    'Nothing on this page takes away the rights that Indian law gives you as a consumer.'] },
  hi: { h: 'हमारी ज़िम्मेदारी', body: [
    'हम इस वेबसाइट को सही और चालू रखने की कोशिश करते हैं, लेकिन यह वादा नहीं कर सकते कि इसमें कभी गलती या रुकावट नहीं होगी। ज़रूरी जानकारी पर कदम उठाने से पहले हमसे पुष्टि करें।',
    'कानून की अनुमति की सीमा तक, हम ऐसे नुकसान के लिए ज़िम्मेदार नहीं हैं जो केवल वेबसाइट की उस जानकारी पर भरोसा करने से हो जिसकी हमसे पुष्टि नहीं की गई, या जो किसी लेंडर या दूसरी कंपनी के फैसले से हो।',
    'इस पेज की कोई भी बात उपभोक्ता के रूप में भारतीय कानून से मिले आपके अधिकार कम नहीं करती।'] } },
  { id: 'complaints', en: { h: 'Complaints and the law', body: [
    'If something is wrong, please call or write to us first, so that we can try to put it right. These terms follow the laws of India.'] },
  hi: { h: 'शिकायत और कानून', body: [
    'कुछ गलत हो, तो कृपया पहले हमें कॉल करें या लिखें, ताकि हम उसे ठीक करने की कोशिश कर सकें। इन शर्तों पर भारत के कानून लागू होते हैं।'] } },
  { id: 'changes', en: { h: 'Changes to these terms', body: ['We may change these terms. The date of the last change is shown at the top of this page.'] },
  hi: { h: 'शर्तों में बदलाव', body: ['हम इन शर्तों को बदल सकते हैं। आख़िरी बदलाव की तारीख इस पेज में सबसे ऊपर दी गई है।'] } },
];
