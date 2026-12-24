/**
 * UI rules audit (9 Dec, the owner's rules from Inventory, to apply in CRM). Every CRM screen at the five sizes the
 * rules name (360x740, 390x844, a phone turned sideways 844x390, 768 tablet, 1366 laptop), measured by the robot:
 *   R1  nothing scrolls sideways; every button sits whole on screen
 *   R2  no hidden "scroll aside" rows on phones
 *   R3  no crowded button rows on phones (one main action, the rest behind "More")
 *   R4  no ragged rows: a wrapped row of buttons/tabs/chips never leaves one alone on its last line
 *   R5  tabs on one row on phones, labels never on two lines, no icons
 *   R7  popups: bottom sheet on phones, centred box on computers, inside the screen, never making the page longer,
 *       the main button visible
 *   R8  popups on phones: Escape closes the top-most; tapping outside closes
 *   R10 headers: back button in line with the title; no CAPITALS
 *   R13 small corner buttons on photos stay small
 * Popups are opened only by buttons that open them (Filters, Message, Delete…, Add a lead…); nothing is saved,
 * sent or deleted. Screenshots go to scripts/screenshots/ui-rules/. Local only.
 *
 *   node scripts/audit-ui-rules.mjs [screen ...]      (CRM on 4008, the app on 5176, local Inventory on 4016)
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.CRM_APP_URL || 'http://localhost:5176';
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, 'screenshots', 'ui-rules');
fs.mkdirSync(out, { recursive: true });
const backend = path.resolve(here, '..', '..', 'backend');
const sql = (q) => execFileSync('docker', ['exec', 'inventory-local-db', 'psql', '-U', 'postgres', '-d', 'inventory', '-tAc', q], { encoding: 'utf8' }).trim();
const tokenFor = (who) => execFileSync('npm', ['run', '--silent', 'login:test', '--', who], { cwd: backend, encoding: 'utf8', shell: true }).trim();
const SHOP = 'verify-suites-tenant';

const customer = sql(`select c.id from crm.customers c where c.client_id='${SHOP}' and c.removed_at is null and c.merged_into_id is null and c.phone is not null and exists (select 1 from crm.timeline_events t where t.customer_id=c.id and t.counts_spend) order by (select count(*) from crm.timeline_events t where t.customer_id=c.id) desc limit 1`);
const segment = sql(`select id from crm.segments where client_id='${SHOP}' limit 1`);
const group = sql(`select t from (select unnest(tags) t from crm.customers where client_id='${SHOP}') x group by t order by count(*) desc limit 1`);
const message = sql(`select id from crm.message_campaigns where client_id='${SHOP}' and kind='manual' order by created_at desc limit 1`);
const store = sql(`select id from inventory_locations where client_id='${SHOP}' and name='Main Store'`);
const draft = sql(`select id from crm.message_campaigns where client_id='${SHOP}' and kind='manual' and status='draft' order by created_at desc limit 1`);
const agreed = sql(`select c.id from crm.customers c where c.client_id='${SHOP}' and c.removed_at is null and c.merged_into_id is null and c.phone is not null and (select k.granted from crm.consents k where k.customer_id=c.id and k.channel='whatsapp' and k.purpose='offers' order by k.at desc limit 1) is true limit 1`);
const lead = sql(`select id from crm.leads where client_id='${SHOP}' order by asked_at desc limit 1`);

const SCREENS = [
  ['shop-floor', '/sales'], ['today', '/today'], ['week', '/week'], ['door', '/counter'], ['customers', '/customers'],
  ['customer', `/customers/${customer}`], ['customer-festivals', `/customers/${customer}?tab=festivals`],
  ['leads', '/leads'], ...(lead ? [['lead', `/leads?lead=${lead}`]] : []), ['appointments', '/appointments'],
  ['duplicates', '/duplicates'], ['money-owed', '/money-owed'], ['reviews', '/reviews'], ['rated-low', '/reviews/rated-low'],
  ['festivals', '/festivals'], ['groups', '/groups'], ...(group ? [['group', `/groups/${encodeURIComponent(group)}`]] : []),
  ['segments', '/segments'], ['segment-new', '/segments/new'], ...(segment ? [['segment', `/segments/${segment}`]] : []),
  ['campaigns', '/campaigns'], ['campaigns-auto', '/campaigns?tab=automatic'], ['campaign-new', '/campaigns/new'], ...(message ? [['campaign', `/campaigns/${message}`]] : []),
  ['settings', '/settings'], ['settings-shop', '/settings?section=shop'], ['settings-auto', '/settings?section=automatic'],
  ['settings-team', '/settings?section=team'], ['settings-prices', '/settings?section=prices'], ['settings-notes', '/settings?section=notes'], ['settings-summary', '/settings?section=summary'],
  ['door-qr', `/door-qr?locationId=${store}`]
];
/** [name, route, how to open it] — only buttons that open a popup; nothing in a popup is ever pressed. */
const behindMore = async (p, id) => { if (!await p.getByTestId(id).first().isVisible().catch(() => false)) await p.getByTestId('more-open').first().click(); await p.getByTestId(id).first().click(); };
const POPUPS = [
  ['edit-details', `/customers/${customer}`, p => behindMore(p, 'edit-open')],
  ['download', '/customers', p => behindMore(p, 'download-open')],
  ['add-festival', '/festivals', async p => p.getByTestId('festival-add').click()],
  ['templates', '/campaigns/new', async p => { await p.getByTestId('start-from-template').click(); await p.getByTestId('template-edit').first().click(); }],
  ['save-template', '/campaigns/new', async p => { await p.locator('textarea').first().fill('Hi {name}'); await p.getByTestId('save-as-template').click(); }],
  ...(lead ? [['lead-remove', `/leads?view=&lead=${lead}`, p => behindMore(p, 'lead-remove')]] : []),
  ['filters', '/customers', async p => p.getByTestId('filters-open').click()],
  ['message-one', `/customers/${agreed}`, async p => p.getByTestId('message-one').click()],
  ['consent', `/customers/${customer}`, async p => p.getByTestId('consent').click()],
  ['delete-customer', `/customers/${customer}`, async p => { if (await p.getByTestId('more-open').isVisible().catch(() => false)) await p.getByTestId('more-open').click(); await p.getByTestId('delete-open').click(); }],
  ['bell', '/today', async p => p.locator('[data-testid="bell"]:visible').first().click()],
  ['add-lead', '/leads', async p => p.getByTestId('lead-add').click()],
  ['book', `/customers/${customer}?tab=boutique`, async p => p.getByTestId('ca-book').click()],
  ['add-picture', '/campaigns/new', async p => p.getByRole('button', { name: /add a picture/i }).first().click()],
  ['settings-panel', '/settings?section=automatic&msg=feedback', async () => {}],
  ['merge-ask', '/duplicates', async p => { await p.getByTestId('dp-keep').first().click(); await p.getByTestId('dp-merge').first().click(); }],
  ['remind-owed', '/money-owed', async p => p.getByTestId('dues-remind').first().click()],
  ['review-hide', '/reviews', async p => p.getByTestId('hide-open').first().click()],
  // On a phone only: on a computer the draft's buttons sit in the row and there is no sheet.
  ...(draft ? [['more-draft', `/campaigns/${draft}`, async p => p.getByTestId('more-open').click()]] : [])
];
const SIZES = [['phone-s', 360, 740], ['phone', 390, 844], ['phone-side', 844, 390], ['tablet', 768, 1024], ['laptop', 1366, 900]]
  // AUDIT_SIZES=tablet,laptop: some sizes only, so two runs can share the work.
  .filter(([n]) => !process.env.AUDIT_SIZES || process.env.AUDIT_SIZES.split(',').includes(n));
const only = process.argv.slice(2);

/** Runs in the page: each rule's findings, as [rule, words]. */
function measure(phone) {
  const vw = document.documentElement.clientWidth;
  const found = [];
  const add = (rule, words) => found.push([rule, words]);
  const visible = el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0'; };
  const label = el => (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 32);
  const inScroller = el => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowX)) return p; return null; };
  const CONTROLS = 'button, a.btn-primary, a.btn-secondary, [role="tab"], [role="radio"], .cp-chip, select';
  const controls = [...document.querySelectorAll(CONTROLS)].filter(el => visible(el) && !el.closest('[aria-hidden="true"]'));

  // R1: sideways scroll; a control not whole on screen.
  const wide = document.documentElement.scrollWidth - vw;
  if (wide > 1) add('R1', `the page scrolls sideways by ${wide}px`);
  for (const el of controls) {
    const r = el.getBoundingClientRect();
    if ((r.right > vw + 1 || r.left < -1) && !inScroller(el)) add('R1', `"${label(el)}" is cut by the screen's edge`);
  }
  // R2: rows that scroll aside (phones).
  if (phone) {
    const seen = new Set();
    for (const el of controls) {
      const sc = inScroller(el);
      if (!sc || seen.has(sc) || sc.scrollWidth <= sc.clientWidth + 2) continue;
      seen.add(sc);
      const inside = [...sc.querySelectorAll(CONTROLS)].filter(visible);
      const hidden = inside.filter(c => { const r = c.getBoundingClientRect(), s = sc.getBoundingClientRect(); return r.right > s.right + 1 || r.left < s.left - 1; });
      add('R2', `a row scrolls aside: ${inside.length} items, ${hidden.length} off to the side (${inside.slice(0, 4).map(label).join(' / ')}…)`);
    }
  }
  // Groups of controls that share a parent.
  const groups = new Map();
  for (const el of controls) { const p = el.parentElement; if (!p) continue; if (!groups.has(p)) groups.set(p, []); groups.get(p).push(el); }
  for (const [parent, items] of groups) {
    if (items.length < 2) continue;
    const isTabs = items.every(i => i.getAttribute('role') === 'tab') || /tab/i.test(parent.className) || parent.getAttribute('role') === 'tablist';
    const isNav = !!parent.closest('nav, [role="navigation"], aside.crm-sidebar, .tb-drop, [role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"]');
    const rows = new Map();
    for (const i of items) { const t = Math.round(i.getBoundingClientRect().top / 6); rows.set(t, (rows.get(t) ?? 0) + 1); }
    const counts = [...rows.entries()].sort((a, b) => a[0] - b[0]).map(x => x[1]);
    const names = items.slice(0, 6).map(label).join(' / ');
    // R3: crowded button rows on phones (not tabs, not menus/lists).
    // Action buttons only: a card that is a button (a title and a number under it) is not one.
    const buttons = items.filter(i => (i.tagName === 'BUTTON' || i.matches('a.btn-primary, a.btn-secondary')) && !/\n/.test((i.innerText || '').trim()) && i.getBoundingClientRect().height < 56);
    if (phone && !isTabs && !isNav && buttons.length >= 4 && !buttons.every(b => b.getAttribute('role') === 'radio' || b.classList.contains('cp-chip'))) {
      add('R3', `${buttons.length} buttons together: ${names}`);
    }
    // R4: ragged rows.
    if (counts.length >= 2 && counts[counts.length - 1] === 1 && counts[counts.length - 2] >= 2 && !isNav) {
      const last = items.reduce((a, b) => (b.getBoundingClientRect().top > a.getBoundingClientRect().top ? b : a));
      const pw = parent.getBoundingClientRect().width;
      if (last.getBoundingClientRect().width < pw * 0.9) add('R4', `ragged: "${label(last)}" alone on the last line (${counts.join('+')}) in ${names}`);
    }
    // R5: tabs.
    if (isTabs && phone) {
      if (counts.length > 1) add('R5', `tabs on ${counts.length} lines: ${names}`);
      if (items.some(i => [...i.querySelectorAll('svg')].some(visible))) add('R5', `icons in the tabs: ${names}`);
    }
  }
  // R5 (all sizes) and R1: a tab or button whose words wrap onto two lines.
  for (const el of controls) {
    const text = (el.innerText || '').trim();
    if (!text || text.includes('\n') || el.closest('[data-wraps-ok]')) continue;
    const tops = new Set();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.textContent.trim()) continue;
      const range = document.createRange(); range.selectNodeContents(n);
      for (const rr of range.getClientRects()) if (rr.width > 1) tops.add(Math.round(rr.top / 4));
    }
    if (tops.size > 1) add(el.getAttribute('role') === 'tab' ? 'R5' : 'R1', `"${label(el)}" wraps onto ${tops.size} lines`);
    // A count badge set over a button's corner on purpose (the bell's) is not words cut off (16 Dec).
    const overhang = [...el.children].some(c => getComputedStyle(c).position === 'absolute');
    if (el.scrollWidth > el.clientWidth + 2 && !overhang) add('R1', `"${label(el)}" words cut off`);
  }
  // R10: back button in line with the title; CAPITALS.
  const h1 = [...document.querySelectorAll('main h1, h1')].find(visible);
  // A back link: words starting with an arrow or "Back", or CRM's arrow icon at its start.
  const back = [...document.querySelectorAll('main a, main button')].find(el => visible(el) && (/^(←|‹)|^back\b/i.test((el.innerText || el.getAttribute('aria-label') || '').trim()) || !!el.querySelector(':scope > svg.lucide-arrow-left')));
  if (h1 && back) {
    const a = h1.getBoundingClientRect(), b = back.getBoundingClientRect();
    if (Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) < 4) add('R10', `back "${label(back)}" sits on its own line, not beside the title`);
  }
  const caps = [...document.querySelectorAll('main *')].filter(el => visible(el) && el.children.length === 0 && (el.innerText || '').trim().length >= 3
    && (getComputedStyle(el).textTransform === 'uppercase' || /^[A-Z]{2,}( [A-Z]{2,})+$/.test((el.innerText || '').trim())));
  // (A customer's code such as VSOT-OLD is their code, not styling: only words set in capitals count.)
  for (const el of caps.slice(0, 4)) add('R10', `in CAPITALS: "${label(el)}"`);
  // R13: corner buttons over photos.
  for (const img of [...document.querySelectorAll('main img')].filter(visible)) {
    const box = img.parentElement;
    for (const b of [...(box?.querySelectorAll('button') ?? [])].filter(visible)) {
      if (getComputedStyle(b).position !== 'absolute') continue;
      const r = b.getBoundingClientRect(), ir = img.getBoundingClientRect();
      if (r.width >= 36 && r.height >= 36 && r.width < ir.width) add('R13', `corner button "${label(b)}" is ${Math.round(r.width)}x${Math.round(r.height)} over a ${Math.round(ir.width)}px photo`);
    }
  }
  return found;
}

/** Runs in the page: the top-most popup, where it sits, and whether its main button is in view. */
function dialogState() {
  const ds = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; });
  if (!ds.length) return null;
  const d = ds[ds.length - 1];
  const r = d.getBoundingClientRect();
  const vw = document.documentElement.clientWidth, vh = window.innerHeight;
  const main = d.querySelector('button[type="submit"], .btn-primary, button.danger, .btn-danger');
  const m = main?.getBoundingClientRect();
  const scrolls = [d, ...d.querySelectorAll('*')].some(el => /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 2);
  return {
    count: ds.length, top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), vw, vh,
    pageHeight: document.documentElement.scrollHeight, scrolls,
    main: main ? { label: (main.innerText || main.getAttribute('aria-label') || '').trim().slice(0, 30), inView: m.top >= -1 && m.bottom <= vh + 1 && m.left >= -1 && m.right <= vw + 1 } : null
  };
}

const findings = [];
const note = (rule, screen, size, words) => findings.push({ rule, screen, size, words });
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
try {
  const token = tokenFor('owner');
  for (const [size, width, height] of SIZES) {
    const phone = width < 768 || height < 500;
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: width < 1024, isMobile: width < 900 && height < 900, deviceScaleFactor: 1 });
    await ctx.addCookies([{ name: 'token', value: token, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
    const page = await ctx.newPage();
    const open = async (route) => {
      await page.goto(`${APP}${route}`, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle', { timeout: 12000 }).catch(() => {});
      await page.waitForTimeout(400);
    };
    for (const [name, route] of SCREENS) {
      if (only.length && !only.includes(name)) continue;
      try {
        await open(route);
        for (const [rule, words] of await page.evaluate(measure, phone)) note(rule, name, size, words);
        await page.screenshot({ path: path.join(out, `${name}-${size}.png`), fullPage: true });
      } catch (e) { note('R16', name, size, `could not open: ${e.message.slice(0, 100)}`); }
    }
    for (const [name, route, how] of POPUPS) {
      if (only.length && !only.includes(name)) continue;
      if (name.startsWith('more-') && !phone) continue; // computers show these buttons in the row
      const screen = `popup:${name}`;
      try {
        await open(route);
        const before = await page.evaluate(() => document.documentElement.scrollHeight);
        // A popup this shop has no button for (Book in a retail shop, Hide with no reviews): said, not a finding.
        const opened = await Promise.race([how(page).then(() => true, () => false), new Promise(r => setTimeout(() => r(false), 8000))]);
        if (!opened) { if (size === SIZES[0][0]) console.log(`  SKIP  ${screen}: this shop has no button that opens it`); continue; }
        await page.waitForTimeout(500);
        const d = await page.evaluate(dialogState);
        if (!d) { note('R16', screen, size, 'did not open (nothing with role="dialog")'); continue; }
        await page.screenshot({ path: path.join(out, `${screen.replace(':', '-')}-${size}.png`) });
        if (d.top < -1 || d.bottom > d.vh + 1 || d.left < -1 || d.right > d.vw + 1) note('R7', screen, size, `sticks out of the screen (top ${d.top}, bottom ${d.bottom} of ${d.vh}, left ${d.left}, right ${d.right} of ${d.vw})`);
        if (d.pageHeight > Math.max(before, d.vh) + 2) note('R7', screen, size, `makes the page longer (${before} → ${d.pageHeight}px)`);
        if (phone) {
          if (Math.abs(d.bottom - d.vh) > 2 || d.right - d.left < d.vw * 0.95) note('R7', screen, size, `not a bottom sheet (left ${d.left}, right ${d.right}, bottom ${d.bottom} of ${d.vw}x${d.vh})`);
        } else if (width >= 1024) {
          const mid = (d.left + d.right) / 2;
          if (Math.abs(mid - d.vw / 2) > 40 && name !== 'bell' && name !== 'filters' && name !== 'settings-panel') note('R7', screen, size, `not a centred box (its middle at ${Math.round(mid)} of ${d.vw})`);
        }
        if (d.main && !d.main.inView) note('R7', screen, size, `main button "${d.main.label}" is out of view`);
        // R8: Escape closes the top-most; tapping outside closes (phones).
        await page.keyboard.press('Escape');
        await page.waitForTimeout(350);
        const afterEsc = await page.evaluate(dialogState);
        if (afterEsc && afterEsc.count >= d.count) note('R8', screen, size, 'Escape does not close it');
        if (phone && !afterEsc) {
          await open(route); await how(page); await page.waitForTimeout(500);
          const d2 = await page.evaluate(dialogState);
          if (d2 && d2.top > 12) {
            const target = await page.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y); return el ? { tag: el.tagName, cls: String(el.className), inDialog: !!el.closest('[role="dialog"], [role="alertdialog"]'), control: !!el.closest('button, a, input, select, textarea') } : null; }, [Math.round(d2.vw / 2), 6]);
            if (target && !target.inDialog && !target.control) {
              await page.mouse.click(Math.round(d2.vw / 2), 6);
              await page.waitForTimeout(350);
              if (await page.evaluate(dialogState)) note('R8', screen, size, 'tapping outside does not close it');
            } else if (target?.control) note('R8', screen, size, `tapping outside would press "${target.tag}" behind it (no backdrop)`);
          } else if (d2) note('R8', screen, size, 'fills the whole screen: there is no outside to tap');
        }
      } catch (e) { note('R16', screen, size, `could not check: ${e.message.split('\n')[0].slice(0, 110)}`); }
    }
    await ctx.close();
  }
} finally { await browser.close(); }

fs.writeFileSync(path.join(out, 'findings.json'), JSON.stringify(findings, null, 2));
const byRule = {};
for (const f of findings) (byRule[f.rule] ??= []).push(f);
for (const rule of Object.keys(byRule).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))) {
  console.log(`\n${rule}: ${byRule[rule].length}`);
  for (const f of byRule[rule].slice(0, 400)) console.log(`  [${f.size}] ${f.screen}: ${f.words}`);
}
console.log(`\n${findings.length} finding(s) across ${SCREENS.length} screens and ${POPUPS.length} popups at ${SIZES.length} sizes.`);
