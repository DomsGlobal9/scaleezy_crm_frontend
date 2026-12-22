/**
 * On/off switches on every device (owner, 22 Dec: "bulged"). Opens each screen with switches at five sizes, measures
 * every .pe-toggle (drawn 46 x 26, knob centred, tap area 44 tall) and saves a picture of the first one per size.
 *
 *   node scripts/look-switches.mjs            (local app 5176 and CRM 4008)
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const APP = process.env.CRM_APP_URL || 'http://localhost:5176';
const here = path.dirname(fileURLToPath(import.meta.url));
const backend = path.resolve(here, '../../backend');
const shots = process.env.SHOTS || path.join(here, '../.shots/switches');
fs.mkdirSync(shots, { recursive: true });
const TOKEN = execFileSync('npm', ['run', '--silent', 'login:test', '--', 'owner'], { cwd: backend, encoding: 'utf8', shell: true }).trim();

const SIZES = [['phone-s', 360, 740], ['phone', 390, 844], ['phone-side', 844, 390], ['tablet', 768, 1024], ['laptop', 1366, 900]];
// The wishes on the page, then every automatic message's own panel (each holds its switch).
const PANELS = ['feedback', 'review-ask', 'arrivals', 'winback', 'parcel', 'bags', 'kept', 'dues', 'referral', 'email'];
const SCREENS = [['automatic-messages', '/settings?section=automatic'], ['campaigns-automatic', '/campaigns?tab=automatic'],
  ...PANELS.map(k => [`panel-${k}`, `/campaigns?tab=automatic&msg=${k}`])];

let bad = 0;
let seen = 0;
const browser = await chromium.launch();
try {
  for (const [size, w, h] of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900, isMobile: w < 700 });
    await ctx.addCookies([{ name: 'token', value: TOKEN, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
    const page = await ctx.newPage();
    for (const [name, url] of SCREENS) {
      await page.goto(`${APP}${url}`);
      await page.waitForLoadState('networkidle').catch(() => {});
      await page.waitForTimeout(800);
      // Rows that open a panel hold their switch inside it: open the first such row if no switch shows yet.
      if (!(await page.locator('.pe-toggle').count())) {
        const row = page.locator('[data-testid^="auto-row"], .nx-auto-row, li > button').first();
        if (await row.count()) { await row.click().catch(() => {}); await page.waitForTimeout(600); }
      }
      const inPanel = name.startsWith('panel-');
      const found = await page.evaluate((inPanel) => [...document.querySelectorAll(inPanel ? '[role="dialog"] .pe-toggle' : '.pe-toggle')].filter(el => el.getBoundingClientRect().width).map(el => {
        const r = el.getBoundingClientRect();
        const knob = getComputedStyle(el, '::after');
        const tap = r.height - 2 * parseFloat(getComputedStyle(el, '::before').top || '0');
        const knobTop = parseFloat(knob.top); const knobH = parseFloat(knob.height);
        return { w: Math.round(r.width), h: Math.round(r.height), tap: Math.round(tap), centred: Math.abs(knobTop - (r.height - knobH) / 2) <= 1 };
      }), inPanel);
      seen += found.length;
      const wrong = found.filter(f => f.w !== 46 || f.h !== 26 || f.tap < 44 || !f.centred);
      bad += wrong.length;
      console.log(`${wrong.length ? 'FAIL' : 'PASS'}  ${name} ${size}: ${found.length} switches${wrong.length ? ` -- ${JSON.stringify(wrong[0])}` : ''}`);
      const first = page.locator(inPanel ? '[role="dialog"] .pe-toggle' : '.pe-toggle').first();
      if (await first.count()) {
        const box = await first.boundingBox();
        if (box) await page.screenshot({ path: path.join(shots, `${name}-${size}.png`), clip: { x: Math.max(0, box.x - 260), y: Math.max(0, box.y - 40), width: Math.min(w, 320), height: 110 } });
      }
    }
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(`\n${seen} switches looked at, ${bad} wrong. Pictures: ${shots}`);
process.exit(bad || !seen ? 1 : 0);
