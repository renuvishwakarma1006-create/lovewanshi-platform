/**
 * Smoke test for the public website and sign-in guards. It only reads: no accounts,
 * forms or data are created, so it is safe to run against the live site.
 *
 *   npm run dev                      # in one terminal
 *   npm run test:smoke               # in another (BASE_URL=https://… to test a deployment)
 *
 * Needs a Chromium for Playwright (`npx playwright install chromium` once, if not present).
 */
import { chromium } from 'playwright';

const BASE = (process.env.BASE_URL || 'http://localhost:5173').replace(/\/$/, '');
const results = [];
const check = (ok, name) => { results.push({ ok, name }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); };
const path = (page) => new URL(page.url()).pathname;

const PUBLIC_PAGES = ['/', '/inventory', '/vehicles/tractors', '/vehicles/used-cars', '/vehicles/jcb', '/finance/tractor-loan', '/finance/used-vehicle-loan', '/faq', '/finance', '/finance-partners', '/service', '/service/book', '/service/track', '/parts', '/gold-loan', '/reviews', '/contact', '/privacy', '/about', '/terms', '/login', '/signup', '/staff-login', '/recover'];
const GUARDED = [['/app/owner', '/staff-login'], ['/app/manager', '/staff-login'], ['/app/employee', '/staff-login'], ['/app/owner/staff', '/staff-login'], ['/app/owner/customer-logins', '/staff-login'], ['/app/customer', '/login'], ['/app/bank', '/login']];

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
const errors = [];
let blocking = false; // true while a page file is withheld on purpose (the development server reports that as a page error)
page.on('pageerror', (e) => { if (!(blocking && /dynamically imported module.*Contact/.test(e.message))) errors.push(`${page.url()} :: ${e.message}`); });
try {
  for (const p of PUBLIC_PAGES) {
    await page.goto(BASE + p, { waitUntil: 'networkidle' });
    const text = await page.innerText('body');
    check(path(page) === p && text.length > 200 && !/Something went wrong/i.test(text), `public page ${p} renders`);
  }
  // the header: the logo, menu and buttons never touch each other, on laptops, tablets and phones
  for (const p of ['/contact', '/hi/contact']) {
    await page.goto(BASE + p, { waitUntil: 'networkidle' });
    const touching = [];
    for (const width of [320, 360, 390, 768, 1024, 1280, 1300, 1340, 1366, 1440, 1536, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(80);
      const gap = await page.evaluate(() => {
        const parts = [...document.querySelector('header > div').children].filter((k) => k.getBoundingClientRect().width)
          .map((k) => [k, ...k.querySelectorAll('*')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 1)).map((r) => [Math.min(...r.map((x) => x.left)), Math.max(...r.map((x) => x.right))]);
        return Math.min(innerWidth - parts.at(-1)[1], ...parts.slice(1).map((x, i) => x[0] - parts[i][1]));
      });
      if (gap < 4) touching.push(`${width}px`);
    }
    check(touching.length === 0, `header fits at 12 screen widths (${p})${touching.length ? `: too tight at ${touching.join(', ')}` : ''}`);
  }
  await page.setViewportSize({ width: 1360, height: 900 });
  await page.evaluate(() => localStorage.setItem('lw.lang', 'en')); // opening /hi/… made Hindi the remembered language
  await page.goto(BASE + '/inventory', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  // vehicles from the database, or the "new stock is being added" message when the shop has none listed
  check((await page.locator('a[href^="/vehicle/"]').count()) > 0 || /New stock is being added/.test(await page.innerText('main')), 'inventory shows the database stock (or the empty-stock message)');

  await page.goto(BASE + '/login', { waitUntil: 'networkidle' });
  const login = await page.innerText('main');
  check(/Email address/.test(login) && /Password/.test(login) && !/Google|one-time code/i.test(login), 'customer login is email + password only');
  await page.click('button[type=submit]');
  check(/valid email/i.test(await page.innerText('body')), 'customer login validates the email');

  await page.goto(BASE + '/staff-login', { waitUntil: 'networkidle' });
  await page.fill('input[autocomplete=username]', 'emp-999');
  check((await page.inputValue('input[autocomplete=username]')) === 'EMP-999', 'staff ID is upper-cased');

  for (const [from, to] of GUARDED) {
    await page.goto(BASE + from, { waitUntil: 'networkidle' });
    check(path(page) === to, `signed-out ${from} redirects to ${to}`);
  }
  for (const p of ['/demo', '/?mode=demo']) {
    await page.goto(BASE + p, { waitUntil: 'networkidle' });
    check(path(page) === '/', `old demo link ${p} goes to the home page`);
  }

  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.setItem('lw.lang', 'hi'));
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  check(/[\u0900-\u097F]{3,}/.test(await page.innerText('body')), 'Hindi translation loads when Hindi is chosen');
  await page.evaluate(() => localStorage.setItem('lw.lang', 'en'));

  // a page file that cannot be downloaded: a message with a way on, never an empty page or an endless reload; the next page works
  // (withheld before the home page opens, because the website now fetches the pages people open most ahead of time)
  blocking = true;
  await page.route(/\/(assets\/Contact-[^/]*\.js|src\/pages\/site\/Contact\.tsx)/, (r) => r.fulfill({ status: 404, body: 'x' }));
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  let loads = 0; page.on('load', () => { loads++; });
  await page.locator('header a[href="/contact"]').first().click();
  await page.getByText('This page did not load').waitFor({ timeout: 15000 }).catch(() => undefined);
  check(/This page did not load/.test(await page.innerText('body')) && loads <= 2, `a missing page file shows a message (${loads} automatic reload)`);
  await page.locator('header a[href="/inventory"]').first().click();
  await page.waitForTimeout(1500);
  check(!/This page did not load/.test(await page.innerText('body')), 'the next page opens normally after that');
  blocking = false;
  await page.unroute(/\/(assets\/Contact-[^/]*\.js|src\/pages\/site\/Contact\.tsx)/);

  check(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
