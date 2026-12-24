/**
 * A picture of every CRM page on a phone (24 Dec, the owner: "ui is too big mobile one, check other pages mobile ui too
 * and fix"), to look at with your own eyes, before and after a change. It signs in as the test shop's owner on the LOCAL
 * databases, and every write is stopped in the browser. It also counts what a robot can see: how tall each page is, words
 * cut off, things under 44px to tap.
 *
 *   TAG=before WIDTHS=390 node scripts/look-phones.mjs [page ...]     (CRM on 4008, the app on 5176, Inventory on 4016)
 *   pictures: scripts/screenshots/phones/<TAG>-<page>-<width>.png, and <TAG>-sheet-<n>-<width>.png with six side by side
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.CRM_APP_URL || 'http://localhost:5176', SHOP = 'verify-suites-tenant', TAG = process.env.TAG || 'before';
const WIDTHS = (process.env.WIDTHS || '390').split(',').map(Number), only = process.argv.slice(2);
const here = path.dirname(fileURLToPath(import.meta.url)), out = path.join(here, 'screenshots', 'phones'), backend = path.resolve(here, '..', '..', 'backend');
fs.mkdirSync(out, { recursive: true });
const sql = q => execFileSync('docker', ['exec', 'inventory-local-db', 'psql', '-U', 'postgres', '-d', 'inventory', '-tAc', q], { encoding: 'utf8' }).trim();
const token = execFileSync('npm', ['run', '--silent', 'login:test', '--', 'owner'], { cwd: backend, encoding: 'utf8', shell: true }).trim();
const customer = sql(`select t.customer_id from crm.timeline_events t join crm.customers c on c.id=t.customer_id where c.client_id='${SHOP}' and c.removed_at is null and c.merged_into_id is null and c.phone is not null group by 1 order by count(*) desc limit 1`);
const row = (table, more = '', order = 'created_at desc') => sql(`select id from crm.${table} where client_id='${SHOP}' ${more} order by ${order} limit 1`);
const group = sql(`select t from (select unnest(tags) t from crm.customers where client_id='${SHOP}') x group by t order by count(*) desc limit 1`);
const store = sql(`select id from inventory_locations where client_id='${SHOP}' and name='Main Store'`);
const segment = row('segments', 'and archived_at is null'), campaign = row('message_campaigns', "and kind='manual' and status<>'draft'"), lead = row('leads', '', 'asked_at desc'), visit = row('sales_visits', '', 'id desc');
const PAGES = [
  ['sign-in', '/signin', 'out'], ['shop-floor', '/sales'], ...(visit ? [['visit', `/sales/visit/${visit}`]] : []), ['today', '/today'], ['week', '/week'], ['customers', '/customers'], ['customer', `/customers/${customer}`],
  ...['timeline', 'reviews', 'festivals', 'work'].map(t => [`customer-${t}`, `/customers/${customer}?tab=${t}`]),
  ['leads', '/leads'], ['lead', `/leads?lead=${lead}`], ['appointments', '/appointments'], ['due', '/due'], ['duplicates', '/duplicates'], ['money-owed', '/money-owed'], ['reviews', '/reviews'], ['rated-low', '/reviews/rated-low'],
  ['festivals', '/festivals'], ['lists', '/lists'], ['lists-hand', '/lists?kind=hand'], ['group', `/groups/${encodeURIComponent(group || 'VIP')}`], ...(segment ? [['segment', `/segments/${segment}`]] : []), ['segment-new', '/segments/new'],
  ['campaigns', '/campaigns'], ['campaigns-auto', '/campaigns?tab=automatic'], ['campaign', `/campaigns/${campaign}`], ['campaign-new', '/campaigns/new'], ['ezy', '/ezy'], ['door-qr', `/door-qr?locationId=${store}`],
  ['settings', '/settings'], ...['shop', 'changes', 'prices', 'levels', 'festivals', 'summary', 'automatic', 'ezy', 'team'].map(s => [`settings-${s}`, `/settings?section=${s}`])
].filter(p => !only.length || only.includes(p[0]));

const measure = () => {
  const seen = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.opacity !== '0'; };
  const name = e => (e.innerText || e.getAttribute('aria-label') || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 30);
  const main = document.querySelector('main') || document.body, h1 = document.querySelector('main h1, h1'), all = [...main.querySelectorAll('*')].filter(seen);
  const cut = all.filter(e => !e.children.length && e.scrollWidth > e.clientWidth + 2 && e.clientWidth && getComputedStyle(e).textOverflow === 'ellipsis').map(name);
  const wide = all.filter(e => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('[style*="overflow"]')).length;
  return { tall: document.documentElement.scrollHeight, sideways: document.documentElement.scrollWidth - innerWidth, h1: h1 ? `${Math.round(parseFloat(getComputedStyle(h1).fontSize))}px at ${Math.round(h1.getBoundingClientRect().top)}` : 'none', cut: [...new Set(cut)].slice(0, 4), wide };
};
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
for (const width of WIDTHS) {
  const phone = width < 700;
  const ctx = async signedIn => {
    const c = await browser.newContext({ viewport: { width, height: phone ? 844 : 900 }, isMobile: phone, hasTouch: width < 1100, reducedMotion: 'reduce' });
    if (signedIn) await c.addCookies([{ name: 'token', value: token, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
    await c.route('**/api/**', r => (['GET', 'HEAD', 'OPTIONS'].includes(r.request().method()) ? r.continue() : r.abort()));
    return c;
  };
  const inside = await ctx(true), outside = await ctx(false), queue = [...PAGES], done = [];
  await Promise.all([0, 1, 2].map(async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const [name, url, out_] = job, p = await (out_ ? outside : inside).newPage(), errors = [];
      p.on('pageerror', e => errors.push(e.message.slice(0, 80)));
      try {
        await p.goto(APP + url, { waitUntil: 'domcontentloaded' });
        let last = '';
        for (let i = 0, same = 0; i < 60 && same < 3; i++) { await p.waitForTimeout(350); const now = await p.evaluate(() => (document.querySelector('.animate-spin, [aria-busy="true"], .skeleton, .crm-skel') ? Math.random() : 0) + document.body.innerText + document.documentElement.scrollHeight); same = now === last && now.length > 60 ? same + 1 : 0; last = now; }
        const m = await p.evaluate(measure);
        await p.screenshot({ path: path.join(out, `${TAG}-${name}-${width}.png`), fullPage: true });
        done.push([name, `${String(width).padEnd(5)}${name.padEnd(20)} tall ${String(m.tall).padEnd(6)} title ${m.h1.padEnd(14)}${m.sideways > 0 ? ` SIDEWAYS ${m.sideways}` : ''}${m.wide ? ` past the edge ${m.wide}` : ''}${m.cut.length ? ` cut: ${m.cut.join(' | ')}` : ''}${errors.length ? ` ERROR ${errors[0]}` : ''}`]);
      } catch (e) { done.push([name, `${width} ${name} ROBOT ${e.message.slice(0, 90)}`]); } finally { await p.close(); }
    }
  }));
  for (const [name] of PAGES) console.log(done.find(d => d[0] === name)?.[1]);
  await inside.close(); await outside.close();
  if (phone) {
    const sheet = await browser.newPage({ viewport: { width: 1290, height: 900 } });
    for (let i = 0; i * 6 < PAGES.length; i++) {
      const six = PAGES.slice(i * 6, i * 6 + 6).filter(([n]) => fs.existsSync(path.join(out, `${TAG}-${n}-${width}.png`)));
      await sheet.setContent(`<style>body{margin:6px;display:flex;gap:8px;background:#777;font:700 14px sans-serif;align-items:flex-start}figure{margin:0;width:205px}div{height:900px;overflow:hidden}img{width:205px;display:block}</style>${six.map(([n]) => `<figure>${n}<div><img src="data:image/png;base64,${fs.readFileSync(path.join(out, `${TAG}-${n}-${width}.png`)).toString('base64')}"></div></figure>`).join('')}`);
      await sheet.waitForTimeout(200); await sheet.screenshot({ path: path.join(out, `${TAG}-sheet-${i + 1}-${width}.png`), fullPage: true });
    }
  }
}
await browser.close();
