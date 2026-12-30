/**
 * Website statistics (Google Analytics 4): consent, events and "no personal data" checks.
 *
 *   npm run test:analytics        (needs nothing else running; add ONLY=text to run some of the groups)
 *
 * Starts its own copy of the website with a made-up Measurement ID. Google's script is replaced by an empty file and
 * every form is answered by a mock: nothing is sent to Google and nothing is written to the real database (any other
 * write is blocked and fails the test). It checks what the website hands to Google's script (window.dataLayer).
 */
import { chromium } from 'playwright';
import { createServer } from 'vite';

const ID = 'G-TEST12345';
process.env.VITE_GA4_ID = ID;
const server = await createServer({ server: { port: Number(process.env.PORT || 5174), strictPort: true, hmr: false, forwardConsole: false }, cacheDir: 'node_modules/.vite-analytics', logLevel: 'error' });
await server.listen();
const BASE = `http://localhost:${server.config.server.port}`;

const results = [];
const check = (ok, name, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `\n      ${detail}`}`); };

// made-up personal details: none of these may ever be handed to Google
const P = { name: 'Zztestperson Zzsurname', phone: '9000000901', email: 'zz.test901@example.com', msg: 'ZZSECRETMESSAGE please call', city: 'Zzvillage', father: 'Zzfather Zzsurname', address: 'Zzhouse 901', tehsil: 'Zztehsil', district: 'Zzdistrict', pin: '465901', reg: 'MP99ZZ0901', price: '876543', loan: '654321', grams: '47.25', ref: 'ZZREF-901', pass: 'Zz-Passw0rd!901' };
const LEAKS = ['zztestperson', 'zzsurname', '9000000901', '90000 00901', 'zz.test901', 'example.com', 'zzsecretmessage', 'zzvillage', 'mp99zz', '876543', '8,76,543', '654321', '6,54,321', '47.25', 'zzref', 'passw0rd', 'access_token', 'zzquery'];
const ALLOWED_PARAMS = new Set(['page_location', 'page_referrer', 'page_title', 'content_group', 'site_language', 'link_location', 'form_type', 'vehicle_category', 'items', 'method']);

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const everything = []; const blocked = []; const pageErrors = [];

/** A fresh visitor. `consent`: the stored answer; `reply`: how the mocked database answers forms ("ok" | "error"). */
async function visitor({ consent = 'yes', width = 1366, height = 850, lang, gpc } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block' });
  const v = { ctx, reply: 'ok', google: [], sent: [] };
  await ctx.addInitScript(([c, l, g]) => {
    if (c && !localStorage.getItem('lw.analytics')) localStorage.setItem('lw.analytics', c);
    if (l) localStorage.setItem('lw.lang', l);
    if (g) Object.defineProperty(navigator, 'globalPrivacyControl', { value: true });
  }, [consent, lang, gpc]);
  await ctx.route((u) => !u.href.startsWith(BASE), async (route) => {
    const req = route.request(); const url = new URL(req.url());
    if (/googletagmanager|google-analytics|doubleclick/.test(url.host)) { v.google.push(url.href); return route.fulfill({ contentType: 'text/javascript', body: '' }); }
    if (/^\/(tel|wa)/.test(url.pathname) || /wa\.me|whatsapp/.test(url.host)) return route.abort();
    const write = !['GET', 'HEAD', 'OPTIONS'].includes(req.method());
    if (!write) return route.continue();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' };
    if (/\/rpc\/(submit_|request_spare_part)/.test(url.pathname)) {
      v.sent.push(url.pathname.split('/').pop());
      return v.reply === 'ok' ? route.fulfill({ status: 200, headers: cors, body: JSON.stringify(P.ref) }) : route.fulfill({ status: 400, headers: cors, body: JSON.stringify({ message: 'mock failure', code: 'P0001' }) });
    }
    if (url.pathname.endsWith('/auth/v1/signup')) {
      v.sent.push('signup');
      return route.fulfill({ status: 200, headers: cors, body: JSON.stringify({ id: '00000000-0000-4000-8000-000000000901', email: P.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, identities: [{ id: 'x' }], created_at: '2026-01-01T00:00:00Z' }) });
    }
    if (/\/rpc\/(finance_directory|service_testimonials|track_service_booking)$/.test(url.pathname)) return route.continue(); // these only read
    blocked.push(`${req.method()} ${url.pathname}`);
    return route.abort();
  });
  ctx.setDefaultTimeout(12000);
  const page = await ctx.newPage(); v.page = page;
  page.on('pageerror', (e) => pageErrors.push(`${page.url()}: ${e.message}`));
  const raw = () => page.evaluate(() => (window.dataLayer ?? []).map((a) => Array.from(a, (x) => (x instanceof Date ? 'date' : x)))).catch(() => []);
  v.raw = raw;
  v.events = async (name) => (await raw()).filter((a) => a[0] === 'event' && (!name || a[1] === name)).map((a) => ({ event: a[1], ...a[2] }));
  v.save = async () => { everything.push(...(await raw()).map((a) => ({ at: page.url(), a }))); };
  v.go = async (path, wait = 1300) => { await v.save(); await page.goto(BASE + path, { waitUntil: 'load' }); await page.waitForSelector('main h1', { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(wait); };
  v.done = async () => { await v.save(); everything.push(...v.google.map((g) => ({ at: 'google', a: g }))); await ctx.close(); };
  return v;
}
const only = (list) => list.map((e) => e.event).filter((e) => !['page_view', 'view_item'].includes(e)).join(', ');
const field = (scope, label) => scope.getByLabel(label).first();

const groups = {
  async consent() {
    const v = await visitor({ consent: null });
    await v.go('/contact', 3200);
    const box = v.page.locator('[data-analytics-consent]');
    check(await box.isVisible() && v.google.length === 0 && (await v.raw()).length === 0 && !(await v.ctx.cookies()).length, 'before an answer: the question is shown, nothing is loaded from Google, no cookies');
    const sizes = await box.locator('button').evaluateAll((b) => b.map((x) => { const r = x.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), getComputedStyle(x).backgroundColor].join(); }));
    check(sizes.length === 2 && sizes[0] === sizes[1], '"No thanks" and "Allow" are the same size and style', sizes.join(' | '));
    await box.getByRole('button', { name: 'No thanks' }).click();
    await v.page.locator('header nav a[href="/finance"]').first().click(); await v.page.waitForTimeout(1500);
    await v.go('/', 3200);
    check(!(await box.isVisible()) && v.google.length === 0 && (await v.raw()).length === 0, 'after "No thanks": nothing is loaded on any page and the question does not come back');
    await v.done();
    const y = await visitor({ consent: null });
    await y.go('/contact', 3000);
    await y.page.locator('[data-analytics-consent]').getByRole('button', { name: 'Allow' }).click(); await y.page.waitForTimeout(2500);
    check(y.google.length === 1 && y.google[0].endsWith(`gtag/js?id=${ID}`) && (await y.events('page_view')).length === 1, 'after "Allow": Google\'s script is loaded once and the visit is counted', y.google.join());
    // withdraw on the privacy page
    await y.ctx.addCookies([{ name: '_ga', value: 'x', url: BASE }, { name: '_ga_TEST12345', value: 'x', url: BASE }, { name: 'other', value: 'x', url: BASE }]);
    await y.go('/privacy');
    await y.page.getByRole('button', { name: 'Do not allow' }).click();
    const n = (await y.raw()).length;
    await y.page.locator('header nav a[href="/finance"]').first().click(); await y.page.waitForTimeout(1500);
    const left = (await y.ctx.cookies()).map((c) => c.name).join();
    check((await y.raw()).length === n && left === 'other' && await y.page.evaluate((id) => window[`ga-disable-${id}`] === true, ID), 'answer withdrawn on the privacy page: Google\'s cookies are removed, its off switch is set and nothing more is recorded', left);
    await y.done();
    const g = await visitor({ consent: null, gpc: true });
    await g.go('/', 3200);
    check(!(await g.page.locator('[data-analytics-consent]').isVisible()) && g.google.length === 0, 'a browser that sends "do not share" (Global Privacy Control): not asked, not measured');
    await g.done();
    const hi = await visitor({ consent: null, width: 360, height: 740 });
    await hi.go('/hi/vehicles/tractors', 3300);
    const o = await hi.page.evaluate(() => { const b = document.querySelector('[data-analytics-consent]')?.getBoundingClientRect(); if (!b) return 'not shown'; const hit = [...document.querySelectorAll('.fixed a[href^="tel:"], .fixed a[href*="wa.me"], a.fixed')].map((x) => x.getBoundingClientRect()).filter((r) => r.width && r.bottom > 300 && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top); return { over: hit.length, wide: b.right > innerWidth || b.left < 0, share: Math.round(100 * b.height / innerHeight) }; });
    check(o.over === 0 && !o.wide && o.share < 35 && /अनुमति दें/.test(await hi.page.locator('[data-analytics-consent]').innerText()), 'phone, Hindi: the question is in Hindi and does not cover the Call / WhatsApp bar', JSON.stringify(o));
    await hi.done();
  },

  async late_consent() {
    const v = await visitor({ consent: null });
    await v.go('/inventory?utm_source=whatsapp&utm_medium=message', 2800);
    await v.page.locator('header nav a[href="/gold-loan"]').first().click(); await v.page.waitForTimeout(1200);
    await v.page.locator('[data-analytics-consent]').getByRole('button', { name: 'Allow' }).click(); await v.page.waitForTimeout(1300);
    const e = await v.events('page_view');
    check(e.length === 1 && e[0].page_location === `${BASE}/gold-loan?utm_source=whatsapp&utm_medium=message`, 'the campaign is kept when the visitor allows statistics on a later page; earlier pages are not sent', JSON.stringify(e));
    await v.done();
  },

  async pages() {
    const v = await visitor();
    await v.go('/service/track?ref=ZZREF-901&phone=9000000901');
    let pv = (await v.events('page_view'))[0];
    const conf = (await v.raw()).find((a) => a[0] === 'config');
    const consent = (await v.raw()).find((a) => a[0] === 'consent');
    check(pv?.page_location === `${BASE}/service/track` && conf[2].page_location === `${BASE}/service/track`, 'booking reference in an address is not sent (page view or Google\'s own settings)', JSON.stringify([pv, conf]));
    check(conf[2].send_page_view === false && conf[2].allow_google_signals === false && conf[2].allow_ad_personalization_signals === false && consent[2].ad_storage === 'denied' && consent[2].ad_user_data === 'denied' && consent[2].ad_personalization === 'denied', 'advertising features are off');
    await v.go('/9000000901-zztestperson?x=zzquery');
    pv = (await v.events('page_view'))[0];
    check(pv?.page_location === `${BASE}/not-found` && pv.content_group === 'Not found', 'an unknown address is reported only as /not-found', JSON.stringify(pv));
    await v.go('/inventory?category=tractor&q=zzquery&utm_source=facebook&utm_campaign=diwali&utm_content=9000000901');
    pv = (await v.events('page_view'))[0];
    check(pv?.page_location === `${BASE}/inventory?category=tractor&utm_source=facebook&utm_campaign=diwali` && pv.content_group === 'Vehicles: tractor', 'campaign tags and vehicle category are kept; search words and a phone number in a tag are dropped', JSON.stringify(pv));
    await v.page.evaluate(() => { history.replaceState(history.state, '', '/inventory?category=tractor&q=zzquery2'); dispatchEvent(new PopStateEvent('popstate', { state: history.state })); }); await v.page.waitForTimeout(1200);
    await v.page.locator('header nav a[href="/finance"]').first().click(); await v.page.waitForTimeout(1500);
    const all = await v.events('page_view');
    check(all.length === 2 && all[1].page_location === `${BASE}/finance` && all[1].content_group === 'Finance' && all[1].page_referrer === all[0].page_location && all[1].page_title !== all[0].page_title, 'typing in the search box is not a new view; moving to another page counts one more, with its own title', JSON.stringify(all));
    const groupsSeen = {};
    for (const [p, want] of [['/', 'Home'], ['/vehicles/used-cars', 'Vehicles: '], ['/gold-loan', 'Gold loan'], ['/service', 'Service centre'], ['/parts', 'Spare parts'], ['/hi/faq', 'Other']]) { await v.go(p); const e = (await v.events('page_view')); groupsSeen[p] = e.length === 1 && String(e[0].content_group).startsWith(want) && e[0].site_language === (p.startsWith('/hi') ? 'hi' : 'en') ? 'ok' : JSON.stringify(e); }
    check(Object.values(groupsSeen).every((x) => x === 'ok'), 'page groups (vehicle category, finance, gold loan, service, parts) and language are reported', JSON.stringify(groupsSeen));
    const link = await v.go('/inventory').then(() => v.page.locator('a[href^="/vehicle/"]').first().getAttribute('href', { timeout: 6000 })).catch(() => null);
    if (link) {
      await v.go(link); const e = await v.events('view_item');
      check(e.length === 1 && e[0].items[0].item_name.length > 5 && link.includes(e[0].items[0].item_id) && !('price' in e[0].items[0]), 'a vehicle page counts a view of that vehicle (public name and category, no price)', JSON.stringify(e));
    } else console.log('SKIP  no vehicle is listed at the moment');
    await v.go('/vehicle/used-swaraj-744-fe-2019-tractor-00000000-0000-4000-8000-000000000901', 2500);
    check((await v.events('view_item')).length === 0, 'a deleted vehicle is not counted as viewed');
    await v.done();
  },

  async private_pages() {
    const v = await visitor();
    for (const p of ['/login', '/signup', '/staff-login', '/reset-password', '/app/customer', '/auth/callback#access_token=zzquery']) await v.go(p, 1500);
    check(v.google.length === 0 && (await v.raw()).length === 0, 'account, sign-in and dashboard pages load nothing from Google and record nothing', v.google.join());
    await v.go('/contact', 1500); const n = (await v.raw()).length;
    await v.page.evaluate(() => { history.pushState({}, '', '/login'); dispatchEvent(new PopStateEvent('popstate')); }); await v.page.waitForTimeout(1300);
    check((await v.raw()).length === n && await v.page.evaluate((id) => window[`ga-disable-${id}`] === true, ID), 'moving from a public page to the login page switches Google off');
    await v.done();
  },

  async clicks() {
    const v = await visitor();
    await v.go('/contact');
    await v.page.evaluate(() => document.addEventListener('click', (e) => { if (e.target.closest('a[href^="tel:"],a[target=_blank]')) e.preventDefault(); }));
    for (const s of ['footer a[href^="tel:"]', 'a.fixed[href*="wa.me/"]']) await v.page.locator(s).first().click();
    const c = (await v.events()).filter((e) => e.event !== 'page_view').map((e) => `${e.event}:${e.link_location}`);
    check(c.join() === 'phone_click:footer,whatsapp_click:floating_button', 'phone and WhatsApp taps are counted with their place on the page, and are not enquiries', c.join());
    await v.page.evaluate(() => { const a = document.createElement('a'); a.href = 'https://wa.me/?text=zzquery'; a.target = '_blank'; a.textContent = 'x'; document.querySelector('main').append(a); a.click(); });
    check((await v.events()).filter((e) => e.event === 'whatsapp_click').length === 1, 'a "share on WhatsApp" link is not counted as contacting the business');
    await v.done();
    const m = await visitor({ width: 390, height: 800 });
    await m.go('/vehicles/tractors');
    await m.page.evaluate(() => document.addEventListener('click', (e) => { if (e.target.closest('a[href^="tel:"]')) e.preventDefault(); }));
    await m.page.locator('.fixed a[href^="tel:"]').first().click();
    check((await m.events('phone_click'))[0]?.link_location === 'sticky_bar', 'phone: the Call button in the bottom bar is counted');
    await m.done();
  },
};

/** Fill a form, send it with mistakes, with a failing database, then successfully. */
function formGroup(name, { path, open, scope, fill, type, event, group, category }) {
  groups[name] = async () => {
    const v = await visitor(); const { page } = v;
    await v.go(path, 1800); if (open) await open(page);
    if (typeof group === 'function') ({ group, category } = await group(page));
    const f = scope ? scope(page) : page.locator(`form[data-lead-form="${type}"]`).first();
    const press = async () => { await f.locator('[type=submit], button[data-lead-form]').first().click(); await page.waitForTimeout(900); };
    await press();
    const a = only(await v.events()); const sentEarly = v.sent.length;
    await fill(f, page);
    v.reply = 'error'; await press();
    const b = only(await v.events()); const tried = v.sent.length;
    v.reply = 'ok'; await press(); await page.waitForTimeout(400);
    const ev = (await v.events()).filter((e) => !['page_view', 'view_item'].includes(e.event));
    check(a === 'form_send_click' && sentEarly === 0 && b === 'form_send_click, form_send_click' && tried === 1, `${name}: pressing Send with mistakes, or a failed send, is only a button press`, `${a} | ${b} | sent ${sentEarly}/${tried}`);
    const lead = ev.filter((e) => e.event === 'generate_lead'); const own = ev.filter((e) => e.event === event);
    check(ev.length === 5 && lead.length === 1 && own.length === 1 && lead[0].form_type === type && lead[0].content_group === group && (!category || lead[0].vehicle_category === category), `${name}: a received form counts once as generate_lead and once as ${event}`, JSON.stringify(ev.map(({ event: e, form_type, content_group, vehicle_category }) => ({ e, form_type, content_group, vehicle_category }))) + v.sent.join());
    await v.done();
  };
}
const address = async (f) => { await field(f, /^Father’s name/).fill(P.father); await field(f, /^House number/).fill(P.address); await field(f, /^Village or town/).fill(P.city); await field(f, /^Tehsil/).fill(P.tehsil); await field(f, /^District/).fill(P.district); await field(f, /^PIN code/).fill(P.pin); };
const person = async (f) => { await field(f, /name/i).fill(P.name); await field(f, /mobile/i).fill(P.phone); await address(f); };
const finance = async (f) => {
  await field(f, /^Full name/).fill(P.name); await field(f, /^Mobile number/).fill(P.phone); await field(f, /^Email/).fill(P.email); await address(f);
  await field(f, /brand and model/).fill('Swaraj 744'); await field(f, /vehicle price/).fill(P.price); await field(f, /Finance amount/).fill(P.loan);
  await field(f, /Employment/).selectOption({ index: 1 }); await f.locator('#fe-consent').check();
};
formGroup('vehicle enquiry', { path: '/inventory', type: 'vehicle_enquiry', event: 'vehicle_enquiry_sent',
  // on a listed vehicle's page, or (nothing in stock) on a vehicle category page
  open: async (p) => { const a = p.locator('main a[href^="/vehicle/"]').first(); const to = await a.getAttribute('href').catch(() => null) ?? '/vehicles/jcb'; await p.goto(BASE + to); await p.waitForTimeout(2500); },
  group: async (p) => { const e = await p.evaluate(() => [...window.dataLayer].find((x) => x[1] === 'page_view')[2].content_group); return { group: e, category: e.replace('Vehicles: ', '') }; }, fill: async (f) => { await person(f); await f.locator('textarea').fill(P.msg); } });
formGroup('visit request on the contact page', { path: '/contact', scope: (p) => p.locator('main form').first(), open: (p) => p.locator('main form select').first().selectOption('general'), type: 'general_enquiry', event: 'general_enquiry_sent', group: 'Other', fill: async (f) => { await person(f); await f.locator('textarea').fill(P.msg); } });
formGroup('finance enquiry', { path: '/finance/tractor-loan', type: 'finance_enquiry', event: 'finance_enquiry_sent', group: 'Finance', category: 'tractor', fill: finance });
formGroup('callback request', { path: '/finance-partners', type: 'callback_request', event: 'callback_request_sent', group: 'Finance', fill: finance,
  open: async (p) => { await p.locator('main a[href^="/finance-partners/"]').first().click(); await p.getByRole('button', { name: 'Request a callback' }).first().click(); await p.waitForTimeout(1200); } });
formGroup('gold-loan enquiry', { path: '/gold-loan', type: 'gold_loan', event: 'gold_loan_enquiry_sent', group: 'Gold loan', fill: async (f) => { await person(f); await field(f, /grams/).fill(P.grams); await field(f, /loan amount/).fill(P.loan); await f.locator('#gold-consent').check(); } });
formGroup('service booking', { path: '/service/book', type: 'service_booking', event: 'service_enquiry_sent', group: 'Service centre', fill: async (f, p) => {
  await f.locator('#bk-name').fill(P.name); await f.locator('#bk-phone').fill(P.phone); await f.locator('#bk-email').fill(P.email); await f.locator('#bk-category option:nth-child(2)').waitFor({ state: 'attached' }); await f.locator('#bk-category').selectOption({ index: 1 }); await p.waitForTimeout(500);
  for (const id of ['brand', 'model']) { const s = f.locator(`#bk-${id}`); if (await s.evaluate((x) => x.tagName) === 'SELECT') await s.selectOption({ index: 1 }); else await s.fill('Test'); }
  await f.locator('#bk-registration_no').fill(P.reg); await field(f, /Other service/).fill('Oil change'); await f.locator('textarea').first().fill(P.msg); await f.locator('#bk-consent').check(); } });
formGroup('spare-part request', { path: '/parts', type: 'spare_part', event: 'parts_request_sent', group: 'Spare parts', scope: (p) => p.getByRole('dialog'),
  open: async (p) => { await p.getByRole('button', { name: /request/i }).first().click(); await p.waitForTimeout(500); },
  fill: async (f) => { await field(f, /Part name/).fill('Clutch plate'); await field(f, /Your name/).fill(P.name); await field(f, /Mobile number/).fill(P.phone); } });

groups.registration = async () => {
  const v = await visitor();
  await v.go('/signup'); const { page } = v;
  await field(page, /^Full name/).fill(P.name); await field(page, /^Email address/).fill(P.email);
  const pw = page.locator('input[autocomplete="new-password"]'); await pw.nth(0).fill(P.pass); await pw.nth(1).fill(P.pass); await page.locator('input[type=checkbox]').first().check();
  await page.locator('button[type=submit]').click(); await page.waitForTimeout(1500);
  const quiet = (await v.raw()).length === 0 && v.google.length === 0;
  const kept = await page.evaluate(() => localStorage.getItem('lw.analytics.signup'));
  await v.go('/contact', 1600); const first = await v.events('sign_up');
  await v.go('/faq', 1600); const second = await v.events('sign_up');
  check(v.sent.join() === 'signup' && quiet && kept === '1' && first.length === 1 && second.length === 0, 'a new customer account is counted once, on the next public page, never from the account page', JSON.stringify([v.sent, quiet, kept, first, second]));
  await v.done();
  const n = await visitor({ consent: 'no' });
  await n.go('/contact'); const m0 = await n.page.locator('main form').first();
  await person(m0); await m0.locator('textarea').fill(P.msg); await m0.locator('[type=submit]').click(); await n.page.waitForTimeout(1000);
  check(n.sent.join() === 'submit_enquiry' && n.google.length === 0 && (await n.raw()).length === 0 && /ZZREF-901/.test(await n.page.innerText('main')), 'without permission the forms work exactly the same and nothing is recorded', n.sent.join());
  await n.done();
};

// five groups at a time
const queue = Object.entries(groups).filter(([n]) => !process.env.ONLY || n.includes(process.env.ONLY));
await Promise.all(Array.from({ length: 5 }, async () => { for (let g; (g = queue.shift());) { try { await g[1](); } catch (e) { check(false, `${g[0]}: test could not finish`, e.message.split('\n').slice(0, 4).join(' ')); } } }));

const text = JSON.stringify(everything).toLowerCase();
const found = LEAKS.filter((x) => everything.some((e) => JSON.stringify(e.a).toLowerCase().includes(x)));
check(everything.length > 0 && found.length === 0, `no personal data in anything handed to Google (${everything.length} entries searched for ${LEAKS.length} test details)`, found.join(', '));
check(!/\b[6-9]\d{9}\b/.test(text.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, '').replace(/"at":"[^"]*"/g, '')), 'no 10-digit mobile number of any kind in what is handed to Google');
const extra = [...new Set(everything.filter((e) => Array.isArray(e.a) && e.a[0] === 'event').flatMap((e) => Object.keys(e.a[2] ?? {})))].filter((k) => !ALLOWED_PARAMS.has(k));
check(extra.length === 0, 'only the documented event details are used', extra.join());
check(blocked.length === 0, 'the test wrote nothing to the real database', [...new Set(blocked)].join(', '));
check(pageErrors.length === 0, 'no errors in the pages', [...new Set(pageErrors)].slice(0, 3).join(' | '));

const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
await browser.close(); await server.close();
process.exit(failed ? 1 : 0);
