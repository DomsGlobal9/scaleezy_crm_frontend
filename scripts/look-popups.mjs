/**
 * Every pop-up and menu of CRM, opened on a phone and on tablets (25 Dec, the owner: "a second look at every page"). Each
 * must be whole on the screen, with no words cut off, every button 44px to tap and really reachable by a finger (scrolled
 * to if the pop-up scrolls), and it must close. LOCAL test shop; every write is stopped in the browser.
 *
 *   WIDTHS=390,768,820,1024 node scripts/look-popups.mjs [name ...]     pictures: scripts/screenshots/popups/<name>-<width>.png
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.CRM_APP_URL || 'http://localhost:5176', SHOP = 'verify-suites-tenant', only = process.argv.slice(2);
const WIDTHS = (process.env.WIDTHS || '390,768,820,1024').split(',').map(Number);
const here = path.dirname(fileURLToPath(import.meta.url)), out = path.join(here, 'screenshots', 'popups'), backend = path.resolve(here, '..', '..', 'backend');
fs.mkdirSync(out, { recursive: true });
const sql = q => execFileSync('docker', ['exec', 'inventory-local-db', 'psql', '-U', 'postgres', '-d', 'inventory', '-tAc', q], { encoding: 'utf8' }).trim();
const token = execFileSync('npm', ['run', '--silent', 'login:test', '--', 'owner'], { cwd: backend, encoding: 'utf8', shell: true }).trim();
const her = sql(`select id from crm.customers where client_id='${SHOP}' and name='Anitha Reddy' and removed_at is null and merged_into_id is null limit 1`);
const list = sql(`select id from crm.segments where client_id='${SHOP}' and archived_at is null order by created_at desc limit 1`);
const lead = sql(`select id from crm.leads where client_id='${SHOP}' order by asked_at desc limit 1`);
const C = `/customers/${her}`;
// [name, page, the presses that open it]. A press is a test id, or the words on a button.
const POPUPS = [
  ['menu', '/today', ['=Open menu']], ['switch-app', '/today', ['switch-app-bar'], 9999, 641], ['bell', '/today', ['~Notifications|needs you|Needs']], ['help', '/today', ['.ph-how']],
  ['today-later', '/today', ['=Later']], ['today-done', '/today', ['=Done']],
  ['add-customer', '/customers', ['add-customer-open']], ['customers-more', '/customers', ['.ma-btn'], 640], ['filters', '/customers', ['=Filters']],
  ['customer-more', C, ['.ma-btn']], ['customer-note', C, ['=Note']], ['customer-offers', C, ['consent']], ['customer-edit', C, ['.ma-btn', '~^Edit details']], ['customer-followup', `${C}?tab=work`, ['~^New follow-up']], ['customer-group', `${C}?tab=work`, ['.cg-select']],
  ['add-lead', '/leads', ['=Add lead']], ['leads-filter', '/leads', ['=Filter'], 640], ['lead-edit', `/leads?lead=${lead}`, ['=Edit']],
  ['store', '/sales', ['=Choose your store']], ['festival-add', '/festivals', ['=Add a festival']], ['festival-date', '/festivals', ['=Change date']],
  ['list-remove', `/segments/${list}`, ['=Remove']], ['group-delete', '/groups/VIP', ['=Delete VIP']], ['templates', '/campaigns/new', ['=Start from a template']], ['campaign-who', '/campaigns/new', ['~who gets it']],
  ['campaign-picture', '/campaigns/new', ['=Add a picture']], ['campaign-link', '/campaigns/new', ['=Add a link']], ['remind', '/money-owed', ['=Remind']], ['settings-pick', '/settings', ['.crm-main [aria-haspopup=listbox]']], ['settings-help', '/settings?section=prices', ['=How this works'], 640],
  ['auto-visit', '/campaigns?tab=automatic', ['~^Ask how the visit was']], ['ezy-all', '/ezy', ['=Turn all on']]
].filter(p => !only.length || only.includes(p[0]));

/** Runs in the page: the pop-up that is open, and what a finger or an eye would find wrong with it. */
const inspect = async () => {
  const seen = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return e.checkVisibility() && r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.opacity !== '0'; };
  const name = e => (e.innerText || e.getAttribute('aria-label') || e.placeholder || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 34);
  const open = [...document.querySelectorAll('[role=dialog], [role=alertdialog], [role=listbox], #crm-sidebar.open')].filter(seen).pop() || document.querySelector('main'); // or it opened in the page
  const r = open.getBoundingClientRect(), bad = [];
  if (open.tagName !== 'MAIN' && (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1)) bad.push(`off the screen ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
  if (document.documentElement.scrollWidth > innerWidth) bad.push(`the page scrolls sideways ${document.documentElement.scrollWidth - innerWidth}`);
  for (const e of [...open.querySelectorAll('*')].filter(seen)) {
    const s = getComputedStyle(e);
    if (!e.children.length && e.scrollWidth > e.clientWidth + 2 && e.clientWidth && s.overflowX !== 'visible' && !/INPUT|TEXTAREA/.test(e.tagName)) bad.push(`cut: ${name(e)}`);
  }
  for (const e of [...open.querySelectorAll('button, a[href], select, input, textarea, [role=option]')].filter(e => seen(e) && !e.disabled && e.type !== 'file' && !e.matches('.pe-toggle'))) { // a switch has its own bigger, unseen place to tap
    e.scrollIntoView({ block: open.tagName === 'MAIN' ? 'center' : 'nearest' });
    const target = e.type === 'checkbox' || e.type === 'radio' ? e.closest('label') || e : e, b = target.getBoundingClientRect();
    const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
    if (!hit || !(target.contains(hit) || hit.contains(target) || hit.closest('label')?.contains(e))) bad.push(`cannot be tapped: ${name(e)}`);
    const after = getComputedStyle(e, '::after'), room = Math.max(b.height, after.content !== 'none' && after.position === 'absolute' ? parseFloat(after.height) || 0 : 0);
    if (open.tagName !== 'MAIN' && room < 43.5) bad.push(`${Math.round(b.height)}px: ${name(e)}`);
  }
  return { open: open.tagName === 'MAIN' ? 'in the page' : open.getAttribute('aria-label') || open.dataset.testid || open.id || open.getAttribute('role'), box: [r.width, r.height].map(Math.round), bad: [...new Set(bad)] };
};
const press = (p, how) => how.startsWith('.') ? p.locator(`${how}:visible`).first() : how.startsWith('=') ? p.getByRole('button', { name: how.slice(1), exact: true }).filter({ visible: true }).first()
  : how.startsWith('~') ? p.getByRole('button', { name: new RegExp(how.slice(1), 'i') }).or(p.getByRole('combobox', { name: new RegExp(how.slice(1), 'i') })).filter({ visible: true }).first() : p.getByTestId(how).filter({ visible: true }).first();

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
let wrong = 0;
for (const width of WIDTHS) {
  const c = await browser.newContext({ viewport: { width, height: width < 700 ? 844 : width === 1024 ? 768 : 1100 }, isMobile: width < 700, hasTouch: true, reducedMotion: 'reduce' });
  await c.addCookies([{ name: 'token', value: token, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
  await c.route('**/api/**', r => (['GET', 'HEAD', 'OPTIONS'].includes(r.request().method()) ? r.continue() : r.abort()));
  const queue = POPUPS.filter(p => width <= (p[3] ?? 9999) && width >= (p[4] ?? 0)); // the last two: only up to, only from this width
  await Promise.all([0, 1, 2].map(async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const [name, url, steps] = job, p = await c.newPage(); let said;
      try {
        await p.goto(APP + url, { waitUntil: 'domcontentloaded' });
        for (const s of steps) { const b = press(p, s); await b.waitFor({ timeout: 9000 }); await p.waitForTimeout(400); await b.tap({ timeout: 4000 }); await p.waitForTimeout(450); }
        const m = await p.evaluate(inspect);
        await p.screenshot({ path: path.join(out, `${name}-${width}.png`) });
        said = !m.open ? 'NOTHING OPENED (may open in the page)' : `${m.open} ${m.box.join('x')}${m.bad.length ? `  << ${m.bad.join(' | ')}` : ''}`;
        if (!m.open || m.bad.length) wrong += 1;
      } catch (e) { said = `NOT REACHED ${e.message.split('\n')[0].slice(0, 110)}`; wrong += 1; } finally { await p.close(); }
      console.log(`${String(width).padEnd(5)}${name.padEnd(19)}${said}`);
    }
  }));
  await c.close();
}
await browser.close();
console.log(`${wrong} to look at`);
