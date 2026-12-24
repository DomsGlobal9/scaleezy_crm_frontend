/**
 * The sidebar, in a real browser (installed Edge), signed in for real through local Inventory.
 *
 *   desktop  the sidebar is there with Today, Customers, Duplicates; the page you are on is marked;
 *            moving by the sidebar works; who is signed in; light and dark
 *   tablet   (834px, an iPad in portrait) and phone (390px): the sidebar is out of the way until the
 *            menu button; it opens with focus on the first place; Escape, the dimmed page, and
 *            choosing a place all close it; no sideways scroll
 *   sales    no Duplicates (only those who may merge see it)
 *
 *   node scripts/verify-shell-ui.mjs      (CRM on 4008, the app on 5176)
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.CRM_APP_URL || 'http://localhost:5176';
const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, 'screenshots');
const backend = path.resolve(here, '..', '..', 'backend');

let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : `  -- ${JSON.stringify(detail)}`}`);
  if (!ok) failures += 1;
};
const tokenFor = (who) => execFileSync('npm', ['run', '--silent', 'login:test', '--', who], { cwd: backend, encoding: 'utf8', shell: true }).trim();
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

async function as(browser, who, viewport) {
  const ctx = await browser.newContext({ viewport });
  await ctx.addCookies([{ name: 'token', value: tokenFor(who), domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
  const page = await ctx.newPage();
  page.on('pageerror', e => { console.log('      page error:', e.message); failures += 1; });
  return { ctx, page };
}

async function main() {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
  try {
    // ── Desktop ──
    {
      const { ctx, page } = await as(browser, 'owner', { width: 1366, height: 860 });
      await page.goto(`${APP}/today`);
      const side = page.locator('#crm-sidebar');
      await side.locator('.crm-tab', { hasText: 'Today' }).waitFor({ timeout: 20000 });
      check('desktop: the sidebar is on screen', await side.isVisible());
      check('desktop: no phone bar', !(await page.locator('.crm-mobilebar').isVisible()));
      // Ezy, the AI helper, only where a model is set up (24 Dec).
      const ezy = (await (await page.request.get(`${process.env.CRM_URL || 'http://localhost:4008'}/api/v1/ezy`)).json()).data?.available === true;
      if (ezy) await side.getByTestId('nav-ezy').waitFor();
      const places = await side.locator('.crm-tab .crm-tab-label').allInnerTexts();
      // The menu under four headings (the owner's F1, 18 Dec): Work, Customers, Messages, Owner.
      check('desktop (owner): Work (To do today, Shop floor, Leads and replies), Customers (All customers, Lists, Money owed, Reviews, Festivals), Messages (Campaigns), Owner (This week, Settings)', JSON.stringify(places) === JSON.stringify(['To do today', 'Shop floor', 'Leads and replies', ...(ezy ? ['Ezy'] : []), 'All customers', 'Lists', 'Money owed', 'Reviews', 'Festivals', 'Campaigns', 'This week', 'Settings']), places);
      check('desktop: the four headings', JSON.stringify(await side.locator('.crm-nav-head').allInnerTexts()) === JSON.stringify(['Work', 'Customers', 'Messages', 'Owner']), await side.locator('.crm-nav-head').allInnerTexts());
      check('desktop: Today is marked as where you are', /\bon\b/.test(await side.locator('.crm-tab', { hasText: 'Today' }).getAttribute('class')));
      const width = await side.evaluate(el => el.getBoundingClientRect().width);
      check('desktop: 240px wide, like Inventory\'s', Math.round(width) === 240, width);
      check('desktop: who is signed in is at its foot', (await side.locator('.crm-me-name').innerText()).trim().length > 0);
      await page.screenshot({ path: path.join(shots, 'shell-desktop-light.png') });

      await side.locator('.crm-tab', { hasText: 'Customers' }).click();
      await page.waitForURL(/\/customers$/);
      await page.getByTestId('customer-row').first().waitFor({ timeout: 20000 });
      check('desktop: Customers by the sidebar, and it is marked now', /\bon\b/.test(await side.locator('.crm-tab', { hasText: 'Customers' }).getAttribute('class')) && !/\bon\b/.test(await side.locator('.crm-tab', { hasText: 'Today' }).getAttribute('class')));
      check('desktop: the page sits beside the sidebar, not under it', await page.evaluate(() => {
        const s = document.querySelector('#crm-sidebar').getBoundingClientRect();
        const m = document.querySelector('.crm-main').getBoundingClientRect();
        return m.left >= s.right - 1;
      }));

      const before = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
      // Light and dark moved to the top bar, on the right (the owner, 29 Oct).
      const topbar = page.locator('.crm-topbar');
      await topbar.getByRole('button', { name: /Switch to/ }).click();
      await page.waitForFunction(t => document.documentElement.getAttribute('data-theme') !== t, before, { timeout: 3000 }).catch(() => {});
      const after = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
      check('desktop: light and dark switch from the top bar', before !== after && ['light', 'dark'].includes(after), { before, after });
      await page.screenshot({ path: path.join(shots, `shell-desktop-${after}.png`) });
      await topbar.getByRole('button', { name: /Switch to/ }).click();
      await ctx.close();
    }

    // ── Light is the default (the owner, 24 Dec); only a press of the button is kept ──
    for (const [label, viewport] of [['computer', { width: 1366, height: 860 }], ['phone', { width: 390, height: 844 }]]) {
      const ctx = await browser.newContext({ viewport, colorScheme: 'dark' });
      await ctx.addCookies([{ name: 'token', value: tokenFor('owner'), domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
      // Everybody who used CRM before has this saved, whether they chose it or not.
      await ctx.addInitScript(() => { try { localStorage.setItem('scale_easy_theme', 'dark'); } catch { /* fine */ } });
      // The colour in the very first thing drawn, before the app has started.
      await ctx.addInitScript(() => { document.addEventListener('DOMContentLoaded', () => { window.firstTheme = document.documentElement.getAttribute('data-theme'); }); });
      const page = await ctx.newPage();
      const now = () => page.evaluate(() => ({ theme: document.documentElement.getAttribute('data-theme'), first: window.firstTheme, bar: document.querySelector('meta[name="theme-color"]').content, page: getComputedStyle(document.body).backgroundColor, kept: localStorage.getItem('crm_theme') }));
      const open = async () => { await page.goto(`${APP}/today`); await page.locator('main h1').first().waitFor({ timeout: 20000 }); return now(); };
      const press = async () => { if (label === 'phone') await page.getByRole('button', { name: 'Open menu' }).click(); await page.locator('[data-testid="theme"]:visible').click(); };
      const light = await open();
      check(`${label}: opens in light, even on a dark device that used CRM before`, light.theme === 'light' && light.first === 'light' && light.bar === '#fafafa' && light.kept === null, light);
      await press();
      const dark = await open();
      check(`${label}: dark, once pressed, is there from the first moment next time`, dark.theme === 'dark' && dark.first === 'dark' && dark.bar === '#000000' && dark.page !== light.page, dark);
      await press();
      const back = await open();
      check(`${label}: and light again`, back.theme === 'light' && back.first === 'light' && back.bar === '#fafafa', back);
      await ctx.close();
    }

    // ── The new colours spread out in a circle from the button, as in Inventory (the owner, 25 Dec) ──
    for (const [label, viewport, reducedMotion] of [['computer', { width: 1366, height: 860 }, 'no-preference'], ['phone', { width: 390, height: 844 }, 'no-preference'], ['less motion', { width: 1366, height: 860 }, 'reduce']]) {
      const ctx = await browser.newContext({ viewport, reducedMotion });
      await ctx.addCookies([{ name: 'token', value: tokenFor('owner'), domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
      const page = await ctx.newPage();
      page.on('pageerror', e => { console.log('      page error:', e.message); failures += 1; });
      await page.goto(`${APP}/today`); await page.locator('main h1').first().waitFor({ timeout: 20000 });
      if (label === 'phone') { await page.getByRole('button', { name: 'Open menu' }).click(); await page.waitForTimeout(400); }
      const button = page.locator('[data-testid="theme"]:visible');
      // Hold the circle still halfway, to look at it and to measure where it starts.
      const half = await button.evaluate(async (b) => {
        const r = b.getBoundingClientRect(), at = [r.left + r.width / 2, r.top + r.height / 2];
        b.click();
        for (let i = 0; i < 60; i++) {
          const a = document.getAnimations().find(x => x.effect?.pseudoElement === '::view-transition-new(root)' && x.effect.getKeyframes()[0]?.clipPath);
          if (a) { a.pause(); a.currentTime = 300; const f = a.effect.getKeyframes(); return { at, from: f[0].clipPath, to: f[1].clipPath, ms: a.effect.getTiming().duration }; }
          await new Promise(requestAnimationFrame);
        }
        return null;
      });
      const now = () => page.evaluate(() => ({ theme: document.documentElement.getAttribute('data-theme'), wiping: document.documentElement.classList.contains('theme-wipe'), kept: localStorage.getItem('crm_theme') }));
      if (reducedMotion === 'reduce') {
        const n = await now();
        check('less motion: it simply switches, no circle', half === null && n.theme === 'dark' && !n.wiping && n.kept === 'dark', { half, n });
      } else {
        const [x, y] = (half?.from.match(/at ([\d.]+)px ([\d.]+)px/) ?? []).slice(1).map(Number), far = Number(half?.to.match(/circle\(([\d.]+)px/)?.[1]);
        check(`${label}: the circle starts at the button and reaches the furthest corner`, !!half && Math.abs(x - half.at[0]) < 1 && Math.abs(y - half.at[1]) < 1 && far >= Math.hypot(Math.max(x, viewport.width - x), Math.max(y, viewport.height - y)) - 1, half);
        await page.screenshot({ path: path.join(shots, `theme-circle-${label}.png`) }).catch(() => {});
        await page.evaluate(() => document.getAnimations().forEach(a => { if (a.effect?.pseudoElement) a.play(); }));
        await page.waitForFunction(() => !document.documentElement.classList.contains('theme-wipe'), null, { timeout: 5000 });
        const n = await now();
        check(`${label}: then the page is dark, and dark is kept`, n.theme === 'dark' && n.kept === 'dark', n);
        await button.evaluate(b => { b.click(); b.click(); });
        await page.waitForFunction(() => !document.documentElement.classList.contains('theme-wipe'), null, { timeout: 5000 });
        const twice = await now();
        check(`${label}: two quick presses end where they began`, twice.theme === 'dark' && twice.kept === 'dark', twice);
        // The page is not frozen while the circle grows.
        await button.click();
        await page.waitForFunction(() => document.documentElement.classList.contains('theme-wipe'));
        const link = page.locator('#crm-sidebar .crm-tab', { hasText: 'All customers' });
        const b = await link.boundingBox(), during = await page.evaluate(() => document.documentElement.classList.contains('theme-wipe'));
        await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
        check(`${label}: a press while the circle grows is not lost`, during && await page.waitForURL(/\/customers$/, { timeout: 5000 }).then(() => true, () => false), { during, url: page.url() });
      }
      await ctx.close();
    }

    // ── Tablet and phone ──
    for (const [label, viewport] of [['tablet', { width: 834, height: 1112 }], ['phone', { width: 390, height: 844 }]]) {
      const { ctx, page } = await as(browser, 'owner', viewport);
      await page.goto(`${APP}/today`);
      await page.getByRole('button', { name: 'Open menu' }).waitFor({ timeout: 20000 });
      const side = page.locator('#crm-sidebar');
      check(`${label}: the sidebar is out of the way until asked for`, !(await side.isVisible()));
      check(`${label}: no sideways scroll`, await noOverflow(page));

      await page.getByRole('button', { name: 'Open menu' }).click();
      await side.locator('.crm-tab', { hasText: 'Today' }).waitFor({ state: 'visible' });
      await page.waitForTimeout(350);
      check(`${label}: the menu opens, focus on the first place`, await page.evaluate(() => document.activeElement?.closest('.crm-tab')?.textContent?.includes('To do today') ?? false));
      if (label === 'phone') await page.screenshot({ path: path.join(shots, 'shell-phone-open.png') });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(350);
      check(`${label}: Escape closes it, focus back on the menu button`, !(await side.isVisible()) && await page.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'Open menu'));

      await page.getByRole('button', { name: 'Open menu' }).click();
      await page.waitForTimeout(350);
      await page.locator('.crm-sidebar-overlay').click({ position: { x: viewport.width - 20, y: viewport.height / 2 } });
      await page.waitForTimeout(350);
      check(`${label}: a tap on the dimmed page closes it`, !(await side.isVisible()));

      await page.getByRole('button', { name: 'Open menu' }).click();
      await side.locator('.crm-tab', { hasText: 'Customers' }).click();
      await page.waitForURL(/\/customers$/);
      // The menu slides out: wait for the end of its animation, not a fixed time.
      await side.waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {});
      check(`${label}: choosing a place goes there and closes the menu`, !(await side.isVisible()));
      await page.getByTestId('customer-row').first().waitFor({ timeout: 20000 });
      check(`${label}: Customers, no sideways scroll`, await noOverflow(page));
      if (label === 'phone') await page.screenshot({ path: path.join(shots, 'shell-phone-customers.png') });
      await ctx.close();
    }

    // ── Sales: no Duplicates ──
    {
      const { ctx, page } = await as(browser, 'sales', { width: 1366, height: 860 });
      await page.goto(`${APP}/today`);
      const side = page.locator('#crm-sidebar');
      await side.locator('.crm-tab', { hasText: 'Today' }).waitFor({ timeout: 20000 });
      const places = await side.locator('.crm-tab .crm-tab-label').allInnerTexts();
      check('sales: Work and Customers only (no Campaigns: campaign:view is not theirs; no Owner; Festivals is for the owner)', JSON.stringify(places) === JSON.stringify(['To do today', 'Shop floor', 'Leads and replies', 'All customers', 'Lists', 'Money owed', 'Reviews']), places);
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
  console.log(failures ? `\n${failures} shell UI check(s) FAILED.` : '\nAll shell UI checks passed.');
  process.exitCode = failures ? 1 : 0;
}

main().catch(e => { console.error(e); process.exitCode = 1; });
