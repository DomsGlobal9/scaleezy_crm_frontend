/**
 * Switch app on Safari, iPhones and in private windows (28 Dec), with BOTH real apps. Each page is on another site than its server, so each
 * server's cookie is dropped unless the app goes through its own address: CRM's page on 127.0.0.1:5178 with its server on
 * localhost:4008 (FRONTEND_URL=http://127.0.0.1:5178), Inventory's page on localhost:5186 with its server on 127.0.0.1:4016.
 * Build each with the other's page: VITE_INVENTORY_URL=http://localhost:5186, VITE_CRM_APP_URL=http://127.0.0.1:5178.
 *
 *   npm run verify:apple-switch-ui -- <CRM build> <Inventory build> <Inventory's vercel.json>
 */
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sayApple, webHost } from './support/web-host.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [crmDist, invDist, invVercel] = process.argv.slice(2);
const CRM = 'http://127.0.0.1:5178', INV = 'http://localhost:5186';
const OWNER = 'verify-suites@example.com', PASSWORD = process.env.CRM_TEST_PASSWORD || 'Local-Crm-2026';
let failures = 0, passes = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : `  -- ${JSON.stringify(detail)}`}`); if (ok) passes += 1; else failures += 1; };
const hosts = await Promise.all([
  webHost({ dist: crmDist, vercel: path.join(here, '..', 'vercel.json'), at: '127.0.0.1', port: 5178, api: 'http://localhost:4008' }),
  webHost({ dist: invDist, vercel: invVercel, at: 'localhost', port: 5186, api: 'http://127.0.0.1:4016' })
]);
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
const PHONE = { viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const PC = { viewport: { width: 1366, height: 768 } };
const inside = (page, app) => page.waitForURL(u => u.origin === app && !/^\/(open|connect|login)/.test(u.pathname), { timeout: 30000 });
const has = async (ctx, url) => (await ctx.cookies(url)).some(c => c.name === 'token');

async function go(name, device, apple = true) {
  const ctx = await browser.newContext(device); if (apple) await sayApple(ctx);
  const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
  try {
    await page.goto(`${CRM}/customers`);
    await page.getByLabel('Email').fill(OWNER); await page.getByLabel('Password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByTestId('customer-row').first().waitFor({ timeout: 25000 });
    check(`${name}: signed in to CRM; Inventory is not signed in yet`, await has(ctx, CRM) && !(await has(ctx, INV)));
    if (device === PHONE) { await page.getByRole('button', { name: 'Open menu' }).click(); await page.waitForTimeout(350); await page.getByTestId('menu-to-inventory').click(); }
    else { await page.getByTestId('switch-app-side').click(); await page.getByTestId('switch-to-inventory').click(); }
    await inside(page, INV); await page.waitForTimeout(2500);
    check(`${name}: CRM to Inventory without a password, and it stays open`, page.url().startsWith(INV) && !/login/.test(page.url()) && await has(ctx, INV), page.url());
    await page.goto(`${CRM}/open?next=/customers`); await inside(page, CRM);
    await page.getByTestId('customer-row').first().waitFor({ timeout: 25000 });
    check(`${name}: and back to CRM`, page.url().startsWith(`${CRM}/customers`), page.url());
    // From Inventory alone: CRM's sign-in thrown away, opened again from Inventory's.
    await ctx.clearCookies({ domain: '127.0.0.1' });
    await page.goto(`${CRM}/open?next=/customers`); await inside(page, CRM);
    await page.getByTestId('customer-row').first().waitFor({ timeout: 25000 });
    check(`${name}: opened from Inventory's sign-in, without a password`, await has(ctx, CRM), page.url());
    check(`${name}: no page errors`, errors.length === 0, errors);
  } catch (e) { check(`${name}: finished`, false, [page.url(), e.message.slice(0, 300)]); }
  await ctx.close();
}
await Promise.all([go('iPhone', PHONE), go('Safari', PC), go('private window', PC, false)]);
await browser.close(); hosts.forEach(h => h.stop());
console.log(`\n${passes} passed, ${failures} failed`);
process.exitCode = failures ? 1 : 0;
