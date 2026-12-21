/**
 * The top of every page reached from another (the owner, 21 Dec: "the back button is not good"): the arrow in the
 * middle of its box, big enough to press, level with the title; the initials round; "How it works" beside the title
 * when it has no line to sit on; and Back goes back. Laptop, tablet and phone, dark and light. Local only.
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.CRM_APP_URL || 'http://localhost:5176', SHOP = 'verify-suites-tenant';
const here = path.dirname(fileURLToPath(import.meta.url));
let failures = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : `  -- ${JSON.stringify(detail)?.slice(0, 300)}`}`); if (!ok) failures += 1; };
const sql = (q) => execFileSync('docker', ['exec', 'inventory-local-db', 'psql', '-U', 'postgres', '-d', 'inventory', '-tAc', q], { encoding: 'utf8' }).trim();
const token = execFileSync('npm', ['run', '--silent', 'login:test', '--', 'owner'], { cwd: path.resolve(here, '..', '..', 'backend'), encoding: 'utf8', shell: true }).trim();
const id = sql(`select id from crm.customers where client_id='${SHOP}' and name='Anitha Reddy' and merged_into_id is null and removed_at is null limit 1`);
const PAGES = [['customer', `/customers/${id}`], ['duplicates', '/duplicates'], ['festivals', '/festivals'], ['door qr', '/door-qr'], ['new list', '/segments/new'], ['new campaign', '/campaigns/new'], ['rated low', '/reviews/rated-low']];
const browser = await chromium.launch();
try {
  for (const [size, width, height, theme] of [['laptop', 1366, 800, 'dark'], ['tablet', 820, 1100, 'light'], ['phone', 390, 800, 'light'], ['small phone', 360, 700, 'dark']]) {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: width < 1024 });
    await ctx.addInitScript(t => { try { localStorage.setItem('scale_easy_theme', t); } catch { /* fine */ } }, theme);
    await ctx.addCookies([{ name: 'token', value: token, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
    const page = await ctx.newPage();
    const off = [];
    for (const [name, url] of PAGES) {
      await page.goto(`${APP}${url}`);
      await page.locator('.rh-back').first().waitFor({ timeout: 20000 });
      await page.waitForLoadState('networkidle').catch(() => {});
      const m = await page.evaluate(() => {
        const mid = (r) => [r.left + r.width / 2, r.top + r.height / 2], q = (s) => document.querySelector(s)?.getBoundingClientRect();
        const b = q('.rh-back'), a = q('.rh-back svg'), t = q('.rh-title'), av = q('.cp-av'), h = q('.rh .ph-btn') ?? q('.rh [data-testid="page-help"]');
        const top = q('.rh-top'), quiet = document.querySelector('.rh-line');
        return { dx: Math.abs(mid(b)[0] - mid(a)[0]), dy: Math.abs(mid(b)[1] - mid(a)[1]), w: b.width, h: b.height, level: Math.abs(mid(b)[1] - mid(t)[1]), round: av ? Math.abs(av.width - av.height) : 0, aloneLine: !!quiet && quiet.children.length === 1 && /How it works/.test(quiet.textContent), fits: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1, hasHelp: !!h, inTop: !!top };
      });
      const min = width <= 640 ? 44 : 40;
      if (m.dx > 1 || m.dy > 1 || m.w < min || m.h < min || m.w !== m.h || m.level > 14 || m.round > 0.5 || m.aloneLine || !m.fits) off.push([name, m]);
      if (['customer', 'duplicates'].includes(name)) await page.screenshot({ path: path.join(here, 'screenshots', `back-${size.replace(' ', '-')}-${name}.png`), clip: { x: 0, y: 0, width, height: Math.min(height, 420) } });
    }
    check(`${size}: on ${PAGES.length} pages the arrow is centred, ${width <= 640 ? 44 : 40} px, level with the title; "How it works" never alone`, off.length === 0, off);
    await page.goto(`${APP}/customers`);
    await page.locator('[data-testid="customer-row"], [data-testid="customer-cards"] > *').first().click();
    await page.locator('.rh-back').first().waitFor({ timeout: 20000 });
    const says = await page.locator('.rh-back').first().getAttribute('aria-label');
    await page.locator('.rh-back').first().click();
    await page.waitForURL(/\/customers(\?.*)?$/, { timeout: 10000 }).catch(() => {});
    check(`${size}: Back says where it goes and goes there`, says === 'Back to All customers' && /\/customers(\?.*)?$/.test(page.url()), { says, url: page.url() });
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(failures ? `\n${failures} check(s) failed.` : '\nAll checks passed.');
process.exit(failures ? 1 : 0);
