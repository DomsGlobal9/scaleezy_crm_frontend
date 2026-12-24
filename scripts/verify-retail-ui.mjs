/**
 * A retail shop sees nothing boutique (the owner, 10 Dec: "no screens or functionalities of boutique need to show here").
 * Signed in as the owner of a shop without the Boutique app, it walks every CRM screen, every settings section and
 * automatic message, and the sheets staff open most, on a laptop and a phone, and fails on any boutique word: Boutique,
 * stitching, alteration, trial, appointment, due and ready. Boutique's own addresses go where any unknown address goes.
 * Then the same shop with Boutique on: its screens are there. Local only; the shop is put back as it was.
 *
 *   node scripts/verify-retail-ui.mjs      (CRM on 4008, the app on 5176, local Inventory on 4016)
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.CRM_APP_URL || 'http://localhost:5176';
const here = path.dirname(fileURLToPath(import.meta.url));
const backend = path.resolve(here, '..', '..', 'backend');
const SHOP = 'verify-suites-tenant';
const sql = (q) => execFileSync('docker', ['exec', 'inventory-local-db', 'psql', '-U', 'postgres', '-d', 'inventory', '-tAc', q], { encoding: 'utf8' }).trim();
const tokenFor = (who) => execFileSync('npm', ['run', '--silent', 'login:test', '--', who], { cwd: backend, encoding: 'utf8', shell: true }).trim();

let failures = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -- ${JSON.stringify(detail)?.slice(0, 700)}`}`); if (!ok) failures += 1; };

const WORDS = /\bboutiques?\b|\bstitch\w*|\balterations?\b|\btrials?\b|\bappointments?\b|\bmeasurements?\b|due and ready/i;
/** What people typed (a lead's question, a message, a customer's or group's name) is theirs, not CRM's words. */
const OWN = ['[data-testid="lead"]', '[data-testid="message"]', '[data-testid="customer-row"]', '[data-testid="template"]', '.lp-thread', '.ct-item', '.ms-bubble', '.crm-tag', '.tb-shop', '.rv-words'];

const before = sql(`select coalesce(services_since::text,''), coalesce(platform_version::text,''), platform_modules, platform_off from crm.shops where client_id='${SHOP}'`).split('|');
const customer = sql(`select c.id from crm.customers c where c.client_id='${SHOP}' and c.removed_at is null and c.merged_into_id is null and c.phone is not null and not exists (select 1 from crm.service_works w where w.customer_id=c.id) and not exists (select 1 from crm.appointments a where a.customer_id=c.id) and exists (select 1 from crm.timeline_events t where t.customer_id=c.id and t.counts_spend) order by c.created_at limit 1`);
const group = sql(`select t from (select unnest(tags) t from crm.customers where client_id='${SHOP}') x group by t order by count(*) desc limit 1`);
const segment = sql(`select id from crm.segments where client_id='${SHOP}' limit 1`);

const SCREENS = [
  '/today', '/week', '/customers', `/customers/${customer}`, `/customers/${customer}?tab=festivals`, `/customers/${customer}?tab=timeline`, `/customers/${customer}?tab=reviews`, `/customers/${customer}?tab=boutique`,
  '/leads', '/leads?view=visits', '/leads?show=booked', '/sales', '/counter', '/duplicates', '/money-owed', '/reviews', '/reviews/rated-low', '/festivals',
  '/groups', ...(group ? [`/groups/${encodeURIComponent(group)}`] : []), '/segments', '/segments/new', ...(segment ? [`/segments/${segment}`] : []),
  '/campaigns', '/campaigns?tab=automatic', '/campaigns/new',
  '/settings', ...['shop', 'automatic', 'team', 'prices', 'levels', 'festivals', 'notes', 'summary', 'changes'].map(s => `/settings?section=${s}`),
  ...['feedback', 'review-ask', 'arrivals', 'winback', 'parcel', 'dues', 'referral', 'bags', 'kept'].map(m => `/settings?section=automatic&msg=${m}`)
];
/** Every fold opened, so "How it works" is read too; then CRM's own words on the page, the shop's name left out. */
const wordsShown = async (page, shopName) => page.evaluate(([own, name]) => {
  for (const b of document.querySelectorAll('button[aria-expanded="false"]')) if (/how it works/i.test(b.innerText)) b.click();
  return new Promise(r => setTimeout(() => {
    const copy = document.body.cloneNode(true);
    for (const el of copy.querySelectorAll([...own, 'script', 'style'].join(','))) el.remove();
    const said = [...copy.querySelectorAll('[aria-label],[title],[placeholder]')].flatMap(e => ['aria-label', 'title', 'placeholder'].map(a => e.getAttribute(a) ?? ''));
    r([copy.textContent, ...said].join(' \n ').split(name).join(''));
  }, 150));
}, [OWN, shopName]);

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
try {
  const token = tokenFor('owner');
  sql(`update crm.shops set services_since=null, platform_version=null, platform_modules='{}', platform_off='{}' where client_id='${SHOP}'`);
  for (const [size, width, height] of [['laptop', 1366, 900], ['phone', 390, 844]]) {
    console.log(`\nA retail shop, ${size}`);
    const ctx = await browser.newContext({ viewport: { width, height } });
    await ctx.addCookies([{ name: 'token', value: token, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
    const page = await ctx.newPage();
    const open = async (r) => { await page.goto(`${APP}${r}`, { waitUntil: 'domcontentloaded' }); await page.waitForLoadState('networkidle', { timeout: 12000 }).catch(() => {}); await page.waitForTimeout(250); };
    await open('/today');
    const shopName = (await page.evaluate(async () => (await (await fetch('http://localhost:4008/api/v1/auth/session', { credentials: 'include' })).json())?.client?.name ?? '')) || 'Verification Boutique';
    const found = [];
    for (const route of SCREENS) {
      await open(route);
      const text = await wordsShown(page, shopName);
      const hit = WORDS.exec(text);
      if (hit) found.push(`${route}: …${text.slice(Math.max(0, hit.index - 50), hit.index + 40).replace(/\s+/g, ' ')}…`);
    }
    check(`${SCREENS.length} screens and settings: no boutique word on any`, found.length === 0, found);
    if (size === 'phone') { await open('/today'); await page.getByRole('button', { name: 'Open menu' }).click(); }
    const menu = await page.locator('#crm-sidebar').innerText();
    check('the menu: no Appointments, no Due and ready', !/Appointments|Due and ready/.test(menu), menu);
    await open('/leads');
    await page.getByTestId('lead-add').click();
    const sheet = await page.getByTestId('add-lead').innerText();
    check('adding a lead: nothing boutique', !WORDS.test(sheet), sheet);
    for (const r of ['/appointments', '/due']) { await open(r); check(`${r} typed in: like any address CRM does not have (To do today)`, new URL(page.url()).pathname === '/today', page.url()); }
    const booked = await page.evaluate(async (id) => {
      const res = await fetch('http://localhost:4008/api/v1/appointments', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ customerId: id, kind: 'trial', startsAt: new Date(Date.now() + 86400000).toISOString() }) });
      return { status: res.status, message: (await res.json()).message };
    }, customer);
    check('booking by its address is refused too, in words that never say Boutique', booked.status === 409 && !/boutique/i.test(booked.message), booked);
    await ctx.close();
  }

  console.log('\nThe same shop with Boutique on');
  sql(`update crm.shops set platform_version=1, platform_modules='{crm,inventory,boutique}' where client_id='${SHOP}'`);
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await ctx.addCookies([{ name: 'token', value: token, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
  const page = await ctx.newPage();
  await page.goto(`${APP}/today`); await page.waitForLoadState('networkidle', { timeout: 12000 }).catch(() => {});
  const menu = await page.locator('#crm-sidebar').innerText();
  check('Appointments and Due and ready are in the menu from the first day', /Appointments/.test(menu) && /Due and ready/.test(menu), menu);
  // The word finder itself works: with Boutique on, the same settings do speak of boutique orders.
  await page.goto(`${APP}/settings?section=automatic&msg=referral`); await page.waitForLoadState('networkidle', { timeout: 12000 }).catch(() => {}); await page.waitForTimeout(300);
  check('(the finder finds boutique words where they belong)', WORDS.test(await wordsShown(page, 'Verification Boutique')));
  await page.goto(`${APP}/appointments`); await page.getByTestId('appt-book').waitFor({ timeout: 15000 }).catch(() => {});
  check('the diary opens, with Book an appointment', await page.getByTestId('appt-book').isVisible());
  await page.goto(`${APP}/customers/${customer}`);
  await page.getByRole('tab', { name: 'Boutique work' }).waitFor({ timeout: 15000 }).catch(() => {});
  check('a customer has the Boutique work tab', (await page.getByRole('tab', { name: 'Boutique work' }).count()) === 1);
  await ctx.close();
} finally {
  const [since, version, modules, off] = before;
  sql(`update crm.shops set services_since=${since ? `'${since}'` : 'null'}, platform_version=${version || 'null'}, platform_modules='${modules}', platform_off='${off}' where client_id='${SHOP}'`);
  await browser.close();
}
console.log(failures ? `\n${failures} check(s) FAILED.` : '\nAll retail checks passed.');
process.exitCode = failures ? 1 : 0;
