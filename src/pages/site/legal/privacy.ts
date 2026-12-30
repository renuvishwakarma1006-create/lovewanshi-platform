import type { LegalDoc, LegalSection } from '@/components/site/LegalPage';

export const PRIVACY_DOC: Record<'en' | 'hi', LegalDoc> = {
  en: {
    eyebrow: 'Privacy', title: 'Privacy policy', sub: 'How we collect, use and protect the information you share with us.', other: ['/terms', 'Terms and conditions'],
    short: [
      'We use your details to answer your enquiry, booking or request.',
      'A finance enquiry is shared with the lender you choose or we recommend.',
      'We do not sell your information.',
      'You can ask us to show, correct or delete your information at any time.',
    ],
  },
  hi: {
    eyebrow: 'गोपनीयता', title: 'गोपनीयता नीति', sub: 'आप जो जानकारी हमें देते हैं, उसे हम कैसे लेते, उपयोग करते और सुरक्षित रखते हैं।', other: ['/terms', 'नियम और शर्तें'],
    short: [
      'हम आपकी जानकारी का उपयोग आपकी पूछताछ, बुकिंग या अनुरोध का जवाब देने के लिए करते हैं।',
      'लोन की पूछताछ उस लेंडर को दी जाती है जिसे आप चुनते हैं या हम सुझाते हैं।',
      'हम आपकी जानकारी बेचते नहीं हैं।',
      'आप कभी भी अपनी जानकारी देखने, सुधारने या हटाने को कह सकते हैं।',
    ],
  },
};

/**
 * What this website really does with personal details. Keep it true: when a form, a storage place or a company that
 * handles the data changes (for example the website hosting), change this text and PRIVACY_VERSION in src/lib/privacy.ts.
 */
export const PRIVACY: LegalSection[] = [
  { id: 'who', en: { h: 'Who we are', body: [
    'LOVEWANSHI ENTERPRISES AND AUTO DEALER (“we”, “us”), Main Pachore Road, Bawdikheda, Madhya Pradesh, India, sells and services vehicles and helps customers send finance enquiries to banks and finance companies. We are not a bank or a finance company and we do not lend money.'] },
  hi: { h: 'हम कौन हैं', body: [
    'लववंशी एंटरप्राइजेज एंड ऑटो डीलर (“हम”), मेन पचोर रोड, बावड़ीखेड़ा, मध्य प्रदेश, भारत, वाहन बेचता और उनकी सर्विस करता है, और ग्राहकों को बैंकों व फाइनेंस कंपनियों तक लोन की पूछताछ भेजने में मदद करता है। हम बैंक या फाइनेंस कंपनी नहीं हैं और पैसा उधार नहीं देते।'] } },
  { id: 'collect', en: { h: 'What we collect', body: [[
    'Enquiries: your name, father’s name, mobile number, address with village, tehsil, district and PIN code, optional email, the vehicle you want and your message.',
    'Finance and gold loan enquiries: the amount you need, your type of work, the vehicle price or the weight of gold, and the lender you choose.',
    'Service bookings and part requests: your vehicle, the problem, the date you prefer and any photos you add.',
    'Your account, if you create one: name, email or mobile number, and the profile details you add.',
    'Documents, only if a lender needs them and you upload them later in your account.',
    'Notes and records our team makes while helping you, such as calls made, quotations, bills and the status of your request.',
    'Technical details that reach any website you open, such as your IP address and type of browser.',
  ], 'Our enquiry forms do not ask for Aadhaar or other identity documents. Please do not write such numbers, passwords or bank details in a message.'] },
  hi: { h: 'हम क्या जानकारी लेते हैं', body: [[
    'पूछताछ: आपका नाम, पिता का नाम, मोबाइल नंबर, गाँव, तहसील, ज़िला और पिन कोड के साथ पता, ईमेल (वैकल्पिक), आपको कौन-सा वाहन चाहिए और आपका संदेश।',
    'वाहन लोन और गोल्ड लोन की पूछताछ: ज़रूरी राशि, आपका काम, वाहन की कीमत या सोने का वज़न, और आपका चुना हुआ लेंडर।',
    'सर्विस बुकिंग और पार्ट की माँग: आपका वाहन, समस्या, पसंद की तारीख और आपकी जोड़ी हुई फोटो।',
    'आपका खाता, यदि आप बनाते हैं: नाम, ईमेल या मोबाइल नंबर, और प्रोफ़ाइल में आपकी जोड़ी हुई जानकारी।',
    'दस्तावेज़, केवल तब जब लेंडर को उनकी ज़रूरत हो और आप उन्हें बाद में अपने खाते में अपलोड करें।',
    'आपकी मदद करते समय हमारी टीम के नोट और रिकॉर्ड, जैसे की गई कॉल, कोटेशन, बिल और आपके अनुरोध की स्थिति।',
    'तकनीकी जानकारी जो किसी भी वेबसाइट को खोलने पर उस तक पहुँचती है, जैसे आईपी एड्रेस और ब्राउज़र का प्रकार।',
  ], 'हमारे पूछताछ फॉर्म आधार या दूसरे पहचान दस्तावेज़ नहीं माँगते। कृपया ऐसे नंबर, पासवर्ड या बैंक की जानकारी संदेश में न लिखें।'] } },
  { id: 'use', en: { h: 'Why we use it', body: [[
    'To contact you about your enquiry, booking or request by call, SMS, WhatsApp or email.',
    'To send your finance enquiry to the lender you choose, or one we recommend.',
    'To do the service work, prepare quotations and bills, and keep the records the law asks for.',
    'To let you follow the status of your requests in your account.',
    'To keep the website safe and stop false or automated forms.',
  ], 'The forms ask for your agreement before we contact you. You can take it back at any time by telling us. We may then be unable to continue with your request.'] },
  hi: { h: 'हम इसका उपयोग क्यों करते हैं', body: [[
    'आपकी पूछताछ, बुकिंग या अनुरोध के बारे में कॉल, एसएमएस, व्हाट्सऐप या ईमेल से आपसे संपर्क करने के लिए।',
    'आपकी लोन पूछताछ आपके चुने हुए या हमारे सुझाए लेंडर को भेजने के लिए।',
    'सर्विस का काम करने, कोटेशन और बिल बनाने, और कानून के अनुसार ज़रूरी रिकॉर्ड रखने के लिए।',
    'ताकि आप अपने खाते में अपने अनुरोध की स्थिति देख सकें।',
    'वेबसाइट को सुरक्षित रखने और झूठे या अपने आप भेजे गए फॉर्म रोकने के लिए।',
  ], 'संपर्क करने से पहले फॉर्म आपकी सहमति माँगते हैं। आप हमें बताकर इसे कभी भी वापस ले सकते हैं। तब हो सकता है कि हम आपके अनुरोध पर आगे काम न कर सकें।'] } },
  { id: 'share', en: { h: 'Who receives it', body: [
    'We do not sell your information. It is seen or handled by:',
    [
      'Our authorised staff, for their work.',
      'The bank or finance company your enquiry is sent to. It makes its own decision and follows its own privacy policy.',
      'Companies that run our systems for us: Supabase (database, sign-in and files), Vercel (website), and n8n and Resend (alerts and emails).',
      'Google, which supplies the lettering on our pages and so receives your IP address. WhatsApp or Google Maps, if you open them from our website.',
      'Authorities, when the law requires it.',
    ]] },
  hi: { h: 'यह जानकारी किसे मिलती है', body: [
    'हम आपकी जानकारी बेचते नहीं हैं। इसे ये लोग या कंपनियाँ देखती या संभालती हैं:',
    [
      'हमारे अधिकृत कर्मचारी, अपने काम के लिए।',
      'वह बैंक या फाइनेंस कंपनी जिसे आपकी पूछताछ भेजी जाती है। वह अपना फैसला खुद करती है और उसकी अपनी गोपनीयता नीति होती है।',
      'हमारे सिस्टम चलाने वाली कंपनियाँ: सुपाबेस (डेटाबेस, साइन-इन और फ़ाइलें), वर्सेल (वेबसाइट), और एन8एन व रीसेंड (अलर्ट और ईमेल)।',
      'गूगल, जो हमारे पेजों के अक्षर (फ़ॉन्ट) देता है और इसलिए उसे आपका आईपी एड्रेस मिलता है। व्हाट्सऐप या गूगल मैप्स, यदि आप उन्हें हमारी वेबसाइट से खोलते हैं।',
      'सरकारी अधिकारी, जब कानून के अनुसार ज़रूरी हो।',
    ]] } },
  { id: 'public', en: { h: 'What other people can see', body: [
    'A review you send appears on the website, after we check it, with the name and place you enter. A profile photo is kept at a web address that anyone who has it can open, so choose one you are happy for others to see. Your enquiries, bookings and documents are not published. We show a photo of a customer in our photo gallery only if the person agrees; call us if you want it taken down.'] },
  hi: { h: 'दूसरे लोग क्या देख सकते हैं', body: [
    'आपकी भेजी समीक्षा, हमारी जाँच के बाद, आपके लिखे नाम और स्थान के साथ वेबसाइट पर दिखती है। प्रोफ़ाइल फोटो ऐसे वेब पते पर रहती है जिसे वह पता जानने वाला कोई भी खोल सकता है, इसलिए ऐसी फोटो चुनें जिसे दूसरे देखें तो आपको आपत्ति न हो। आपकी पूछताछ, बुकिंग और दस्तावेज़ प्रकाशित नहीं किए जाते। फोटो गैलरी में किसी ग्राहक की फोटो हम उनकी सहमति से ही दिखाते हैं; हटवाने के लिए हमें कॉल करें।'] } },
  { id: 'storage', en: { h: 'Where it is kept and how we protect it', body: [
    'Our database is in Sydney, Australia. The other companies named above may also handle data outside India.',
    'The connection to this website is encrypted, staff sign in with their own accounts, and uploaded documents are kept in private storage. No system is perfectly safe, so please tell us at once if you think your information or account has been misused.'] },
  hi: { h: 'जानकारी कहाँ रहती है और हम इसे कैसे सुरक्षित रखते हैं', body: [
    'हमारा डेटाबेस सिडनी, ऑस्ट्रेलिया में है। ऊपर बताई गई दूसरी कंपनियाँ भी भारत के बाहर डेटा संभाल सकती हैं।',
    'इस वेबसाइट का कनेक्शन एन्क्रिप्टेड है, कर्मचारी अपने-अपने खाते से साइन इन करते हैं, और अपलोड किए गए दस्तावेज़ निजी स्टोरेज में रहते हैं। कोई भी सिस्टम पूरी तरह सुरक्षित नहीं होता, इसलिए यदि आपको लगे कि आपकी जानकारी या खाते का गलत उपयोग हुआ है, तो हमें तुरंत बताएँ।'] } },
  { id: 'keep', en: { h: 'How long we keep it', body: [
    'We keep your information while we need it for your enquiry, purchase, service or account, and for as long as the law asks us to keep records such as bills. You can ask us to delete it sooner. We will tell you if there is something we must keep.'] },
  hi: { h: 'हम इसे कब तक रखते हैं', body: [
    'हम आपकी जानकारी तब तक रखते हैं जब तक आपकी पूछताछ, खरीद, सर्विस या खाते के लिए उसकी ज़रूरत हो, और बिल जैसे रिकॉर्ड तब तक जब तक कानून कहता है। आप इसे पहले हटाने को कह सकते हैं। यदि कुछ रखना ज़रूरी हो, तो हम आपको बताएँगे।'] } },
  { id: 'browser', en: { h: 'What is saved in your browser', body: [
    'This website saves a few things on your phone or computer so that it works: your language, the vehicles you save, your sign-in and your answer about statistics. You can remove them by clearing this website’s data in your browser.'] },
  hi: { h: 'आपके ब्राउज़र में क्या सेव होता है', body: [
    'वेबसाइट ठीक से चले, इसके लिए यह आपके फ़ोन या कंप्यूटर में कुछ चीज़ें सेव करती है: आपकी भाषा, आपके सेव किए वाहन, आपका साइन-इन और आँकड़ों के बारे में आपका जवाब। ब्राउज़र में इस वेबसाइट का डेटा मिटाकर आप इन्हें हटा सकते हैं।'] } },
  { id: 'statistics', en: { h: 'Website statistics', body: [
    'We use Google Analytics only after you allow it. With the help of a cookie (_ga), it counts visits to our public pages, where visitors came from, which vehicles they looked at, how many people tap the call or WhatsApp buttons or send a form, and their approximate city and type of device, so we can improve the website.',
    'Your name, mobile number, email, messages, amounts and documents are not sent to it, and it is not used on account or staff pages. Google holds these statistics for us. The website works the same if you say no, and you can change your answer here at any time.'] },
  hi: { h: 'वेबसाइट के आँकड़े', body: [
    'सिर्फ़ आपकी अनुमति के बाद हम गूगल एनालिटिक्स का उपयोग करते हैं। यह कुकी (_ga) की मदद से गिनता है कि हमारे सार्वजनिक पेज कितनी बार देखे गए, लोग कहाँ से आए, कौन-सा वाहन देखा, कितनों ने कॉल या व्हाट्सऐप बटन दबाया या फ़ॉर्म भेजा, और उनका अनुमानित शहर व फ़ोन या कंप्यूटर का प्रकार, ताकि हम वेबसाइट सुधार सकें।',
    'आपका नाम, मोबाइल नंबर, ईमेल, संदेश, राशि या दस्तावेज़ इसे नहीं भेजे जाते। खाते और स्टाफ़ के पेजों पर यह उपयोग नहीं होता। यह जानकारी गूगल के पास रहती है। अनुमति न देने पर भी वेबसाइट वैसी ही चलती है, और आप अपना जवाब यहाँ कभी भी बदल सकते हैं।'] } },
  { id: 'bot-check', en: { h: 'Protection against automated forms', body: [
    'When you send a form, Cloudflare Turnstile checks that it comes from a person. It processes technical details of your browser and connection for this check. What you write in the form is not sent to Cloudflare.'] },
  hi: { h: 'अपने आप भेजे गए फॉर्म से सुरक्षा', body: [
    'जब आप फॉर्म भेजते हैं, तो क्लाउडफ्लेयर टर्नस्टाइल जाँचता है कि उसे किसी व्यक्ति ने भेजा है। इसके लिए वह आपके ब्राउज़र और कनेक्शन की तकनीकी जानकारी का उपयोग करता है। फॉर्म में आपका लिखा हुआ क्लाउडफ्लेयर को नहीं भेजा जाता।'] } },
  { id: 'children', en: { h: 'Children', body: [
    'This website is meant for adults. If you are under 18, please ask a parent or guardian to contact us. If a child has sent us details, tell us and we will delete them.'] },
  hi: { h: 'बच्चे', body: [
    'यह वेबसाइट वयस्कों के लिए है। यदि आपकी उम्र 18 वर्ष से कम है, तो कृपया अपने माता-पिता या अभिभावक से हमसे संपर्क करने को कहें। यदि किसी बच्चे ने हमें जानकारी भेजी है, तो हमें बताएँ और हम उसे हटा देंगे।'] } },
  { id: 'choices', en: { h: 'Your choices', body: [
    'Call, write to or visit us at any time to:',
    ['see the information we hold about you', 'correct or update it', 'have it deleted, or your account closed', 'stop us contacting you, or take back your agreement', 'make a complaint about how we used it'],
    'We may ask a question or two to be sure that the request comes from you. If you are not satisfied with our answer, you can use the ways to complain that Indian law gives you.'] },
  hi: { h: 'आपके विकल्प', body: [
    'आप कभी भी हमें कॉल करके, लिखकर या मिलकर कह सकते हैं कि हम:',
    ['आपके बारे में हमारे पास मौजूद जानकारी दिखाएँ', 'उसे सुधारें या अपडेट करें', 'उसे हटाएँ, या आपका खाता बंद करें', 'आपसे संपर्क करना बंद करें, या आपकी सहमति वापस लें', 'उसके उपयोग के बारे में आपकी शिकायत सुनें'],
    'यह पक्का करने के लिए कि अनुरोध आपका ही है, हम एक-दो सवाल पूछ सकते हैं। यदि आप हमारे जवाब से संतुष्ट न हों, तो भारतीय कानून में दिए गए शिकायत के तरीके अपना सकते हैं।'] } },
  { id: 'changes', en: { h: 'Changes to this policy', body: ['We may change this policy when the website or the law changes. The date of the last change is shown at the top of this page.'] },
  hi: { h: 'नीति में बदलाव', body: ['वेबसाइट या कानून बदलने पर हम इस नीति को बदल सकते हैं। आख़िरी बदलाव की तारीख इस पेज में सबसे ऊपर दी गई है।'] } },
];
