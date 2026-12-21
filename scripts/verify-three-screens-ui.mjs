/**
 * The three screens the owner approved on 21 Dec (mockups/owner-test-gaps.html, as recommended), in the real app:
 *   1. To do today: a wish that goes by itself is one quiet line; one that does not is a row. This week lists them.
 *   2. Money owed: the list, and Remind asking first with the very words, on the list and on a customer's page.
 *   3. Leads and replies: Replies opens first when something is unread; Festivals is back in the owner's menu.
 * Laptop and phone, dark and light. Local only (verify-suites-tenant); everything it changes is put back.
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.CRM_APP_URL || 'http://localhost:5176';
const API = process.env.CRM_API_URL || 'http://localhost:4008/api/v1';
const SHOP = 'verify-suites-tenant';
const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, 'screenshots');
let failures = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : `  -- ${JSON.stringify(detail)?.slice(0, 400)}`}`); if (!ok) failures += 1; };
const tokenFor = (who) => execFileSync('npm', ['run', '--silent', 'login:test', '--', who], { cwd: path.resolve(here, '..', '..', 'backend'), encoding: 'utf8', shell: true }).trim();
const sql = (q) => execFileSync('docker', ['exec', 'inventory-local-db', 'psql', '-U', 'postgres', '-d', 'inventory', '-tAc', q], { encoding: 'utf8' }).trim();
const settle = (page) => page.waitForLoadState('networkidle', { timeout: 12000 }).catch(() => {});
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
const stub = async () => (await fetch('http://localhost:4099/_stub/messages')).json();

const tokens = {};
async function as(browser, who, viewport = { width: 1366, height: 900 }, theme = 'dark') {
  tokens[who] ??= tokenFor(who);
  const ctx = await browser.newContext({ viewport, hasTouch: viewport.width < 1024 });
  await ctx.addInitScript((t) => { try { localStorage.setItem('scale_easy_theme', t); } catch { /* fine */ } }, theme);
  await ctx.addCookies([{ name: 'token', value: tokens[who], domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
  const page = await ctx.newPage();
  page.on('pageerror', e => { console.log('      page error:', e.message); failures += 1; });
  return { ctx, page };
}
/** To do today's answer with chosen wishes, so each kind is on screen whatever today's data is. The rest stays real. */
const withWishes = (page, wishes, rows) => page.route('**/api/v1/today/list**', async route => {
  // The page may be closing while this is still on its way: then there is nobody to answer.
    const res = await route.fetch().catch(() => null); if (!res) return;
    const body = await res.json();
  body.data.wishes = wishes;
  body.data.items = [...rows.map((r, i) => ({ key: `wish|${i}`, kind: 'wish', ref: `wish:${r.what}:x`, followUpId: null, customer: { id: '00000000-0000-4000-8000-00000000000' + i, name: r.name, firstName: r.name.split(' ')[0], phone: '+919848022338', groups: [], language: 'en' }, facts: { what: r.what, why: r.why }, whatsapp: { allowed: r.why === 'off', why: r.why === 'off' ? null : r.why }, context: { spend: null, colours: [], consent: {} } })), ...body.data.items.filter(i => i.kind !== 'wish')];
  await route.fulfill({ response: res, json: body }).catch(() => {});
});

const undo = [];
async function main() {
  const browser = await chromium.launch();
  try {
    console.log('\n1. Birthdays and anniversaries');
    const quiet = { moreByHand: 0, quiet: [{ customerId: 'a', name: 'Pradnya K', what: 'birthday', tomorrow: false, state: 'sent', at: new Date().toISOString() }, { customerId: 'b', name: 'Lakshmi D', what: 'anniversary', tomorrow: true, state: 'auto', at: null }] };
    const rows = [{ name: 'Meena Iyer', what: 'birthday', why: 'no_consent' }, { name: 'Kavya Rao', what: 'anniversary', why: 'off' }];
    for (const [size, vp, theme] of [['laptop', { width: 1366, height: 900 }, 'dark'], ['phone', { width: 390, height: 844 }, 'light']]) {
      const o = await as(browser, 'owner', vp, theme);
      await withWishes(o.page, quiet, rows);
      await o.page.goto(`${APP}/today`);
      const line = o.page.getByTestId('wish-line');
      await line.waitFor({ timeout: 20000 });
      const said = await line.innerText();
      check(`${size}: one quiet line: sent today, and tomorrow's goes by itself`, /Pradnya K: birthday today, wish sent at .+ ✓/.test(said) && /Lakshmi D: anniversary tomorrow, goes by itself/.test(said), said);
      const meena = o.page.getByTestId('talk-row').filter({ hasText: 'Meena Iyer' }), kavya = o.page.getByTestId('talk-row').filter({ hasText: 'Kavya Rao' });
      check(`${size}: never said yes: Birthday today, why, Call to wish, and no WhatsApp`, /Birthday today/.test(await meena.innerText()) && /They have not, so wish them yourself/.test(await meena.innerText()) && await meena.getByRole('link', { name: 'Call to wish' }).isVisible() && (await meena.getByRole('button', { name: 'WhatsApp' }).count()) === 0, await meena.innerText());
      check(`${size}: a wish has Done and no Later`, await meena.getByRole('button', { name: 'Done' }).isVisible() && (await meena.getByRole('button', { name: 'Later' }).count()) === 0);
      await kavya.getByRole('button', { name: 'WhatsApp' }).click();
      check(`${size}: wishes switched off, they agreed: WhatsApp with anniversary words`, /^Happy anniversary, Kavya!/.test(await kavya.getByLabel('The message').inputValue()), await kavya.getByLabel('The message').inputValue());
      check(`${size}: nothing runs off the side`, await fits(o.page));
      await o.page.screenshot({ path: path.join(shots, `three-today-${size}.png`) });
      await o.ctx.close();
    }
    const wk = await as(browser, 'owner');
    await wk.page.goto(`${APP}/week`); await settle(wk.page);
    const names = await wk.page.getByTestId('wish').allInnerTexts();
    check('This week lists the birthdays, each with what happened', names.some(t => /Chandrika Nair · birthday/.test(t.replace(/\n/g, ' ')) && /Today · /.test(t)), names);
    await wk.page.screenshot({ path: path.join(shots, 'three-week.png') });
    await wk.ctx.close();

    console.log('\n2. Money owed');
    const o = await as(browser, 'owner');
    await o.page.goto(`${APP}/today`);
    const link = o.page.locator('#crm-sidebar').getByRole('link', { name: /Money owed/ });
    await link.waitFor({ timeout: 20000 });
    await link.locator('.crm-badge').waitFor({ timeout: 20000 });
    const badge = Number(await link.locator('.crm-badge').innerText());
    await link.click();
    await o.page.getByTestId('owed-row').first().waitFor({ timeout: 20000 });
    const count = await o.page.getByTestId('owed-row').count();
    const says = Number((await o.page.getByTestId('owed-line').innerText()).match(/owed by ([\d,]+)/)?.[1]);
    check(`the menu's number is the page's (${says}; ${count} of them in CRM)`, badge === says && count <= says && count > 0, { badge, says, count });
    check('the line on top says how much and by how many', /₹[\d,]+ owed by \d+ customers/.test((await o.page.getByTestId('owed-line').innerText()).replace(/\s+/g, ' ')), await o.page.getByTestId('owed-line').innerText());
    check('till bills by the number on the receipt', (await o.page.getByTestId('owed-list').innerText()).includes('INV/'));
    await o.page.screenshot({ path: path.join(shots, 'three-owed.png') });
    const target = o.page.getByTestId('owed-row').filter({ has: o.page.getByTestId('dues-remind') }).first();
    const name = (await target.locator('.crm-name').innerText()).trim();
    const id = (await target.getByRole('link', { name: `Open ${name}` }).getAttribute('href')).split('/').pop();
    const before = (await stub()).length, remindersBefore = Number(sql(`select count(*) from crm.due_reminders where client_id='${SHOP}'`));
    undo.push(() => sql(`delete from crm.due_reminders where client_id='${SHOP}' and customer_id='${id}' and sent_at > now() - interval '15 minutes'`));
    await target.getByTestId('dues-remind').click();
    const pop = o.page.getByRole('alertdialog', { name: `Remind ${name} on WhatsApp?` });
    await pop.getByTestId('remind-words').waitFor({ timeout: 15000 });
    const words = await pop.getByTestId('remind-words').innerText();
    check('Remind asks first, with the very words', /^Hello .+, a gentle reminder from .+₹[\d,]+ is still due/.test(words), words);
    await o.page.screenshot({ path: path.join(shots, 'three-remind.png') });
    await pop.getByRole('button', { name: 'Not now' }).click();
    await o.page.waitForTimeout(1000);
    check('"Not now" sends nothing', (await stub()).length === before && Number(sql(`select count(*) from crm.due_reminders where client_id='${SHOP}'`)) === remindersBefore);
    // The customer's own page: the same question, not a send at one press.
    await o.page.goto(`${APP}/customers/${id}`);
    const card = o.page.locator('[data-testid="dues-card"]:visible').first();
    await card.getByRole('button', { name: 'Remind now' }).click();
    check('a customer\'s page: "Remind now" asks first too', await o.page.getByRole('alertdialog', { name: `Remind ${name} on WhatsApp?` }).isVisible());
    await o.page.keyboard.press('Escape');
    check('...Escape closes it, unsent', (await o.page.getByRole('alertdialog').count()) === 0 && Number(sql(`select count(*) from crm.due_reminders where client_id='${SHOP}'`)) === remindersBefore);
    await o.page.goto(`${APP}/money-owed`);
    const row = o.page.getByTestId('owed-row').filter({ hasText: name }).first();
    await row.getByTestId('dues-remind').click();
    await o.page.getByTestId('remind-words').waitFor({ timeout: 15000 });
    await o.page.getByTestId('remind-owed-yes').click();
    await row.getByText('Reminded in the last 3 days').waitFor({ timeout: 20000 }).catch(() => {});
    check('"Yes, send it": one reminder, and the row says so at once', Number(sql(`select count(*) from crm.due_reminders where client_id='${SHOP}'`)) === remindersBefore + 1 && /Reminded in the last 3 days/.test(await row.innerText()), await row.innerText());
    // Inventory cannot answer: said as that, never "nobody owes".
    await o.page.route('**/api/v1/loyalty/dues', r => r.fulfill({ status: 503, json: { success: false, message: 'Inventory could not list who owes the shop just now. Try again in a minute.' } }));
    await o.page.reload();
    await o.page.getByText(/could not list who owes/).waitFor({ timeout: 20000 }).catch(() => {});
    check('Inventory cannot answer: said so, with no "Nobody owes the shop"', (await o.page.getByText(/could not list who owes/).count()) > 0 && (await o.page.getByTestId('owed-none').count()) === 0);
    await o.page.unroute('**/api/v1/loyalty/dues');
    await o.page.route('**/api/v1/loyalty/dues', r => r.fulfill({ json: { success: true, data: { available: true, totalPaise: 0, people: [], notInCrm: { people: 0, totalPaise: 0 } } } }));
    await o.page.reload();
    await o.page.getByTestId('owed-none').waitFor({ timeout: 20000 }).catch(() => {});
    check('nobody owes: says so', await o.page.getByTestId('owed-none').isVisible());
    await o.ctx.close();
    const ph = await as(browser, 'sales', { width: 390, height: 844 }, 'light');
    await ph.page.goto(`${APP}/money-owed`);
    await ph.page.getByTestId('owed-row').first().waitFor({ timeout: 20000 });
    check('phone, sales staff: a card each, nothing off the side', await fits(ph.page) && (await ph.page.locator('.mo-card').count()) > 0);
    await ph.page.screenshot({ path: path.join(shots, 'three-owed-phone.png') });
    await ph.ctx.close();

    console.log('\n3. Leads and replies');
    // A lead of our own, for someone already in the shop who has none; it goes again at the end.
    const phone = sql(`select c.phone from crm.customers c where c.client_id='${SHOP}' and c.phone like '+91%' and c.merged_into_id is null and c.removed_at is null and c.customer_type <> 'WALK_IN' and not exists (select 1 from crm.leads l where l.customer_id=c.id) order by c.created_at limit 1`);
    const made = await (await fetch(`${API}/leads`, { method: 'POST', headers: { Cookie: `token=${tokens.owner}`, Origin: APP, 'Content-Type': 'application/json' }, body: JSON.stringify({ phone, source: 'instagram', ask: 'Is the maroon saree still there?' }) })).json();
    const leadId = made.data?.lead?.id;
    if (!leadId) throw new Error(`No lead was made: ${JSON.stringify(made).slice(0, 200)}`);
    undo.push(() => { sql(`delete from crm.lead_activities where lead_id='${leadId}'`); sql(`delete from crm.leads where id='${leadId}'`); });
    const others = sql(`select string_agg(id||':'||unread, ',') from crm.leads where client_id='${SHOP}' and unread > 0 and id <> '${leadId}'`);
    if (others) undo.push(() => others.split(',').forEach(x => { const [i, u] = x.split(':'); sql(`update crm.leads set unread=${u} where id='${i}'`); }));
    sql(`update crm.leads set unread=0 where client_id='${SHOP}'`);
    const quietOne = await as(browser, 'sales');
    await quietOne.page.goto(`${APP}/leads`);
    await quietOne.page.getByTestId('lead-view-all').waitFor({ timeout: 20000 });
    await settle(quietOne.page);
    check('nothing unread: opens on All open, as before', (await quietOne.page.getByTestId('lead-view-all').getAttribute('aria-pressed')) === 'true');
    await quietOne.ctx.close();
    sql(`update crm.leads set unread=2, last_inbound_at=now() where id='${leadId}'`);
    const l = await as(browser, 'owner');
    await l.page.goto(`${APP}/leads`);
    await l.page.getByRole('heading', { level: 1, name: 'Leads and replies' }).waitFor({ timeout: 20000 });
    await l.page.waitForFunction(() => document.querySelector('[data-testid="lead-view-replies"]')?.getAttribute('aria-pressed') === 'true' && new URLSearchParams(location.search).get('lead'), null, { timeout: 10000 }).catch(() => {});
    const tab = l.page.getByTestId('lead-view-replies');
    check('something unread: Replies opens first, and says how many', (await tab.getAttribute('aria-pressed')) === 'true' && /Replies\s*1 unread/.test(await tab.innerText()), { url: l.page.url(), tab: await tab.innerText() });
    await l.page.screenshot({ path: path.join(shots, 'three-replies.png') });
    await l.page.getByTestId('lead-view-all').click();
    await settle(l.page);
    check('choosing All open stays on All open', (await l.page.getByTestId('lead-view-all').getAttribute('aria-pressed')) === 'true');
    sql(`update crm.leads set unread=2 where id='${leadId}'`);
    await l.page.goto(`${APP}/leads?view=hot`); await settle(l.page);
    check('an address that asks for a view keeps it', (await l.page.getByTestId('lead-view-hot').getAttribute('aria-pressed')) === 'true');
    const fest = l.page.locator('#crm-sidebar').getByRole('link', { name: 'Festivals' });
    await fest.click();
    await l.page.getByTestId('festival-list').waitFor({ timeout: 20000 }).catch(() => {});
    check('Festivals is back in the owner\'s menu, and opens', /\/festivals$/.test(l.page.url()) && await l.page.getByTestId('festival-list').isVisible());
    await l.page.goto(`${APP}/settings?section=festivals`); await settle(l.page);
    check('...and is still in Settings', await l.page.getByTestId('festival-list').isVisible());
    await l.ctx.close();
    sql(`update crm.leads set unread=2 where id='${leadId}'`);
    const p2 = await as(browser, 'sales', { width: 390, height: 844 });
    await p2.page.goto(`${APP}/leads`); await settle(p2.page);
    await p2.page.waitForTimeout(800);
    check('phone: Replies is picked, and it fits', /Replies \(1 unread\)/.test(await p2.page.getByRole('combobox', { name: 'Show' }).innerText()) && await fits(p2.page), await p2.page.getByRole('combobox', { name: 'Show' }).innerText());
    check('sales staff: no Festivals in their menu', (await p2.page.locator('#crm-sidebar').getByText('Festivals').count()) === 0);
    await p2.page.screenshot({ path: path.join(shots, 'three-replies-phone.png') });
    await p2.ctx.close();
  } finally {
    await browser.close();
    for (const u of undo.reverse()) { try { u(); } catch (e) { console.log('      not put back:', e.message); failures += 1; } }
  }
}
main().catch(e => { console.error(e); failures += 1; }).finally(() => { console.log(failures ? `\n${failures} check(s) failed.` : '\nAll checks passed.'); process.exit(failures ? 1 : 0); });
