// Finance help pages (/finance/<slug>): one source for the app, the build (scripts/seo-build.mjs), the server
// status check (middleware.js) and the tests. Plain JavaScript so Node and the middleware can use it directly.
//
// Content rules (Stage E, docs/SEO_IMPLEMENTATION_REPORT.md):
//  - only what LOVEWANSHI actually does: take the enquiry, explain the lender's document list, send the
//    application to a bank or finance company, follow up. LOVEWANSHI is not a lender.
//  - no interest rates, fees, loan amounts, eligibility rules, turnaround times or approval promises
//  - no lender names unless the owner has confirmed the partnership (none today)
// The finance enquiry form accepts these vehicle kinds (tractor, car, jcb, and used vehicles of every kind),
// so each page matches a real option of the existing form.

export const FINANCE_PAGES = [
  { slug: 'tractor-loan', category: 'tractor', condition: null, vehicles: ['tractors', 'used-tractors', 'new-tractors'], service: 'tractors',
    en: { name: 'Tractor loan', crumb: 'Tractor loan', title: 'Tractor Loan Help in Bawdikheda – New & Used Tractor Finance',
      h1: 'Tractor loan help',
      description: 'Help applying for a new or used tractor loan with banks and finance companies, from LOVEWANSHI in Bawdikheda (MP). The lender decides approval, rate and terms.',
      intro: 'Buying a tractor from our Bawdikheda showroom, or a new one through us? Our finance desk helps you send a tractor loan enquiry to a bank or finance company, explains the documents the lender asks for and follows up with you until the lender decides.',
      points: ['Loan enquiry for new and used tractors in our stock', 'Help preparing the documents the lender asks for', 'Your enquiry sent to a bank or finance company that offers tractor loans', 'Follow-up calls until the lender gives its decision'] },
    hi: { name: 'ट्रैक्टर लोन', crumb: 'ट्रैक्टर लोन', title: 'ट्रैक्टर लोन सहायता, बावड़ीखेड़ा – नए और पुराने ट्रैक्टर फाइनेंस',
      h1: 'ट्रैक्टर लोन सहायता',
      description: 'लववंशी, बावड़ीखेड़ा (म.प्र.) से बैंकों और फाइनेंस कंपनियों में नए या पुराने ट्रैक्टर लोन के आवेदन में मदद। मंज़ूरी, ब्याज दर और शर्तें लेंडर तय करता है।',
      intro: 'हमारे बावड़ीखेड़ा शोरूम से ट्रैक्टर खरीद रहे हैं, या हमारे ज़रिए नया ट्रैक्टर? हमारा फाइनेंस डेस्क बैंक या फाइनेंस कंपनी को ट्रैक्टर लोन की पूछताछ भेजने में मदद करता है, लेंडर के मांगे दस्तावेज़ समझाता है और लेंडर के फ़ैसले तक आपसे संपर्क में रहता है।',
      points: ['हमारे स्टॉक के नए और पुराने ट्रैक्टरों के लिए लोन पूछताछ', 'लेंडर के मांगे दस्तावेज़ तैयार करने में मदद', 'ट्रैक्टर लोन देने वाले बैंक या फाइनेंस कंपनी को आपकी पूछताछ', 'लेंडर के फ़ैसले तक फ़ॉलो-अप कॉल'] } },
  { slug: 'car-loan', category: 'car', condition: null, vehicles: ['cars', 'used-cars'], service: 'cars',
    en: { name: 'Car loan', crumb: 'Car loan', title: 'Car Loan Help in Bawdikheda – New & Used Car Finance',
      h1: 'Car loan help',
      description: 'Help applying for a new or used car loan with banks and finance companies, from LOVEWANSHI in Bawdikheda (MP). The lender decides approval, rate and terms.',
      intro: 'Our finance desk helps you send a car loan enquiry for a car, SUV or other four-wheeler from our showroom to a bank or finance company, explains the documents the lender asks for and follows up until the lender decides.',
      points: ['Loan enquiry for new and used cars, SUVs and four-wheelers in our stock', 'Help preparing the documents the lender asks for', 'Your enquiry sent to a bank or finance company that offers car loans', 'Follow-up calls until the lender gives its decision'] },
    hi: { name: 'कार लोन', crumb: 'कार लोन', title: 'बावड़ीखेड़ा में कार लोन सहायता – नई और पुरानी कार फाइनेंस',
      h1: 'कार लोन सहायता',
      description: 'लववंशी, बावड़ीखेड़ा (म.प्र.) से बैंकों और फाइनेंस कंपनियों में नई या पुरानी कार लोन के आवेदन में मदद। मंज़ूरी, ब्याज दर और शर्तें लेंडर तय करता है।',
      intro: 'हमारा फाइनेंस डेस्क हमारे शोरूम की कार, एसयूवी या फोर-व्हीलर के लिए बैंक या फाइनेंस कंपनी को कार लोन की पूछताछ भेजने में मदद करता है, लेंडर के मांगे दस्तावेज़ समझाता है और लेंडर के फ़ैसले तक संपर्क में रहता है।',
      points: ['हमारे स्टॉक की नई और पुरानी कार, एसयूवी और फोर-व्हीलर के लिए लोन पूछताछ', 'लेंडर के मांगे दस्तावेज़ तैयार करने में मदद', 'कार लोन देने वाले बैंक या फाइनेंस कंपनी को आपकी पूछताछ', 'लेंडर के फ़ैसले तक फ़ॉलो-अप कॉल'] } },
  { slug: 'jcb-loan', category: 'jcb', condition: null, vehicles: ['jcb'], service: 'jcb',
    en: { name: 'JCB & construction equipment loan', crumb: 'JCB loan', title: 'JCB & Construction Equipment Loan Help, Bawdikheda',
      h1: 'JCB and construction equipment loan help',
      description: 'Help applying for a JCB, backhoe loader or construction equipment loan with banks and finance companies, from LOVEWANSHI in Bawdikheda (MP). The lender decides.',
      intro: 'Our finance desk helps you send a loan enquiry for a JCB backhoe loader or other construction equipment to a bank or finance company, explains the documents the lender asks for and follows up until the lender decides.',
      points: ['Loan enquiry for new and used JCB and construction equipment in our stock', 'Help preparing the documents the lender asks for, including business documents if required', 'Your enquiry sent to a bank or finance company that offers equipment loans', 'Follow-up calls until the lender gives its decision'] },
    hi: { name: 'जेसीबी और कंस्ट्रक्शन उपकरण लोन', crumb: 'जेसीबी लोन', title: 'जेसीबी और कंस्ट्रक्शन उपकरण लोन सहायता, बावड़ीखेड़ा',
      h1: 'जेसीबी और कंस्ट्रक्शन उपकरण लोन सहायता',
      description: 'लववंशी, बावड़ीखेड़ा (म.प्र.) से बैंकों और फाइनेंस कंपनियों में जेसीबी, बैकहो लोडर या कंस्ट्रक्शन उपकरण लोन के आवेदन में मदद। फ़ैसला लेंडर करता है।',
      intro: 'हमारा फाइनेंस डेस्क जेसीबी बैकहो लोडर या अन्य कंस्ट्रक्शन उपकरण के लिए बैंक या फाइनेंस कंपनी को लोन पूछताछ भेजने में मदद करता है, लेंडर के मांगे दस्तावेज़ समझाता है और लेंडर के फ़ैसले तक संपर्क में रहता है।',
      points: ['हमारे स्टॉक के नए और पुराने जेसीबी और कंस्ट्रक्शन उपकरण के लिए लोन पूछताछ', 'लेंडर के मांगे दस्तावेज़ तैयार करने में मदद, ज़रूरत हो तो व्यवसाय के दस्तावेज़ भी', 'उपकरण लोन देने वाले बैंक या फाइनेंस कंपनी को आपकी पूछताछ', 'लेंडर के फ़ैसले तक फ़ॉलो-अप कॉल'] } },
  { slug: 'used-vehicle-loan', category: null, condition: 'used', vehicles: ['used-tractors', 'used-cars'], service: null,
    en: { name: 'Used vehicle loan', crumb: 'Used vehicle loan', title: 'Used Vehicle Loan Help – Tractor, Car & JCB Finance',
      h1: 'Used vehicle loan help',
      description: 'Help applying for a loan on a used tractor, car, loading vehicle, JCB or harvester from our stock, with banks and finance companies. LOVEWANSHI, Bawdikheda (MP).',
      intro: 'Buying a used tractor, car, loading vehicle, JCB or harvester from our Bawdikheda showroom? Our finance desk helps you send a used-vehicle loan enquiry to a bank or finance company. Lenders usually also ask for the vehicle’s own documents, which we help you gather from the listing.',
      points: ['Loan enquiry for any used vehicle in our stock', 'Help gathering the vehicle documents and your documents the lender asks for', 'Your enquiry sent to a bank or finance company that finances used vehicles', 'Follow-up calls until the lender gives its decision'] },
    hi: { name: 'पुराने वाहन का लोन', crumb: 'पुराने वाहन का लोन', title: 'पुराने वाहन लोन सहायता – ट्रैक्टर, कार और जेसीबी फाइनेंस',
      h1: 'पुराने वाहन के लोन में सहायता',
      description: 'हमारे स्टॉक के पुराने ट्रैक्टर, कार, लोडिंग वाहन, जेसीबी या हार्वेस्टर पर बैंकों और फाइनेंस कंपनियों से लोन के आवेदन में मदद। लववंशी, बावड़ीखेड़ा (म.प्र.)।',
      intro: 'हमारे बावड़ीखेड़ा शोरूम से पुराना ट्रैक्टर, कार, लोडिंग वाहन, जेसीबी या हार्वेस्टर खरीद रहे हैं? हमारा फाइनेंस डेस्क बैंक या फाइनेंस कंपनी को पुराने वाहन के लोन की पूछताछ भेजने में मदद करता है। लेंडर आमतौर पर वाहन के दस्तावेज़ भी मांगते हैं, जिन्हें जुटाने में हम मदद करते हैं।',
      points: ['हमारे स्टॉक के किसी भी पुराने वाहन के लिए लोन पूछताछ', 'लेंडर के मांगे वाहन और आपके दस्तावेज़ जुटाने में मदद', 'पुराने वाहन फाइनेंस करने वाले बैंक या फाइनेंस कंपनी को आपकी पूछताछ', 'लेंडर के फ़ैसले तक फ़ॉलो-अप कॉल'] } },
];

/** The four steps of every finance enquiry, as the finance desk actually works (FIN_STEPS / ENQUIRY_STATUSES). */
export const FINANCE_STEPS = {
  en: [
    ['Send an enquiry', 'Tell us the vehicle, the loan amount you need and how to reach you. It takes about 2 minutes and is not a loan application.'],
    ['We call you', 'Our finance desk explains the documents the lender usually asks for and agrees with you which lender to approach. Please don’t send documents with the enquiry; we request them securely later.'],
    ['The lender reviews', 'Your application goes to the bank or finance company. The lender checks eligibility and may ask for more documents.'],
    ['The lender decides', 'The lender alone decides approval, the loan amount, the interest rate and the terms. If it approves and you accept, the lender pays the loan.'],
  ],
  hi: [
    ['पूछताछ भेजें', 'वाहन, ज़रूरी लोन राशि और संपर्क की जानकारी बताइए। इसमें लगभग 2 मिनट लगते हैं और यह लोन आवेदन नहीं है।'],
    ['हम आपको कॉल करते हैं', 'हमारा फाइनेंस डेस्क लेंडर के आमतौर पर मांगे जाने वाले दस्तावेज़ समझाता है और आपके साथ तय करता है कि किस लेंडर से बात करनी है। पूछताछ के साथ दस्तावेज़ न भेजें; हम उन्हें बाद में सुरक्षित तरीके से मांगेंगे।'],
    ['लेंडर जाँच करता है', 'आपका आवेदन बैंक या फाइनेंस कंपनी को जाता है। लेंडर पात्रता जाँचता है और और दस्तावेज़ मांग सकता है।'],
    ['लेंडर फ़ैसला करता है', 'मंज़ूरी, लोन राशि, ब्याज दर और शर्तें केवल लेंडर तय करता है। मंज़ूरी मिलने और आपके स्वीकार करने पर लेंडर लोन देता है।'],
  ],
};

/** The finance help page for a kind of vehicle (tractor → /finance/tractor-loan); other kinds use the finance hub. */
export function financePathFor(category) {
  const f = FINANCE_PAGES.find((x) => x.category === category);
  return f ? `/finance/${f.slug}` : '/finance';
}
