/**
 * The phone's side menu stands still (the owner, 24 Dec: "in mob while scrolling the side is moving up and down"):
 * real finger drags on the open menu, on the dark part beside it and on the page, on phones and tablets held both ways.
 *   node scripts/verify-menu-still-ui.mjs      (CRM 4008 and the app 5176, on the LOCAL databases)
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.CRM_APP || 'http://localhost:5176';
const here = path.dirname(fileURLToPath(import.meta.url)), backend = path.resolve(here, '..', '..', 'backend');
let passed = 0, failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : `  -- ${JSON.stringify(detail)}`}`); if (ok) passed += 1; else failed += 1; };
const token = execFileSync('npm', ['run', '--silent', 'login:test', '--', 'owner'], { cwd: backend, encoding: 'utf8', shell: true }).trim();
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
async function one([name, width, height]) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true });
  await ctx.addCookies([{ name: 'token', value: token, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
  const p = await ctx.newPage(); p.setDefaultNavigationTimeout(45_000);
  const cdp = await ctx.newCDPSession(p);
const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  /** A finger down, moved, held a moment (so nothing glides on), and up; kept inside the screen. */
  const drag = async (x, y, dy) => { const to = Math.max(4, Math.min(height - 4, y + dy)); await touch('touchStart', x, y); for (let i = 1; i <= 12; i++) { await touch('touchMove', x, y + ((to - y) * i) / 12); await wait(16); } await wait(120); await touch('touchEnd'); await wait(200); };
  const at = () => p.evaluate(() => { const b = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; }; const m = document.querySelector('.crm-sidebar'); return { page: Math.round(scrollY), menu: b('.crm-sidebar'), head: b('.crm-sidebar-brand'), foot: b('.crm-sidebar-foot')[1], room: m.scrollHeight - m.clientHeight, down: Math.round(m.scrollTop) }; });
  await p.goto(`${APP}/customers`); await p.locator('.crm-page h1').first().waitFor(); await p.getByTestId('customer-overview').waitFor({ timeout: 15_000 }).catch(() => {}); await wait(900);
  // A page long enough to scroll, wherever the test shop's list ends.
  await p.addStyleTag({ content: '.crm-page { min-height: 2600px }' });
  await drag(width / 2, height * 0.7, -260);
  const page = (await at()).page;
  await p.getByRole('button', { name: 'Open menu' }).click(); await wait(400);
  const a = await at();
  await drag(120, 30, -200); await drag(120, height * 0.6, -200); for (let i = 0; i < 5; i++) await drag(120, height * 0.85, -400);
  const b = await at();
  for (let i = 0; i < 6; i++) await drag(120, height * 0.3, 500);
  const c = await at();
  await drag(width - 14, height / 2, -300); await drag(width - 14, height / 2, 300);
  const d = await at();
  check(`${name}: the page behind never moves`, page > 100 && [a, b, c, d].every(x => x.page === page), [page, a.page, b.page, c.page, d.page]);
  check(`${name}: the menu and its top line stand still`, [b, c, d].every(x => String(x.menu) === String(a.menu) && String(x.head) === String(a.head)) && a.head[0] === 0, [a, b, c, d]);
  check(`${name}: its last line is reached, and nothing jumps back`, b.foot <= height + 1 && c.down === 0, { b, c, height });
  // The browser's bar coming and going (56 px): the same layout, only taller.
  if (height > width) {
    const look = () => p.evaluate(() => [...document.querySelectorAll('.crm-sidebar .crm-tab')].map(e => Math.round(e.getBoundingClientRect().top)).join());
    const before = await look(); await p.setViewportSize({ width, height: height - 56 }); await wait(200); const after = await look();
    check(`${name}: the browser's bar coming and going moves no line of the menu`, before === after, [before, after]);
    await p.setViewportSize({ width, height });
  }
  await p.getByRole('button', { name: 'Close menu' }).click(); await wait(400);
  await drag(width / 2, height * 0.7, -200);
  check(`${name}: closed, the page scrolls on from where it was`, (await at()).page > page + 80, (await at()).page);
  // Closed, nothing of the side shows while the page scrolls, and nothing goes sideways.
  check(`${name}: nothing off to the side`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('.crm-sidebar').getBoundingClientRect().right <= 1));
  await ctx.close();
}
try { await Promise.all([['small phone', 320, 640], ['phone', 390, 690], ['phone sideways', 844, 390]].map(one)); await Promise.all([['big phone', 430, 860], ['tablet', 768, 1024], ['tablet sideways', 1024, 768]].map(one)); }
catch (e) { failed += 1; console.error(String(e.message).slice(0, 600)); }
await browser.close();
console.log(`\nRESULT: ${passed} passed | ${failed} failed`);
process.exit(failed ? 1 : 0);
