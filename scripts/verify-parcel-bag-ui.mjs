/**
 * Parcel steps, bag reminders, kept orders and search that suggests, in a real browser (the mockup approved 7 Dec).
 *
 *   1. With ScaleEzy Logistics: Parcel updates is a row, with a tick for each step that saves
 *   2. Bag reminders and kept order reminders: rows with their switch and choices
 *   3. Without Logistics: no Parcel updates row (boutique or Inventory shop alike)
 *   4. The top search suggests from part of a number, says what each one is, and "Nothing matches"
 *   5. A phone: nothing off the screen
 *
 *   node scripts/verify-parcel-bag-ui.mjs      (CRM on 4008, the app on 5176)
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
const vis = (page, id) => page.getByTestId(id).locator('visible=true').first();
const settle = (page) => page.waitForLoadState('networkidle', { timeout: 12000 }).catch(() => {});
const wait = (ms) => new Promise(r => setTimeout(r, ms));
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
/** The shop's modules as the Console would set them; CRM reads them again within 30 seconds. */
const setModules = async (modules) => {
  if (modules === null) sql(`update crm.shops set platform_version = null, platform_modules = '{}' where client_id = '${SHOP}'`);
  else sql(`update crm.shops set platform_version = coalesce(platform_version, 0) + 1, platform_modules = '{${modules.join(',')}}' where client_id = '${SHOP}'`);
  await wait(31_000);
};

async function main() {
  TOKEN = tokenFor('owner');
  const was = sql(`select coalesce(platform_version::text, 'null') || '|' || array_to_string(platform_modules, ',') from crm.shops where client_id = '${SHOP}'`);
  const before = { parcel: null, bags: null, kept: null };
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
  try {
    console.log('\n1. With ScaleEzy Logistics');
    await setModules(['inventory', 'crm', 'logistics']);
    before.parcel = (await api('GET', '/shop/parcel')).body.data;
    before.bags = (await api('GET', '/shop/bags')).body.data;
    before.kept = (await api('GET', '/shop/kept')).body.data;
    let { ctx, page } = await signedIn(browser, { width: 1280, height: 900 });
    await page.goto(`${APP}/settings?section=automatic`); await settle(page);
    check('Parcel updates is a row, saying what it does now', await vis(page, 'auto-open-parcel').isVisible() && /anything goes wrong/.test(await vis(page, 'auto-open-parcel').innerText()));
    await vis(page, 'auto-open-parcel').click();
    const steps = vis(page, 'parcel-steps');
    await steps.waitFor({ timeout: 10000 }).catch(() => {});
    check('five steps, each with its own tick', (await steps.locator('input[type=checkbox]').count()) === 5 && /Missed delivery/.test(await steps.innerText()) && /Going back to the shop/.test(await steps.innerText()));
    const missed = vis(page, 'parcel-step-MISSED');
    const wasOn = await missed.isChecked();
    await missed.click();
    await page.waitForFunction((on) => document.querySelector('[data-testid=parcel-step-MISSED]')?.checked === !on, wasOn, { timeout: 8000 }).catch(() => {});
    const saved = (await api('GET', '/shop/parcel')).body.data.steps;
    check('a tick saves at once: "Missed delivery" ' + (wasOn ? 'off' : 'on'), saved.includes('MISSED') === !wasOn, saved);
    await missed.click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(shots, 'parcel-steps.png') });
    await page.keyboard.press('Escape');

    console.log('\n2. Bag reminders and kept orders');
    await page.goto(`${APP}/settings?section=automatic`); await settle(page);
    check('Bag reminders is a row', await vis(page, 'auto-open-bags').isVisible() && /left pieces in their online bag/.test(await vis(page, 'auto-open-bags').innerText()));
    check('Kept order reminders is a row', await vis(page, 'auto-open-kept').isVisible());
    await vis(page, 'auto-open-bags').click();
    await vis(page, 'bags-switch').waitFor({ timeout: 10000 }).catch(() => {});
    check('the bag reminder opens with its switch, off to start', (await vis(page, 'bags-switch').getAttribute('aria-checked')) === String(!!before.bags?.on));
    check('...and when to send it, and whether a second one goes', /hours after their last change/.test(await page.getByTestId('auto-panel').innerText()) && /One more, after 7 days|No second reminder/.test(await page.getByTestId('auto-panel').innerText()));
    await page.screenshot({ path: path.join(shots, 'bag-reminders.png') });
    await page.keyboard.press('Escape');
    await page.goto(`${APP}/settings?section=automatic&msg=kept`); await settle(page);
    check('kept order reminders open with their switch', await vis(page, 'kept-switch').isVisible());
    await ctx.close();

    console.log('\n3. Without Logistics');
    await setModules(['inventory', 'crm']);
    ({ ctx, page } = await signedIn(browser, { width: 1280, height: 900 }));
    await page.goto(`${APP}/settings?section=automatic`); await settle(page);
    await vis(page, 'auto-open-dues').waitFor({ timeout: 10000 }).catch(() => {});
    check('no Parcel updates row for a client without Logistics', (await page.getByTestId('auto-open-parcel').count()) === 0);
    check('...but bag and kept order reminders stay (they need Inventory, not Logistics)', await vis(page, 'auto-open-bags').isVisible() && await vis(page, 'auto-open-kept').isVisible());
    const refused = await api('PUT', '/shop/parcel', { on: true });
    // Plain words, and no nudge to take a module (the owner, 9 Dec): which modules a shop has is its own business.
    check('and switching parcel updates on through the API is refused in plain words, with no "ask ScaleEzy"', refused.status === 409 && /not on for this shop/.test(refused.body.message ?? '') && !/ask scaleezy/i.test(refused.body.message ?? ''), refused.body);

    console.log('\n4. The top search suggests');
    const phone = sql(`select phone from crm.customers where client_id = '${SHOP}' and phone is not null and merged_into_id is null and removed_at is null and customer_type <> 'WALK_IN' order by first_seen_at limit 1`);
    const tail = phone.replace(/\D/g, '').slice(-5);
    await page.goto(`${APP}/today`); await settle(page);
    const search = vis(page, 'top-search');
    await search.fill(tail.slice(0, 3));
    await page.waitForTimeout(700);
    check('3 digits: no list yet (4 digits is the start for a number)', (await page.getByTestId('top-search-results').count()) === 0);
    await search.fill(tail);
    const results = page.getByTestId('top-search-results');
    await results.getByRole('option').first().waitFor({ timeout: 15000 });
    const first = await results.getByRole('option').first().innerText();
    check(`the last 5 digits ("${tail}") find them, the digits marked in the number, and say what it is`, (await results.locator('mark').count()) >= 1 && /Customer|Lead|Bill/.test(first), first);
    await page.screenshot({ path: path.join(shots, 'search-suggest.png') });
    await search.fill('zzqqxxww');
    await page.getByTestId('top-search-none').waitFor({ timeout: 10000 }).catch(() => {});
    check('nothing matches: one plain line, never an empty box', /Nothing matches "zzqqxxww"/.test(await page.getByTestId('top-search-none').innerText().catch(() => '')));
    await ctx.close();

    console.log('\n5. A phone');
    await setModules(['inventory', 'crm', 'logistics']);
    ({ ctx, page } = await signedIn(browser, { width: 390, height: 844 }));
    await page.goto(`${APP}/settings?section=automatic&msg=parcel`); await settle(page);
    await vis(page, 'parcel-steps').waitFor({ timeout: 10000 }).catch(() => {});
    const small = await page.evaluate(() => [...document.querySelectorAll('.nx-step')].filter(el => el.getBoundingClientRect().height && el.getBoundingClientRect().height < 44).length);
    check('phone: the steps fit, each easy to tap', await fits(page) && small === 0, { small });
    await page.screenshot({ path: path.join(shots, 'parcel-steps-phone.png'), fullPage: true });
    await page.goto(`${APP}/settings?section=automatic&msg=bags`); await settle(page);
    check('phone: bag reminders fit', await fits(page));
    await ctx.close();
  } finally {
    await browser.close();
    // Back as it was: the shop's modules and the three settings.
    const [v, mods] = was.split('|');
    sql(`update crm.shops set platform_version = ${v === 'null' ? 'null' : Number(v)}, platform_modules = '{${mods}}' where client_id = '${SHOP}'`);
    if (before.parcel?.available) await api('PUT', '/shop/parcel', { steps: before.parcel.steps }).catch(() => null);
  }
  console.log(failures ? `\n${failures} check(s) FAILED.` : '\nAll parcel, bag and search UI checks passed.');
  process.exit(failures ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
