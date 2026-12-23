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
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

async function main() {
  const browser = await chromium.launch();
  const [owner, sales, warehouse] = ['owner', 'sales', 'warehouse'].map(tokenFor);
  const only = process.argv[2];
  const part = async (name, run) => { if (only && !name.startsWith(only)) return; console.log(`\n${name}`); try { await run(); } catch (e) { check(`${name}: finished`, false, e.message.split('\n')[0]); } };

  await part('1. Switch app, made for each device', async () => {
    for (const [name, device, place] of [['computer', PC, 'side'], ['tablet', TABLET, 'bar'], ['phone', PHONE, 'bar'], ['phone sideways', { ...PHONE, viewport: { width: 844, height: 390 }, screen: { width: 844, height: 390 } }, 'bar'], ['small phone', { ...PHONE, viewport: { width: 360, height: 640 }, screen: { width: 360, height: 640 } }, 'bar']]) {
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
      const sheet = device.viewport.width <= 640 || device.viewport.height <= 500;
      check(`${name}: ${sheet ? 'a sheet across the bottom' : 'a menu by the button'}, inside the screen`, p.x >= 0 && p.y >= 0 && p.x + p.width <= device.viewport.width + 1 && p.y + p.height <= device.viewport.height + 1 && (sheet ? Math.abs(p.y + p.height - device.viewport.height) < 2 && Math.abs(p.width - device.viewport.width) < 2 : p.width < 360 && p.y >= b.y + b.height), p);
      const rows = await panel.locator('.sa-row').evaluateAll(els => els.map(e => ({ h: e.getBoundingClientRect().height, text: e.innerText.replace(/\s+/g, ' ') })));
      check(`${name}: Inventory and CRM, tall enough to tap, CRM marked "You are here"`, rows.every(r => r.h >= 56) && rows.some(r => /Inventory/.test(r.text)) && rows.some(r => /CRM You are here/.test(r.text)), rows);
      await page.screenshot({ path: path.join(shots, `${name.replace(' ', '-')}-open.png`) });
      await page.keyboard.press('Escape');
      check(`${name}: Escape closes it, back on the button`, (await panel.count()) === 0 && await button.evaluate(e => e === document.activeElement));
      await button.click(); await panel.waitFor();
      await page.mouse.click(device.viewport.width - 4, 4);
      check(`${name}: so does a tap outside`, (await panel.count()) === 0);
      check(`${name}: no page errors`, page.errors.length === 0, page.errors);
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
    for (const [name, device, place] of [['computer', PC, 'side'], ['phone', PHONE, 'bar']]) {
      const { ctx, page } = await fresh(browser, device, { crm: owner });
      await page.goto(`${CRM}/customers`); await crmReady(page);
      const me = await who(ctx, CRM_API);
      await page.getByTestId(`switch-app-${place}`).click();
      const at = Date.now();
      await page.getByTestId('switch-to-inventory').click();
      await atInventory(page);
      const there = await who(ctx, INV_API);
      check(`${name}: Inventory opens as the same person (${((Date.now() - at) / 1000).toFixed(1)} s)`, there?.id === me.id, there?.id);
      check(`${name}: nothing secret stays in the address`, !/[#?](t|c)=/.test(page.url()), page.url().replace(/t=.*/, 't=…'));
      await page.goto(`${CRM}/open?next=${encodeURIComponent('/customers?sort=name')}`);
      await atCrm(page); await crmReady(page);
      check(`${name}: back into CRM, at the page asked for`, page.url() === `${CRM}/customers?sort=name`, page.url());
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

  await browser.close();
}

main().catch(e => { console.error(e); failures += 1; }).finally(() => {
  console.log(`\nRESULT: ${passes} passed | ${failures} failed`);
  process.exit(failures ? 1 : 0);
});
