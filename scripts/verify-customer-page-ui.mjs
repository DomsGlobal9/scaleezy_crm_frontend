/**
 * Drives the customer page in a real browser against the running CRM service and web app, signed
 * in with the cookie Inventory sets. What the screen shows is checked against the service's own
 * answer, so a wrong number or a missing event fails here.
 *
 *   npm run verify:customer-page-ui      (service on 4008, web app on 5176, LOCAL database with
 *                                          backend/src/scripts/fixtures/local-customer-page.sql loaded)
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.CRM_APP_URL || 'http://localhost:5176';
const API = process.env.CRM_API_URL || 'http://localhost:4008/api/v1';
const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, 'screenshots');
mkdirSync(shots, { recursive: true });
const backend = path.resolve(here, '..', '..', 'backend');

let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : `  -- ${JSON.stringify(detail)}`}`);
  if (!ok) failures += 1;
};
/** A real sign-in through the LOCAL Inventory server (backend/src/scripts/test-login.ts): CRM holds no signing secret. */
const tokenFor = (who) => execFileSync('npm', ['run', '--silent', 'login:test', '--', who], { cwd: backend, encoding: 'utf8', shell: true }).trim();
const rupees = (n) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
const phone = (p) => { const m = /^\+91(\d{5})(\d{5})$/.exec(p || ''); return m ? `+91 ${m[1]} ${m[2]}` : (p || ''); };
const day = (iso) => { const d = new Date(iso); return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }); };

async function api(token, p) {
  const res = await fetch(`${API}${p}`, { headers: { authorization: `Bearer ${token}` } });
  return (await res.json()).data;
}

async function signedIn(browser, token, viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  await context.addCookies([{ name: 'token', value: token, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
  const page = await context.newPage();
  page.on('pageerror', e => { console.log('      page error:', e.message); failures += 1; });
  return { context, page };
}

async function main() {
  const owner = tokenFor('owner');
  // The customer with the most bills in the test shop: the busiest page.
  const list = await api(owner, '/customers?pageSize=100');
  const busiest = [...list.customers].sort((a, b) => b.orders - a.orders)[0];
  // Someone with nothing at all on their timeline: no bills is not enough, they may have looked at the online shop.
  let quiet = null;
  for (const c of list.customers.filter(x => x.orders === 0 && !x.hasPast)) {
    if ((await api(owner, `/customers/${c.id}/timeline?limit=1`)).events.length === 0) { quiet = c; break; }
  }
  const expected = await api(owner, `/customers/${busiest.id}`);
  const firstPage = await api(owner, `/customers/${busiest.id}/timeline?limit=30`);
  const returnsOnly = await api(owner, `/customers/${busiest.id}/timeline?kind=returns&limit=30`);

  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });

  // ── From the list to the page, on a laptop ──
  {
    const { context, page } = await signedIn(browser, owner, { width: 1280, height: 900 });
    await page.goto(`${APP}/customers`);
    const box = page.getByLabel('Search customers');
    // By code: several test customers can share a name ("Test Buyer"), never a code.
    const findBy = busiest.code || busiest.name;
    await box.fill(findBy);
    await page.waitForURL(/[?&]q=/, { timeout: 10000 });
    const row = page.getByTestId('customer-row').filter({ hasText: findBy }).first();
    await row.waitFor({ timeout: 10000 });
    await row.click();
    await page.waitForURL(new RegExp(`/customers/${busiest.id}$`), { timeout: 10000 });
    check('clicking a list row opens that customer', true);

    const profile = page.getByTestId('profile');
    await profile.waitFor({ timeout: 15000 });
    const p = expected.profile;
    const ptext = await profile.innerText();
    const wants = [p.name, p.code, p.phone ? phone(p.phone) : null, p.email, ...p.tags].filter(Boolean);
    check('profile shows name, code, phone (+91 spaced), email and groups', wants.every(w => ptext.includes(w)), wants.filter(w => !ptext.includes(w)));
    if (p.birthday) {
      const [mm, dd] = p.birthday.split('-').map(Number);
      const want = `${dd} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][mm - 1]}`;
      check(`birthday shown as "${want}"`, ptext.includes(want));
    }
    const consent = await page.getByTestId('consent').innerText();
    if (p.consent.whatsappOffers && !p.consent.stoppedAt) {
      check('consent says yes, with who recorded it', /WhatsApp offers: yes/.test(consent) && (!p.consent.by || consent.includes(p.consent.by)), consent);
    } else {
      check('consent says not agreed (or STOP)', /not agreed|STOP/.test(consent), consent);
    }

    const n = expected.numbers;
    check(`lifetime spend ${rupees(n.lifetimeSpend)} and ${n.bills} bills`, (await page.getByTestId('num-spend').innerText()).includes(rupees(n.lifetimeSpend)) && (await page.getByTestId('num-spend').innerText()).includes(`${n.bills} bill`));
    if (n.averageBill !== null) check(`average bill ${rupees(n.averageBill)}`, (await page.getByTestId('num-average').innerText()).includes(rupees(n.averageBill)));
    if (n.lastVisit) check(`last visit ${day(n.lastVisit)}`, (await page.getByTestId('num-last').innerText()).includes(day(n.lastVisit)));
    // Points, credit and returns: shown when there are some, left out when there are none (the page was too long).
    const shownIf = async (testid, has, want) => (has ? (await page.getByTestId(testid).innerText()).includes(want) : (await page.getByTestId(testid).count()) === 0);
    check(`points ${n.loyaltyPoints.toLocaleString('en-IN')} (left out at 0)`, await shownIf('num-points', n.loyaltyPoints > 0, n.loyaltyPoints.toLocaleString('en-IN')));
    check(`store credit ${rupees(n.storeCredit)} (left out at 0)`, await shownIf('num-credit', n.storeCredit > 0, rupees(n.storeCredit)));
    check(`returns ${n.returns}, ${rupees(n.refunded)} refunded (left out at 0)`, await shownIf('num-returns', n.returns > 0, `${rupees(n.refunded)} refunded`));
    const ptextNow = await profile.innerText();
    check('empty fields are left out, not shown as a dash', (!!p.gstNumber || !/GSTIN/.test(ptextNow)) && !/\n—\n/.test(ptextNow), ptextNow);

    // What they wear, the first tab: one line each, the reading's colours named.
    const reading = (await (await fetch(`${API}/counter/card/${busiest.id}`, { headers: { authorization: `Bearer ${owner}` } })).json()).data.dna;
    const tastes = (await page.getByTestId('tastes').innerText()).toLowerCase();
    check('What they wear is the tab open first', await page.getByRole('tab', { name: 'What they wear' }).getAttribute('aria-selected') === 'true');
    if (reading.kinds.length) check('what they buy is spelled out', tastes.includes(reading.kinds[0].toLowerCase()), tastes);
    if (reading.colours.length) check(`their colours are named (${reading.colours.join(', ')})`, reading.colours.every(c => tastes.includes(c.toLowerCase())), tastes);
    check('never "other"', !/\bothers?\b/.test(tastes), tastes);

    // Everything lines up (the owner, 28 Oct): one left edge inside the cards, and the header's right edge is the side column's.
    const edges = await page.evaluate(() => {
      const left = (sel) => { const el = document.querySelector(sel); return el ? Math.round(el.getBoundingClientRect().left) : null; };
      const right = (sel) => { const el = document.querySelector(sel); return el ? Math.round(el.getBoundingClientRect().right) : null; };
      return {
        lefts: { back: left('.cp-rh .rh-back'), reach: left('.cp-reach-item'), numbers: left('.cp-num'), firstTab: left('.cp-tab'), firstLabel: left('.ct-label') },
        cards: { header: left('.cp-head'), main: left('.cp-main') },
        rights: { header: right('.cp-head'), rail: right('.cp-rail'), railCard: right('.cp-rail .wk-card') },
        railText: left('.cp-rail .wk-head h2') - left('.cp-rail .wk-card'), mainText: left('.cp-tab') - left('.cp-main')
      };
    });
    const ls = Object.values(edges.lefts).filter(v => v !== null);
    check('aligned: the back arrow, contact line, numbers, first tab and the labels all start at one edge', ls.length >= 4 && Math.max(...ls) - Math.min(...ls) <= 1, edges.lefts);
    check('aligned: the header and the tabs card share their left edge; the header and the side column their right edge', Math.abs(edges.cards.header - edges.cards.main) <= 1 && Math.abs(edges.rights.header - edges.rights.rail) <= 1 && Math.abs(edges.rights.rail - edges.rights.railCard) <= 1, edges);
    check('aligned: the side cards\' text sits as far in as the tabs\' text', Math.abs(edges.railText - edges.mainText) <= 1, edges);

    await page.getByRole('tab', { name: 'Timeline' }).click();

    // The timeline: the first page as the service gave it, in order.
    const events = page.getByTestId('event');
    await events.first().waitFor({ timeout: 15000 });
    check(`timeline shows the first ${firstPage.events.length} events`, await events.count() === firstPage.events.length, await events.count());
    const titles = await events.locator('.cp-ev-title').allInnerTexts();
    check('timeline in the service\'s order, newest first', JSON.stringify(titles) === JSON.stringify(firstPage.events.map(e => e.title)));
    const firstBill = firstPage.events.find(e => e.kind === 'bill' && !e.flag);
    if (firstBill) {
      const t = await events.filter({ hasText: firstBill.title }).first().innerText();
      check(`a bill row shows its amount ${rupees(firstBill.amount)}`, t.includes(rupees(firstBill.amount)), t);
    }
    const note = firstPage.events.find(e => e.kind === 'note' && e.dayOnly);
    if (note) check('a note shows its words, without a made-up time', (await events.filter({ hasText: note.detail }).first().locator('.cp-when').count()) === 0);
    check('days are headed', (await page.locator('.cp-day').count()) >= 1);
    await page.screenshot({ path: path.join(shots, 'customer-page-desktop.png'), fullPage: true });

    // Show earlier.
    if (firstPage.nextBefore) {
      const before = await events.count();
      await page.getByRole('button', { name: 'Show earlier' }).click();
      await page.waitForFunction((n) => document.querySelectorAll('[data-testid="event"]').length > n, before, { timeout: 15000 });
      const second = await api(owner, `/customers/${busiest.id}/timeline?limit=30&before=${encodeURIComponent(firstPage.nextBefore)}`);
      check(`"Show earlier" adds the next ${second.events.length}`, await events.count() === before + second.events.length, await events.count());
      const ids = await events.evaluateAll(els => els.map(el => el.dataset.id));
      check('no event appears twice after "Show earlier"', new Set(ids).size === ids.length, ids.length - new Set(ids).size);
    }

    // A filter chip: only if this customer has returns (which customer is busiest depends on the local data).
    if (returnsOnly.events.length > 0) {
    await page.getByRole('button', { name: 'Returns' }).click();
    // Wait for the returns themselves: while the filter loads, the list is briefly empty, and an
    // empty list would pass "every event is a return" trivially.
    await page.waitForFunction(() => { const els = [...document.querySelectorAll('[data-testid="event"]')]; return els.length > 0 && els.every(el => el.dataset.kind === 'return'); }, null, { timeout: 15000 });
    check(`"Returns" shows only returns, ${returnsOnly.events.length} of them`, await events.count() === returnsOnly.events.length, await events.count());
    check('the chosen chip is marked', await page.getByRole('button', { name: 'Returns' }).getAttribute('aria-pressed') === 'true');
    }

    // Back to the list as it was left.
    await page.getByRole('button', { name: 'Customers' }).click();
    await page.waitForURL(/\/customers\?q=/, { timeout: 10000 });
    check('"← Customers" goes back to the list with the search kept', (await page.getByLabel('Search customers').inputValue()) === findBy);
    await context.close();
  }

  // ── The same page on a phone ──
  {
    const { context, page } = await signedIn(browser, owner, { width: 390, height: 844 });
    await page.goto(`${APP}/customers/${busiest.id}?tab=timeline`);
    await page.getByTestId('event').first().waitFor({ timeout: 15000 });
    const widths = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
    check('phone: no sideways scroll', widths.scroll <= widths.inner, widths);
    const overflow = await page.evaluate(() => {
      const w = window.innerWidth;
      return [...document.querySelectorAll('main *')]
        .filter(el => !el.closest('.cp-chips') && el.getBoundingClientRect().right > w + 1)
        .map(el => el.className || el.tagName).slice(0, 5);
    });
    check('phone: nothing sticks out past the right edge (the chip row scrolls on its own)', overflow.length === 0, overflow);
    await page.screenshot({ path: path.join(shots, 'customer-page-phone.png'), fullPage: true });
    await context.close();
  }

  // ── A tablet or a narrow window (800px): the name is never squeezed by the buttons ──
  {
    const { context, page } = await signedIn(browser, owner, { width: 800, height: 900 });
    await page.goto(`${APP}/customers/${busiest.id}`);
    await page.getByTestId('profile').waitFor({ timeout: 15000 });
    const head = await page.evaluate(() => {
      const h1 = document.querySelector('.cp-rh .rh-title'), acts = document.querySelector('.cp-rh .rh-actions');
      const lh = parseFloat(getComputedStyle(h1).lineHeight);
      const r = (el) => el.getBoundingClientRect();
      return { nameLines: Math.round(r(h1).height / lh), nameWidth: Math.round(r(h1).width), actsTop: Math.round(r(acts).top), nameBottom: Math.round(r(h1).bottom), nameRight: Math.round(r(h1).right), actsLeft: Math.round(r(acts).left) };
    });
    check('800px: the name on one line, not squeezed into a column', head.nameLines <= 1, head);
    // The record header (9 Dec): the buttons below the name, or clear to its right; never over it.
    check('800px: the buttons below the name or clear to its right', head.actsTop > head.nameBottom || head.actsLeft >= head.nameRight, head);
    await page.screenshot({ path: path.join(shots, 'customer-page-800.png') });
    await context.close();
  }

  // ── Edges ──
  {
    const { context, page } = await signedIn(browser, owner, { width: 1280, height: 800 });
    if (quiet) {
      await page.goto(`${APP}/customers/${quiet.id}?tab=timeline`);
      await page.getByTestId('timeline-empty').waitFor({ timeout: 15000 });
      check(`${quiet.name} (no bills): "Nothing here yet", last visit "Not yet"`, (await page.getByTestId('num-last').innerText()).includes('Not yet'));
    }
    await page.goto(`${APP}/customers/00000000-0000-4000-8000-000000000000`);
    await page.getByRole('heading', { name: 'This customer could not be found' }).waitFor({ timeout: 15000 });
    const text = await page.locator('body').innerText();
    check('an unknown customer: one plain sentence, no toast, nothing technical', !/404|Not found\.|statusCode|undefined/.test(text) && (await page.locator('[role="status"]:visible').count()) === 0, text.slice(0, 200));
    await context.close();
  }
  {
    const { context, page } = await signedIn(browser, tokenFor('warehouse'), { width: 1280, height: 800 });
    await page.goto(`${APP}/customers/${busiest.id}`);
    await page.getByTestId('crm-not-theirs').waitFor({ timeout: 15000 }); // since 23 Dec: CRM is not one of their apps
    check('a role without customer access sees the plain refusal, not the page', (await page.getByTestId('profile').count()) === 0);
    await context.close();
  }

  await browser.close();
  console.log(failures === 0 ? '\nAll customer page UI checks passed.' : `\n${failures} UI check(s) FAILED.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch(e => { console.error(e); process.exit(1); });
