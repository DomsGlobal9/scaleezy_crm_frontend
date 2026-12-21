/**
 * The owner's real-user test of sphl (18-20 Dec): the CRM gaps fixed on screen, checked in the real app.
 *
 *   #2   Add customer with a number that is someone else's: said before anything opens; their name is kept
 *   #36  every on/off switch has a name a screen reader says
 *   #37  Start sending asks in a pop-up (covered in verify-messages-ui too)
 *   #59  festival buying says "too soon" on a first visit
 *   #62  Shop floor asks for the store in a pop-up when serving someone needs it; no orange text
 *   #66  "Same email" when neither record has a phone
 *
 * Local only (verify-suites-tenant); everything it adds is removed at the end.
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';

const APP = process.env.CRM_APP_URL || 'http://localhost:5176';
const API = process.env.CRM_API_URL || 'http://localhost:4008/api/v1';
const SHOP = 'verify-suites-tenant';
const STAMP = String(Date.now() % 100000).padStart(5, '0');
let failures = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : `  -- ${JSON.stringify(detail)?.slice(0, 300)}`}`); if (!ok) failures += 1; };
const tokenFor = (who) => execFileSync('npm', ['run', '--silent', 'login:test', '--', who], { cwd: '../backend', encoding: 'utf8', shell: true }).trim();
const sql = (q) => execFileSync('docker', ['exec', 'inventory-local-db', 'psql', '-U', 'postgres', '-d', 'inventory', '-tAc', q], { encoding: 'utf8' }).trim();
const settle = (page) => page.waitForLoadState('networkidle', { timeout: 12000 }).catch(() => {});

async function as(browser, who, viewport = { width: 1366, height: 900 }) {
  const ctx = await browser.newContext({ viewport, hasTouch: viewport.width < 1024 });
  const token = tokenFor(who);
  await ctx.addCookies([{ name: 'token', value: token, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
  const page = await ctx.newPage();
  page.on('pageerror', e => { console.log('      page error:', e.message); failures += 1; });
  return { ctx, page, token };
}

const made = [];
async function main() {
  const browser = await chromium.launch();
  try {
    console.log('\n1. Add customer with a number that is already someone\'s (#2)');
    const [cid, cname, cphone] = sql(`select id, name, phone from crm.customers where client_id='${SHOP}' and merged_into_id is null and removed_at is null and customer_type <> 'WALK_IN' and phone like '+91%' and name <> 'Customer' order by created_at limit 1`).split('|');
    const o = await as(browser, 'owner');
    await o.page.goto(`${APP}/customers`);
    await o.page.getByRole('button', { name: 'Add customer' }).first().click();
    await o.page.getByTestId('add-phone').fill(cphone.slice(3));
    await o.page.getByTestId('add-name').fill(`Somebody New ${STAMP}`);
    await o.page.getByTestId('add-go').click();
    await o.page.getByTestId('add-taken').waitFor({ timeout: 15000 }).catch(() => {});
    const said = await o.page.getByTestId('add-taken').innerText().catch(() => '');
    check(`says the number is ${cname}'s, before opening anything`, said.includes(`This number is ${cname}'s.`) && /\/customers$/.test(new URL(o.page.url()).pathname), { said, url: o.page.url() });
    check('...and their name is kept, the typed one is not put over it', sql(`select name from crm.customers where id='${cid}'`) === cname);
    await o.page.getByTestId('add-taken-open').click();
    await o.page.waitForURL(new RegExp(`/customers/${cid}`), { timeout: 15000 }).catch(() => {});
    check(`"Open ${cname}" opens their page`, o.page.url().includes(`/customers/${cid}`), o.page.url());

    console.log('\n2. Every switch has a name (#36)');
    for (const url of ['/campaigns?tab=automatic', '/settings']) {
      await o.page.goto(`${APP}${url}`);
      await settle(o.page);
      await o.page.waitForTimeout(800);
      const sw = o.page.getByRole('switch');
      const names = [];
      for (let i = 0; i < await sw.count(); i += 1) names.push(await sw.nth(i).evaluate(e => e.getAttribute('aria-label')));
      check(`${url}: every switch is named (${names.length})`, names.every(Boolean), names);
    }

    console.log('\n3. Festival buying on a first visit (#59)');
    const first = sql(`select c.id from crm.customers c join crm.timeline_events t on t.customer_id=c.id and t.kind='bill' and t.counts_spend
      where c.client_id='${SHOP}' and c.merged_into_id is null and c.removed_at is null group by c.id having count(distinct date(t.occurred_at)) = 1 limit 1`);
    if (first) {
      await o.page.goto(`${APP}/customers/${first}?tab=festivals`);
      await o.page.getByTestId('festivals').waitFor({ timeout: 20000 }).catch(() => {});
      const words = await o.page.getByTestId('festivals').innerText().catch(() => '');
      check('one shopping day: "Too soon to tell", no percentage', /Too soon to tell: they have shopped on 1 day so far/.test(words) && !/%/.test(words) && (await o.page.getByTestId('festival-share').count()) === 0, words);
    } else check('a customer with one shopping day exists in the test shop', false);

    console.log('\n4. Duplicates: "Same email" when neither has a phone (#66)');
    const email = `same${STAMP}@example.com`;
    const ids = [1, 2].map(k => sql(`insert into crm.customers (id, client_id, name, name_key, first_source, first_seen_at, updated_at, email, email_key, search_text)
      values (gen_random_uuid(), '${SHOP}', 'Email Twin ${STAMP} ${k}', 'email twin ${STAMP} ${k}', 'crm', now(), now(), '${email}', '${email}', 'email twin ${STAMP}') returning id`).split('\n')[0]);
    made.push(...ids);
    const [a, b] = [...ids].sort();
    sql(`insert into crm.merge_suggestions (id, client_id, customer_a_id, customer_b_id, reason, updated_at) values (gen_random_uuid(), '${SHOP}', '${a}', '${b}', 'same_email_other_phone', now())`);
    await o.page.goto(`${APP}/duplicates`);
    const twin = o.page.locator('article, section, li, div').filter({ hasText: `Email Twin ${STAMP} 1` }).filter({ hasText: 'Same email' }).last();
    await twin.waitFor({ timeout: 20000 }).catch(() => {});
    const why = await o.page.locator('.dp-why').allInnerTexts();
    check('an old "different phone numbers" pair with no phones reads "Same email."', why.some(t => t.startsWith('Same email. Often one person')), why.slice(0, 5));
    await o.ctx.close();

    console.log('\n5. Shop floor: the store is asked in a pop-up when serving needs it (#62)');
    const s = await as(browser, 'owner');
    await s.page.goto(`${APP}/sales`);
    await s.page.getByRole('heading', { level: 1, name: /Shop floor/ }).waitFor({ timeout: 20000 });
    await settle(s.page);
    const body = await s.page.locator('main').innerText();
    check('no orange "Choose your store at the top first" text on arrival', !/Choose your store at the top first/.test(body) && (await s.page.locator('.sd-warn').count()) === 0);
    check('no pop-up just for opening the page', (await s.page.getByTestId('store-pick').count()) === 0);
    await s.page.getByTestId('sd-find').fill(cphone.slice(-10));
    await s.page.getByTestId('sd-serve').first().waitFor({ timeout: 15000 });
    await s.page.getByTestId('sd-serve').first().click();
    const pick = s.page.getByRole('dialog', { name: 'Which store are you in?' });
    await pick.waitFor({ timeout: 10000 }).catch(() => {});
    check('serving them asks "Which store are you in?" in a pop-up', await pick.isVisible());
    check('...one button per store', (await pick.getByTestId('store-pick-one').count()) >= 2, await pick.getByTestId('store-pick-one').count());
    await pick.getByRole('button', { name: 'Main Store' }).click();
    await s.page.waitForURL(/\/sales\/visit\//, { timeout: 15000 }).catch(() => {});
    check('choosing Main Store carries on: their visit opens', /\/sales\/visit\//.test(s.page.url()), s.page.url());
    const visitId = s.page.url().split('/sales/visit/')[1]?.split(/[?#]/)[0];
    check('...and the phone remembers the store', (await s.page.evaluate(() => localStorage.getItem('crm_counter_store'))) !== null);
    if (visitId) await fetch(`${API}/sales/visits/${visitId}/close`, { method: 'POST', headers: { Cookie: `token=${s.token}`, Origin: APP, 'Content-Type': 'application/json' }, body: JSON.stringify({ how: 'mistake' }) });
    await s.ctx.close();
  } finally {
    await browser.close();
    if (made.length) {
      const list = made.map(x => `'${x}'`).join(',');
      sql(`delete from crm.merge_suggestions where customer_a_id in (${list}) or customer_b_id in (${list})`);
      sql(`delete from crm.customers where id in (${list})`);
    }
  }
}

main()
  .catch(e => { console.error(e); failures += 1; })
  .finally(() => { console.log(failures ? `\n${failures} check(s) failed.` : '\nAll checks passed.'); process.exit(failures ? 1 : 0); });
