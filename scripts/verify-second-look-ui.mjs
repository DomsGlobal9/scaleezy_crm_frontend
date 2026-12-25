/**
 * The second look at every page (25 Dec, the owner: phones and tablets, "test that each changed button can really be tapped"):
 * what was found then stays fixed. LOCAL test shop; every write is stopped in the browser.   node scripts/verify-second-look-ui.mjs
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.CRM_APP_URL || 'http://localhost:5176', SHOP = 'verify-suites-tenant';
const backend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'backend');
const sql = q => execFileSync('docker', ['exec', 'inventory-local-db', 'psql', '-U', 'postgres', '-d', 'inventory', '-tAc', q], { encoding: 'utf8' }).trim();
const token = execFileSync('npm', ['run', '--silent', 'login:test', '--', 'owner'], { cwd: backend, encoding: 'utf8', shell: true }).trim();
const closed = sql(`select id from crm.leads where client_id='${SHOP}' order by asked_at desc limit 1`);
let failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -- ${JSON.stringify(detail)}`}`); if (!ok) failed += 1; };

const open = () => chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
let browser = await open();
const at = async (width, height, run, mouse = false) => {
  const c = await browser.newContext({ viewport: { width, height }, isMobile: width < 700, hasTouch: !mouse, reducedMotion: 'reduce' });
  await c.addCookies([{ name: 'token', value: token, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
  await c.route('**/api/**', r => (['GET', 'HEAD', 'OPTIONS'].includes(r.request().method()) ? r.continue() : r.abort()));
  const p = await c.newPage(); p.setDefaultTimeout(15000);
  try { await run(p); } catch (e) { check(`${width}: finished`, false, `${e.message.split('\n')[0]} after ${p.url()}`); } finally { await c.close(); }
};

await at(390, 844, async p => {
  await p.goto(`${APP}/today`); await p.locator('.crm-mobilebar').waitFor();
  await p.getByTestId('bell-panel').or(p.locator('.tb-ib').first()).first().waitFor();
  await p.locator('.tb-ib').first().tap(); const rows = p.locator('[data-testid=bell-panel] .tb-note'); await rows.first().waitFor();
  const reach = await rows.evaluateAll(els => els.map(e => { const b = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(b.x + b.width / 2, b.bottom - 6)); }));
  check(`phone: the bell's ${reach.length} rows are above the bottom bar, each can be tapped to its last line`, reach.length > 0 && reach.every(Boolean), reach);
  const to = await rows.last().getAttribute('href'); await rows.last().tap(); await p.waitForTimeout(500);
  check('phone: tapping the last row opens its page', new URL(p.url()).pathname === to, p.url());
});

for (const [width, height] of [[768, 1024], [820, 1180], [1024, 768]]) {
  await at(width, height, async p => {
    await p.goto(`${APP}/today`); await p.locator('.tk-row').first().waitFor();
    const row = await p.locator('.tk-row').first().evaluate(e => { const b = s => e.querySelector(s).getBoundingClientRect(), why = b('.tk-why'), acts = b('.tk-acts'), all = e.getBoundingClientRect(); return { share: why.width / all.width, under: acts.top >= why.bottom - 1, buttons: [...e.querySelectorAll('.tk-acts button, .tk-acts a')].map(x => Math.round(x.getBoundingClientRect().height)) }; });
    check(`${width}: To do today: what to say has the full width, the buttons under it, 44px each`, row.share > 0.85 && row.under && row.buttons.every(h => h >= 44), row);
    await p.goto(`${APP}/customers?sort=spend`); await p.getByTestId('customer-row').first().waitFor(); await p.waitForTimeout(300);
    const people = await p.evaluate(() => {
      const box = document.querySelector('.crm-cards, [data-testid=customer-table]'), rows = [...document.querySelectorAll('[data-testid=customer-row]')], a = rows[0].getBoundingClientRect(), b = rows[1].getBoundingClientRect();
      const mails = [...document.querySelectorAll('.cu-email, .crm-cust-line span')].filter(e => /@/.test(e.innerText)).map(e => ({ is: e.innerText, lines: Math.round(e.getBoundingClientRect().height / (parseFloat(getComputedStyle(e).lineHeight) || 18)) }));
      const past = [...box.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > (box.closest('.crm-card') ?? box).getBoundingClientRect().right + 1 && !e.closest('.vt-dots')).length;
      return { cards: box.classList.contains('crm-cards'), beside: Math.abs(a.top - b.top) < 2 && b.left > a.right, mails, past };
    });
    check(`${width}: the list of customers: ${width < 961 ? 'two customers side by side' : 'the table'}, nothing past its edge, every email on one line`, people.cards === width < 961 && (width > 960 || people.beside) && people.past === 0 && people.mails.length > 0 && people.mails.every(m => m.lines <= 1), people);
    await p.goto(`${APP}/customers`); await p.locator('.cf-overview > *').first().waitFor(); await p.waitForTimeout(300);
    const cards = await p.locator('.cf-overview > *').evaluateAll(els => { const w = els[0].parentElement.getBoundingClientRect().right; return { n: els.length, end: Math.round(w - els.at(-1).getBoundingClientRect().right) }; });
    check(`${width}: the overview cards fill their rows, no hole`, cards.end <= 1, cards);
  });
}

if (closed) await at(1366, 768, async p => {
  await p.goto(`${APP}/leads?show=lost&lead=${closed}`);
  await p.locator('.ld-open-pane').getByRole('button', { name: 'Edit', exact: true }).or(p.locator('.ld-open-pane h2')).first().waitFor();
  check('a computer: a link to a finished lead opens that lead, even when the list beside it is empty', new URL(p.url()).searchParams.get('lead') === closed);
}); else check('a finished lead to open', false, 'none in the test shop');

for (const [width, words] of [[390, 'Add a picture'], [820, 'Add a picture'], [1366, 'Drop a picture here']]) await at(width, 900, async p => {
  await p.goto(`${APP}/campaigns/new`); await p.getByRole('button', { name: 'Add a picture', exact: true }).click();
  const said = await p.getByTestId('pp-drop').locator('b').innerText();
  check(`${width}: the picture box says "${words}"`, said === words, said);
}, width === 1366);

// A link that looks like a button: its words stand in the middle, as a real button's do (25 Dec: high on tablets only).
const someone = sql(`select id from crm.customers where client_id='${SHOP}' and removed_at is null and merged_into_id is null and phone is not null limit 1`);
const PAGES = ['/today', '/sales', '/leads', '/customers', `/customers/${someone}`, '/customers/nobody-here', '/duplicates', '/lists', '/lists?kind=auto', '/money-owed', '/reviews', '/festivals', '/campaigns', '/campaigns/new', '/week', '/settings', '/ezy', '/door-qr'];
// A fresh browser for each width keeps it light. The whole suite takes about 2 min 20 s: cut short, it says "Page crashed".
for (const width of [390, 820, 1366]) { await browser.close(); browser = await open(); await at(width, 900, async p => {
  const off = []; let seen = 0;
  for (const to of PAGES) {
    await p.goto(`${APP}${to}`); await p.waitForLoadState('networkidle', { timeout: 2500 }).catch(() => {});
    const found = await p.evaluate(() => [...document.querySelectorAll('a.btn-primary, a.btn-secondary')].filter(e => e.getBoundingClientRect().height && e.innerText.trim()).map(e => { const r = document.createRange(); r.selectNodeContents(e); const t = r.getBoundingClientRect(), b = e.getBoundingClientRect(); return { is: e.innerText.trim(), off: Math.round((t.top + t.bottom - b.top - b.bottom) / 2) }; }));
    seen += found.length; off.push(...found.filter(f => Math.abs(f.off) > 1).map(f => ({ to, ...f })));
  }
  check(`${width}: ${seen} links that look like buttons on ${PAGES.length} pages: the words of each in its middle`, seen > 0 && off.length === 0, off);
}, width === 1366); }

await browser.close();
console.log(failed ? `\n${failed} FAILED` : '\nAll passed');
process.exit(failed ? 1 : 0);
