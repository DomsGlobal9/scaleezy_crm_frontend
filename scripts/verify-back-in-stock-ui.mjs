/**
 * Back in stock on To do today, in a real browser (owner, 18 Dec; mockups/back-in-stock.html, B1–B4 as recommended).
 *
 *   1. The line: "Back in stock · saved 12 days ago", who and how they wanted it, the piece (colour, price, store, how
 *      many left, tried on), after promises and before regulars
 *   2. WhatsApp only with their yes to offers (B2): the message in their language ("you saved … is back in stock");
 *      without the yes, Call only
 *   3. An ask: "asked to be told about this", and its own words
 *   4. The customer page: a saved piece back lately says "Back in stock today"
 *   5. A phone: the line and the piece fit
 *
 *   node scripts/verify-back-in-stock-ui.mjs      (CRM on 4008, the app on 5176)
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.CRM_APP_URL || 'http://localhost:5176';
const SHOP = 'verify-suites-tenant';
const STAMP = Date.now() % 1_000_000;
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
async function signedIn(browser, viewport) {
  const ctx = await browser.newContext({ viewport, hasTouch: viewport.width < 1024 });
  await ctx.addCookies([{ name: 'token', value: TOKEN, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
  const page = await ctx.newPage();
  page.on('pageerror', e => { console.log('      page error:', e.message); failures += 1; });
  return { ctx, page };
}

/** A back line as Inventory's row would leave it (back.service keeps the same data). */
function addBack(customerId, n, data) {
  const ref = `back:bisui-${STAMP}-${n}`;
  const d = { productId: `bisui-${n}`, productCode: `BISUI-${n}`, colour: 'Maroon', size: null, title: 'Kanchi silk saree', pricePaise: 1240000, photoUrl: null, storeName: 'Main Store', left: 2, how: 'saved_shop', wantedAt: new Date(Date.now() - 12 * 86_400_000).toISOString(), interestId: null, tryOns: 2, backAt: new Date(Date.now() - 3_600_000).toISOString(), closedAt: null, closedWhy: null, updatedAt: new Date().toISOString(), ...data };
  sql(`insert into crm.timeline_events (id, client_id, customer_id, identity_id, source, ref, kind, occurred_at, title, detail, counts_spend, data, updated_at)
    select gen_random_uuid()::text, '${SHOP}', c.id, coalesce(c.profile_identity_id, (select i.id from crm.identities i where i.customer_id = c.id limit 1)), 'inventory', '${ref}', 'online', now() - interval '1 hour',
      'Back in stock: ${d.title}', 'They saved it in the shop', false, '${JSON.stringify(d).replace(/'/g, "''")}'::jsonb, now() from crm.customers c where c.id = '${customerId}'`);
  return ref;
}
const cleanup = () => {
  sql(`delete from crm.timeline_events where client_id='${SHOP}' and ref like 'back:bisui-${STAMP}-%'`);
  sql(`delete from crm.today_actions where client_id='${SHOP}' and ref like 'back:bisui-${STAMP}-%'`);
};

async function main() {
  TOKEN = tokenFor('owner');
  // One customer who said yes to WhatsApp offers, one who did not (and never replied STOP).
  const agreed = sql(`select c.id || '|' || c.name || '|' || coalesce(c.message_language, '') from crm.customers c where c.client_id='${SHOP}' and c.merged_into_id is null and c.removed_at is null and c.phone is not null
    and (select k.granted from crm.consents k where k.customer_id=c.id and k.channel='whatsapp' and k.purpose='offers' order by k.at desc limit 1) is true limit 1`).split('|');
  const notAgreed = sql(`select c.id || '|' || c.name from crm.customers c where c.client_id='${SHOP}' and c.merged_into_id is null and c.removed_at is null and c.phone is not null and c.customer_type <> 'WALK_IN'
    and not exists (select 1 from crm.consents k where k.customer_id=c.id and k.channel='whatsapp') and c.id <> '${agreed[0]}' limit 1`).split('|');
  const [aId, aName, aLang] = agreed;
  const [nId, nName] = notAgreed;
  check('(two customers: one with the WhatsApp offers yes, one without)', !!aId && !!nId, { aId, nId });
  const saved = addBack(aId, 1, {});
  const asked = addBack(nId, 2, { title: 'Linen kurti', colour: 'Blue', size: 'M', how: 'asked', pricePaise: 189900, tryOns: 0, left: 1, wantedAt: new Date(Date.now() - 3 * 86_400_000).toISOString() });
  sql(`update crm.customers set message_language = null where id = '${aId}'`);
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
  try {
    console.log('\n1. The line');
    const { ctx, page } = await signedIn(browser, { width: 1366, height: 900 });
    await page.goto(`${APP}/today`); await settle(page);
    await page.getByRole('tab', { name: /Everyone/ }).click().catch(() => {});
    await settle(page);
    const rows = page.getByTestId('talk-row');
    await rows.first().waitFor({ timeout: 15000 });
    const kinds = await rows.evaluateAll(els => els.map(e => e.dataset.kind));
    const first = (k) => kinds.indexOf(k), last = (k) => kinds.lastIndexOf(k);
    check('1a after promises, before regulars not seen', first('stock') >= 0 && (first('promise') < 0 || last('promise') < first('stock')) && (first('notseen') < 0 || last('stock') < first('notseen')), kinds);
    const row = rows.filter({ hasText: aName }).filter({ has: page.getByTestId('back-piece') }).first();
    const text = await row.innerText();
    check('1b "Back in stock · saved 12 days ago"', /Back in stock · saved 12 days ago/.test(text), text);
    check('1c "… saved this in the shop. It\'s back: tell them before it goes."', /saved this in the shop\. It's back: tell them before it goes\./.test(text), text);
    const piece = await row.getByTestId('back-piece').innerText();
    check('1d the piece: Kanchi silk saree · maroon, In stock now, ₹12,400 · Main Store · 2 left · tried it on twice', /Kanchi silk saree · maroon/.test(piece) && /In stock now/.test(piece) && /₹12,400 · Main Store · 2 left · tried it on twice/.test(piece), piece);
    await page.screenshot({ path: path.join(shots, 'back-in-stock-today.png'), fullPage: false });

    console.log('\n2. WhatsApp only with their yes');
    await row.getByRole('button', { name: /WhatsApp/ }).click();
    const words = await row.getByRole('textbox', { name: 'The message' }).inputValue();
    check('2a their message: "The maroon Kanchi silk saree you saved is back in stock. Shall we keep it aside for you?"', /The maroon Kanchi silk saree you saved is back in stock\. Shall we keep it aside for you\?/.test(words), words);
    check('2b it opens WhatsApp on this phone with those words', /^https:\/\/wa\.me\/\d+\?text=/.test(await row.getByTestId('open-whatsapp').getAttribute('href')));
    await row.getByRole('button', { name: /change language/ }).click();
    await row.getByRole('button', { name: 'తెలుగు' }).click();
    check('2c in Telugu: "మీరు సేవ్ చేసుకున్న … మళ్ళీ స్టాక్‌లోకి వచ్చింది"', /మీరు సేవ్ చేసుకున్న maroon Kanchi silk saree మళ్ళీ స్టాక్‌లోకి వచ్చింది/.test(await row.getByRole('textbox', { name: 'The message' }).inputValue()));
    const other = rows.filter({ hasText: nName }).filter({ has: page.getByTestId('back-piece') }).first();
    const otherText = await other.innerText();
    check('2d without their yes: no WhatsApp button, "Has not agreed to WhatsApp offers: a call is best"', (await other.getByRole('button', { name: /WhatsApp/ }).count()) === 0 && /Has not agreed to WhatsApp offers: a call is best/.test(otherText), otherText);

    console.log('\n3. An ask');
    check('3a "Back in stock · asked 3 days ago", "asked to be told about this"', /Back in stock · asked 3 days ago/.test(otherText) && /asked to be told about this\. It's back/.test(otherText), otherText);
    check('3b the piece with its size: Linen kurti · blue · M', /Linen kurti · blue · M/.test(otherText) && /1 left/.test(otherText), otherText);
    await ctx.close();

    console.log('\n4. The customer page');
    const c4 = await signedIn(browser, { width: 1366, height: 900 });
    await c4.page.route('**/customers/*/saved-pieces', r => r.fulfill({ json: { success: true, data: { available: true, pieces: [
      { productCode: 'P-1', variantCode: 'P-1-M', variantId: 'v1', name: 'Kanchi silk', colour: 'maroon', photoUrl: null, pricePaise: 1240000, inStock: true, savedAt: new Date(Date.now() - 12 * 86_400_000).toISOString(), savedFrom: 'shop', tryOns: 2, askedToBeTold: false, backAt: new Date().toISOString() },
      { productCode: 'P-2', variantCode: 'P-2-P', variantId: 'v2', name: 'Mysore silk', colour: 'peacock', photoUrl: null, pricePaise: 720000, inStock: false, savedAt: new Date(Date.now() - 21 * 86_400_000).toISOString(), savedFrom: 'online', tryOns: 0, askedToBeTold: false, backAt: null }
    ] } } }));
    await c4.page.goto(`${APP}/customers/${aId}`); await settle(c4.page);
    const card = await c4.page.getByTestId('saved-pieces-card').locator('visible=true').first().innerText().catch(() => '');
    check('4a the saved piece back lately: "Back in stock today"; the other: "Sold out"', /Back in stock today/.test(card) && /Sold out/.test(card), card);
    check('4b the card says how it works now ("it shows on To do today")', /shows on To do today/.test(card), card);
    await c4.ctx.close();

    console.log('\n5. A phone');
    const c5 = await signedIn(browser, { width: 375, height: 812 });
    await c5.page.goto(`${APP}/today`); await settle(c5.page);
    await c5.page.getByRole('tab', { name: /Everyone/ }).click().catch(() => {});
    await settle(c5.page);
    const prow = c5.page.getByTestId('talk-row').filter({ has: c5.page.getByTestId('back-piece') }).first();
    await prow.waitFor({ timeout: 15000 }).catch(() => {});
    check('5a the line and its piece show', await prow.isVisible() && await prow.getByTestId('back-piece').isVisible());
    check('5b nothing off the side of the screen', await fits(c5.page));
    await prow.screenshot({ path: path.join(shots, 'back-in-stock-phone.png') });
    await c5.ctx.close();
  } finally {
    await browser.close();
    cleanup();
    sql(`update crm.customers set message_language = ${aLang ? `'${aLang}'` : 'null'} where id = '${aId}'`);
  }
  console.log(failures ? `\n${failures} check(s) failed.` : '\nAll back-in-stock UI checks passed.');
  process.exit(failures ? 1 : 0);
}
main().catch(e => { console.error(e); cleanup(); process.exit(1); });
