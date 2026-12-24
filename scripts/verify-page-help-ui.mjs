/**
 * "How it works" on every page, in a real browser (approved 16 Dec 2026: mockups/how-it-works.html, "in all langs").
 *
 *   1. The words: every language has every page, three steps each, the same Boutique and Logistics lines as English;
 *      Boutique and parcel lines are left out for a shop without them
 *   2. Every page (25): the button is beside the title; it opens that page's help (title, three steps, who can use
 *      it) in a popup in the middle of the screen ("no side opening", 16 Dec); Escape or a click outside closes it
 *      and puts the focus back on the button; nothing opens by itself
 *   3. Languages: हिन्दी shows Hindi, is remembered after a reload, and English comes back; a change glides the bead and
 *      writes the words in (never on opening; a fade with less motion); a language loads only when chosen; another tab
 *      follows at once; switching back and forth quickly ends whole
 *   3a. Opening and closing: it grows out of its button and the words write in after it lands; the cross, Escape and a
 *      click outside shrink it back and give the focus to the button; a phone's sheet sinks; less motion: none of it
 *   4. A phone: the button is just its "?" (44 px); the help is a full-width sheet from the bottom; no page is wider
 *      than the screen
 *   6. Settings: every section's steps and line and every automatic message's "How it works", in all five languages,
 *      whole, with the shop's numbers filled in; the languages inside one, and the page's help follows
 *   5. A Boutique shop (the test shop switched for a moment, then back): Due and ready and Appointments have help,
 *      with the Boutique lines; no parcel line without Logistics
 *
 *   node scripts/verify-page-help-ui.mjs      (CRM on 4008, the app on 5176, Inventory on 4016)
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = process.env.CRM_APP_URL || 'http://localhost:5176';
const API = process.env.CRM_API_URL || 'http://localhost:4008/api/v1';
const SHOP = 'verify-suites-tenant';
const here = path.dirname(fileURLToPath(import.meta.url));
const backend = path.resolve(here, '..', '..', 'backend');
const shots = path.join(here, 'screenshots');
const help = await import(pathToFileURL(path.resolve(here, '..', 'src', 'help', 'pages', 'index.js')).href);
const settingsLangs = Object.fromEntries(await Promise.all(['en', 'hi', 'te', 'ta', 'kn'].map(async l =>
  [l, await import(pathToFileURL(path.resolve(here, '..', 'src', 'help', 'settings', `${l}.js`)).href)])));
const langs = Object.fromEntries(await Promise.all(['en', 'hi', 'te', 'ta', 'kn'].map(async l =>
  [l, await import(pathToFileURL(path.resolve(here, '..', 'src', 'help', 'pages', `${l}.js`)).href)])));

let failures = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : `  -- ${JSON.stringify(detail)?.slice(0, 300)}`}`); if (!ok) failures += 1; };
const tokenFor = (who) => execFileSync('npm', ['run', '--silent', 'login:test', '--', who], { cwd: backend, encoding: 'utf8', shell: true }).trim();
const sql = (q) => execFileSync('docker', ['exec', 'inventory-local-db', 'psql', '-U', 'postgres', '-d', 'inventory', '-tAc', q], { encoding: 'utf8' }).trim();
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
const settle = (page) => page.waitForLoadState('networkidle', { timeout: 12000 }).catch(() => {});
// A language's words load the first time it is chosen: wait for the panel's title to change, up to 5 s.
const titleBecomes = (page, want) => page.waitForFunction((w) => document.querySelector('[data-testid=page-help-panel]')?.getAttribute('aria-label') === w, want, { timeout: 5000 }).catch(() => {});
let TOKEN = '';
const api = async (method, p, body) => {
  const r = await fetch(`${API}${p}`, { method, headers: { Cookie: `token=${TOKEN}`, Origin: APP, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
async function signedIn(browser, viewport) {
  const ctx = await browser.newContext({ viewport, hasTouch: viewport.width < 1024 });
  await ctx.addCookies([{ name: 'token', value: TOKEN, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
  const page = await ctx.newPage();
  page.on('pageerror', e => { console.log('      page error:', e.message); failures += 1; });
  return { ctx, page };
}

function words() {
  console.log('\n1. The words');
  const en = langs.en.PAGES;
  const ids = Object.keys(en);
  check('1a 26 pages have help', ids.length === 26, ids.length);
  for (const [l, m] of Object.entries(langs)) {
    const bad = ids.filter(id => {
      const p = m.PAGES[id];
      if (!p || !p.title || !p.lede || p.steps?.length !== 3 || p.steps.some(s => s.length !== 2 || !s[0] || !s[1])) return true;
      if (!m.WHO[p.who] || p.who !== en[id].who) return true;
      const tags = (x) => (x.good ?? []).map(g => (typeof g === 'string' ? '-' : g.only)).join(',');
      return tags(p) !== tags(en[id]);
    });
    check(`1b ${l}: every page, three steps, the same who and the same Boutique/Logistics lines as English`, bad.length === 0, bad);
    check(`1c ${l}: every word of the panel itself`, ['button', 'good', 'who', 'close', 'language'].every(k => m.UI[k]));
  }
  const retail = help.pageHelp('due', langs.en, { boutique: false, logistics: false });
  const parcels = help.pageHelp('due', langs.en, { boutique: true, logistics: true });
  check('1d no Logistics: no parcel line; with Logistics: the parcel line', !retail.good.some(g => /arcel/.test(g)) && parcels.good.some(g => /arcel/.test(g)));
  const plain = ['leads', 'customers', 'customer'].flatMap(id => help.pageHelp(id, langs.en, { boutique: false }).good);
  check('1e a shop without Boutique: no line about Boutique', !plain.some(g => /Boutique/.test(g)), plain);
  check('1f a Boutique shop: the Boutique lines are there', help.pageHelp('leads', langs.en, { boutique: true }).good.some(g => /Boutique/.test(g)));
  for (const l of Object.keys(langs)) {
    const [one, two] = [false, true].map(inventory => help.pageHelp('today', langs[l], { inventory }).good.filter(g => /Switch app/.test(g)).length);
    check(`1g ${l}: Switch app is explained only to people who have it`, one === 0 && two === 1, [one, two]);
  }
  const hi = help.pageHelp('today', langs.hi);
  check('1g Hindi words in Hindi, the page name as the menu says it', /To do today/.test(hi.title) && /[ऀ-ॿ]/.test(hi.title) && /[ऀ-ॿ]/.test(hi.ui.button));
  check('1h a language without the page: the page in English', help.pageHelp('today', { UI: {}, WHO: {}, PAGES: {} }).title === langs.en.PAGES.today.title);
  const half = { ...langs.hi, PAGES: { ...langs.hi.PAGES, today: { ...langs.hi.PAGES.today, steps: langs.hi.PAGES.today.steps.slice(0, 2) } } };
  const halfShown = help.pageHelp('today', half);
  check('1i a translation missing a step: the whole page in English, never half', halfShown.title === langs.en.PAGES.today.title && halfShown.steps[0][0] === langs.en.PAGES.today.steps[0][0] && halfShown.shownIn === 'en');
  const blank = { ...langs.te, PAGES: { ...langs.te.PAGES, week: { ...langs.te.PAGES.week, lede: '  ' } } };
  check('1j a translation with a blank line: the whole page in English', help.pageHelp('week', blank).lede === langs.en.PAGES.week.lede);
  check('1k the saved choice is the one every ScaleEzy module uses', help.LANG_KEY === 'scaleezy_help_lang');
}

async function main() {
  words();
  TOKEN = tokenFor('owner');
  const boutique = !!(await api('GET', '/services')).body?.data?.using;
  const cust = sql(`select id from crm.customers where client_id='${SHOP}' and merged_into_id is null and removed_at is null and phone is not null order by first_seen_at limit 1`);
  const groupKey = sql(`select key from crm.customer_groups where client_id='${SHOP}' order by key limit 1`);
  // A saved list of its own (removed at the end): the shop may have none.
  const made = await api('POST', '/segments', { name: `Help check ${Date.now() % 100000}`, rules: { spentAtLeast: 1 } });
  const segmentId = made.body?.data?.id ?? made.body?.data?.segment?.id;
  const campaignId = ((await api('GET', '/messages')).body?.data?.messages ?? (await api('GET', '/messages')).body?.data ?? [])[0]?.id;
  const visit = await api('POST', '/sales/visits', { customerId: cust });
  const visitId = visit.body?.data?.visit?.id ?? visit.body?.data?.id;
  const PAGES = [
    // At the door joined Shop floor, and groups and saved lists are one Lists page (the owner's flows, 18 Dec).
    ['sales', '/sales'], ['today', '/today'], ['week', '/week'], ['leads', '/leads'],
    ['customers', '/customers'], ['owed', '/money-owed'], ['reviews', '/reviews'], ['lists', '/lists'], ['campaigns', '/campaigns'],
    ['settings', '/settings'], ['ezy', '/ezy'], ['customer', `/customers/${cust}`], ['duplicates', '/duplicates'], ['ratedlow', '/reviews/rated-low'],
    ['festivals', '/festivals'], ['doorqr', '/door-qr'], ['listedit', '/segments/new'], ['campaignedit', '/campaigns/new'],
    ...(groupKey ? [['group', `/groups/${groupKey}`]] : []), ...(segmentId ? [['list', `/segments/${segmentId}`]] : []),
    ...(campaignId ? [['campaign', `/campaigns/${campaignId}`]] : []), ...(visitId ? [['visit', `/sales/visit/${visitId}`]] : []),
    ...(boutique ? [['due', '/due'], ['appointments', '/appointments']] : [])
  ];
  console.log(`\n(this shop ${boutique ? 'uses' : 'does not use'} Boutique; ${PAGES.length} pages to open)`);
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
  try {
    console.log('\n2. Every page, on a laptop');
    const { ctx, page } = await signedIn(browser, { width: 1366, height: 900 });
    await page.goto(`${APP}/today`); await settle(page);
    await page.evaluate(() => localStorage.removeItem('scaleezy_help_lang'));
    for (const [id, url] of PAGES) {
      await page.goto(`${APP}${url}`); await settle(page);
      const btn = page.getByTestId('page-help');
      const shown = await btn.first().isVisible().catch(() => false);
      const count = await btn.count();
      const closed = await page.getByTestId('page-help-panel').count() === 0;
      if (!shown) { check(`2 ${id}: the button is there`, false, { url, count }); continue; }
      await btn.first().click();
      const panel = page.getByTestId('page-help-panel');
      await panel.waitFor({ timeout: 5000 }).catch(() => {});
      const label = await panel.getAttribute('aria-label').catch(() => null);
      const steps = await page.getByTestId('page-help-steps').locator('li').count().catch(() => 0);
      const who = await page.getByTestId('page-help-who').innerText().catch(() => '');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400); // it shrinks back first (150 ms)
      const back = await page.evaluate(() => document.activeElement?.dataset?.testid);
      const gone = await panel.count() === 0;
      check(`2 ${id}: one button, closed at first; opens "${langs.en.PAGES[id].title}" with three steps and who can use it; Escape closes, focus back`,
        count === 1 && closed && label === langs.en.PAGES[id].title && steps === 3 && who.length > 10 && gone && back === 'page-help',
        { url, count, closed, label, steps, who, gone, back });
    }

    console.log('\n3. Languages');
    await page.goto(`${APP}/today`); await settle(page);
    await page.getByTestId('page-help').click();
    await page.getByTestId('page-help-lang-hi').click();
    await titleBecomes(page, langs.hi.PAGES.today.title);
    const hiTitle = await page.getByTestId('page-help-panel').getAttribute('aria-label');
    const hiBody = await page.getByTestId('page-help-panel').innerText();
    check('3a हिन्दी: the help in Hindi', hiTitle === langs.hi.PAGES.today.title && hiBody.includes(langs.hi.PAGES.today.steps[0][0]), hiTitle);
    check('3b the button says it in Hindi too', (await page.getByTestId('page-help').getAttribute('aria-label')) === langs.hi.UI.button);
    await page.screenshot({ path: path.join(shots, 'page-help-hindi.png') });
    await page.keyboard.press('Escape');
    await page.goto(`${APP}/customers`); await settle(page);
    await page.getByTestId('page-help').click();
    await titleBecomes(page, langs.hi.PAGES.customers.title);
    check('3c remembered on the next page, after a reload', (await page.getByTestId('page-help-panel').getAttribute('aria-label')) === langs.hi.PAGES.customers.title);
    for (const l of ['te', 'ta', 'kn']) {
      await page.getByTestId(`page-help-lang-${l}`).click();
      await titleBecomes(page, langs[l].PAGES.customers.title);
      check(`3d ${l}: shown in that language`, (await page.getByTestId('page-help-panel').getAttribute('aria-label')) === langs[l].PAGES.customers.title);
    }
    await page.getByTestId('page-help-lang-en').click();
    await titleBecomes(page, langs.en.PAGES.customers.title);
    check('3e back to English', (await page.getByTestId('page-help-panel').getAttribute('aria-label')) === langs.en.PAGES.customers.title);
    await page.keyboard.press('Escape');
    await page.goto(`${APP}/today`); await settle(page);
    await page.getByTestId('page-help').click();
    await page.waitForTimeout(400);
    const pop = await page.getByTestId('page-help-panel').boundingBox();
    check('3f a laptop: a popup in the middle of the screen, not a side panel', pop && Math.abs(pop.x + pop.width / 2 - 683) <= 2 && pop.x > 100 && pop.y > 8, pop);
    await page.screenshot({ path: path.join(shots, 'page-help-laptop.png') });
    await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(shots, 'page-help-laptop-light.png') });
    await page.mouse.click(20, 450);
    await page.waitForTimeout(400);
    check('3g a click outside the popup closes it', await page.getByTestId('page-help-panel').count() === 0);
    await ctx.close();

    console.log('\n3a. Opening and closing: grows out of its button, words write in, shrinks back');
    {
      const { ctx: c4, page: p4 } = await signedIn(browser, { width: 1366, height: 900 });
      await p4.goto(`${APP}/customers`); await settle(p4);
      await p4.evaluate(() => localStorage.setItem('scaleezy_help_lang', 'en'));
      const film = await p4.evaluate(async () => {
        const btn = document.querySelector('[data-testid=page-help]');
        const b = btn.getBoundingClientRect(); const bc = { x: b.left + b.width / 2, y: b.top + b.height / 2 };
        btn.click();
        const frame = () => new Promise(r => requestAnimationFrame(() => r()));
        await frame(); await frame();
        const box = document.querySelector('[data-testid=page-help-panel]');
        const early = box.getBoundingClientRect();
        const anim = getComputedStyle(box).animationName;
        const li = box.querySelector('[data-testid=page-help-steps] li');
        const delay = getComputedStyle(li).animationDelay; const liAnim = getComputedStyle(li).animationName;
        await new Promise(r => setTimeout(r, 500));
        const late = box.getBoundingClientRect();
        const c = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
        const d = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
        return { anim, earlyW: early.width, lateW: late.width, earlyToBtn: d(c(early), bc), lateToBtn: d(c(late), bc), delay, liAnim };
      });
      check('3r a laptop: it grows out of the button (small and near it at first, then full size in the middle)',
        film.anim === 'ph-pop-in' && film.earlyW < film.lateW * 0.7 && film.earlyToBtn < film.lateToBtn * 0.8, film);
      check('3s ...and the words write themselves in once it has landed (from 140 ms)', film.liAnim === 'ph-ink' && film.delay === '0.14s', film);
      await p4.keyboard.press('Escape'); await p4.waitForTimeout(400); // the filmed one was opened by a script: open it as a person does
      for (const [how, act] of [['the cross', async () => p4.getByTestId('page-help-close').click()], ['Escape', async () => p4.keyboard.press('Escape')], ['a click outside', async () => p4.mouse.click(15, 880)]]) {
        await p4.waitForTimeout(100);
        await p4.getByTestId('page-help').click(); await p4.waitForTimeout(450);
        await act();
        const mid = await p4.evaluate(() => { const x = document.querySelector('[data-testid=page-help-panel]'); return x ? { cls: x.className, anim: getComputedStyle(x).animationName } : null; });
        await p4.waitForTimeout(400);
        const gone = await p4.getByTestId('page-help-panel').count() === 0;
        const focus = await p4.evaluate(() => document.activeElement?.dataset?.testid);
        check(`3t closing with ${how}: shrinks back into the button, then it is gone and the focus is on the button`, !!mid && /closing/.test(mid.cls) && mid.anim === 'ph-pop-out' && gone && focus === 'page-help', { mid, gone, focus });
      }
      await c4.close();
      const phc = await signedIn(browser, { width: 390, height: 844 });
      await phc.page.goto(`${APP}/customers`); await settle(phc.page);
      await phc.page.getByTestId('page-help').click(); await phc.page.waitForTimeout(450);
      await phc.page.getByTestId('page-help-close').click();
      const sink = await phc.page.evaluate(() => { const x = document.querySelector('[data-testid=page-help-panel]'); return x ? getComputedStyle(x).animationName : null; });
      await phc.page.waitForTimeout(400);
      check('3u a phone: the sheet sinks away on closing', sink === 'ph-sink' && await phc.page.getByTestId('page-help-panel').count() === 0, sink);
      await phc.ctx.close();
      const rmc = await browser.newContext({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce' });
      await rmc.addCookies([{ name: 'token', value: TOKEN, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
      const p5 = await rmc.newPage();
      await p5.goto(`${APP}/customers`); await settle(p5);
      await p5.getByTestId('page-help').click(); await p5.waitForTimeout(60);
      const still = await p5.evaluate(() => { const x = document.querySelector('[data-testid=page-help-panel]'); return { anim: getComputedStyle(x).animationName, op: getComputedStyle(x).opacity }; });
      await p5.keyboard.press('Escape'); await p5.waitForTimeout(60);
      check('3v less motion asked for: no grow, shown at once, closes at once', still.anim === 'none' && still.op === '1' && await p5.getByTestId('page-help-panel').count() === 0, still);
      await rmc.close();
    }

    console.log('\n3b. Changing language: the bead glides, the words write themselves in; loaded only when chosen; every popup follows');
    {
      const { ctx: c2, page: p2 } = await signedIn(browser, { width: 1366, height: 900 });
      const asked = [];
      p2.on('request', r => { if (/help\/pages\/(hi|te|ta|kn)\.js|\/assets\/(hi|te|ta|kn)-/.test(r.url())) asked.push(r.url()); });
      await p2.goto(`${APP}/today`); await settle(p2);
      await p2.evaluate(() => localStorage.setItem('scaleezy_help_lang', 'en'));
      await p2.reload(); await settle(p2);
      await p2.getByTestId('page-help').click(); await p2.waitForTimeout(300);
      const atOpen = await p2.evaluate(() => ({ open: !!document.querySelector('[data-testid=page-help-body].ph-ink-open'), glide: !!document.querySelector('.ph-bead.glide') }));
      check('3h on opening: the bead sits still; the words write in as it opens', atOpen.open && !atOpen.glide, atOpen);
      check('3i English only: no other language loaded yet', asked.length === 0, asked);
      await p2.getByTestId('page-help-lang-te').click();
      const mid = await p2.evaluate(() => {
        const li = document.querySelector('.ph-ink li');
        return { ink: !!document.querySelector('[data-testid=page-help-body].ph-ink'), anim: li ? getComputedStyle(li).animationName : null,
          glide: !!document.querySelector('.ph-bead.glide'), trans: getComputedStyle(document.querySelector('.ph-bead')).transitionDuration };
      });
      check('3j on a change: the bead glides (300 ms) and the lines write themselves in', mid.ink && mid.anim === 'ph-ink' && mid.glide && /0\.3s/.test(mid.trans), mid);
      await p2.waitForTimeout(500);
      const sits = await p2.evaluate(() => {
        const b = document.querySelector('.ph-bead'); const t = document.querySelector('[data-lang=te]');
        const m = /translate\(([-\d.]+)px/.exec(b.style.transform);
        return { x: m && Number(m[1]), want: t.offsetLeft, w: b.offsetWidth, tw: t.offsetWidth };
      });
      check('3k the bead ends under తెలుగు, its width', sits.x === sits.want && Math.abs(sits.w - sits.tw) <= 1, sits);
      check('3l Telugu was loaded when it was chosen', asked.some(u => /te/.test(u)), asked);
      check('3m the words are Telugu', (await p2.getByTestId('page-help-panel').getAttribute('aria-label')) === langs.te.PAGES.today.title);
      // Another tab with its popup open follows the change.
      const other = await c2.newPage();
      await other.goto(`${APP}/customers`); await settle(other);
      await other.getByTestId('page-help').click();
      check('3n another tab opens in the same language', (await other.getByTestId('page-help-panel').getAttribute('aria-label')) === langs.te.PAGES.customers.title);
      await p2.getByTestId('page-help-lang-kn').click();
      await other.waitForTimeout(600);
      check('3o ...and follows a change made in the first tab at once', (await other.getByTestId('page-help-panel').getAttribute('aria-label')) === langs.kn.PAGES.customers.title);
      for (const l of ['hi', 'en', 'ta', 'te', 'kn', 'hi', 'en']) { await p2.getByTestId(`page-help-lang-${l}`).click(); await p2.waitForTimeout(120); }
      await p2.waitForTimeout(500);
      const end = await p2.evaluate(() => ({ title: document.querySelector('[data-testid=page-help-panel]').getAttribute('aria-label'),
        steps: document.querySelectorAll('[data-testid=page-help-steps] li').length, checked: document.querySelector('[role=radio][aria-checked=true]')?.dataset.lang }));
      check('3p back and forth quickly: ends in English, whole, with the right button chosen', end.title === langs.en.PAGES.today.title && end.steps === 3 && end.checked === 'en', end);
      await c2.close();
      const rm = await browser.newContext({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce' });
      await rm.addCookies([{ name: 'token', value: TOKEN, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
      const p3 = await rm.newPage();
      await p3.goto(`${APP}/today`); await settle(p3);
      await p3.getByTestId('page-help').click();
      await p3.getByTestId('page-help-lang-hi').click();
      const calm = await p3.evaluate(() => ({ anim: getComputedStyle(document.querySelector('.ph-ink li')).animationName, dur: getComputedStyle(document.querySelector('.ph-ink li')).animationDuration,
        trans: getComputedStyle(document.querySelector('.ph-bead')).transitionDuration }));
      check('3q less motion asked for: a short fade only, the bead does not glide', calm.anim === 'ph-fade' && calm.dur === '0.15s' && /^0s/.test(calm.trans), calm);
      await p3.evaluate(() => localStorage.setItem('scaleezy_help_lang', 'en'));
      await rm.close();
    }

    console.log('\n4. A phone');
    const ph = await signedIn(browser, { width: 390, height: 844 });
    const wide = [];
    for (const [id, url] of PAGES) {
      await ph.page.goto(`${APP}${url}`); await settle(ph.page);
      if (!(await fits(ph.page))) wide.push(id);
    }
    check('4a no page is wider than the phone', wide.length === 0, wide);
    await ph.page.goto(`${APP}/customers`); await settle(ph.page);
    const box = await ph.page.getByTestId('page-help').boundingBox();
    const words2 = await ph.page.locator('.ph-how-words').first().isVisible();
    check('4b the button is just its "?", 44 px', box && box.width >= 44 && box.height >= 44 && !words2, { box, words2 });
    await ph.page.getByTestId('page-help').click();
    await ph.page.waitForTimeout(400); // the sheet slides up for 0.18 s
    const sheet = await ph.page.getByTestId('page-help-panel').boundingBox();
    check('4c the help is a full-width sheet from the bottom', sheet && Math.abs(sheet.width - 390) <= 1 && Math.abs(sheet.y + sheet.height - 844) <= 2, sheet);
    check('4d the sheet fits', await fits(ph.page));
    await ph.page.screenshot({ path: path.join(shots, 'page-help-phone.png') });
    await ph.ctx.close();

    console.log('\n5. A Boutique shop (the test shop, for a moment)');
    const before = sql(`select coalesce(services_since::text, '') || '|' || coalesce(services_module, '') from crm.shops where client_id='${SHOP}'`);
    sql(`update crm.shops set services_since = now(), services_module = 'boutique' where client_id='${SHOP}'`);
    try {
      const bt = await signedIn(browser, { width: 1366, height: 900 });
      for (const [id, url] of [['due', '/due'], ['appointments', '/appointments'], ['leads', '/leads']]) {
        await bt.page.goto(`${APP}${url}`); await settle(bt.page);
        await bt.page.getByTestId('page-help').click();
        const label = await bt.page.getByTestId('page-help-panel').getAttribute('aria-label').catch(() => null);
        const good = await bt.page.getByTestId('page-help-good').innerText().catch(() => '');
        check(`5 ${id}: its help opens, with the Boutique lines`, label === langs.en.PAGES[id].title && (id === 'appointments' || /Boutique/.test(good)) && !/arcel/.test(good), { label, good });
        await bt.page.keyboard.press('Escape');
      }
      await bt.ctx.close();
    } finally {
      const [since, mod] = before.split('|');
      sql(`update crm.shops set services_since = ${since ? `'${since}'` : 'null'}, services_module = ${mod ? `'${mod}'` : 'null'} where client_id='${SHOP}'`);
    }
    console.log('\n6. Settings: every "How it works" in every language');
    {
      const st = await signedIn(browser, { width: 1366, height: 900 });
      const label = (l, key) => (settingsLangs[l].BLOCKS[key] ?? []).map(x => (Array.isArray(x) ? x : x.row)[0]);
      const SECTIONS = [['shop', 'shop-steps'], ['changes', 'changes-steps'], ['prices', 'prices-steps'], ['levels', 'levels-steps'], ['festivals', 'festivals-steps'], ['team', 'team-steps']];
      for (const l of ['en', 'hi', 'te', 'ta', 'kn']) {
        await st.page.goto(`${APP}/settings`); await settle(st.page);
        await st.page.evaluate((x) => localStorage.setItem('scaleezy_help_lang', x), l);
        const wrong = [];
        for (const [section, key] of SECTIONS) {
          await st.page.goto(`${APP}/settings?section=${section}`); await settle(st.page);
          const box = st.page.getByTestId(key);
          if (!(await box.isVisible().catch(() => false))) { wrong.push(`${key}: not shown`); continue; }
          const first = (await box.locator('li b').first().innerText()).trim();
          const text = await box.innerText();
          if (first !== label(l, key)[0] || /\{\w+\}/.test(text) || (await box.getAttribute('lang')) !== l) wrong.push(`${key}: ${first}`);
        }
        await st.page.goto(`${APP}/settings?section=automatic`); await settle(st.page);
        const lede = (await st.page.locator('.sh-lede').first().innerText()).trim();
        if (lede !== settingsLangs[l].BLOCKS.auto) wrong.push('auto lede');
        const rows = await st.page.locator('[data-testid^="auto-open-"]').evaluateAll(els => els.map(e => e.dataset.testid.replace('auto-open-', '')));
        for (const key of rows) {
          await st.page.getByTestId(`auto-open-${key}`).click(); await settle(st.page);
          const dl = st.page.getByTestId(`how-${key}-rows`);
          const shut = async () => { await st.page.getByTestId('auto-panel-close').click(); await st.page.getByTestId('auto-panel').waitFor({ state: 'detached', timeout: 5000 }).catch(() => {}); };
          if (!(await dl.waitFor({ state: 'visible', timeout: 6000 }).then(() => true, () => false))) { wrong.push(`${key}: no rows`); await shut(); continue; }
          const dts = await dl.locator('dt').allInnerTexts();
          const text = await dl.innerText();
          const want = label(l, key);
          if (!dts.length || dts.some(t => !want.includes(t.trim())) || /\{\w+\}/.test(text) || (await dl.getAttribute('lang')) !== l) wrong.push(`${key}: ${dts[0]}`);
          if (key === 'winback' && !/\d/.test(await dl.locator('dd').first().innerText())) wrong.push('winback: numbers missing');
          await shut();
        }
        check(`6 ${l}: every Settings section's steps and line, and every automatic message's How it works (${rows.length}), whole, nothing left as {…}`, wrong.length === 0, wrong);
      }
      // The languages inside a How it works: a change writes the rows in, and the page's help follows.
      await st.page.evaluate(() => localStorage.setItem('scaleezy_help_lang', 'en'));
      await st.page.goto(`${APP}/settings?section=automatic`); await settle(st.page);
      await st.page.getByTestId('auto-open-feedback').click(); await settle(st.page);
      await st.page.getByTestId('how-feedback-rows').waitFor({ timeout: 6000 }).catch(() => {});
      const openState = await st.page.evaluate(() => ({ cls: document.querySelector('[data-testid=how-feedback-rows]')?.className ?? null, glide: !!document.querySelector('[data-testid=how-feedback-help-bead].glide'), lang: localStorage.getItem('scaleezy_help_lang') }));
      const atOpen = /ph-ink-open/.test(openState.cls ?? '') && !openState.glide;
      await st.page.getByTestId('how-feedback-help-lang-kn').click();
      const after = await st.page.evaluate(() => ({ ink: !!document.querySelector('[data-testid=how-feedback-rows].ph-ink'), glide: !!document.querySelector('[data-testid=how-feedback-help-bead].glide') }));
      const dt = (await st.page.getByTestId('how-feedback-rows').locator('dt').first().innerText()).trim();
      check('6f Settings: the rows write in as they open, the bead still; ಕನ್ನಡ glides the bead, writes the rows in Kannada', atOpen && after.ink && after.glide && dt === settingsLangs.kn.BLOCKS.feedback[0][0], { openState, after, dt });
      await st.page.waitForTimeout(400);
      await st.page.screenshot({ path: path.join(shots, 'settings-help-kannada.png') });
      await st.page.getByTestId('auto-panel-close').click();
      await st.page.getByTestId('auto-panel').waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
      await st.page.getByTestId('page-help').click();
      // The automatic messages live in Campaigns now (F4, 18 Dec): the page around them is Campaigns.
      check('6g ...and the page\'s own help is in Kannada too', (await st.page.getByTestId('page-help-panel').getAttribute('aria-label')) === langs.kn.PAGES.campaigns.title);
      await st.page.getByTestId('page-help-lang-en').click();
      await st.page.keyboard.press('Escape');
      const ph2 = await signedIn(browser, { width: 390, height: 844 });
      await ph2.page.goto(`${APP}/settings?section=automatic`); await settle(ph2.page);
      await ph2.page.evaluate(() => localStorage.setItem('scaleezy_help_lang', 'te'));
      await ph2.page.reload(); await settle(ph2.page);
      await ph2.page.getByTestId('auto-open-feedback').click(); await settle(ph2.page);
      check('6h a phone: Settings help in Telugu fits the screen', await fits(ph2.page) && (await ph2.page.getByTestId('how-feedback-rows').getAttribute('lang')) === 'te');
      await ph2.page.waitForTimeout(600); // the sheet slides up
      await ph2.page.screenshot({ path: path.join(shots, 'settings-help-phone-telugu.png') });
      await ph2.page.evaluate(() => localStorage.setItem('scaleezy_help_lang', 'en'));
      await ph2.ctx.close();
      await st.ctx.close();
    }

    check('5 the test shop is retail again', sql(`select coalesce(services_since::text, '') || '|' || coalesce(services_module, '') from crm.shops where client_id='${SHOP}'`) === before);
  } finally {
    await browser.close();
    if (visitId) await api('POST', `/sales/visits/${visitId}/close`, { how: 'mistake' });
    if (segmentId) await api('DELETE', `/segments/${segmentId}`);
  }
  console.log(failures ? `\n${failures} failed` : '\nall passed');
  process.exit(failures ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(1); });
