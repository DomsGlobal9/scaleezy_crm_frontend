/**
 * The two screens the owner approved on 21 Dec (mockups/edit-and-festivals.html, as drawn), in the real app:
 *   1. Edit details: every detail changed on their page; what is asked first (whose number, one digit away, a change);
 *      "Compare the two" opens that pair first; "Add number" on the page, Money owed and To do today
 *   2. The shop's own festivals: added, no doubles, changed, removed after asking; staff only read
 * Laptop and phone, dark and light. Local only (verify-suites-tenant); everything it makes is removed at the end.
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { utimesSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.CRM_APP_URL || 'http://localhost:5176';
const SHOP = 'verify-suites-tenant';
const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, 'screenshots');
const N = String(Date.now() % 1000).padStart(3, '0');
// Meena's number, one digit from it, and two far from both.
const MEENA = `+9198${N}${N}12`, NEAR = `98${N}${N}13`, FREE = `97${N}${N}45`, OTHER = `96${N}${N}78`;
let failures = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : `  -- ${JSON.stringify(detail)?.slice(0, 400)}`}`); if (!ok) failures += 1; };
const tokenFor = (who) => execFileSync('npm', ['run', '--silent', 'login:test', '--', who], { cwd: path.resolve(here, '..', '..', 'backend'), encoding: 'utf8', shell: true }).trim();
const sql = (q) => execFileSync('docker', ['exec', 'inventory-local-db', 'psql', '-U', 'postgres', '-d', 'inventory', '-tAc', q], { encoding: 'utf8' }).trim();
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
/** Measured once it has finished sliding in. */
const insideScreen = (page, id) => page.getByTestId(id).evaluate(async el => { await Promise.all(el.getAnimations().map(a => a.finished.catch(() => {}))); const r = el.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1 && el.scrollWidth <= el.clientWidth + 1; });

const tokens = {};
async function as(browser, who, viewport = { width: 1366, height: 900 }, theme = 'dark') {
  tokens[who] ??= tokenFor(who);
  const ctx = await browser.newContext({ viewport, hasTouch: viewport.width < 1024 });
  await ctx.addInitScript((t) => { try { localStorage.setItem('crm_theme', t); } catch { /* fine */ } }, theme);
  await ctx.addCookies([{ name: 'token', value: tokens[who], domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
  const page = await ctx.newPage();
  page.setDefaultTimeout(40000);
  page.on('pageerror', e => { console.log('      page error:', e.message); failures += 1; });
  return { ctx, page };
}
const ids = [];
function person(name, phone, code) {
  const id = randomUUID(); ids.push(id);
  sql(`insert into crm.customers (id, client_id, name, name_key, phone, phone_key, codes, customer_type, first_source, first_seen_at, search_text, updated_at) values ('${id}','${SHOP}','${name}','${name.toLowerCase()}',${phone ? `'${phone}'` : 'null'},${phone ? `'${phone.slice(1)}'` : 'null'},'{${code}}','REGISTERED','crm',now(),'${name.toLowerCase()} ${phone ?? ''} ${code.toLowerCase()}',now())`);
  sql(`insert into crm.identities (id, client_id, customer_id, source, external_id, updated_at) values ('${randomUUID()}','${SHOP}','${id}','pos','edit-ui-${id.slice(0, 8)}',now())`);
  return id;
}
/** Edit details: a button on a laptop, behind "More" on a phone. */
async function openEdit(page) {
  await page.getByRole('heading', { level: 1 }).waitFor();
  const direct = page.getByTestId('edit-open').first();
  if (!await direct.isVisible().catch(() => false)) await page.getByRole('button', { name: /^More/ }).first().click();
  await page.getByTestId('edit-open').first().click();
  await page.getByTestId('edit-details').waitFor();
}
const pick = async (page, box, label, value) => { await box.getByLabel(label, { exact: true }).first().click(); await page.getByRole('option', { name: value, exact: true }).click(); };

async function main() {
  const before = { owned: sql(`select coalesce(customers_owned_at::text,'') from crm.shops where client_id='${SHOP}'`), festivals: sql(`select coalesce(festivals::text,'') from crm.shops where client_id='${SHOP}'`) };
  const browser = await chromium.launch();
  try {
    sql(`update crm.shops set customers_owned_at=coalesce(customers_owned_at, now()) where client_id='${SHOP}'`);
    const kavya = person(`Kavya Edit${N}`, null, `ED1-${N}`), meena = person(`Meena Edit${N}`, MEENA, `ED2-${N}`), lata = person(`Lata Edit${N}`, `+91${OTHER}`, `ED3-${N}`);

    console.log('\n1. Edit details');
    const { ctx, page } = await as(browser, 'owner');
    await page.goto(`${APP}/customers/${kavya}`);
    await page.getByRole('heading', { level: 1 }).waitFor();
    await page.getByTestId('add-number').first().click();
    const box = page.getByTestId('edit-details');
    await box.waitFor();
    check('no number: "Add number" on their page asks only for the number, ready to type', /Add Kavya Edit\d+'s number/.test(await box.innerText()) && await page.evaluate(() => document.activeElement?.id === 'ed-phone') && await page.getByTestId('ed-name').count() === 0);
    await page.getByTestId('ed-save').click();
    check('saved empty: said plainly', /Type their mobile number/.test(await page.getByTestId('ed-error').innerText()));
    await page.getByTestId('ed-phone').fill('12345'); await page.getByTestId('ed-save').click();
    await page.getByTestId('ed-error').waitFor();
    check('a short number: the server\'s own plain words', (await page.getByTestId('ed-error').innerText()).length > 10 && !/undefined|error|null/i.test(await page.getByTestId('ed-error').innerText()), await page.getByTestId('ed-error').innerText());

    await page.getByTestId('ed-phone').fill(MEENA); await page.getByTestId('ed-save').click();
    await page.locator('[data-testid="edit-details"][data-ask="taken"]').waitFor();
    check('somebody else\'s number: whose it is, her code, and nothing changed', /This number is Meena Edit\d+'s/.test(await box.innerText()) && (await box.innerText()).includes(`ED2-${N}`) && /Nothing was changed/.test(await box.innerText()));
    await page.screenshot({ path: path.join(shots, 'edit-number-taken.png') });
    await page.getByTestId('ed-again').click();
    await page.getByTestId('ed-phone').fill(NEAR); await page.getByTestId('ed-save').click();
    await page.locator('[data-testid="edit-details"][data-ask="near"]').waitFor();
    check('one digit away: "Is this Meena?", with a way to open them', /Is this Meena Edit\d+\?/.test(await box.innerText()) && await box.getByRole('link', { name: 'Yes, open them' }).count() === 1);
    await box.getByRole('button', { name: 'Change the number' }).click();
    await page.getByTestId('ed-phone').fill(FREE); await page.getByTestId('ed-save').click();
    await box.waitFor({ state: 'detached' });
    await page.getByText(new RegExp(FREE.slice(5))).first().waitFor();
    check('a free number: saved, and on the page at once', sql(`select phone from crm.customers where id='${kavya}'`) === `+91${FREE}`);

    await openEdit(page);
    check('the full form holds what CRM knows', (await page.getByTestId('ed-name').inputValue()) === `Kavya Edit${N}` && (await page.getByTestId('ed-phone').inputValue()).replace(/\D/g, '').endsWith(FREE));
    await page.screenshot({ path: path.join(shots, 'edit-details-laptop.png') });
    await page.getByTestId('ed-name').fill(`Kavya Rao${N}`);
    await page.getByTestId('ed-email').fill('nope'); await page.getByTestId('ed-save').click();
    await page.getByTestId('ed-error').waitFor();
    check('an odd email: said, and the name typed is still there', /email/i.test(await page.getByTestId('ed-error').innerText()) && (await page.getByTestId('ed-name').inputValue()) === `Kavya Rao${N}`);
    await page.getByTestId('ed-email').fill('kavya@example.com');
    await page.getByTestId('ed-address').fill('22 Temple Street, Tirupati');
    await page.getByTestId('ed-company').fill('Rao Textiles'); await page.getByTestId('ed-gst').fill('37abcde1234f1z5');
    await page.getByTestId('ed-save').click();
    await box.waitFor({ state: 'detached' });
    await page.reload(); await page.getByRole('heading', { level: 1 }).waitFor();
    await page.getByText('22 Temple Street, Tirupati').first().waitFor();
    check('all saved, and there after a reload', (await page.getByRole('heading', { level: 1 }).innerText()).includes(`Kavya Rao${N}`) && await page.getByText('kavya@example.com').count() > 0 && sql(`select company_name||'|'||gst_number from crm.customers where id='${kavya}'`) === 'Rao Textiles|37ABCDE1234F1Z5');

    await openEdit(page);
    await page.getByTestId('ed-phone').fill(`95${N}${N}31`); await page.getByTestId('ed-save').click();
    await page.locator('[data-testid="edit-details"][data-ask="change"]').waitFor();
    check('changing a number they have: old and new shown, and asked', /Change Kavya Rao\d+'s number\?/.test(await box.innerText()) && /The till will find them/.test(await box.innerText()));
    await page.screenshot({ path: path.join(shots, 'edit-number-change.png') });
    await box.getByRole('button', { name: 'Not now' }).click();
    check('"Not now": back in the form, nothing saved', await page.getByTestId('ed-phone').isVisible() && sql(`select phone from crm.customers where id='${kavya}'`) === `+91${FREE}`);
    await page.keyboard.press('Escape');
    await box.waitFor({ state: 'detached' });
    check('Escape closes it', true);

    await openEdit(page);
    await page.getByTestId('ed-phone').fill(MEENA); await page.getByTestId('ed-save').click();
    await page.getByTestId('ed-compare').click();
    await page.waitForURL(/\/duplicates\?pair=/);
    await page.getByText('Someone typed this customer\'s number').first().waitFor();
    const firstPair = await page.locator('main').innerText();
    const at = (t) => firstPair.indexOf(t);
    check('"Compare the two": Check duplicates opens with these two first', at(`Kavya Rao${N}`) > 0 && at(`Meena Edit${N}`) > 0 && !/You are asked|undefined/.test(firstPair) && (await page.locator('main').getByText('Someone typed').count()) >= 1);
    check('nothing was merged', sql(`select count(*) from crm.customers where id in ('${kavya}','${meena}') and merged_into_id is null`) === '2');
    await ctx.close();

    const ph = await as(browser, 'owner', { width: 390, height: 844 }, 'light');
    await ph.page.goto(`${APP}/customers/${lata}`);
    await openEdit(ph.page);
    check('phone: the form fits the screen and scrolls inside it', await fits(ph.page) && await insideScreen(ph.page, 'edit-details'));
    await ph.page.screenshot({ path: path.join(shots, 'edit-details-phone.png') });
    await ph.ctx.close();

    const m = await as(browser, 'owner', { width: 390, height: 844 }, 'dark');
    await m.page.route('**/api/v1/today/list**', async route => {
      // The page may be closing while this is still on its way: then there is nobody to answer.
    const res = await route.fetch().catch(() => null); if (!res) return;
    const body = await res.json();
      body.data.items = [{ key: 'wish|0', kind: 'wish', ref: 'wish:birthday:x', followUpId: null, customer: { id: kavya, name: 'Rama D', firstName: 'Rama', phone: null, groups: [], language: 'en' }, facts: { what: 'birthday', why: 'no_phone' }, whatsapp: { allowed: false, why: 'no_phone' }, context: { spend: null, colours: [], consent: {} } }, { key: 'wish|1', kind: 'wish', ref: 'wish:birthday:y', followUpId: null, customer: { id: kavya, name: 'Sita W', firstName: 'Sita', phone: '9876543210', groups: [], language: 'en' }, facts: { what: 'birthday', why: 'no_phone' }, whatsapp: { allowed: false, why: 'no_phone' }, context: { spend: null, colours: [], consent: {} } }, ...body.data.items.filter(i => i.kind !== 'wish').slice(0, 1)];
      await route.fulfill({ response: res, json: body }).catch(() => {});
    });
    await m.page.goto(`${APP}/today`);
    const row = m.page.getByTestId('talk-row').filter({ hasText: 'Rama D' });
    await row.waitFor();
    check('To do today: a birthday with no number says so and has "Add number"', /no number for them/.test(await row.innerText()) && await row.getByTestId('add-number').count() === 1 && await fits(m.page), await row.innerText());
    const wrong = m.page.getByTestId('talk-row').filter({ hasText: 'Sita W' });
    check('...with a number WhatsApp cannot use: said so beside it, never "no number", and it can be corrected', /cannot use their number/.test(await wrong.innerText()) && !/no (phone )?number/i.test(await wrong.innerText()) && /Correct number/.test(await wrong.innerText()), await wrong.innerText());
    await m.ctx.close();

    console.log('\n2. The shop\'s own festivals');
    const o = await as(browser, 'owner', { width: 1366, height: 900 }, 'dark');
    await o.page.goto(`${APP}/festivals`);
    await o.page.getByTestId('festival-add').click();
    const sheet = o.page.getByTestId('festival-sheet');
    await sheet.waitFor();
    await o.page.getByTestId('fsn-save').click();
    check('nothing typed: asks for a name', /name/.test(await o.page.getByTestId('fsn-error').innerText()));
    await o.page.getByTestId('fsn-name').fill('diwali');
    await sheet.getByRole('radio', { name: 'Same date every year' }).click();
    check('the same date every year: no year to choose', await sheet.getByLabel('Year', { exact: true }).count() === 0);
    await pick(o.page, sheet, 'Day', '14'); await pick(o.page, sheet, 'Month', 'May');
    await o.page.getByTestId('fsn-save').click();
    await o.page.getByTestId('fsn-error').waitFor();
    check('Diwali again: pointed to the one on the list', /already on the list/.test(await o.page.getByTestId('fsn-error').innerText()));
    await o.page.getByTestId('fsn-name').fill(`Jatara ${N}`);
    await sheet.getByRole('radio', { name: "I'll set it each year" }).click();
    await pick(o.page, sheet, 'Year', String(new Date().getFullYear() + 1));
    await pick(o.page, sheet, 'Bills count from', '2 weeks before');
    await o.page.screenshot({ path: path.join(shots, 'festival-add-laptop.png') });
    await o.page.getByTestId('fsn-save').click();
    await sheet.waitFor({ state: 'detached' });
    const line = o.page.getByTestId('festival').filter({ hasText: `Jatara ${N}` }).or(o.page.locator('li, .fs-row').filter({ hasText: `Jatara ${N}` })).first();
    await line.waitFor();
    const said = await line.innerText();
    check('added: on the list as "yours", with its date and window', /yours/.test(said) && /14 May/.test(said) && /counts from 2 weeks before/.test(said), said);
    await o.page.screenshot({ path: path.join(shots, 'festivals-own-laptop.png'), fullPage: true });
    // Its year has gone by: asked for on the page and in the bell.
    sql(`update crm.shops set festivals = jsonb_set(festivals::jsonb, '{own,0,dates}', '{"2026":"2026-05-14"}') where client_id='${SHOP}'`);
    await o.page.reload();
    await o.page.getByTestId('festival-needs').waitFor();
    check('its date gone by: "No date for 2027 · Set the date"', /No date for 2027/.test(await o.page.getByTestId('festival-needs').innerText()));
    await o.page.getByRole('button', { name: /notification/i }).first().click();
    await o.page.getByText('festival needs a date').waitFor();
    check('the owner\'s bell says a festival needs a date', await o.page.getByText(`Jatara ${N}, 2027`).count() === 1);
    await o.page.keyboard.press('Escape');
    await o.page.goto(`${APP}/festivals`);
    await o.page.getByRole('button', { name: `Set the date of Jatara ${N}` }).click();
    await o.page.getByTestId('fsn-remove').click();
    const sure = o.page.getByTestId('festival-remove');
    await sure.waitFor();
    check('Remove asks first, and says no bill changes', /No bill is changed/.test(await sure.innerText()));
    await sure.getByRole('button', { name: 'Yes, remove it' }).click();
    await o.page.getByText(`Jatara ${N}`).first().waitFor({ state: 'detached' });
    check('removed from the list', await o.page.getByText('Diwali').count() > 0);
    await o.ctx.close();

    const fp = await as(browser, 'owner', { width: 390, height: 844 }, 'light');
    await fp.page.goto(`${APP}/festivals`);
    await fp.page.getByTestId('festival-add').click();
    await fp.page.getByTestId('festival-sheet').waitFor();
    check('phone: the festival form fits', await fits(fp.page) && await insideScreen(fp.page, 'festival-sheet'));
    await fp.page.screenshot({ path: path.join(shots, 'festival-add-phone.png') });
    await fp.ctx.close();
    const s = await as(browser, 'sales');
    await s.page.goto(`${APP}/festivals`);
    await s.page.getByText('Diwali').first().waitFor();
    check('sales staff read the list and cannot add', await s.page.getByTestId('festival-add').count() === 0);
    await s.ctx.close();
  } finally {
    await browser.close();
    const list = ids.map(i => `'${i}'`).join(',');
    if (list) {
      sql(`delete from crm.merge_suggestions where customer_a_id in (${list}) or customer_b_id in (${list})`);
      sql(`delete from crm.outbox_events where subject_id in (${list})`);
      sql(`delete from crm.audit_log where subject_id in (${list})`);
      sql(`delete from crm.identities where customer_id in (${list})`);
      sql(`delete from crm.customers where id in (${list})`);
    }
    sql(`update crm.shops set customers_owned_at=${before.owned ? `'${before.owned}'` : 'null'}, festivals=${before.festivals ? `'${before.festivals.replace(/'/g, "''")}'` : 'null'} where client_id='${SHOP}'`);
    // The server remembers for good that CRM owns a shop's customers (true in life, not here): start it afresh.
    utimesSync(path.resolve(here, '..', '..', 'backend', 'src', 'server.ts'), new Date(), new Date());
    await new Promise(r => setTimeout(r, 8000));
    for (let i = 0; i < 30 && !(await fetch('http://localhost:4008/health').then(r => r.ok, () => false)); i++) await new Promise(r => setTimeout(r, 1000));
  }
}
main().catch(e => { console.error(e); failures += 1; }).finally(() => { console.log(failures ? `\n${failures} failed` : '\nall checks passed'); process.exit(failures ? 1 : 0); });
