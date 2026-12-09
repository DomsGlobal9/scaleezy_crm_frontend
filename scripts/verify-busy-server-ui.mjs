/**
 * A busy server never signs anyone out (the owner's rule 14, 9 Dec). The app is opened while CRM answers its
 * sign-in check with a 502 (Render waking up), then a 429 (too many requests), then normally:
 *   - it says it could not check, never shows the sign-in page, and gets in BY ITSELF (nobody presses anything)
 * and opened with a real 401: the sign-in page at once. Phone and laptop. Local only, changes nothing.
 *
 *   node scripts/verify-busy-server-ui.mjs      (CRM on 4008, the app on 5176)
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.CRM_APP_URL || 'http://localhost:5176';
const here = path.dirname(fileURLToPath(import.meta.url));
const backend = path.resolve(here, '..', '..', 'backend');
const tokenFor = (who) => execFileSync('npm', ['run', '--silent', 'login:test', '--', who], { cwd: backend, encoding: 'utf8', shell: true }).trim();

let failures = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -- ${JSON.stringify(detail)}`}`); if (!ok) failures += 1; };

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
try {
  const token = tokenFor('owner');
  for (const [size, width, height] of [['phone', 390, 844], ['laptop', 1366, 900]]) {
    console.log(`\n${size}`);
    const ctx = await browser.newContext({ viewport: { width, height } });
    await ctx.addCookies([{ name: 'token', value: token, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
    const page = await ctx.newPage();

    // 1. Busy: 502, then 429, then the real answer.
    const answers = [502, 429];
    await page.route('**/api/v1/auth/session', async route => {
      const status = answers.shift();
      if (status) await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Busy' }) });
      else await route.continue();
    });
    await page.goto(`${APP}/today`);
    await page.getByText('We could not check your sign-in').waitFor({ timeout: 15000 });
    check('a busy server on opening: "we could not check", not the sign-in page', (await page.getByRole('button', { name: /sign in/i }).count()) === 0);
    check('...saying it tries again by itself', await page.getByText(/trying again by itself/).isVisible());
    // 5 s, then 10 s: in by itself, nothing pressed.
    await page.getByRole('heading', { name: 'To do today' }).waitFor({ timeout: 25000 }).catch(() => {});
    check('...and once the server answers, in by itself (nothing pressed)', await page.getByRole('heading', { name: 'To do today' }).isVisible(), page.url());
    await page.unroute('**/api/v1/auth/session');

    // 2. A real "not signed in": the sign-in page at once.
    await page.route('**/api/v1/auth/session', route => route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Unauthorized' }) }));
    await page.goto(`${APP}/today`);
    await page.waitForTimeout(1500);
    check('a real 401: the sign-in page, not "could not check"', (await page.getByText('We could not check your sign-in').count()) === 0 && /sign in/i.test(await page.locator('body').innerText()));
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(failures ? `\n${failures} check(s) FAILED.` : '\nAll busy-server checks passed.');
process.exitCode = failures ? 1 : 0;
