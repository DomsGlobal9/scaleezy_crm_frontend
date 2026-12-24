/**
 * One sign-in for Inventory and CRM, in a real browser with BOTH real apps (23 Dec; PLAN-one-login.md in Inventory):
 * Switch app on a computer, a tablet and a phone; both ways without a password; a page asked for by its address; signing
 * out of both; somebody else at a shared counter; CRM not theirs; broken and copied links.
 *
 * The two apps must be on two different sites, as in production: on one host they would share a cookie, and a broken
 * hand-over would look fine. So CRM is a build on 127.0.0.1:5178 (its server on 127.0.0.1:4008 with
 * FRONTEND_URL=http://127.0.0.1:5178) and Inventory a build on localhost:5186 (its server on localhost:4016), each built
 * with the other's address: VITE_INVENTORY_URL / VITE_CRM_APP_URL. Local only.
 *
 *   npm run verify:one-login-ui
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CRM = process.env.CRM_APP_URL || 'http://127.0.0.1:5178';
const INV = process.env.INVENTORY_APP_URL || 'http://localhost:5186';
const CRM_API = 'http://127.0.0.1:4008';
const INV_API = 'http://localhost:4016';
const PASSWORD = process.env.CRM_TEST_PASSWORD || 'Local-Crm-2026';
const here = path.dirname(fileURLToPath(import.meta.url));
const backend = path.resolve(here, '..', '..', 'backend');
const shots = path.join(here, 'screenshots', 'one-login');
fs.mkdirSync(shots, { recursive: true });

let failures = 0;
let passes = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : `  -- ${JSON.stringify(detail)}`}`);
  if (ok) passes += 1; else failures += 1;
};
const tokenFor = (who) => execFileSync('npm', ['run', '--silent', 'login:test', '--', who], { cwd: backend, encoding: 'utf8', shell: true }).trim();
const PC = { viewport: { width: 1366, height: 768 } };
const TABLET = { viewport: { width: 820, height: 1180 }, hasTouch: true, screen: { width: 820, height: 1180 } };
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, screen: { width: 390, height: 844 } };

async function fresh(browser, device, { crm, inv } = {}) {
  const ctx = await browser.newContext(device);
  const put = (url, value) => ctx.addCookies([{ name: 'token', value, url, httpOnly: true, sameSite: 'Lax' }]);
  if (crm) await put(CRM_API, crm);
  if (inv) await put(INV_API, inv);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  return { ctx, page };
}
const who = async (ctx, api) => { const r = await ctx.request.get(`${api}/api/v1/auth/session`); return r.ok() ? (await r.json()).user : null; };
const crmReady = (page) => page.locator('.crm-shell').waitFor({ timeout: 30000 });
const atInventory = (page) => page.waitForURL(u => u.origin === INV && !/^\/(open|connect)/.test(u.pathname), { timeout: 30000 });
const atCrm = (page) => page.waitForURL(u => u.origin === CRM && !/^\/(open|connect)/.test(u.pathname), { timeout: 30000 });
const openMenu = async (page) => { await page.getByRole('button', { name: 'Open menu' }).click(); await page.waitForTimeout(320); };
/** Into Inventory the way this device does it: a phone from the menu's picture, the others from the button's list. */
const toInventory = async (page, place) => {
  if (place === 'menu') { await openMenu(page); await page.getByTestId('menu-to-inventory').click(); return; }
  await page.getByTestId(`switch-app-${place}`).click(); await page.getByTestId('switch-to-inventory').click();
};
/** The moving screen waits for a finished page (never over 3.5 s, and 0.2 s to fade). */
const lifted = (page) => page.waitForFunction(() => !document.documentElement.hasAttribute('data-opening'), null, { timeout: 5000 }).catch(() => {});
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

async function main() {
  const browser = await chromium.launch();
  const [owner, sales, warehouse] = ['owner', 'sales', 'warehouse'].map(tokenFor);
  const only = process.argv[2];
  const part = async (name, run) => { if (only && !name.startsWith(`${only}.`)) return; console.log(`\n${name}`); try { await run(); } catch (e) { check(`${name}: finished`, false, e.message.split('\n')[0]); } };

  await part('1. Switch app, made for each device', async () => {
    for (const [name, device, place] of [['computer', PC, 'side'], ['tablet', TABLET, 'bar']]) {
      const { ctx, page } = await fresh(browser, device, { crm: owner });
      await page.goto(`${CRM}/customers`); await crmReady(page);
      const button = page.getByTestId(`switch-app-${place}`);
      await button.waitFor({ timeout: 15000 });
      const other = page.getByTestId(`switch-app-${place === 'side' ? 'bar' : 'side'}`);
      check(`${name}: one Switch app button, not two`, await button.isVisible() && !(await other.isVisible()));
      const b = await button.boundingBox();
      check(`${name}: whole on screen, nothing scrolls sideways`, b.x >= 0 && b.x + b.width <= device.viewport.width && (await sideways(page)) <= 0, b);
      await page.screenshot({ path: path.join(shots, `${name.replace(' ', '-')}.png`) });
      await button.click();
      const panel = page.getByTestId('switch-app-panel');
      await panel.waitFor();
      await page.waitForTimeout(260);
      const p = await panel.boundingBox();
      const sheet = device.viewport.height <= 500;
      check(`${name}: ${sheet ? 'a sheet across the bottom' : 'a menu by the button'}, inside the screen`, p.x >= 0 && p.y >= 0 && p.x + p.width <= device.viewport.width + 1 && p.y + p.height <= device.viewport.height + 1 && (sheet ? Math.abs(p.y + p.height - device.viewport.height) < 2 && Math.abs(p.width - device.viewport.width) < 2 : p.width < 360 && p.y >= b.y + b.height), p);
      const rows = await panel.locator('.sa-row').evaluateAll(els => els.map(e => ({ h: e.getBoundingClientRect().height, text: e.innerText.replace(/\s+/g, ' ') })));
      check(`${name}: only the other apps, tall enough to tap; CRM, where you are, is not listed`, rows.length > 0 && rows.every(r => r.h >= 56 && !/CRM|You are here/.test(r.text)) && rows.some(r => /Inventory/.test(r.text)), rows);
      if (place === 'side') {
        // The owner, 25 Dec: it spread out over the page. As wide as its button, so inside the side menu; short words on one line.
        const menu = await page.locator('#crm-sidebar').boundingBox();
        check(`${name}: the list is exactly as wide as its button, inside the side menu`, Math.abs(p.x - b.x) <= 1 && Math.abs(p.width - b.width) <= 1 && p.x + p.width <= menu.x + menu.width, { list: p, button: b });
        const words = await panel.locator('.sa-words > *').evaluateAll(els => els.map(e => ({ text: e.innerText, cut: e.scrollWidth > e.clientWidth, lines: Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)) })));
        check(`${name}: its words are whole, each on one line`, words.some(w => w.text === 'Your stock') && words.every(w => !w.cut && w.lines === 1), words);
      }
      check(`${name}: every picture loaded`, await page.locator('.sa-chip img').evaluateAll(els => els.length > 0 && els.every(e => e.complete && e.naturalWidth > 0)));
      await page.screenshot({ path: path.join(shots, `${name.replace(' ', '-')}-open.png`) });
      await page.keyboard.press('Escape');
      check(`${name}: Escape closes it, back on the button`, (await panel.count()) === 0 && await button.evaluate(e => e === document.activeElement));
      await button.click(); await panel.waitFor();
      await page.mouse.click(device.viewport.width - 4, 4);
      check(`${name}: so does a tap outside`, (await panel.count()) === 0);
      check(`${name}: no page errors`, page.errors.length === 0, page.errors);
      await ctx.close();
    }
    // The owner, 25 Dec: the menu's words showed through while the other app's colour came in. It is solid at the first moment.
    for (const [name, device] of [['phone', PHONE], ['tablet', TABLET]]) {
      const { ctx, page } = await fresh(browser, device, { crm: owner });
      await page.goto(`${CRM}/customers`); await crmReady(page);
      await page.getByRole('button', { name: 'Open menu' }).click(); await page.waitForTimeout(400);
      const first = await page.evaluate(() => {
        document.querySelector('[data-testid="menu-to-inventory"]').click();
        const look = q => getComputedStyle(document.querySelector(q)), all = look('#app-splash');
        return { shown: all.display, opacity: all.opacity, fades: all.animationName, colour: all.backgroundImage, picture: look('#app-splash i').animationName };
      });
      check(`${name}: opening Inventory, its colour covers the menu at once and the picture still moves`, first.shown === 'grid' && first.opacity === '1' && first.fades === 'none' && /gradient/.test(first.colour) && /app-float/.test(first.picture), first);
      await ctx.close();
    }
    // Phones, narrow to wide and sideways, and a tablet: the other apps are pictures at the top of the menu (23 Dec).
    for (const [w, h] of [[320, 568], [360, 640], [390, 844], [430, 932], [667, 375], [844, 390], [820, 1180]]) {
      const name = `${w}x${h}`;
      const { ctx, page } = await fresh(browser, { ...PHONE, viewport: { width: w, height: h }, screen: { width: w, height: h } }, { crm: owner });
      // The narrowest and a usual phone as somebody with POS as well: two pictures side by side. The rest with one other app.
      const two = w === 320 || w === 390 || w === 844;
      if (two) await page.route('**/api/v1/auth/session', async r => { const res = await r.fetch(); const body = await res.json(); body.apps = ['inventory', 'crm', 'pos']; await r.fulfill({ response: res, json: body }); });
      await page.goto(`${CRM}/customers`); await crmReady(page); await page.getByTestId('bell').first().waitFor();
      await page.waitForTimeout(500);
      const phone = w <= 640 || h <= 500, flat = h <= 500;
      const bar = await page.locator('.crm-mobilebar > *').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return { is: e.getAttribute('data-testid') ?? e.className, x: r.x, r: r.right, w: r.width, h: r.height }; }).filter(e => e.w > 0));
      if (phone) check(`${name}: the bar is the menu, the search and the bell; no logo, no Switch app`, bar.length === 3 && /crm-iconbtn/.test(bar[0].is) && bar[1].is === 'top-search-open' && bar[2].is === 'tb-bell', bar.map(b => b.is));
      else check(`${name}: the bar has the logo and "Switch app" in words too`, bar.length === 6 && await page.getByTestId('switch-app-bar').innerText() === 'Switch app', bar.map(b => b.is));
      check(`${name}: nothing touches, nothing is cut, each 44 px or more`, bar.every((b, i) => b.x >= 0 && b.r <= w && (i === 0 || b.x >= bar[i - 1].r) && (/crm-brand/.test(b.is) || (b.w >= 44 && b.h >= 44))) && (await sideways(page)) <= 0, bar);
      const cut = await page.getByTestId('top-search-open').evaluate(e => e.scrollWidth > e.clientWidth);
      check(`${name}: the search says all its words`, !cut);
      const dot = await page.locator('.crm-mobilebar .tb-dot').boundingBox();
      check(`${name}: the bell's count is inside the screen`, !dot || (dot.x + dot.width <= w && dot.y >= 0), dot);
      await page.screenshot({ path: path.join(shots, `bar-${name}.png`) });
      await openMenu(page);
      const menu = page.getByTestId('switch-app-menu');
      const m = await menu.boundingBox(); const side = await page.locator('#crm-sidebar').boundingBox();
      const first = await page.locator('#crm-sidebar .crm-tab').first().boundingBox();
      check(`${name}: "Switch app" is at the top of the menu, under the logo and above the places`, m && m.y >= 60 && m.y < 80 && m.y + m.height <= first.y && m.x >= side.x && m.x + m.width <= side.x + side.width + 1, { m, first });
      const tiles = await menu.getByRole('button').evaluateAll(els => els.map(e => ({ name: e.getAttribute('aria-label'), w: e.offsetWidth, h: e.offsetHeight, img: e.querySelector('img').naturalWidth, spills: e.querySelector('b').getBoundingClientRect().right > e.getBoundingClientRect().right - 4, above: e.querySelector('.sa-chip').getBoundingClientRect().bottom <= e.querySelector('b').getBoundingClientRect().top })));
      check(`${name}: only the other apps, as pictures big enough to tap`, tiles.some(t => t.name === 'Open Inventory') && tiles.every(t => t.name !== 'Open CRM' && t.w >= 110 && t.h >= (flat ? 44 : 56) && t.img > 0 && !t.spills && t.above === (two && !flat)) && tiles.length === (two ? 2 : 1), tiles);
      const small = await page.locator('#crm-sidebar').locator('a.crm-tab, button').evaluateAll(els => els.map(e => ({ is: e.innerText || e.getAttribute('aria-label'), w: e.offsetWidth, h: e.offsetHeight })).filter(e => e.w && (e.h < 44 || e.w < 44)));
      check(`${name}: every row and button in the menu is 44 px or more`, small.length === 0, small);
      const out = page.getByRole('button', { name: 'Sign out' });
      await page.screenshot({ path: path.join(shots, `menu-${name}.png`) });
      await out.scrollIntoViewIfNeeded(); await page.locator('#crm-sidebar .crm-tab').last().scrollIntoViewIfNeeded();
      check(`${name}: the last place and Sign out can be reached`, await page.locator('#crm-sidebar .crm-tab').last().isVisible() && await out.isVisible());
      check(`${name}: light/dark is in ${phone ? 'the menu' : 'the bar'}, once`, await page.locator('#crm-sidebar').getByTestId('theme').isVisible() === phone && await page.locator('.crm-mobilebar').getByTestId('theme').isVisible() === !phone);
      const pos = page.getByTestId('menu-to-pos');
      if (two) {
        await pos.click(); await page.waitForTimeout(260);
        await page.screenshot({ path: path.join(shots, `menu-pos-${name}.png`) });
        const box = await page.locator('.cr-dialog').boundingBox();
        check(`${name}: POS answers in a box over the whole screen, not inside the menu`, box && box.x >= 0 && box.x + box.width <= w + 1 && (w > 640 && h > 500 || Math.abs(box.width - w) < 2), box);
      }
      check(`${name}: no page errors`, page.errors.length === 0, page.errors);
      await ctx.close();
    }
    // Somebody with CRM alone: no Switch app anywhere, on a phone or a computer.
    for (const [name, device] of [['phone', PHONE], ['computer', PC]]) {
      const { ctx, page } = await fresh(browser, device, { crm: owner });
      await page.route('**/api/v1/auth/session', async r => { const res = await r.fetch(); await r.fulfill({ response: res, json: { ...await res.json(), apps: ['crm'] } }); });
      await page.goto(`${CRM}/customers`); await crmReady(page);
      if (name === 'phone') await openMenu(page);
      check(`${name}, CRM alone: no Switch app`, (await page.locator('[data-testid^="switch-app"]').count()) === 0 && await page.locator('#crm-sidebar .crm-tab').first().isVisible());
      await ctx.close();
    }
  });

  await part('2. Keys only', async () => {
    const { ctx, page } = await fresh(browser, PC, { crm: owner });
    await page.goto(`${CRM}/customers`); await crmReady(page);
    await page.getByTestId('switch-app-side').focus(); await page.keyboard.press('Enter');
    await page.getByTestId('switch-app-panel').waitFor();
    const first = await page.evaluate(() => document.activeElement?.closest('[data-testid="switch-app-panel"]') !== null);
    await page.keyboard.press('ArrowDown');
    const moved = await page.evaluate(() => document.activeElement?.getAttribute('data-testid'));
    check('opens with Enter, the arrows move through it', first && /^switch-to-/.test(moved ?? ''), moved);
    await ctx.close();
  });

  await part('3. CRM -> Inventory -> CRM, no password', async () => {
    for (const [name, device, place] of [['computer', PC, 'side'], ['phone', PHONE, 'menu']]) {
      const { ctx, page } = await fresh(browser, device, { crm: owner });
      await page.goto(`${CRM}/customers`); await crmReady(page);
      const me = await who(ctx, CRM_API);
      const at = Date.now();
      await toInventory(page, place);
      await atInventory(page);
      const there = await who(ctx, INV_API);
      check(`${name}: Inventory opens as the same person (${((Date.now() - at) / 1000).toFixed(1)} s)`, there?.id === me.id, there?.id);
      check(`${name}: nothing secret stays in the address`, !/[#?](t|c)=/.test(page.url()), page.url().replace(/t=.*/, 't=…'));
      await page.goto(`${CRM}/open?next=${encodeURIComponent('/customers?sort=name')}`);
      await atCrm(page); await crmReady(page);
      check(`${name}: back into CRM, at the page asked for`, page.url() === `${CRM}/customers?sort=name`, page.url());
      await ctx.close();
    }
    // The other way, by Inventory's own buttons: its menu's picture on a phone (held either way), its top bar on a tablet.
    for (const [name, device, how] of [['phone', PHONE, 'menu'], ['phone sideways', { ...PHONE, viewport: { width: 844, height: 390 }, screen: { width: 844, height: 390 } }, 'menu'], ['tablet', TABLET, 'menu'], ['tablet', TABLET, 'bar']]) {
      const { ctx, page } = await fresh(browser, device, { crm: owner });
      await page.goto(`${CRM}/customers`); await crmReady(page);
      const me = await who(ctx, CRM_API);
      await toInventory(page, 'menu'); await atInventory(page);
      // The test shop never finished Inventory's "Store setup", which covers the page until it is put off.
      await page.getByRole('button', { name: 'Complete later' }).click({ timeout: 6000 }).catch(() => {});
      if (how === 'menu') { await page.getByRole('button', { name: /open menu/i }).first().click(); await page.waitForTimeout(400); await page.locator('.pka-tile.pka-crm').click(); }
      else { await page.locator('.pka-bar').click(); await page.locator('.pka-item.pka-crm').click(); }
      await atCrm(page); await crmReady(page); await lifted(page);
      check(`${name}: Inventory's ${how} opens CRM as the same person, with no screen left up`, (await who(ctx, CRM_API))?.id === me.id && !(await page.getByTestId('app-opening').isVisible()) && !(await page.locator('#crm-sidebar.open').count()), page.url());
      check(`${name}, ${how}: no page errors`, page.errors.length === 0, page.errors);
      await ctx.close();
    }
  });

  await part('4. Opened from Inventory by somebody new to CRM', async () => {
    const { ctx, page } = await fresh(browser, PC, { inv: sales });
    await page.goto(`${CRM}/open`); await atCrm(page); await crmReady(page);
    const me = await who(ctx, CRM_API);
    check('Sales, signed in only to Inventory, is in CRM without a password', !!me && !me.permissions.includes('*'), me?.roles);
    await ctx.close();
    // Nobody signed in at Inventory: its sign-in page, then on into CRM.
    const { ctx: c2, page: p2 } = await fresh(browser, PC);
    await p2.goto(`${CRM}/open?next=/customers`);
    await p2.waitForURL(u => u.origin === INV, { timeout: 20000 });
    await p2.locator('input[type="password"]').waitFor({ timeout: 20000 });
    await p2.locator('input[type="email"], input[name="email"], input[autocomplete="username"]').first().fill('verify-suites@example.com');
    await p2.locator('input[type="password"]').fill(PASSWORD);
    await p2.keyboard.press('Enter');
    await atCrm(p2); await crmReady(p2);
    check('nobody signed in: one sign-in at Inventory, then on into CRM', p2.url() === `${CRM}/customers`, p2.url());
    await c2.close();
    // And the other way: signed in nowhere, asked for Inventory from CRM's side.
    const { ctx: c3, page: p3 } = await fresh(browser, PC);
    await p3.goto(`${INV}/open`);
    await p3.waitForURL(u => u.origin === CRM, { timeout: 20000 });
    await p3.getByLabel('Email').fill('verify-suites@example.com');
    await p3.getByLabel('Password').fill(PASSWORD);
    await p3.getByRole('button', { name: 'Sign in' }).click();
    await atInventory(p3);
    check('...and the same from CRM\'s sign-in page into Inventory', !!(await who(c3, INV_API)));
    await c3.close();
  });

  await part('5. A shared counter', async () => {
    const { ctx, page } = await fresh(browser, PC, { crm: sales, inv: owner });
    const tab = await ctx.newPage();
    await tab.goto(`${CRM}/customers`); await crmReady(tab);
    const before = (await tab.locator('.crm-me-name').innerText()).trim();
    await page.goto(`${CRM}/open`); await atCrm(page); await crmReady(page);
    const [me, theirs] = [await who(ctx, CRM_API), (await page.locator('.crm-me-name').innerText()).trim()];
    check('opened by the owner: CRM is the owner\'s now, not the salesperson\'s from before', me.permissions.includes('*') && theirs !== before, { before, theirs });
    await tab.waitForFunction((n) => document.querySelector('.crm-me-name')?.textContent.trim() !== n, before, { timeout: 15000 }).catch(() => {});
    check('...and a CRM tab left open changes to them too', (await tab.locator('.crm-me-name').innerText()).trim() === theirs);
    // "soft": straight in, but only for the very person asking.
    const id = await page.evaluate(async ([c, u]) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${c}:${u}`)))].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join(''), [me.clientId, me.id]);
    let asked = 0;
    page.on('request', r => { if (/\/auth\/ticket$/.test(r.url())) asked += 1; });
    await page.goto(`${CRM}/open?soft=1&who=${id}&next=/lists`); await atCrm(page); await crmReady(page);
    check('already here as the same person: straight to the page, no ticket', asked === 0 && new URL(page.url()).pathname === '/lists', { asked, url: page.url() });
    await page.goto(`${CRM}/open?soft=1&who=0000000000000000`); await atCrm(page); await crmReady(page);
    check('...anybody else: the full way round', asked === 1, asked);
    await ctx.close();
  });

  await part('6. Signing out', async () => {
    const mine = tokenFor('owner');
    const { ctx, page } = await fresh(browser, PC, { crm: mine });
    await page.goto(`${CRM}/customers`); await crmReady(page);
    await page.getByTestId('switch-app-side').click(); await page.getByTestId('switch-to-inventory').click(); await atInventory(page);
    await page.goto(`${CRM}/customers`); await crmReady(page);
    await page.getByRole('button', { name: 'Sign out' }).click();
    const box = page.getByTestId('sign-out');
    await box.waitFor();
    const words = await box.innerText();
    check('it asks first, and says it is both apps on this device', /signs you out of Inventory and CRM on this device/.test(words) && /POS till stays open/.test(words), words);
    await page.screenshot({ path: path.join(shots, 'sign-out.png') });
    await page.getByRole('button', { name: 'Stay' }).click();
    check('Stay: nothing happens', (await box.count()) === 0 && !!(await who(ctx, CRM_API)));
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByTestId('sign-out-yes').click();
    await page.getByRole('heading', { name: 'Sign in', exact: true }).waitFor({ timeout: 20000 });
    check('Sign out: out of CRM and out of Inventory', (await who(ctx, CRM_API)) === null && (await who(ctx, INV_API)) === null);
    await ctx.close();
  });

  await part('7. CRM not theirs', async () => {
    const { ctx, page } = await fresh(browser, PHONE, { crm: warehouse, inv: warehouse });
    await page.goto(`${CRM}/customers`);
    await page.getByTestId('crm-not-theirs').waitFor({ timeout: 20000 });
    check('said plainly, with the way to Inventory and to sign out', await page.getByRole('link', { name: 'Open Inventory' }).isVisible() && await page.getByRole('button', { name: 'Sign out' }).isVisible());
    await page.screenshot({ path: path.join(shots, 'not-theirs-phone.png') });
    await page.getByRole('link', { name: 'Open Inventory' }).click(); await atInventory(page);
    check('...which works', !!(await who(ctx, INV_API)));
    await ctx.close();
    // Switched off while the page is open: the server's answer, given to a page that is already showing customers.
    const { ctx: c2, page: p2 } = await fresh(browser, PC, { crm: owner });
    await p2.goto(`${CRM}/customers`); await crmReady(p2); await p2.getByTestId('customer-row').first().waitFor({ timeout: 20000 });
    await p2.route(u => u.origin === CRM_API && u.pathname.startsWith('/api/v1/'), r => r.fulfill({ status: 403, contentType: 'application/json', headers: { 'access-control-allow-origin': CRM, 'access-control-allow-credentials': 'true' }, body: JSON.stringify({ success: false, reason: 'app_not_allowed', message: 'CRM is not switched on for you. Please ask your shop owner.', apps: ['inventory'] }) }));
    await p2.locator('.crm-nav').getByRole('link', { name: 'Lists' }).click();
    await p2.getByTestId('crm-not-theirs').waitFor({ timeout: 15000 });
    check('switched off while it is open: the same plain page, no customers left on screen', (await p2.getByTestId('customer-row').count()) === 0 && (await p2.locator('.crm-shell').count()) === 0);
    await c2.close();
  });

  await part('8. Links that are broken, old or somebody else\'s', async () => {
    const { ctx, page } = await fresh(browser, PHONE, { crm: owner });
    const seen = [];
    page.on('request', r => { if (r.isNavigationRequest()) seen.push(r.url()); });
    for (const c of ['app=evil&c=' + 'a'.repeat(43), 'app=inventory&c=short', '']) {
      await page.goto(`${CRM}/connect?${c}`);
      check(`/connect?${c.slice(0, 24)}: a plain message, no ticket`, await page.getByTestId('door-error').isVisible({ timeout: 5000 }).catch(() => false) || (await page.getByTestId('door-error').waitFor({ timeout: 8000 }).then(() => true, () => false)));
    }
    await page.screenshot({ path: path.join(shots, 'door-error-phone.png') });
    // A link somebody made to sign this person in as THEM: the ticket has no secret in this browser.
    const me = await who(ctx, CRM_API);
    seen.length = 0;
    await ctx.addCookies([{ name: 'token', value: owner, url: INV_API, httpOnly: true, sameSite: 'Lax' }]);
    await page.goto(`${CRM}/open#t=${'b'.repeat(43)}`);
    await atCrm(page); await crmReady(page);
    check('somebody else\'s ticket: never used, starts again as the person here', (await who(ctx, CRM_API)).id === me.id && seen.filter(u => u.includes('/connect')).length === 1, seen.length);
    for (const next of ['//evil.example', '/\\evil.example', 'https://evil.example', '/open?next=/open', 'javascript:alert(1)']) {
      await page.goto(`${CRM}/open?next=${encodeURIComponent(next)}`);
      await page.waitForURL(u => u.origin === CRM && !/^\/(open|connect)/.test(u.pathname), { timeout: 30000 }).catch(() => {});
      check(`next=${next}: stays inside CRM`, new URL(page.url()).origin === CRM && !/evil|^\/open/.test(new URL(page.url()).pathname), page.url());
    }
    // A ticket that is too old or used: plain words and a way to try again.
    await page.route('**/api/v1/auth/open', r => r.fulfill({ status: 410, contentType: 'application/json', headers: { 'access-control-allow-origin': CRM, 'access-control-allow-credentials': 'true' }, body: JSON.stringify({ success: false, reason: 'ticket_expired', message: 'This took too long to open. Please try again.' }) }));
    await page.goto(`${CRM}/open`);
    await page.getByTestId('door-error').waitFor({ timeout: 20000 });
    check('too late: says so, with Try again and Back to Inventory', /too long/.test(await page.getByTestId('door-error').innerText()) && await page.getByTestId('door-again').isVisible() && await page.getByRole('link', { name: 'Back to Inventory' }).isVisible());
    await page.unroute('**/api/v1/auth/open');
    await page.getByTestId('door-again').click();
    await atCrm(page); await crmReady(page);
    check('...and Try again works', true);
    check('no page errors on the way', page.errors.length === 0, page.errors);
    await ctx.close();
  });

  await part('9. One moving screen all the way', async () => {
    // Every drawn frame, on both sites: is the moving screen on top, for which app, and where in its movement.
    const watch = () => {
      const frame = () => {
        const s = document.getElementById('app-splash');
        const app = document.documentElement.getAttribute('data-opening');
        const top = s && app && !document.documentElement.classList.contains('opening-done') ? document.elementFromPoint(innerWidth / 2, innerHeight / 2) : null;
        const words = document.body?.innerText ?? '';
        window.sawFrame?.({ at: Date.now(), page: location.port + location.pathname, app: top && s.contains(top) ? app : null, shell: !!document.querySelector('.crm-shell, .sidebar'), words: /Checking your sign-in|VERIFYING|Opening (CRM|Inventory)…/.exec(top ? '' : words)?.[0] ?? null, since: document.documentElement.style.getPropertyValue('--since') });
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    };
    for (const [name, device, place] of [['computer', PC, 'side'], ['tablet', TABLET, 'bar'], ['phone', PHONE, 'menu']]) {
      const { ctx, page } = await fresh(browser, device, { crm: tokenFor('owner') });
      let frames = [], loads = 0, tickets = 0;
      await ctx.exposeFunction('sawFrame', f => { frames.push(f); });
      await ctx.addInitScript(watch);
      page.on('request', r => { if (r.isNavigationRequest()) loads += 1; if (/\/auth\/ticket$/.test(r.url())) tickets += 1; });
      const journey = async (label, app, start, arrived, maxLoads, wantTickets) => {
        await page.waitForTimeout(400); frames = []; loads = 0; tickets = 0;
        await start(); await arrived(); await lifted(page); await page.waitForTimeout(100);
        const from = frames.findIndex(f => f.app); const to = frames.findLastIndex(f => f.app);
        const way = frames.slice(from, to + 1); const bare = way.filter(f => f.app !== app);
        check(`${name}, ${label}: one screen for ${app}, never broken (${way.length} frames, ${way.length ? ((way.at(-1).at - way[0].at) / 1000).toFixed(1) : '?'} s, ${loads} page loads)`, way.length > 2 && bare.length === 0, bare.slice(0, 3));
        check(`${name}, ${label}: no "Checking" or "Opening…" words on the way in`, !frames.some(f => f.words), frames.find(f => f.words));
        check(`${name}, ${label}: ends in the app, the screen gone`, frames.at(-1).shell && !frames.at(-1).app, frames.at(-1));
        check(`${name}, ${label}: ${wantTickets ? 'with a ticket' : 'straight in, no ticket'}, at most ${maxLoads} page loads`, tickets === wantTickets && loads <= maxLoads, { tickets, loads });
      };
      const intoInventory = () => toInventory(page, place);
      await page.goto(`${CRM}/customers`); await crmReady(page);
      await journey('CRM to Inventory, first time', 'inventory', intoInventory, () => atInventory(page), 4, 1);
      await journey('Inventory to CRM', 'crm', () => page.goto(`${CRM}/open`), async () => { await atCrm(page); await crmReady(page); }, 4, 1);
      if (place === 'side') await page.screenshot({ path: path.join(shots, 'arrived.png') });
      await journey('CRM to Inventory again', 'inventory', intoInventory, () => atInventory(page), 1, 0);
      const me = await who(ctx, CRM_API);
      const id = await page.evaluate(async ([c, u]) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${c}:${u}`)))].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join(''), [me.clientId, me.id]);
      await journey('Inventory to CRM again', 'crm', () => page.goto(`${CRM}/open?soft=1&who=${id}&next=/lists`), async () => { await atCrm(page); await crmReady(page); }, 1, 0);
      check(`${name}: at the page asked for`, new URL(page.url()).pathname === '/lists', page.url());
      // Back, from the other app: the page as it was left, not the moving screen.
      await intoInventory(); await atInventory(page); await page.goBack(); await crmReady(page).catch(() => {}); await page.waitForTimeout(600);
      check(`${name}: Back shows CRM, not a screen left up`, !(await page.getByTestId('app-opening').isVisible()) && page.url().startsWith(CRM), page.url());
      if (place === 'menu') check(`${name}: ...with the menu closed`, !(await page.locator('#crm-sidebar').isVisible()));
      check(`${name}: no page errors`, page.errors.length === 0, page.errors);
      await ctx.close();
    }
    // A shared counter: the straight way is forgotten at sign-out and at a new sign-in.
    const { ctx, page } = await fresh(browser, PC, { crm: tokenFor('owner') });
    const joined = () => page.evaluate(() => localStorage.getItem('scaleezy:inventory-joined'));
    await page.goto(`${CRM}/customers`); await crmReady(page);
    check('before Inventory was ever opened: the long way', (await joined()) === null);
    await page.getByTestId('switch-app-side').click(); await page.getByTestId('switch-to-inventory').click(); await atInventory(page);
    await page.goto(`${CRM}/customers`); await crmReady(page);
    check('after: known for this person', !!(await joined()));
    await page.getByRole('button', { name: 'Sign out' }).click(); await page.getByTestId('sign-out-yes').click();
    await page.getByRole('heading', { name: 'Sign in', exact: true }).waitFor({ timeout: 20000 });
    check('signed out: forgotten, and Inventory is closed too', (await joined()) === null && (await who(ctx, INV_API)) === null);
    // A sign-in that ended by itself (another tab, 24 hours): forgotten as well.
    await page.evaluate(() => localStorage.setItem('scaleezy:inventory-joined', 'somebody'));
    await page.goto(`${CRM}/customers`); await page.getByRole('heading', { name: 'Sign in', exact: true }).waitFor({ timeout: 20000 });
    check('a sign-in that has ended: forgotten', (await joined()) === null);
    await ctx.close();
    // Less movement asked for: a still screen.
    const { ctx: c2, page: p2 } = await fresh(browser, { ...PHONE, reducedMotion: 'reduce' }, {});
    await p2.route('**/api/v1/**', () => {}); await p2.goto(`${CRM}/open?soft=1&who=x`);
    check('less movement asked for: the picture stands still', await p2.locator('#app-splash i').evaluate(e => getComputedStyle(e).animationName === 'none'));
    await p2.screenshot({ path: path.join(shots, 'opening-crm-phone.png') });
    await c2.close();
  });

  await part('10. A sign-in that ended, another tab, and signing in twice', async () => {
    // Asked to go straight in, but CRM's own sign-in is over: through Inventory, never a flash of customers.
    const { ctx, page } = await fresh(browser, PC, { inv: tokenFor('owner') });
    let shell = false;
    await page.exposeFunction('sawShell', () => { shell = true; });
    await page.addInitScript(() => { const f = () => { if (document.querySelector('.crm-shell') && location.pathname === '/open') window.sawShell(); requestAnimationFrame(f); }; f(); });
    await page.goto(`${CRM}/open?soft=1&who=0123456789abcdef&next=/lists`); await atCrm(page); await crmReady(page);
    check('CRM\'s sign-in had ended: signed in through Inventory, nothing shown before', !shell && !!(await who(ctx, CRM_API)));
    await ctx.close();
    // A tab left on the sign-in page notices who signed in in another tab.
    const { ctx: c2, page: p2 } = await fresh(browser, PC, { inv: tokenFor('owner') });
    const left = await c2.newPage();
    await left.goto(`${CRM}/customers`); await left.getByRole('heading', { name: 'Sign in', exact: true }).waitFor({ timeout: 20000 });
    await p2.goto(`${CRM}/open`); await atCrm(p2); await crmReady(p2);
    check('a tab left on the sign-in page opens too', await crmReady(left).then(() => true, () => false), left.url());
    await c2.close();
    // Signed in to both, then again at Inventory's sign-in page as the same person, then out of CRM: Inventory may not stay open.
    const { ctx: c3, page: p3 } = await fresh(browser, PC, { crm: tokenFor('owner') });
    const go = async () => { await p3.getByTestId('switch-app-side').click(); await p3.getByTestId('switch-to-inventory').click(); await atInventory(p3); };
    await p3.goto(`${CRM}/customers`); await crmReady(p3); await go();
    await p3.goto(`${INV}/login`); await p3.waitForTimeout(1500);
    if (await p3.locator('input[type="password"]').count()) {
      await p3.locator('input[type="email"], input[name="email"], input[autocomplete="username"]').first().fill('verify-suites@example.com');
      await p3.locator('input[type="password"]').fill(PASSWORD); await p3.keyboard.press('Enter');
      await p3.waitForURL(u => u.pathname !== '/login', { timeout: 20000 });
      console.log('      (signed in a second time at Inventory)');
    } else console.log(`      (Inventory's sign-in page sent a signed-in person on: ${new URL(p3.url()).pathname})`);
    // The second sign-in ended the first in every app. CRM asks Inventory again at most 30 seconds later (AUTH_CACHE_SECONDS).
    await p3.waitForTimeout(31_000);
    await p3.goto(`${CRM}/customers`);
    check('signed in twice: CRM\'s older sign-in is over, so it cannot be the one signed out of', await p3.getByRole('heading', { name: 'Sign in', exact: true }).waitFor({ timeout: 20000 }).then(() => true, () => false));
    check('...and the straight way into Inventory is forgotten', (await p3.evaluate(() => localStorage.getItem('scaleezy:inventory-joined'))) === null);
    // Back in through Inventory: the two are on one sign-in again, and signing out of CRM closes both.
    await p3.goto(`${CRM}/open`); await atCrm(p3); await crmReady(p3); await go();
    await p3.goto(`${CRM}/customers`); await crmReady(p3);
    await p3.getByRole('button', { name: 'Sign out' }).click(); await p3.getByTestId('sign-out-yes').click();
    await p3.getByRole('heading', { name: 'Sign in', exact: true }).waitFor({ timeout: 20000 });
    check('...then out of CRM: Inventory is closed too', (await who(c3, INV_API)) === null);
    await c3.close();
  });

  await part('11. No flicker: slow answers, as on a phone', async () => {
    // What a person sees change once the moving screen lifts: the words on the page and the loading marks, frame by frame.
    const film = () => {
      if (window.top !== window) return;
      addEventListener('DOMContentLoaded', () => {
        const h = document.documentElement; const f = window.film = { lifted: null, seen: [], shift: 0, loading: 0 }; let last;
        new PerformanceObserver(l => l.getEntries().forEach(e => { if (f.lifted && e.startTime >= f.lifted) f.shift += e.value; })).observe({ type: 'layout-shift', buffered: true });
        const look = () => {
          const root = document.getElementById('root');
          if (f.lifted === null && h.classList.contains('opening-done')) f.lifted = performance.now();
          if (f.lifted !== null) {
            const marks = root.querySelectorAll('.animate-spin, [aria-busy="true"]').length; const x = `${root.innerText.replace(/\s+/g, ' ')}|${marks}`;
            if (x !== last) { last = x; f.seen.push(Math.round(performance.now() - f.lifted)); f.loading = Math.max(f.loading, marks); }
          }
          requestAnimationFrame(look);
        };
        look();
      });
    };
    for (const [name, device] of [['phone', PHONE], ['computer', PC]]) {
      const { ctx, page } = await fresh(browser, device, { crm: tokenFor('owner'), inv: tokenFor('owner') });
      await ctx.addInitScript(film);
      const pictures = [];
      page.on('request', r => { if (/\/apps\/(crm|inventory)\.webp/.test(r.url())) pictures.push(r.url()); });
      const me = await who(ctx, CRM_API);
      await page.goto(`${CRM}/customers`); await crmReady(page);
      const id = await page.evaluate(async ([c, u]) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${c}:${u}`)))].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join(''), [me.clientId, me.id]);
      await ctx.route(`${CRM_API}/**`, async r => { await new Promise(z => setTimeout(z, 250 + Math.random() * 150)); await r.continue().catch(() => {}); });
      for (const [way, from] of [['straight in', `soft=1&who=${id}&`], ['with a ticket', '']]) {
        for (const at of ['/today', '/sales', '/customers', '/leads', '/week', '/campaigns']) {
          pictures.length = 0;
          await page.goto(`${CRM}/open?${from}next=${at}`); await atCrm(page); await crmReady(page);
          await page.waitForFunction(() => window.film?.lifted, null, { timeout: 16000 }); await page.waitForTimeout(2200);
          const f = await page.evaluate(() => window.film);
          // The first is the page itself appearing.
          check(`${name}, ${way}, ${at}: whole when the screen lifts (${Math.round(f.lifted)} ms, ${f.seen.length - 1} changes after, ${f.loading} loading marks, moved ${f.shift.toFixed(3)})`, f.seen.length <= 2 && f.loading === 0 && f.shift < 0.01 && f.lifted < 5000, f.seen);
          check(`${name}, ${way}, ${at}: the picture is in the page, never fetched on the way`, pictures.length === 0, pictures.length);
        }
      }
      // One answer that never comes must not keep the page from the person.
      await ctx.route(`${CRM_API}/api/v1/reviews/**`, () => {});
      await page.goto(`${CRM}/open?soft=1&who=${id}&next=/customers`); await crmReady(page);
      await page.waitForFunction(() => window.film?.lifted, null, { timeout: 16000 });
      const stuck = await page.evaluate(() => window.film.lifted);
      check(`${name}: with one answer that never comes, the screen lifts all the same, within 5 s (${Math.round(stuck)} ms)`, stuck > 3000 && stuck < 5000 && await page.getByTestId('customer-row').first().isVisible(), stuck);
      check(`${name}: no page errors`, page.errors.length === 0, page.errors);
      await ctx.close();
    }
  });

  await browser.close();
}

main().catch(e => { console.error(e); failures += 1; }).finally(() => {
  console.log(`\nRESULT: ${passes} passed | ${failures} failed`);
  process.exit(failures ? 1 : 0);
});
