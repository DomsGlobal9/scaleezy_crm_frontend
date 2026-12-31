/**
 * The one login page on the website, from CRM's side (30 Dec; src/lib/loginPage.js, pages/SignedOut, pages/AppDoor ComeInPage).
 *   VITE_LOGIN_PAGE_URL=http://website.localhost:5181/login VITE_API_URL=http://localhost:4008/api/v1 npx vite build --outDir <direct>
 *   the same with VITE_API_URL=http://127.0.0.1:4008/api/v1 --outDir <own>        (a browser that drops the server's cookie)
 *   npm run verify:login-page-ui -- <direct> <own> [part]   CRM on 4008 with LOGIN_PAGE_ORIGIN=http://website.localhost:5181, Inventory on 4016
 * With the website's real page instead of the stand-in: LOGIN_PAGE_AT=http://127.0.0.1:4395, the same in LOGIN_PAGE_ORIGIN and the builds.
 * APP_RUNNING=1: the app is already served on 5179.
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sayApple, webHost } from './support/web-host.mjs';
import { loginPage } from './support/login-page.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), [DIRECT, OWN, only] = process.argv.slice(2);
const APP = 'http://localhost:5179', WWW = process.env.LOGIN_PAGE_AT || 'http://website.localhost:5181', REAL = !!process.env.LOGIN_PAGE_AT;
const OWNER = 'verify-suites@example.com', PASSWORD = process.env.CRM_TEST_PASSWORD || 'Local-Crm-2026';
const shots = path.join(here, 'screenshots', 'login-page'); fs.mkdirSync(shots, { recursive: true });
let failures = 0, passes = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : `  -- ${JSON.stringify(detail)}`}`); if (ok) passes += 1; else failures += 1; };
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
const site = REAL ? null : await loginPage({ port: 5181, api: 'http://localhost:4008/api/v1', app: APP });
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, LAPTOP = { viewport: { width: 1280, height: 800 } };

const onSite = (page) => page.waitForURL(`${WWW}/login?**`, { timeout: 15000 });
const type = async (page, password = PASSWORD, email = OWNER) => { await page.getByLabel('Email', { exact: true }).fill(email); await page.getByLabel('Password', { exact: true }).fill(password); await page.getByRole('button', { name: 'Log in', exact: true }).click(); };
const shell = (page) => page.locator('.crm-shell').waitFor({ timeout: 25000 });
const ownPage = (page) => page.getByRole('heading', { name: 'Sign in', exact: true });
const card = (page) => page.getByTestId('signed-out');
const token = async (ctx) => (await ctx.cookies()).some(c => c.name === 'token');
async function open(device = LAPTOP, before) {
  const ctx = await browser.newContext(device), page = await ctx.newPage(), errors = [], calls = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.url().includes('/api/v1/auth/') && r.request().method() !== 'OPTIONS') calls.push(`${r.request().method()} ${new URL(r.url()).origin} ${new URL(r.url()).pathname.replace('/api/v1', '')} ${r.status()}`); });
  if (before) await before(ctx, page);
  return { ctx, page, errors, calls };
}
async function signOut(page) {
  await page.locator('.crm-signout').click(); await page.getByTestId('sign-out').getByRole('button', { name: 'Sign out' }).click();
}

const parts = {
  async inAndOut() {
    const { ctx, page, errors } = await open();
    const asked = []; page.on('request', q => { if (q.url().startsWith(WWW)) asked.push(q.url() + JSON.stringify(q.headers())); });
    await page.goto(`${APP}/customers?q=lak`); await onSite(page);
    const url = new URL(page.url());
    check('signed out: goes to the one login page by itself', url.searchParams.get('app') === 'crm' && /^[\w-]{43}$/.test(url.searchParams.get('c')), url.search);
    check('...which is not told the page, a customer or the secret', [...url.searchParams.keys()].join() === 'app,c' && asked.length > 1 && !asked.some(a => /customers|q=lak|verifier/.test(a)), asked.slice(0, 5));
    await type(page, 'not-the-password'); await page.getByRole('alert').filter({ hasText: 'do not match' }).waitFor({ timeout: 15000 });
    check("a wrong password: CRM's words there", true);
    await type(page); await page.waitForURL(`${APP}/customers?q=lak`, { timeout: 25000 }); await shell(page);
    check('the right one: back in CRM on the page asked for, signed in', await token(ctx));
    check('the code is not left in the address or the history', !(await page.evaluate(() => location.href)).includes('h='));
    await page.goBack().catch(() => {}); await page.waitForTimeout(1500);
    check('Back after signing in never shows a dead page', !(await page.getByTestId('door-error').isVisible().catch(() => false)), page.url());
    await page.goto(`${APP}/customers`); await shell(page);
    await signOut(page); await onSite(page);
    check('Sign out: to the login page, and the sign-in is gone', !(await token(ctx)));
    await type(page); await shell(page);
    check('...the next person starts at the beginning, not on the last page', !page.url().includes('/customers'), page.url());
    check('no page errors', errors.length === 0, errors);
    await ctx.close();
  },
  async ended() {
    const { ctx, page } = await open(), other = await ctx.newPage();
    await page.goto(`${APP}/week`); await onSite(page); await type(page); await page.waitForURL(`${APP}/week`); await shell(page);
    await other.goto(`${APP}/reviews`); await shell(other);
    await signOut(page); await onSite(page);
    await card(other).waitFor({ timeout: 15000 });
    check('signed out in one tab: the other stays, with a card', other.url() === `${APP}/reviews`);
    await other.screenshot({ path: path.join(shots, 'card-laptop.png') });
    await type(page); await shell(page);
    await other.locator('.crm-shell').waitFor({ timeout: 15000 });
    check('signed in again in one: the other goes on by itself, on its own page', other.url() === `${APP}/reviews` && !(await card(other).isVisible()));
    await ctx.clearCookies(); await other.locator('nav a[href="/customers"]').first().click();
    await card(other).waitFor({ timeout: 15000 });
    check('the sign-in ends in the middle of work: the card, no jump', other.url().startsWith(APP));
    await card(other).getByRole('button', { name: 'Sign in' }).click(); await onSite(other);
    await other.goBack(); await card(other).waitFor({ timeout: 15000 }).catch(() => {});
    const again = card(other).getByRole('button', { name: 'Sign in' });
    const ready = await again.isEnabled({ timeout: 5000 }).catch(() => null);
    check('Back from the login page: it can be pressed again (or CRM goes there again by itself)', ready === true || other.url().startsWith(WWW), { ready, url: other.url() });
    if (ready) await again.click();
    await onSite(other); await type(other); await shell(other);
    check('...and signs in', await token(ctx));
    await ctx.close();
  },
  async inventoryNotTold() {
    const { ctx, page } = await open(PHONE);
    await page.goto(`${APP}/today`); await onSite(page); await type(page); await shell(page);
    await page.route('**/auth/logout', async r => { const a = await r.fetch(); await r.fulfill({ response: a, json: { success: true, everywhere: false } }); });
    await page.getByRole('button', { name: 'Open menu' }).click(); await signOut(page);
    await card(page).waitFor({ timeout: 15000 });
    const says = /Inventory could not be reached/.test(await card(page).innerText());
    await page.waitForTimeout(1500);
    check('Inventory could not be told: said, and it stays until read', says && page.url().startsWith(APP));
    await page.screenshot({ path: path.join(shots, 'card-phone-inventory.png') });
    await ctx.close();
  },
  async websiteAway() {
    for (const [mode, most] of [['down', 3000], ['hangs', 5500]]) {
      const { ctx, page } = await open();
      if (!REAL) site.state.mode = mode;
      else await page.route(`${WWW}/**`, r => (mode === 'down' ? r.fulfill({ status: 503, contentType: 'text/html', body: 'Service unavailable' }) : undefined));
      const t = Date.now(); await page.goto(`${APP}/customers`); await ownPage(page).waitFor({ timeout: 12000 });
      check(`the website ${mode}: CRM's own page within ${most / 1000} s`, Date.now() - t < most, Date.now() - t);
      await page.getByLabel('Email').fill(OWNER); await page.getByLabel('Password').fill(PASSWORD); await page.getByRole('button', { name: 'Sign in', exact: true }).click();
      await shell(page); check('...and it signs in, on the page asked for', page.url() === `${APP}/customers`, page.url());
      await ctx.close();
    }
    if (!REAL) site.state.mode = 'up';
  },
  async wrongWays() {
    const { ctx, page } = await open();
    await page.goto(`${APP}/open#h=${'A'.repeat(43)}`); await page.getByTestId('door-error').waitFor({ timeout: 15000 });
    check('a link made by somebody else opens nothing, and says what to do', /sign in again/i.test(await page.getByTestId('door-error').innerText()) && !(await token(ctx)));
    await page.screenshot({ path: path.join(shots, 'not-signed-in.png') });
    await page.getByRole('link', { name: 'Sign in here instead' }).click(); await ownPage(page).waitFor();
    check("CRM's own page has an address of its own", new URL(page.url()).pathname === '/signin');
    await page.getByLabel('Email').fill(OWNER); await page.getByLabel('Password').fill(PASSWORD); await page.getByRole('button', { name: 'Sign in', exact: true }).click(); await shell(page);
    check('...signs in there, and lands on the first page', !page.url().includes('signin'), page.url());
    await ctx.close();

    const late = await open();
    await late.page.route('**/auth/handover', r => r.fulfill({ status: 410, json: { success: false, message: 'Signing in took too long. Please type your password again.' }, headers: { 'access-control-allow-origin': APP, 'access-control-allow-credentials': 'true' } }));
    await late.page.goto(`${APP}/week`); await onSite(late.page); await type(late.page); await late.page.getByTestId('door-error').waitFor({ timeout: 15000 });
    check('a code too old: said, not sent round and round', /took too long/.test(await late.page.getByTestId('door-error').innerText()) && late.page.url() === `${APP}/open`);
    await late.page.unroute('**/auth/handover'); await late.page.getByTestId('door-again').click(); await onSite(late.page); await type(late.page); await late.page.waitForURL(`${APP}/week`);
    check('...Sign in again works, back on the page first asked for', true);
    await late.ctx.close();

    const none = await open(LAPTOP, ctx => ctx.addInitScript(() => { for (const s of ['sessionStorage', 'localStorage']) Object.defineProperty(window, s, { get() { throw new DOMException('blocked', 'SecurityError'); } }); }));
    await none.page.goto(`${APP}/customers`); await ownPage(none.page).waitFor({ timeout: 12000 });
    check("a browser that keeps nothing: CRM's own page, no error", none.errors.length === 0, none.errors);
    await none.ctx.close();
  },
  async twoShops() {
    const { ctx, page } = await open(PHONE);
    await page.goto(`${APP}/today`); await onSite(page); await type(page, PASSWORD, 'crm-two-shops@example.invalid');
    const shops = REAL ? page.locator('.login-in .grid.gap-3 .login-go') : page.locator('#shops button');
    await shops.nth(1).waitFor({ timeout: 15000 }); await shops.first().click(); await shell(page);
    check('one email in two shops: chosen there, opened here', await token(ctx));
    await ctx.close();
  },
  async notTheirs() {
    const { ctx, page } = await open();
    await page.goto(`${APP}/today`); await onSite(page); await type(page, PASSWORD, 'local-warehouse@example.invalid');
    await page.getByRole('alert').filter({ hasText: 'CRM is not switched on for you' }).waitFor({ timeout: 15000 });
    check('a person without CRM: told so on the login page, not signed in', page.url().startsWith(WWW) && !(await token(ctx)));
    if (process.env.BOUTIQUE_LOGIN) {
      const [email, password] = process.env.BOUTIQUE_LOGIN.split(' ');
      await type(page, password, email); await shell(page); check('a Boutique app login on the same page: in CRM', await token(ctx));
    }
    await ctx.close();
  },
  async otherAppAsks() {
    const { ctx, page } = await open(), c = 'B'.repeat(43);
    await page.route('**/open*', r => (r.request().url().includes('5183') ? r.fulfill({ body: 'inventory' }) : r.continue()));
    await page.goto(`${APP}/connect?app=inventory&c=${c}`); await onSite(page); await type(page);
    await page.waitForURL(u => !u.href.startsWith(WWW) && !u.href.startsWith(`${APP}/open`), { timeout: 20000 }); await page.waitForTimeout(2500);
    check('Inventory asks CRM for a sign-in while signed out: signs in, then goes on to Inventory', /5173|5183|\/connect\?app=inventory/.test(page.url()), page.url());
    await ctx.close();
  }
};
// A browser that drops the server's cookie: found out on the way back, though the password was typed on another site.
const dropped = {
  async 'a private window'() { await dropping(LAPTOP, false); },
  async 'an iPhone'() { await dropping(PHONE, true); },
  async 'every cookie blocked'() {
    const { ctx, page } = await open(LAPTOP);
    await page.route('**/auth/handover', async r => { const a = await r.fetch(); const h = a.headers(); delete h['set-cookie']; await ctx.clearCookies(); /* r.fetch() puts it in the jar itself */ await r.fulfill({ response: a, headers: h }); });
    await page.goto(`${APP}/week`); await onSite(page); await type(page); await page.getByTestId('door-error').waitFor({ timeout: 20000 });
    check('every cookie blocked: told why once, never round and round', /did not keep your sign-in/.test(await page.getByTestId('door-error').innerText()) && page.url() === `${APP}/open`);
    await ctx.close();
  }
};
async function dropping(device, apple) {
  const { ctx, page, calls } = await open(device, async c => { if (apple) await sayApple(c); });
  await page.goto(`${APP}/week`); await onSite(page); await type(page); await page.waitForURL(`${APP}/week`, { timeout: 25000 }); await shell(page);
  check(`${apple ? 'an iPhone' : 'a private window'}: signed in through the app's own address`, calls.some(c => c === `POST ${APP} /auth/handover 200`) && calls.filter(c => c.includes('/auth/login')).every(c => !c.includes(APP)), calls);
  await page.reload(); await shell(page); check('...and still after a reload', true);
  await ctx.close();
}

for (const [dist, list] of [[DIRECT, parts], [OWN, dropped]]) {
  const names = Object.keys(list).filter(n => !only || only.split(',').includes(n) || (only === 'dropped' && list === dropped));
  if (!names.length) continue;
  const host = process.env.APP_RUNNING ? { stop() {} } : await webHost({ dist, vercel: path.join(here, '..', 'vercel.json'), at: 'localhost', port: 5179, api: 'http://127.0.0.1:4008' });
  for (const n of names) await list[n]().catch(e => { check(`${n}: ran to the end`, false, String(e?.message ?? e).slice(0, 300)); });
  host.stop();
}
await browser.close(); site?.stop();
console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
