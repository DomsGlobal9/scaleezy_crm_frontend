/**
 * Email when WhatsApp can't reach them, and saved pieces, in a real browser (approved 15 Dec: mockups/email.html and
 * mockups/qr-wishlist.html).
 *
 *   1. Automatic messages: the Email row; its panel lists this shop's main messages; it asks for the shop's own
 *      address before it turns on; on, it says so; off again
 *   2. The customer page: the email says how CRM uses it ("Main messages", "Doesn't work")
 *   3. Saved pieces (as Inventory will answer; stood in here until its route exists): the card, newest first, where
 *      each was saved, in stock or sold out; and nothing at all while Inventory can't say
 *   4. Send picks: what they saved comes ticked first
 *   5. A phone: nothing off the screen, the panel and the card fit
 *
 *   node scripts/verify-email-ui.mjs      (CRM on 4008, the app on 5176, Inventory on 4016)
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.CRM_APP_URL || 'http://localhost:5176';
const API = process.env.CRM_API_URL || 'http://localhost:4008/api/v1';
const SHOP = 'verify-suites-tenant';
const here = path.dirname(fileURLToPath(import.meta.url));
const backend = path.resolve(here, '..', '..', 'backend');
const shots = path.join(here, 'screenshots');
let failures = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : `  -- ${JSON.stringify(detail)?.slice(0, 300)}`}`); if (!ok) failures += 1; };
const tokenFor = (who) => execFileSync('npm', ['run', '--silent', 'login:test', '--', who], { cwd: backend, encoding: 'utf8', shell: true }).trim();
const sql = (q) => execFileSync('docker', ['exec', 'inventory-local-db', 'psql', '-U', 'postgres', '-d', 'inventory', '-tAc', q], { encoding: 'utf8' }).trim();
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
const settle = (page) => page.waitForLoadState('networkidle', { timeout: 12000 }).catch(() => {});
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

const day = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
const SAVED = (variantId) => ({ success: true, data: { available: true, pieces: [
  { productCode: 'P-101', variantCode: 'P-101-GLD', variantId, name: 'Kanchi silk', colour: 'goldenrod', photoUrl: null, pricePaise: 1240000, inStock: true, savedAt: day(0), savedFrom: 'shop', tryOns: 2, askedToBeTold: false },
  { productCode: 'P-102', variantCode: 'P-102-CRM', variantId: 'v-crimson', name: 'Banarasi', colour: 'crimson', photoUrl: null, pricePaise: 980000, inStock: false, savedAt: day(0), savedFrom: 'shop', tryOns: 0, askedToBeTold: true },
  { productCode: 'P-103', variantCode: 'P-103-PCK', variantId: 'v-peacock', name: 'Mysore silk', colour: 'peacock', photoUrl: null, pricePaise: 720000, inStock: true, savedAt: day(13), savedFrom: 'online', tryOns: 0, askedToBeTold: false }
] } });
const CHOICES = (variantId) => ({ success: true, data: { pieces: [
  { variantId, productId: 'p1', title: 'Kanchi silk', colour: 'goldenrod', size: null, priceRupees: 12400, photoUrl: null },
  { variantId: 'v-other', productId: 'p2', title: 'Cotton saree', colour: 'blue', size: null, priceRupees: 1800, photoUrl: null }
] } });

async function main() {
  TOKEN = tokenFor('owner');
  const cust = sql(`select c.id from crm.customers c where c.client_id='${SHOP}' and c.merged_into_id is null and c.removed_at is null and c.phone is not null
    and exists (select 1 from crm.consents k where k.customer_id=c.id and k.channel='whatsapp' and k.granted)
    and not exists (select 1 from crm.consents k2 where k2.customer_id=c.id and k2.channel='whatsapp' and not k2.granted) limit 1`);
  const emailBefore = sql(`select coalesce(email, '<null>') || '|' || coalesce(email_key, '<null>') from crm.customers where id='${cust}'`);
  const settingBefore = (await api('GET', '/shop/email')).body.data;
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
  try {
    console.log('\n1. Automatic messages: the Email row');
    await api('PUT', '/shop/email', { on: false, replyTo: '' });
    const { ctx, page } = await signedIn(browser, { width: 1366, height: 900 });
    await page.goto(`${APP}/settings?section=automatic`); await settle(page);
    const row = page.getByTestId('auto-open-email');
    check('1a the row is there, off', await row.isVisible() && /Off/.test(await row.innerText()), await row.innerText().catch(() => null));
    await row.click(); await settle(page);
    const list = await page.getByTestId('email-messages').innerText();
    check('1b the panel lists this shop\'s main messages (no parcels without Logistics, nothing boutique)', /kept order/i.test(list) && /Money owed/.test(list) && !/Parcel/.test(list) && !/Appointment/.test(list), list);
    await page.getByTestId('email-switch').click(); await page.waitForTimeout(600);
    const err = await page.getByTestId('email-error').innerText().catch(() => '');
    check('1c turning on without the shop\'s address says what to do', /own email address/.test(err), err);
    await page.getByTestId('email-reply').fill('mailsarees@gmail.com');
    await page.getByTestId('email-switch').click(); await page.waitForTimeout(800);
    check('1d on, with the reply address', (await page.getByTestId('email-switch').getAttribute('aria-checked')) === 'true' && (await api('GET', '/shop/email')).body.data.replyTo === 'mailsarees@gmail.com');
    check('1e "This week" shows once it is on', await page.getByTestId('email-week').isVisible());
    await page.screenshot({ path: path.join(shots, 'email-settings-laptop.png') });
    await page.getByTestId('email-switch').click(); await page.waitForTimeout(800);
    check('1f off again', (await api('GET', '/shop/email')).body.data.on === false);
    await ctx.close();

    console.log('\n2. The customer page: how CRM uses the email');
    await api('PUT', '/shop/email', { on: true, replyTo: 'mailsarees@gmail.com' });
    sql(`update crm.customers set email='lakshmi.check@example.com', email_key='lakshmi.check@example.com', email_bad_for=null where id='${cust}'`);
    const c2 = await signedIn(browser, { width: 1366, height: 900 });
    await c2.page.route('**/customers/*/saved-pieces', r => r.fulfill({ json: { success: true, data: { available: false, pieces: [] } } }));
    await c2.page.goto(`${APP}/customers/${cust}`); await settle(c2.page);
    check('2a "Main messages" by the email', (await c2.page.getByTestId('email-use').innerText().catch(() => '')) === 'Main messages');
    check('3a Inventory can\'t say yet: no saved pieces card at all', (await c2.page.getByTestId('saved-pieces-card').count()) === 0);
    sql(`update crm.customers set email_bad_for='lakshmi.check@example.com', email_bad_at=now() where id='${cust}'`);
    await c2.page.reload(); await settle(c2.page);
    check('2b an address that came back: "Doesn\'t work"', (await c2.page.getByTestId('email-use').innerText().catch(() => '')) === "Doesn't work");
    await c2.ctx.close();

    console.log('\n3. Saved pieces');
    const c3 = await signedIn(browser, { width: 1366, height: 900 });
    await c3.page.route('**/customers/*/saved-pieces', r => r.fulfill({ json: SAVED('v-gold') }));
    await c3.page.route('**/loyalty/customers/*/picks/choices*', r => r.fulfill({ json: CHOICES('v-gold') }));
    await c3.page.goto(`${APP}/customers/${cust}`); await settle(c3.page);
    const card = c3.page.getByTestId('saved-pieces-card').locator('visible=true').first();
    const text = await card.innerText().catch(() => '');
    check('3b the card: three pieces, newest first', /Saved pieces\s*3/.test(text) && text.indexOf('Kanchi') < text.indexOf('Mysore'), text);
    check('3c where and what: in the shop, tried on, asked to be told, online', /In the shop · .*tried on 2 times/.test(text) && /asked to be told/.test(text) && /Online ·/.test(text), text);
    check('3d in stock and sold out', /In stock/.test(text) && /Sold out/.test(text));
    check('3e nothing is sent by itself, it says (a piece back shows on To do today)', /Nothing is sent by itself/.test(text) && /shows on To do today/.test(text));
    await card.screenshot({ path: path.join(shots, 'saved-pieces-card.png') });

    console.log('\n4. Send picks: saved ones ticked first');
    await c3.page.getByTestId('picks-open').locator('visible=true').first().click();
    await c3.page.getByTestId('picks-sheet').waitFor();
    await c3.page.waitForTimeout(600);
    const picks = c3.page.getByTestId('pick');
    const first = await picks.nth(0).getAttribute('aria-pressed');
    const second = await picks.nth(1).getAttribute('aria-pressed');
    check('4a the saved, in-stock piece is ticked; the other is not', first === 'true' && second === 'false', { first, second });
    check('4b it says "Saved" on it', /Saved/.test(await picks.nth(0).innerText()));
    await c3.page.keyboard.press('Escape');
    await c3.ctx.close();

    console.log('\n5. A phone');
    const c5 = await signedIn(browser, { width: 390, height: 844 });
    await c5.page.route('**/customers/*/saved-pieces', r => r.fulfill({ json: SAVED('v-gold') }));
    // On a phone saved pieces are in the "Follow-ups and more" tab (18 Dec: at most two cards above the tabs).
    await c5.page.goto(`${APP}/customers/${cust}?tab=work`); await settle(c5.page);
    check('5a the customer page fits, saved pieces showing', await fits(c5.page) && await c5.page.getByTestId('saved-pieces-card').locator('visible=true').first().isVisible());
    await c5.page.getByTestId('saved-pieces-card').locator('visible=true').first().screenshot({ path: path.join(shots, 'saved-pieces-phone.png') });
    await c5.page.goto(`${APP}/settings?section=automatic&msg=email`); await settle(c5.page);
    check('5b the Email panel fits on a phone', await fits(c5.page) && await c5.page.getByTestId('email-switch').isVisible());
    await c5.page.screenshot({ path: path.join(shots, 'email-settings-phone.png'), fullPage: true });
    await c5.ctx.close();
  } finally {
    await browser.close();
    const [em, key] = emailBefore.split('|');
    sql(`update crm.customers set email=${em === '<null>' ? 'null' : `'${em}'`}, email_key=${key === '<null>' ? 'null' : `'${key}'`}, email_bad_for=null, email_bad_at=null where id='${cust}'`);
    await api('PUT', '/shop/email', { on: false, replyTo: settingBefore?.replyTo ?? '' });
  }
  console.log(failures ? `\n${failures} failed` : '\nall passed');
  process.exit(failures ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
