// Links between a page and the pages a visitor needs next (vehicles ↔ finance help ↔ service ↔ gold loan), as
// [path, English label, Hindi label]. One source for the plain-HTML pages (scripts/seo-build.mjs) and the service pages
// (src/components/site/RelatedLinks.tsx). Every link is also a real link on the visible page.
import { VEHICLE_CATEGORIES } from './vehicle-url.js';
import { FINANCE_PAGES, financePathFor } from './finance-pages.js';

const FINANCE = ['/finance', 'Vehicle finance help', 'वाहन लोन सहायता'];
const GOLD = ['/gold-loan', 'Gold loan assistance', 'गोल्ड लोन सहायता'];
const INVENTORY = ['/inventory', 'All vehicles for sale', 'बिक्री के लिए सभी वाहन'];
const SELL = ['/contact?topic=sell', 'Sell or exchange your vehicle', 'पुराना वाहन बेचें या एक्सचेंज करें'];
const USED_LOAN = ['/finance/used-vehicle-loan', 'Used vehicle loan help', 'पुराने वाहन के लोन में मदद'];

/** The main vehicle kinds (without the new/used versions). The service categories use the same names in the address. */
export const MAIN_CATEGORIES = VEHICLE_CATEGORIES.filter((c) => !c.condition);
export const categoryLinks = () => MAIN_CATEGORIES.map((c) => [`/vehicles/${c.slug}`, c.en.name, c.hi.name]);
/** Hindi name of a service category (its name in the catalogue is English). */
export const serviceNameHi = (slug, name) => MAIN_CATEGORIES.find((c) => c.slug === slug)?.hi.name ?? name;

const financeLink = (category) => {
  const f = FINANCE_PAGES.find((x) => x.category === category);
  return f ? [financePathFor(category), f.en.h1, f.hi.h1] : FINANCE;
};
const serviceLink = (slug) => { const c = MAIN_CATEGORIES.find((x) => x.slug === slug); return c ? [`/service/${slug}`, `Service and repair: ${c.en.name}`, `सर्विस और रिपेयर: ${c.hi.name}`] : null; };

/** @param {string} path English address of the page  @param {{condition?: string, category?: string}} [vehicle] for a listing page */
export function relatedLinks(path, vehicle) {
  const [, section, slug] = path.split('/');
  if (section === 'service' && !slug) return [...categoryLinks(), FINANCE];
  if (section === 'service') {
    const c = MAIN_CATEGORIES.find((x) => x.slug === slug);
    return c ? [[`/vehicles/${c.slug}`, `${c.en.name} for sale`, `बिक्री के लिए ${c.hi.name}`], financeLink(c.category), INVENTORY] : [];
  }
  if (section === 'vehicles') {
    const c = VEHICLE_CATEGORIES.find((x) => x.slug === slug);
    return c ? [financeLink(c.category), serviceLink(c.service), SELL, INVENTORY].filter(Boolean) : [];
  }
  if (section === 'vehicle' && vehicle) {
    const c = MAIN_CATEGORIES.find((x) => x.category === vehicle.category);
    return [...(c ? [[`/vehicles/${c.slug}`, `All ${c.en.name}`, `सभी ${c.hi.name}`]] : []), INVENTORY, financeLink(vehicle.category), ...(vehicle.condition === 'used' ? [USED_LOAN] : [])];
  }
  if (section === 'finance' && slug) {
    const f = FINANCE_PAGES.find((x) => x.slug === slug);
    return f ? [...(f.service ? [serviceLink(f.service)] : []), GOLD, ...FINANCE_PAGES.filter((x) => x !== f).map((x) => [`/finance/${x.slug}`, x.en.h1, x.hi.h1])].filter(Boolean) : [];
  }
  return [];
}
