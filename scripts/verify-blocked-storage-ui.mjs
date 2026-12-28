/**
 * A browser set to keep nothing at all (28 Dec): cookies blocked in its own settings, where even reading localStorage throws.
 * CRM must open, say plainly what to allow, and never show the browser's own error words.
 *
 *   npm run verify:blocked-storage-ui -- <folder of the built web app>
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { webHost } from './support/web-host.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), APP = 'http://localhost:5179';
const OWNER = 'verify-suites@example.com', PASSWORD = process.env.CRM_TEST_PASSWORD || 'Local-Crm-2026';
let bad = 0, good = 0;
const check = (name, ok, more) => { if (ok) good++; else bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -- ${JSON.stringify(more)}`}`); };
const RAW = /Failed to read|SecurityError|denied for this document|Something went wrong/i;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-blocked-'));
fs.mkdirSync(path.join(dir, 'Default'));
fs.writeFileSync(path.join(dir, 'Default', 'Preferences'), JSON.stringify({ profile: { default_content_setting_values: { cookies: 2 } } }));
const host = await webHost({ dist: process.argv[2], vercel: path.join(here, '..', 'vercel.json'), at: 'localhost', port: 5179, api: 'http://127.0.0.1:4008' });
const ctx = await chromium.launchPersistentContext(dir, { channel: 'msedge', headless: true });
try {
  const page = await ctx.newPage(), crashes = [];
  page.on('pageerror', e => crashes.push(e.message.slice(0, 200)));
  const words = () => page.evaluate(() => document.body.innerText);
  await page.goto(`${APP}/customers`); await page.getByLabel('Email').waitFor({ timeout: 20_000 });
  check('this browser really refuses storage', await page.evaluate(() => { try { window.localStorage.length; return false; } catch { return true; } }));
  check('the sign-in page opens', !RAW.test(await words()), (await words()).slice(0, 200));
  await page.getByLabel('Email').fill(OWNER); await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  const said = page.getByRole('alert'); await said.first().waitFor({ timeout: 25_000 }).catch(() => {});
  const alerts = (await said.allInnerTexts()).join(' ');
  check('a right password: told that cookies must be allowed', /Allow cookies for this page/.test(alerts), alerts);
  for (const at of ['/open', '/open?next=/customers', `/open#t=${'a'.repeat(43)}`]) {
    await page.goto('about:blank'); await page.goto(APP + at);
    await page.getByText('CRM did not open').waitFor({ timeout: 15_000 }).catch(() => {});
    const now = await words();
    check(`from Inventory (${at.slice(0, 21)}): said plainly, with a way back`, /Allow cookies for this page/.test(now) && !RAW.test(now) && /Back to Inventory/.test(now), now.slice(0, 250));
  }
  await page.getByTestId('door-again').click(); await page.waitForTimeout(800);
  check('Try again: the same plain words', /Allow cookies for this page/.test(await words()), (await words()).slice(0, 250));
  check('nothing crashed', crashes.length === 0, crashes);
} catch (e) { check('the suite ran to its end', false, e.message.slice(0, 300)); }
console.log(`${good} passed, ${bad} failed`);
await Promise.race([ctx.close(), new Promise(r => setTimeout(r, 4000))]); host.stop();
try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* the browser still holds it: a temporary folder */ }
process.exit(bad ? 1 : 0);
