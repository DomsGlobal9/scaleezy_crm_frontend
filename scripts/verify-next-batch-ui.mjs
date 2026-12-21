/**
 * The owner's next batch (21 Dec) in the real app: notes and follow-ups corrected and deleted; a lead's name and number
 * corrected, spam removed and put back; "No phone number" with Add number on the row; a template edited; the customer
 * list downloaded by the owner, never by staff. Laptop and phone, dark and light. Local only (verify-suites-tenant);
 * everything it makes is removed at the end.
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync, utimesSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.CRM_APP_URL || 'http://localhost:5176';
const SHOP = 'verify-suites-tenant';
const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, 'screenshots');
const N = String(Date.now() % 1000).padStart(3, '0');
let failures = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : `  -- ${JSON.stringify(detail)?.slice(0, 400)}`}`); if (!ok) failures += 1; };
const tokenFor = (who) => execFileSync('npm', ['run', '--silent', 'login:test', '--', who], { cwd: path.resolve(here, '..', '..', 'backend'), encoding: 'utf8', shell: true }).trim();
const sql = (q) => execFileSync('docker', ['exec', 'inventory-local-db', 'psql', '-U', 'postgres', '-d', 'inventory', '-tAc', q], { encoding: 'utf8' }).trim();
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

const tokens = {};
async function as(browser, who, viewport = { width: 1366, height: 900 }, theme = 'dark') {
  tokens[who] ??= tokenFor(who);
  const ctx = await browser.newContext({ viewport, hasTouch: viewport.width < 1024, acceptDownloads: true });
  await ctx.addInitScript((t) => { try { localStorage.setItem('scale_easy_theme', t); } catch { /* fine */ } }, theme);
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
  sql(`insert into crm.identities (id, client_id, customer_id, source, external_id, updated_at) values ('${randomUUID()}','${SHOP}','${id}','pos','batch-ui-${id.slice(0, 8)}',now())`);
  return id;
}
/** One of a page's extra buttons: in the row on a laptop, behind "More" on a phone. */
async function press(page, testid) {
  const b = page.getByTestId(testid).first();
  if (!await b.isVisible().catch(() => false)) await page.getByTestId('more-open').first().click();
  await page.getByTestId(testid).first().click();
}

async function main() {
  const owned = sql(`select coalesce(customers_owned_at::text,'') from crm.shops where client_id='${SHOP}'`);
  const browser = await chromium.launch();
  try {
    sql(`update crm.shops set customers_owned_at=coalesce(customers_owned_at, now()) where client_id='${SHOP}'`);
    const a = person(`Asha Batch${N}`, `+9198${N}${N}21`, `BA1-${N}`), noPhone = person(`Nitya Batch${N}`, null, `BA2-${N}`), asked = person(`Spam Batch${N}`, `+9197${N}${N}65`, `BA3-${N}`);
    const lead = randomUUID();
    sql(`insert into crm.leads (id, client_id, customer_id, source, ask, status, asked_at, last_inbound_at, unread, changed_at) values ('${lead}','${SHOP}','${asked}','whatsapp','Win a lottery','new',now(),now(),1,now())`);

    console.log('\n1. Notes and follow-ups');
    const o = await as(browser, 'owner');
    const p = o.page;
    await p.goto(`${APP}/customers/${a}`);
    await p.getByRole('button', { name: 'New note' }).click();
    await p.getByLabel('Write a note for the team').fill('Likes marron Kanchi');
    await p.getByRole('button', { name: /Save note/ }).click();
    const note = p.getByTestId('note').filter({ hasText: 'Kanchi' });
    await note.waitFor();
    await note.getByTestId('note-edit').click();
    const form = p.getByTestId('note-form');
    check('Edit opens the note with its words in it', (await form.getByLabel('Edit the note').inputValue()) === 'Likes marron Kanchi');
    await form.getByLabel('Edit the note').fill('Likes maroon Kanchi');
    await form.getByRole('button', { name: 'Save' }).click();
    await p.getByTestId('note-edited').waitFor();
    check('saved: the new words, and "edited"', /edited \d+ Dec/.test(await note.innerText()), await note.innerText());
    // Somebody else changes it while it is open here.
    await note.getByTestId('note-edit').click();
    sql(`update crm.notes set body='Changed by Tara' where customer_id='${a}'`);
    await form.getByLabel('Edit the note').fill('My words');
    await form.getByRole('button', { name: 'Save' }).click();
    await form.getByRole('alert').waitFor();
    check('changed by somebody meanwhile: said, and nothing put over their words', /Someone changed this note/.test(await form.innerText()) && sql(`select body from crm.notes where customer_id='${a}'`) === 'Changed by Tara');
    await form.getByRole('button', { name: 'Cancel' }).click();

    await p.getByRole('button', { name: 'New follow-up' }).click();
    await p.getByLabel('Add a follow-up').fill('Call about blose');
    await p.getByRole('button', { name: 'Save follow-up' }).click();
    const tag = p.getByTestId('followup').filter({ hasText: 'blose' });
    await tag.waitFor();
    const close = p.getByRole('button', { name: 'Close', exact: true });
    if (await close.count()) await close.first().click();
    await tag.getByTestId('fu-edit').click();
    await p.getByLabel('Change this follow-up').fill('Call about the blouse');
    await p.screenshot({ path: path.join(shots, 'followup-edit-laptop.png') });
    await p.getByTestId('fu-form').getByRole('button', { name: 'Save' }).click();
    await p.getByTestId('followup').filter({ hasText: 'Call about the blouse' }).waitFor();
    check('a follow-up reworded; its day and person stay', /Tomorrow/i.test(await p.getByTestId('followup').filter({ hasText: 'the blouse' }).innerText()));
    await p.screenshot({ path: path.join(shots, 'notes-followups-laptop.png') });
    await p.getByTestId('fu-delete').first().click();
    const ask = p.getByTestId('work-delete');
    check('Delete asks in a pop-up, showing which, starting on "Keep it"', /Call about the blouse/.test(await ask.innerText()) && (await p.evaluate(() => document.activeElement?.textContent)) === 'Keep it');
    await ask.getByRole('button', { name: 'Keep it' }).click();
    check('kept: still there', await p.getByTestId('followup').filter({ hasText: 'the blouse' }).count() === 1);
    await p.getByTestId('fu-delete').first().click();
    await p.getByTestId('work-delete-yes').click();
    await p.getByTestId('followup').filter({ hasText: 'the blouse' }).waitFor({ state: 'detached' });
    check('deleted', sql(`select count(*) from crm.follow_ups where customer_id='${a}'`) === '0');

    const s = await as(browser, 'sales', { width: 390, height: 844 }, 'light');
    await s.page.goto(`${APP}/customers/${a}`);
    await s.page.getByRole('heading', { level: 1 }).waitFor();
    const tab = s.page.getByRole('tab', { name: /Follow-ups|Notes/ }).first();
    if (await tab.count()) await tab.click();
    await s.page.getByTestId('note').first().waitFor();
    check('sales staff do not see Edit or Delete on the owner\'s note', await s.page.getByTestId('note-edit').count() === 0 && await s.page.getByTestId('note-delete').count() === 0);
    check('phone: it fits', await fits(s.page));
    await s.ctx.close();

    console.log('\n2. Leads');
    await p.goto(`${APP}/leads?view=&lead=${lead}`);
    await p.getByTestId('lead-panel').waitFor();
    await press(p, 'lead-edit');
    const box = p.getByTestId('edit-details');
    await box.waitFor();
    check('Edit name or number: only those two', await p.getByTestId('ed-name').count() === 1 && await p.getByTestId('ed-phone').count() === 1 && await p.getByTestId('ed-email').count() === 0 && await p.getByTestId('ed-address').count() === 0);
    await p.getByTestId('ed-name').fill(`Real Person${N}`);
    await p.getByTestId('ed-save').click();
    await box.waitFor({ state: 'detached' });
    await p.getByTestId('lead-panel').getByText(`Real Person${N}`).first().waitFor();
    check('the lead shows the corrected name at once', true);
    await press(p, 'lead-remove');
    const rem = p.getByTestId('lead-remove-ask');
    await rem.waitFor();
    check('Remove asks why; nothing to press until it is chosen', await p.getByTestId('lead-remove-ask-yes').isDisabled());
    await rem.getByRole('radio', { name: 'Spam or a wrong number' }).click();
    check('...and says what happens if they write again', /will not open a lead again/.test(await rem.innerText()) && /put the lead back from Removed/.test(await rem.innerText()));
    await p.screenshot({ path: path.join(shots, 'lead-remove-laptop.png') });
    await p.getByTestId('lead-remove-ask-yes').click();
    await rem.waitFor({ state: 'detached' });
    await p.goto(`${APP}/leads?show=open&view=`);
    await p.waitForLoadState('networkidle').catch(() => {});
    check('not on the open list', await p.getByText(`Real Person${N}`).count() === 0);
    await p.goto(`${APP}/leads?show=removed&lead=${lead}`);
    await p.getByTestId('lead-restore').waitFor();
    check('under Removed it says why, with Put back', /Removed: spam or a wrong number/.test(await p.getByTestId('lead-panel').innerText()));
    await p.screenshot({ path: path.join(shots, 'lead-removed-laptop.png') });
    await p.getByTestId('lead-restore').click();
    await p.getByTestId('lead-restore').waitFor({ state: 'detached' });
    check('put back: a new lead again', sql(`select status||'|'||coalesce(lost_reason,'-') from crm.leads where id='${lead}'`) === 'new|-');
    const lp = await as(browser, 'owner', { width: 390, height: 844 }, 'light');
    await lp.page.goto(`${APP}/leads?lead=${lead}&view=`);
    await lp.page.getByTestId('lead-panel').waitFor();
    await press(lp.page, 'lead-remove');
    await lp.page.getByTestId('lead-remove-ask').waitFor();
    check('phone: Remove is under More, and the question fits', await fits(lp.page));
    await lp.page.screenshot({ path: path.join(shots, 'lead-remove-phone.png') });
    await lp.ctx.close();

    console.log('\n3. No phone number');
    await p.goto(`${APP}/customers`);
    await p.getByTestId('customer-table').waitFor();
    await p.getByRole('button', { name: /^Filter/ }).first().click();
    await p.getByRole('button', { name: 'No phone number' }).click();
    await p.getByTestId('filters-show').click();
    await p.goto(`${APP}/customers?q=batch${N}&rules=${encodeURIComponent('{"noPhone":true}')}`);
    const row = p.getByTestId('customer-row').filter({ hasText: `Nitya Batch${N}` });
    await row.waitFor();
    check('the filter shows only those without a number, and says it is on', await p.getByTestId('customer-row').count() === 1 && await p.getByText('No phone number').count() > 0);
    await p.screenshot({ path: path.join(shots, 'no-phone-laptop.png') });
    await row.getByTestId('add-number').click();
    await box.waitFor();
    await box.locator('.cr-head h2').click();
    check('a press inside the pop-up does not open the customer', /\/customers\?/.test(p.url()));
    await p.getByTestId('ed-phone').fill(`96${N}${N}43`);
    await p.getByTestId('ed-save').click();
    await box.waitFor({ state: 'detached' });
    await row.waitFor({ state: 'detached' });
    check('the number added from the row: they leave the list by themselves', sql(`select phone from crm.customers where id='${noPhone}'`) === `+9196${N}${N}43`);

    console.log('\n4. The customer list as a file');
    await p.goto(`${APP}/customers?q=batch${N}`);
    await p.getByTestId('customer-row').first().waitFor();
    await press(p, 'download-open');
    const dl = p.getByTestId('download-customers');
    await dl.waitFor();
    check('it says how many, what is in the file, and that it is on record', /Download these \d+ customers\?/.test(await dl.innerText()) && /keep it safe/.test(await dl.innerText()) && /keeps a record/.test(await dl.innerText()));
    await p.screenshot({ path: path.join(shots, 'download-laptop.png') });
    const [file] = await Promise.all([p.waitForEvent('download'), p.getByTestId('download-customers-yes').click()]);
    const csv = readFileSync(await file.path(), 'utf8');
    check('the file: named with the day, those on the list and nobody else', /^customers-\d{4}-\d\d-\d\d\.csv$/.test(file.suggestedFilename()) && csv.includes(`Asha Batch${N}`) && csv.trim().split('\r\n').length === 1 + (await p.getByTestId('customer-row').count()), csv.slice(0, 200));
    const sl = await as(browser, 'sales');
    await sl.page.goto(`${APP}/customers`);
    await sl.page.getByTestId('customer-row').first().waitFor();
    const more = sl.page.getByTestId('more-open');
    if (await more.isVisible().catch(() => false)) await more.click();
    check('sales staff have no download', await sl.page.getByTestId('download-open').count() === 0);
    await sl.ctx.close();

    console.log('\n5. Templates');
    sql(`insert into crm.message_templates (id, client_id, name, text) values ('${randomUUID()}','${SHOP}','Batch ${N}','Hello {name}, new silk at {shop}.')`);
    for (const [size, vp, theme] of [['laptop', { width: 1366, height: 900 }, 'dark'], ['phone', { width: 390, height: 844 }, 'light']]) {
      const t = await as(browser, 'owner', vp, theme);
      await t.page.goto(`${APP}/campaigns/new`);
      await t.page.getByTestId('start-from-template').click();
      const item = t.page.getByTestId('template').filter({ hasText: `Batch ${N}` });
      await item.getByTestId('template-edit').click();
      const f = t.page.getByTestId('template-form');
      if (size === 'laptop') {
        await t.page.getByTestId('template-edit-text').fill('Hello {nam}');
        await t.page.getByTestId('template-edit-save').click();
        await t.page.getByTestId('template-edit-error').waitFor();
        check('a word CRM cannot fill in is refused, and what was typed stays', (await t.page.getByTestId('template-edit-text').inputValue()) === 'Hello {nam}');
      }
      await t.page.getByTestId('template-edit-text').fill(`Hello {name}, new ${size} silk at {shop}.`);
      check(`${size}: the form fits`, await fits(t.page) && await f.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      await t.page.screenshot({ path: path.join(shots, `template-edit-${size}.png`) });
      await t.page.getByTestId('template-edit-save').click();
      await f.waitFor({ state: 'detached' });
      check(`${size}: the template has the new words, still one`, sql(`select text from crm.message_templates where client_id='${SHOP}' and name='Batch ${N}'`) === `Hello {name}, new ${size} silk at {shop}.`);
      check(`${size}: ready-made ones have no Edit`, await t.page.locator('[data-testid="template"][data-starter="yes"]').getByTestId('template-edit').count() === 0);
      await t.ctx.close();
    }
    await o.ctx.close();
  } catch (e) {
    const pages = browser.contexts().flatMap(c => c.pages());
    if (pages.length) await pages[pages.length - 1].screenshot({ path: path.join(shots, 'next-batch-failed.png') }).catch(() => {});
    throw e;
  } finally {
    await browser.close();
    const list = ids.map(i => `'${i}'`).join(',');
    if (list) {
      sql(`delete from crm.lead_activities where lead_id in (select id from crm.leads where customer_id in (${list}))`);
      for (const t of ['leads', 'notes', 'follow_ups', 'identities']) sql(`delete from crm.${t} where customer_id in (${list})`);
      sql(`delete from crm.merge_suggestions where customer_a_id in (${list}) or customer_b_id in (${list})`);
      for (const t of ['outbox_events', 'audit_log']) sql(`delete from crm.${t} where subject_id in (${list})`);
      sql(`delete from crm.customers where id in (${list})`);
    }
    sql(`delete from crm.message_templates where client_id='${SHOP}' and name='Batch ${N}'`);
    sql(`delete from crm.audit_log where client_id='${SHOP}' and action='customers.downloaded'`);
    sql(`update crm.shops set customers_owned_at=${owned ? `'${owned}'` : 'null'} where client_id='${SHOP}'`);
    // The server remembers for good that CRM owns a shop's customers (true in life, not here): start it afresh.
    utimesSync(path.resolve(here, '..', '..', 'backend', 'src', 'server.ts'), new Date(), new Date());
    await new Promise(r => setTimeout(r, 8000));
    for (let i = 0; i < 30 && !(await fetch('http://localhost:4008/health').then(r => r.ok, () => false)); i++) await new Promise(r => setTimeout(r, 1000));
  }
}
main().catch(e => { console.error(String(e?.message ?? e).slice(0, 900)); failures += 1; }).finally(() => { console.log(failures ? `\n${failures} failed` : '\nall checks passed'); process.exit(failures ? 1 : 0); });
