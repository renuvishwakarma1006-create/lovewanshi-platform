// Frequently asked questions, in English and Hindi: one source for the FAQ page (/faq), the short FAQ blocks on
// topic pages, the build-time HTML (scripts/seo-build.mjs) and the tests.
//
// Every answer describes only what LOVEWANSHI actually does today (see docs/SEO_IMPLEMENTATION_REPORT.md):
//  - LOVEWANSHI is not a lender; banks and finance companies decide approval, amount, rate, fees and terms
//  - no promises of approval, rates, timelines or "instant" anything
//  - no services the owner has not confirmed (village pickup, on-the-spot valuation, doorstep documents,
//    authorised-dealer status, brands, opening hours)
// No FAQPage structured data is used: Google shows FAQ rich results only for well-known government and health
// websites, so the markup would bring nothing here.

export const FAQ_GROUPS = [
  { id: 'about', en: 'About LOVEWANSHI', hi: 'लववंशी के बारे में', items: [
    { en: ['What is LOVEWANSHI ENTERPRISES AND AUTO DEALER?', 'A vehicle dealer on Main Pachore Road, Bawdikheda, Madhya Pradesh. We sell new and used tractors, cars, loading vehicles, JCB and construction equipment, harvesters and matadors, run a vehicle service centre, take spare-parts enquiries, and help customers enquire about vehicle finance and gold loans. We are not a bank or lender.'],
      hi: ['लववंशी एंटरप्राइजेज एंड ऑटो डीलर क्या है?', 'मेन पचोर रोड, बावड़ीखेड़ा, मध्य प्रदेश में एक वाहन डीलर। हम नए और पुराने ट्रैक्टर, कार, लोडिंग वाहन, जेसीबी और कंस्ट्रक्शन उपकरण, हार्वेस्टर और मेटाडोर बेचते हैं, वाहनों का सर्विस सेंटर चलाते हैं, स्पेयर पार्ट्स की पूछताछ लेते हैं, और वाहन लोन व गोल्ड लोन की पूछताछ में मदद करते हैं। हम बैंक या लेंडर नहीं हैं।'],
      links: [['/inventory', 'Vehicles for sale', 'बिक्री के लिए वाहन'], ['/service', 'Service centre', 'सर्विस सेंटर']] },
    { en: ['How are vehicle finance and gold-loan help different?', 'Vehicle finance help is for buying a vehicle: you tell us the vehicle and the loan amount you need. Gold-loan help is for borrowing against your own gold: you tell us the approximate weight and the amount you need. In both cases we help you make the enquiry, and a bank or finance company decides and gives the loan.'],
      hi: ['वाहन लोन सहायता और गोल्ड लोन सहायता में क्या फ़र्क है?', 'वाहन लोन सहायता वाहन खरीदने के लिए है: आप वाहन और ज़रूरी लोन राशि बताते हैं। गोल्ड लोन सहायता अपने सोने पर लोन लेने के लिए है: आप सोने का अंदाज़न वज़न और ज़रूरी राशि बताते हैं। दोनों में हम पूछताछ करने में मदद करते हैं; फ़ैसला और लोन बैंक या फाइनेंस कंपनी देती है।'],
      links: [['/finance', 'Vehicle finance', 'वाहन लोन'], ['/gold-loan', 'Gold loan assistance', 'गोल्ड लोन सहायता']] },
    { en: ['What are the official website and contact details?', 'The official website is www.lovewanshienterprises.com and the official Instagram profile is @lovewanshi_enterprises. Our phone and WhatsApp number is +91 7697272905. If another website shows different details, please check with us on this number.'],
      hi: ['आधिकारिक वेबसाइट और संपर्क विवरण क्या हैं?', 'आधिकारिक वेबसाइट www.lovewanshienterprises.com और आधिकारिक इंस्टाग्राम प्रोफ़ाइल @lovewanshi_enterprises है। हमारा फ़ोन और व्हाट्सऐप नंबर +91 7697272905 है। किसी दूसरी वेबसाइट पर अलग जानकारी दिखे तो कृपया इसी नंबर पर हमसे पूछ लें।'],
      links: [['/contact', 'Contact us', 'संपर्क करें']] },
  ] },
  { id: 'buying', en: 'Buying and selling vehicles', hi: 'वाहन खरीदना और बेचना', items: [
    { en: ['What vehicles can I buy at LOVEWANSHI?', 'New and used tractors, cars and other four-wheelers, loading vehicles, JCB and construction equipment, harvesters and matadors that are in stock at our showroom on Main Pachore Road, Bawdikheda (MP). The vehicles for sale right now are on the website with real photos, price and condition.'],
      hi: ['लववंशी में कौन-से वाहन खरीद सकते हैं?', 'मेन पचोर रोड, बावड़ीखेड़ा (म.प्र.) के हमारे शोरूम में उपलब्ध नए और पुराने ट्रैक्टर, कार और अन्य फोर-व्हीलर, लोडिंग वाहन, जेसीबी और कंस्ट्रक्शन उपकरण, हार्वेस्टर और मेटाडोर। अभी बिक्री के लिए उपलब्ध वाहन असली फोटो, कीमत और स्थिति के साथ वेबसाइट पर हैं।'],
      links: [['/inventory', 'Vehicles for sale', 'बिक्री के लिए वाहन']] },
    { en: ['Can I see the vehicle before I decide?', 'Yes. Call or WhatsApp us, or send an enquiry from the vehicle’s page, and our team will arrange a time for you to see the vehicle at the showroom. Check the vehicle and its papers yourself before you pay.'],
      hi: ['क्या फ़ैसले से पहले वाहन देख सकते हैं?', 'हाँ। कॉल या व्हाट्सऐप करें, या वाहन के पेज से पूछताछ भेजें; हमारी टीम शोरूम पर वाहन देखने का समय तय करेगी। भुगतान से पहले वाहन और उसके कागज़ खुद जाँचें।'] },
    { en: ['Are the prices on the website final?', 'The price shown is the asking price for that vehicle. Ask our team about the final price, any exchange value for your old vehicle and finance help before you decide.'],
      hi: ['क्या वेबसाइट पर दिखी कीमत अंतिम है?', 'दिखाई गई कीमत उस वाहन की माँगी गई कीमत है। फ़ैसले से पहले अंतिम कीमत, पुराने वाहन की एक्सचेंज वैल्यू और लोन सहायता के बारे में हमारी टीम से पूछें।'] },
    { en: ['Can I sell or exchange my old vehicle?', 'Yes, you can ask. Send us the details of your vehicle (type, brand, model, year and condition) through the contact form or WhatsApp. Our team will call you to discuss it; the value depends on the vehicle and is agreed with you.'],
      hi: ['क्या अपना पुराना वाहन बेच या एक्सचेंज कर सकते हैं?', 'हाँ, आप पूछ सकते हैं। संपर्क फ़ॉर्म या व्हाट्सऐप से अपने वाहन की जानकारी (प्रकार, कंपनी, मॉडल, साल और स्थिति) भेजें। हमारी टीम बात करने के लिए कॉल करेगी; कीमत वाहन पर निर्भर करती है और आपके साथ तय होती है।'],
      links: [['/contact?topic=sell', 'Sell or exchange a vehicle', 'वाहन बेचें या एक्सचेंज करें']] },
  ] },
  { id: 'tractors', en: 'New and used tractors', hi: 'नए और पुराने ट्रैक्टर', items: [
    { en: ['Do you have new and used tractors?', 'The tractors in stock are listed on the website, each marked new or used with its photos, price, year and, for used tractors, the engine hours as recorded by us. Stock changes, so the website shows what is available now.'],
      hi: ['क्या आपके पास नए और पुराने ट्रैक्टर हैं?', 'स्टॉक के ट्रैक्टर वेबसाइट पर हैं; हर एक पर नया या पुराना लिखा है, फोटो, कीमत, साल और पुराने ट्रैक्टर के लिए हमारे द्वारा दर्ज चले हुए घंटे के साथ। स्टॉक बदलता रहता है, इसलिए वेबसाइट पर अभी की उपलब्धता दिखती है।'],
      links: [['/vehicles/tractors', 'Tractors for sale', 'बिक्री के लिए ट्रैक्टर'], ['/vehicles/used-tractors', 'Used tractors', 'पुराने ट्रैक्टर']] },
    { en: ['What should I check before buying a used tractor?', 'Look at the engine hours, the tyres, the hydraulics and lift, the clutch and brakes, and any leaks, and take it for a short drive. Ask to see the registration certificate (RC) and insurance papers. Ownership is transferred through the RTO; ask our team which papers your purchase needs.'],
      hi: ['पुराना ट्रैक्टर खरीदने से पहले क्या जाँचें?', 'चले हुए घंटे, टायर, हाइड्रोलिक और लिफ्ट, क्लच और ब्रेक, और कहीं रिसाव तो नहीं — ये देखें और थोड़ा चलाकर देखें। रजिस्ट्रेशन सर्टिफिकेट (आरसी) और बीमा के कागज़ देखें। मालिकाना हक़ आरटीओ से ट्रांसफ़र होता है; अपनी खरीद के लिए ज़रूरी कागज़ हमारी टीम से पूछें।'] },
    { en: ['Can I get a loan for a tractor?', 'We can help you apply for a tractor loan with a bank or finance company for a new or used tractor from our stock. The lender checks eligibility and decides approval, the amount, the interest rate and the terms.'],
      hi: ['क्या ट्रैक्टर के लिए लोन मिल सकता है?', 'हमारे स्टॉक के नए या पुराने ट्रैक्टर के लिए हम बैंक या फाइनेंस कंपनी से ट्रैक्टर लोन के आवेदन में मदद कर सकते हैं। पात्रता लेंडर जाँचता है और मंज़ूरी, राशि, ब्याज दर और शर्तें तय करता है।'],
      links: [['/finance/tractor-loan', 'Tractor loan help', 'ट्रैक्टर लोन सहायता']] },
  ] },
  { id: 'finance', en: 'Vehicle finance assistance', hi: 'वाहन लोन सहायता', items: [
    { en: ['Is LOVEWANSHI a bank or a lender?', 'No. LOVEWANSHI ENTERPRISES AND AUTO DEALER helps you make a finance enquiry with banks and finance companies and prepare the documents. The loan itself comes from the lender.'],
      hi: ['क्या लववंशी बैंक या लेंडर है?', 'नहीं। लववंशी एंटरप्राइजेज एंड ऑटो डीलर बैंकों और फाइनेंस कंपनियों से लोन पूछताछ करने और दस्तावेज़ तैयार करने में मदद करता है। लोन लेंडर देता है।'] },
    { en: ['How does a finance enquiry work?', 'You send an enquiry with the vehicle and the loan amount you need. Our finance desk calls you, explains the documents the lender usually asks for and agrees with you which lender to approach. The lender reviews your application and decides.'],
      hi: ['लोन पूछताछ कैसे काम करती है?', 'आप वाहन और ज़रूरी लोन राशि के साथ पूछताछ भेजते हैं। हमारा फाइनेंस डेस्क कॉल करता है, लेंडर के आमतौर पर मांगे जाने वाले दस्तावेज़ समझाता है और आपके साथ तय करता है कि किस लेंडर से बात करनी है। लेंडर आवेदन जाँचकर फ़ैसला करता है।'],
      links: [['/finance', 'Vehicle finance', 'वाहन लोन']] },
    { en: ['Will my loan be approved? What interest rate will I get?', 'We cannot promise approval or a rate. The bank or finance company decides approval, the loan amount, the interest rate, fees and tenure after checking your application. The EMI calculator on our website shows an example only.'],
      hi: ['क्या मेरा लोन मंज़ूर होगा? ब्याज दर कितनी होगी?', 'हम मंज़ूरी या किसी दर का वादा नहीं कर सकते। आवेदन जाँचने के बाद मंज़ूरी, लोन राशि, ब्याज दर, शुल्क और अवधि बैंक या फाइनेंस कंपनी तय करती है। हमारी वेबसाइट का ईएमआई कैलकुलेटर सिर्फ़ एक उदाहरण दिखाता है।'] },
    { en: ['How long does it take?', 'It depends on the lender and on how quickly the documents are ready. Our finance desk keeps you informed, and if you have an account you can follow the status of your enquiry online.'],
      hi: ['इसमें कितना समय लगता है?', 'यह लेंडर पर और दस्तावेज़ कितनी जल्दी तैयार होते हैं, इस पर निर्भर करता है। हमारा फाइनेंस डेस्क आपको जानकारी देता रहता है, और खाता होने पर आप पूछताछ का स्टेटस ऑनलाइन देख सकते हैं।'] },
    { en: ['Which banks and finance companies do you work with?', 'After your enquiry, our finance desk suggests lenders that offer the loan you need. A lender is a confirmed LOVEWANSHI partner only where the website marks it “Official partner”.'],
      hi: ['आप किन बैंकों और फाइनेंस कंपनियों के साथ काम करते हैं?', 'पूछताछ के बाद हमारा फाइनेंस डेस्क आपकी ज़रूरत का लोन देने वाले लेंडर सुझाता है। कोई लेंडर लववंशी का पुष्ट पार्टनर तभी है जब वेबसाइट पर उस पर “आधिकारिक पार्टनर” लिखा हो।'] },
  ] },
  { id: 'gold', en: 'Gold-loan assistance', hi: 'गोल्ड लोन सहायता', items: [
    { en: ['How does gold-loan assistance work?', 'Send a gold-loan enquiry with the approximate weight of your gold and the amount you need. Our team calls you and arranges the next step with a bank or finance company that gives loans against gold.'],
      hi: ['गोल्ड लोन सहायता कैसे काम करती है?', 'अपने सोने के अनुमानित वज़न और ज़रूरी राशि के साथ गोल्ड लोन पूछताछ भेजें। हमारी टीम कॉल करती है और सोने पर लोन देने वाले बैंक या फाइनेंस कंपनी के साथ अगला कदम तय करती है।'],
      links: [['/gold-loan', 'Gold loan assistance', 'गोल्ड लोन सहायता']] },
    { en: ['Who values my gold and decides the loan amount?', 'The bank or finance company. The lender weighs and values the gold and decides the loan amount, the interest rate and the terms under its own policy. LOVEWANSHI does not give the loan.'],
      hi: ['मेरे सोने का मूल्यांकन और लोन राशि कौन तय करता है?', 'बैंक या फाइनेंस कंपनी। लेंडर सोना तौलकर उसका मूल्यांकन करता है और अपनी नीति के अनुसार लोन राशि, ब्याज दर और शर्तें तय करता है। लोन लववंशी नहीं देता।'] },
    { en: ['What do I need for a gold loan?', 'Your gold jewellery or coins, and the identity and address documents the lender asks for. The lender tells you the exact list.'],
      hi: ['गोल्ड लोन के लिए क्या चाहिए?', 'आपके सोने के गहने या सिक्के, और लेंडर के मांगे पहचान और पते के दस्तावेज़। सटीक सूची लेंडर बताता है।'] },
  ] },
  { id: 'service', en: 'Service centre', hi: 'सर्विस सेंटर', items: [
    { en: ['Which vehicles does the service centre work on?', 'You can book servicing and repairs for tractors, cars, loading vehicles, JCB, harvesters and matadors. Tell us the brand, model and problem when you book, and the service centre confirms whether it can take the job.'],
      hi: ['सर्विस सेंटर किन वाहनों का काम करता है?', 'आप ट्रैक्टर, कार, लोडिंग वाहन, जेसीबी, हार्वेस्टर और मेटाडोर की सर्विस और रिपेयर बुक कर सकते हैं। बुकिंग के समय कंपनी, मॉडल और समस्या बताइए; सर्विस सेंटर पुष्टि करता है कि वह काम ले सकता है या नहीं।'],
      links: [['/service', 'Service centre', 'सर्विस सेंटर']] },
    { en: ['How do I book a service?', 'Book online: choose the vehicle, the service you need and a preferred date. The service centre then confirms the booking with you. You can also call or WhatsApp us.'],
      hi: ['सर्विस कैसे बुक करें?', 'ऑनलाइन बुक करें: वाहन, ज़रूरी सर्विस और पसंद की तारीख चुनें। फिर सर्विस सेंटर आपके साथ बुकिंग की पुष्टि करता है। आप कॉल या व्हाट्सऐप भी कर सकते हैं।'],
      links: [['/service/book', 'Book a service', 'सर्विस बुक करें']] },
    { en: ['Will I know the cost before the work starts?', 'For work that needs a quotation, the service centre sends it to you and extra work starts only after you approve it. You can follow your booking online with its reference number and your phone number.'],
      hi: ['क्या काम शुरू होने से पहले खर्च पता चलेगा?', 'जिस काम के लिए कोटेशन ज़रूरी है, सर्विस सेंटर उसे आपको भेजता है और अतिरिक्त काम आपकी मंज़ूरी के बाद ही शुरू होता है। बुकिंग नंबर और अपने फ़ोन नंबर से आप बुकिंग ऑनलाइन ट्रैक कर सकते हैं।'],
      links: [['/service/track', 'Track a booking', 'बुकिंग ट्रैक करें']] },
  ] },
  { id: 'documents', en: 'Documents', hi: 'दस्तावेज़', items: [
    { en: ['Which documents do lenders usually ask for?', 'Usually identity proof, address proof, PAN, bank statements, income or business proof and the vehicle quotation, plus the vehicle’s own documents for a used vehicle. Each lender has its own list, and our finance desk tells you what is needed for your application.'],
      hi: ['लेंडर आमतौर पर कौन-से दस्तावेज़ मांगते हैं?', 'आमतौर पर पहचान प्रमाण, पते का प्रमाण, पैन, बैंक स्टेटमेंट, आय या व्यवसाय का प्रमाण और वाहन का कोटेशन, और पुराने वाहन के लिए वाहन के अपने कागज़। हर लेंडर की अपनी सूची होती है; आपके आवेदन के लिए क्या चाहिए, यह हमारा फाइनेंस डेस्क बताता है।'] },
    { en: ['Should I send my documents with the enquiry form?', 'No. The enquiry forms do not ask for Aadhaar or other identity documents. If a lender needs documents, our team asks for them later through a secure upload in your account or in person.'],
      hi: ['क्या पूछताछ फ़ॉर्म के साथ दस्तावेज़ भेजें?', 'नहीं। पूछताछ फ़ॉर्म आधार या अन्य पहचान दस्तावेज़ नहीं मांगते। लेंडर को दस्तावेज़ चाहिए हों तो हमारी टीम बाद में आपके खाते में सुरक्षित अपलोड से या आमने-सामने मांगती है।'],
      links: [['/privacy', 'Privacy policy', 'गोपनीयता नीति']] },
  ] },
  { id: 'contact', en: 'Enquiries, callbacks and contact', hi: 'पूछताछ, कॉलबैक और संपर्क', items: [
    { en: ['How can I contact LOVEWANSHI?', 'Call or WhatsApp +91 7697272905, email lovewanshienterprises@gmail.com, send a message through the website, or visit the showroom on Main Pachore Road, Bawdikheda, Madhya Pradesh.'],
      hi: ['लववंशी से कैसे संपर्क करें?', '+91 7697272905 पर कॉल या व्हाट्सऐप करें, lovewanshienterprises@gmail.com पर ईमेल करें, वेबसाइट से संदेश भेजें, या मेन पचोर रोड, बावड़ीखेड़ा, मध्य प्रदेश में शोरूम पर आइए।'],
      links: [['/contact', 'Contact us', 'संपर्क करें']] },
    { en: ['What happens after I send an enquiry or ask for a callback?', 'You get a reference number on screen. A member of our team calls you back on the number you gave to discuss your enquiry. If you have an account, you can also see your enquiries there.'],
      hi: ['पूछताछ भेजने या कॉलबैक मांगने के बाद क्या होता है?', 'आपको स्क्रीन पर एक रेफ़रेंस नंबर मिलता है। हमारी टीम का सदस्य आपके दिए नंबर पर कॉल करके पूछताछ पर बात करता है। खाता होने पर आप अपनी पूछताछ वहाँ भी देख सकते हैं।'] },
    { en: ['How is my information used?', 'Only to handle your enquiry: our staff contact you, and finance enquiries are shared with the lender you choose or we recommend. The privacy policy explains this and how to ask us to update or delete your details.'],
      hi: ['मेरी जानकारी का उपयोग कैसे होता है?', 'सिर्फ़ आपकी पूछताछ के लिए: हमारा स्टाफ़ आपसे संपर्क करता है, और लोन पूछताछ आपके चुने या हमारे सुझाए लेंडर के साथ साझा होती है। गोपनीयता नीति में यह और अपनी जानकारी बदलवाने या हटवाने का तरीका लिखा है।'],
      links: [['/privacy', 'Privacy policy', 'गोपनीयता नीति']] },
  ] },
];

/** The FAQ groups shown on a topic page (the full list is on /faq). */
export const FAQ_FOR_PAGE = {
  '/': ['buying', 'finance'],
  '/inventory': ['buying', 'documents'],
  '/finance': ['finance', 'documents'],
  '/gold-loan': ['gold'],
  '/service': ['service'],
  '/contact': ['about', 'contact'],
  '/vehicles/tractors': ['tractors'],
  '/vehicles/used-tractors': ['tractors'],
  '/vehicles/new-tractors': ['tractors'],
};
