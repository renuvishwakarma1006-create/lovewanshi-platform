// Vehicle addresses, category landing pages and photo sizes: one source for the app (src/), the build
// (scripts/seo-build.mjs), the server status check (middleware.js) and the tests.
// Plain JavaScript so Node and Vercel's middleware can use it without a build step.
// (The sitemap Edge Function keeps a copy of vehicleSlug(); tests/seo.test.mjs checks both give the same result.)

const UUID_AT_END = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export const CATEGORY_WORD = { tractor: 'tractor', car: 'car', pickup: 'pickup', jcb: 'jcb', harvester: 'harvester', matador: 'matador' };

const words = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/**
 * Readable part of a vehicle address, from the listing's own fields only:
 *   used-mahindra-605-novo-2025-tractor
 * (condition, brand, model, year unless the model already contains it, kind of vehicle).
 */
export function vehicleSlug(v) {
  const year = String(v.year ?? '');
  const parts = [v.condition === 'new' ? 'new' : 'used', v.brand, v.model, year && !String(v.model ?? '').includes(year) ? year : '', CATEGORY_WORD[v.category] ?? v.category];
  // repeated words ("jcb ... jcb", "tractor ... tractor") are written once; numbers are always kept
  const out = []; const seen = new Set();
  for (const w of parts.map(words).join('-').split('-')) {
    if (!w || (/^[a-z]+$/.test(w) && seen.has(w))) continue;
    seen.add(w); out.push(w);
  }
  return out.join('-').slice(0, 90).replace(/-+$/, '') || 'vehicle';
}

/** Hours or km as shown to visitors. "0 hrs" was once filled in by the form itself, so a zero means "not stated" and is left out. */
export const usageText = (u) => (/^[\s0.,]*(?:hrs?|hours?|kms?|kilomet(?:er|re)s?)?\.?\s*$/i.test(String(u ?? '')) ? '' : String(u).trim());

/** /vehicle/used-mahindra-605-novo-2025-tractor-<id>. The id at the end keeps every address unique and stable. */
export const vehiclePath = (v) => `/vehicle/${vehicleSlug(v)}-${v.id}`;

/** The vehicle id inside an address part (old addresses are just the id). */
export function vehicleIdFrom(param) {
  const m = String(param ?? '').match(UUID_AT_END);
  return m ? m[1].toLowerCase() : null;
}

/**
 * Category landing pages (/vehicles/<slug>). "All new and used vehicles" is /inventory.
 * A page is shown in Google only while it has at least one vehicle (otherwise it is noindex and left out of
 * the sitemap), so empty categories never become thin pages.
 */
export const VEHICLE_CATEGORIES = [
  { slug: 'tractors', category: 'tractor', condition: null, service: 'tractors',
    en: { name: 'Tractors', title: 'Tractors for Sale in Bawdikheda – New & Used', h1: 'Tractors for sale', crumb: 'Tractors',
      description: 'New and used tractors for sale at LOVEWANSHI, Bawdikheda (MP): photos, price, hours used and finance help for each tractor. Call or WhatsApp to see one.',
      intro: 'Every tractor on this page is in stock at our Bawdikheda showroom, with its real photos, price and condition. Ask us about finance with banks and finance companies, exchange of your old tractor, and servicing at our service centre.' },
    hi: { name: 'ट्रैक्टर', title: 'बावड़ीखेड़ा में बिक्री के लिए ट्रैक्टर – नए और पुराने', h1: 'बिक्री के लिए ट्रैक्टर', crumb: 'ट्रैक्टर',
      description: 'लववंशी, बावड़ीखेड़ा (म.प्र.) में बिक्री के लिए नए और पुराने ट्रैक्टर: हर ट्रैक्टर की फोटो, कीमत, चले हुए घंटे और लोन सहायता। देखने के लिए कॉल या व्हाट्सऐप करें।',
      intro: 'इस पेज का हर ट्रैक्टर हमारे बावड़ीखेड़ा शोरूम में उपलब्ध है, असली फोटो, कीमत और स्थिति के साथ। बैंकों और फाइनेंस कंपनियों से लोन, पुराने ट्रैक्टर के एक्सचेंज और हमारे सर्विस सेंटर में सर्विस के बारे में पूछें।' } },
  { slug: 'used-tractors', category: 'tractor', condition: 'used', service: 'tractors',
    en: { name: 'Used tractors', title: 'Used Tractors for Sale – Second-Hand Tractors, Bawdikheda', h1: 'Used tractors for sale', crumb: 'Used tractors',
      description: 'Second-hand tractors for sale at LOVEWANSHI, Bawdikheda (MP): real photos, price, year and hours used for each tractor, with finance help. Call or WhatsApp us.',
      intro: 'Used tractors in stock at our Bawdikheda showroom. Each listing shows the year, engine hours as recorded by us, and real photos. Come and inspect the tractor before you decide, and ask about finance or exchanging your old tractor.' },
    hi: { name: 'पुराने ट्रैक्टर', title: 'बिक्री के लिए पुराने ट्रैक्टर – सेकंड हैंड ट्रैक्टर, बावड़ीखेड़ा', h1: 'बिक्री के लिए पुराने ट्रैक्टर', crumb: 'पुराने ट्रैक्टर',
      description: 'लववंशी, बावड़ीखेड़ा (म.प्र.) में बिक्री के लिए सेकंड हैंड ट्रैक्टर: हर ट्रैक्टर की असली फोटो, कीमत, साल और चले हुए घंटे, लोन सहायता के साथ। कॉल या व्हाट्सऐप करें।',
      intro: 'हमारे बावड़ीखेड़ा शोरूम में उपलब्ध पुराने ट्रैक्टर। हर लिस्टिंग में साल, हमारे द्वारा दर्ज चले हुए घंटे और असली फोटो हैं। फ़ैसला करने से पहले आकर ट्रैक्टर देखें, और लोन या पुराने ट्रैक्टर के एक्सचेंज के बारे में पूछें।' } },
  { slug: 'new-tractors', category: 'tractor', condition: 'new', service: 'tractors',
    en: { name: 'New tractors', title: 'New Tractors for Sale in Bawdikheda', h1: 'New tractors for sale', crumb: 'New tractors',
      description: 'New tractors available at LOVEWANSHI, Bawdikheda (MP), with price, specifications and help applying for a tractor loan with banks and finance companies.',
      intro: 'New tractors in stock at our Bawdikheda showroom, with price and specifications. We can help you apply for a tractor loan with banks and finance companies; the lender decides approval and terms.' },
    hi: { name: 'नए ट्रैक्टर', title: 'बावड़ीखेड़ा में बिक्री के लिए नए ट्रैक्टर', h1: 'बिक्री के लिए नए ट्रैक्टर', crumb: 'नए ट्रैक्टर',
      description: 'लववंशी, बावड़ीखेड़ा (म.प्र.) में उपलब्ध नए ट्रैक्टर, कीमत, जानकारी और बैंकों व फाइनेंस कंपनियों से ट्रैक्टर लोन आवेदन में मदद के साथ।',
      intro: 'हमारे बावड़ीखेड़ा शोरूम में उपलब्ध नए ट्रैक्टर, कीमत और जानकारी के साथ। हम बैंकों और फाइनेंस कंपनियों से ट्रैक्टर लोन के आवेदन में मदद कर सकते हैं; मंज़ूरी और शर्तें लेंडर तय करता है।' } },
  { slug: 'cars', category: 'car', condition: null, service: 'cars',
    en: { name: 'Cars & four-wheelers', title: 'Cars & Four-Wheelers for Sale in Bawdikheda', h1: 'Cars and four-wheelers for sale', crumb: 'Cars',
      description: 'New and used cars, SUVs and four-wheelers for sale at LOVEWANSHI, Bawdikheda (MP): real photos, price, kilometres and finance help for each car.',
      intro: 'Cars, SUVs and other four-wheelers in stock at our Bawdikheda showroom, each with real photos, price and condition. Ask about car loans with banks and finance companies and about exchanging your old vehicle.' },
    hi: { name: 'कार और फोर-व्हीलर', title: 'बावड़ीखेड़ा में बिक्री के लिए कार और फोर-व्हीलर', h1: 'बिक्री के लिए कार और फोर-व्हीलर', crumb: 'कार',
      description: 'लववंशी, बावड़ीखेड़ा (म.प्र.) में बिक्री के लिए नई और पुरानी कार, एसयूवी और फोर-व्हीलर: हर कार की असली फोटो, कीमत, किलोमीटर और लोन सहायता।',
      intro: 'हमारे बावड़ीखेड़ा शोरूम में उपलब्ध कार, एसयूवी और फोर-व्हीलर, असली फोटो, कीमत और स्थिति के साथ। बैंकों और फाइनेंस कंपनियों से कार लोन और पुराने वाहन के एक्सचेंज के बारे में पूछें।' } },
  { slug: 'used-cars', category: 'car', condition: 'used', service: 'cars',
    en: { name: 'Used cars', title: 'Used Cars for Sale – Second-Hand Cars, Bawdikheda', h1: 'Used cars for sale', crumb: 'Used cars',
      description: 'Second-hand cars and SUVs for sale at LOVEWANSHI, Bawdikheda (MP): real photos, price, year and kilometres for each car, with finance help. Call or WhatsApp us.',
      intro: 'Used cars and SUVs in stock at our Bawdikheda showroom. Each listing shows the year, kilometres and real photos. Inspect the car and take a test drive before you decide, and ask about finance or exchanging your old vehicle.' },
    hi: { name: 'पुरानी कार', title: 'बिक्री के लिए पुरानी कार – सेकंड हैंड कार, बावड़ीखेड़ा', h1: 'बिक्री के लिए पुरानी कार', crumb: 'पुरानी कार',
      description: 'लववंशी, बावड़ीखेड़ा (म.प्र.) में बिक्री के लिए सेकंड हैंड कार और एसयूवी: हर कार की असली फोटो, कीमत, साल और किलोमीटर, लोन सहायता के साथ। कॉल या व्हाट्सऐप करें।',
      intro: 'हमारे बावड़ीखेड़ा शोरूम में उपलब्ध पुरानी कार और एसयूवी। हर लिस्टिंग में साल, किलोमीटर और असली फोटो हैं। फ़ैसला करने से पहले कार देखें और टेस्ट ड्राइव लें, और लोन या पुराने वाहन के एक्सचेंज के बारे में पूछें।' } },
  { slug: 'harvesters', category: 'harvester', condition: null, service: 'harvesters',
    en: { name: 'Harvesters', title: 'Harvesters for Sale – Combine Harvesters, Bawdikheda', h1: 'Harvesters for sale', crumb: 'Harvesters',
      description: 'New and used combine harvesters for sale at LOVEWANSHI, Bawdikheda (MP): photos, price, condition and help applying for harvester finance.',
      intro: 'Combine harvesters in stock at our Bawdikheda showroom, with real photos, price and condition. Ask about harvester finance with banks and finance companies, and about servicing before the season.' },
    hi: { name: 'हार्वेस्टर', title: 'बिक्री के लिए हार्वेस्टर – कंबाइन हार्वेस्टर, बावड़ीखेड़ा', h1: 'बिक्री के लिए हार्वेस्टर', crumb: 'हार्वेस्टर',
      description: 'लववंशी, बावड़ीखेड़ा (म.प्र.) में बिक्री के लिए नए और पुराने कंबाइन हार्वेस्टर: फोटो, कीमत, स्थिति और हार्वेस्टर लोन आवेदन में मदद।',
      intro: 'हमारे बावड़ीखेड़ा शोरूम में उपलब्ध कंबाइन हार्वेस्टर, असली फोटो, कीमत और स्थिति के साथ। बैंकों और फाइनेंस कंपनियों से हार्वेस्टर लोन और सीज़न से पहले सर्विस के बारे में पूछें।' } },
  { slug: 'jcb', category: 'jcb', condition: null, service: 'jcb',
    en: { name: 'JCB & construction equipment', title: 'JCB, Backhoe Loaders & Construction Equipment for Sale', h1: 'JCB and construction equipment for sale', crumb: 'JCB & construction',
      description: 'New and used JCB backhoe loaders and construction equipment for sale at LOVEWANSHI, Bawdikheda (MP): photos, price, hours used and finance help.',
      intro: 'JCB backhoe loaders and other construction equipment in stock at our Bawdikheda showroom, with real photos, price and hours used. Ask about construction-equipment finance and servicing.' },
    hi: { name: 'जेसीबी और कंस्ट्रक्शन उपकरण', title: 'बिक्री के लिए जेसीबी और बैकहो लोडर – कंस्ट्रक्शन उपकरण, बावड़ीखेड़ा', h1: 'बिक्री के लिए जेसीबी और कंस्ट्रक्शन उपकरण', crumb: 'जेसीबी',
      description: 'लववंशी, बावड़ीखेड़ा (म.प्र.) में बिक्री के लिए नए और पुराने जेसीबी बैकहो लोडर और कंस्ट्रक्शन उपकरण: फोटो, कीमत, चले हुए घंटे और लोन सहायता।',
      intro: 'हमारे बावड़ीखेड़ा शोरूम में उपलब्ध जेसीबी बैकहो लोडर और अन्य कंस्ट्रक्शन उपकरण, असली फोटो, कीमत और चले हुए घंटों के साथ। कंस्ट्रक्शन उपकरण लोन और सर्विस के बारे में पूछें।' } },
  { slug: 'matador', category: 'matador', condition: null, service: 'matador',
    en: { name: 'Matador vehicles', title: 'Matador Vehicles for Sale in Bawdikheda', h1: 'Matador vehicles for sale', crumb: 'Matador',
      description: 'New and used matador and passenger or goods vehicles for sale at LOVEWANSHI, Bawdikheda (MP): photos, price, condition and commercial vehicle finance help.',
      intro: 'Matador vehicles in stock at our Bawdikheda showroom, with real photos, price and condition. Ask about commercial vehicle finance with banks and finance companies.' },
    hi: { name: 'मेटाडोर वाहन', title: 'बावड़ीखेड़ा में बिक्री के लिए मेटाडोर वाहन', h1: 'बिक्री के लिए मेटाडोर वाहन', crumb: 'मेटाडोर',
      description: 'लववंशी, बावड़ीखेड़ा (म.प्र.) में बिक्री के लिए नए और पुराने मेटाडोर वाहन: फोटो, कीमत, स्थिति और कमर्शियल वाहन लोन सहायता।',
      intro: 'हमारे बावड़ीखेड़ा शोरूम में उपलब्ध मेटाडोर वाहन, असली फोटो, कीमत और स्थिति के साथ। बैंकों और फाइनेंस कंपनियों से कमर्शियल वाहन लोन के बारे में पूछें।' } },
  { slug: 'pickups', category: 'pickup', condition: null, service: 'pickups',
    en: { name: 'Loading vehicles', title: 'Loading Vehicles for Sale in Bawdikheda – New & Used', h1: 'Loading vehicles for sale', crumb: 'Loading vehicles',
      description: 'New and used loading vehicles (pickups) for sale at LOVEWANSHI, Bawdikheda (MP): photos, price, kilometres and help applying for commercial vehicle finance.',
      intro: 'Loading vehicles such as pickups in stock at our Bawdikheda showroom, each with real photos, price and condition. Ask about loading and commercial vehicle finance, and about exchanging your old vehicle.' },
    hi: { name: 'लोडिंग वाहन', title: 'बावड़ीखेड़ा में बिक्री के लिए लोडिंग वाहन – नए और पुराने', h1: 'बिक्री के लिए लोडिंग वाहन', crumb: 'लोडिंग वाहन',
      description: 'लववंशी, बावड़ीखेड़ा (म.प्र.) में बिक्री के लिए नए और पुराने लोडिंग वाहन (पिकअप): फोटो, कीमत, किलोमीटर और कमर्शियल वाहन लोन आवेदन में मदद।',
      intro: 'हमारे बावड़ीखेड़ा शोरूम में उपलब्ध लोडिंग वाहन (पिकअप), असली फोटो, कीमत और स्थिति के साथ। लोडिंग और कमर्शियल वाहन लोन, और पुराने वाहन के एक्सचेंज के बारे में पूछें।' } },
];

/** Vehicles shown on a category page: on sale (available or reserved), matching kind and condition. */
export const inCategory = (c, v) => v.status !== 'sold' && v.category === c.category && (!c.condition || v.condition === c.condition);

/** The most specific category page for a vehicle (used tractor → /vehicles/used-tractors). */
export function categoryFor(v) {
  return VEHICLE_CATEGORIES.find((c) => c.category === v.category && c.condition === v.condition) ?? VEHICLE_CATEGORIES.find((c) => c.category === v.category && !c.condition);
}

/**
 * Smaller copies of vehicle photos. Every build makes 480-px and 800-px WebP copies of the photos of vehicles on sale
 * (scripts/vehicle-images.mjs) and serves them from this website at /vimg/<width>/<storage path>. The original photo in
 * storage is never changed. If a copy does not exist yet (a vehicle added after the last build), vercel.json sends
 * that address to the original photo, so an image can never be missing.
 */
const STORAGE = /^https:\/\/hmvigwwbphxphrhbyjxn\.supabase\.co\/storage\/v1\/object\/public\/(catalog-media\/[^?#]+\.(?:webp|jpe?g|png))$/i;
export const VARIANT_WIDTHS = [480, 800];
/** /vimg/<width>/catalog-media/… for a stored photo, or null for any other address. */
export function photoVariant(url, width) {
  const m = String(url ?? '').match(STORAGE);
  return m ? `/vimg/${width}/${m[1].replace(/\.(jpe?g|png)$/i, '.webp')}` : null;
}
export function photoSrcSet(url) {
  if (!url || !STORAGE.test(url)) return undefined;
  return `${VARIANT_WIDTHS.map((w) => `${photoVariant(url, w)} ${w}w`).join(', ')}, ${url} 1600w`;
}
