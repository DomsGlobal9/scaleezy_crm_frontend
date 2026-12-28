/**
 * Our logo and the shop's own, taking turns in the side menu (the owner, 28 Dec), in a real browser: CRM (4008), the app
 * (5176), Inventory (4016), on the LOCAL databases. Only the logo and the name in the server's answer are changed here.
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.CRM_APP || 'http://localhost:5176', API = process.env.CRM_URL || 'http://localhost:4008';
const here = path.dirname(fileURLToPath(import.meta.url)), shots = path.join(here, 'screenshots'), backend = path.resolve(here, '..', '..', 'backend');
let passed = 0, failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : `  -- ${JSON.stringify(detail)?.slice(0, 500)}`}`); if (ok) passed += 1; else failed += 1; };
const token = (who) => execFileSync('npm', ['run', '--silent', 'login:test', '--', who], { cwd: backend, encoding: 'utf8', shell: true }).trim();
const TOKEN = { owner: token('owner'), sales: token('sales') };
const svg = (w, h, inner) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${inner}</svg>`;
const PIC = {
  wide: svg(900, 220, '<text x="10" y="160" font-family="Georgia" font-size="150" fill="#7a1f3d">Meera Silks</text>'),
  long: svg(1600, 160, '<rect width="1600" height="160" fill="#1d3557"/><text x="30" y="115" font-family="Georgia" font-size="110" fill="#fff">Sri Lakshmi Handlooms</text>'),
  square: svg(500, 500, '<circle cx="250" cy="250" r="240" fill="#7a1f3d"/><text x="165" y="330" font-family="Georgia" font-size="230" fill="#f3d9a4">M</text>'),
  tall: svg(300, 600, '<rect width="300" height="600" rx="40" fill="#1d3557"/><text x="70" y="360" font-family="Georgia" font-size="200" fill="#fff">K</text>')
};
const SIZE = { laptop: [1366, 860], tablet: [820, 1180], phone: [390, 844], small: [320, 640] };
const browser = await chromium.launch({ channel: 'msedge', headless: true });

async function open({ size = 'laptop', theme = 'light', pic = null, name = 'Meera Silks & Sarees', calm = false, who = 'owner', real = false, answer = 200, slow = 0 } = {}) {
  const [width, height] = SIZE[size], touch = size !== 'laptop';
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: touch, isMobile: touch, reducedMotion: calm ? 'reduce' : 'no-preference' });
  await ctx.addCookies([{ name: 'token', value: TOKEN[who], domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
  await ctx.addInitScript(t => { try { localStorage.setItem('crm_theme', t); } catch { /* the default then */ } }, theme);
  if (!real) await ctx.route('**/api/v1/shop/brand', r => (answer === 200
    ? r.fulfill({ json: { success: true, data: { name, logoUrl: pic && `https://pics.test/${pic}.svg` } }, headers: { 'access-control-allow-origin': APP, 'access-control-allow-credentials': 'true' } })
    : r.fulfill({ status: answer, json: { success: false, message: 'no' }, headers: { 'access-control-allow-origin': APP, 'access-control-allow-credentials': 'true' } })));
  await ctx.route('https://pics.test/**', async r => { await new Promise(x => setTimeout(x, slow)); const k = /\/(\w+)\.svg/.exec(r.request().url())[1]; return PIC[k] ? r.fulfill({ body: PIC[k], contentType: 'image/svg+xml' }) : r.fulfill({ status: 404 }); });
  const p = await ctx.newPage(); p.setDefaultTimeout(25_000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(`${APP}/${who === 'sales' ? 'sales' : 'customers'}`, { waitUntil: 'domcontentloaded' }); await p.getByTestId('shop-brand').waitFor({ state: 'attached' });
  if (touch) { await p.getByRole('button', { name: 'Open menu' }).click(); await p.locator('.crm-sidebar.open').waitFor(); await p.waitForTimeout(400); }
  return p;
}
const turning = (p) => p.locator('.shop-brand.turns').waitFor({ state: 'attached' });
const seen = (p) => p.evaluate(() => [...document.querySelector('.shop-brand').children].map(x => (getComputedStyle(x).visibility === 'hidden' ? 0 : +getComputedStyle(x).opacity)));
/** Put at a moment and held there, so a picture never lands in the middle of a turn. */
const at = (p, ms) => p.evaluate(m => document.querySelectorAll('.shop-brand > *').forEach(x => x.getAnimations().forEach(a => { a.pause(); a.currentTime = m; })), ms);
/** Nothing outside its place, over the close button, or cut at the side. */
const fits = (p) => p.evaluate(() => {
  const box = document.querySelector('.shop-brand').getBoundingClientRect(), x = document.querySelector('.crm-sidebar-close'), c = x && getComputedStyle(x).display !== 'none' ? x.getBoundingClientRect() : null;
  const bad = [...document.querySelectorAll('.shop-brand-shop > *')].map(e => e.getBoundingClientRect()).filter(r => r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1 || r.width < 10 || r.height < 10);
  return { bad: bad.length, overClose: !!c && c.left < box.right - 1, sideways: document.documentElement.scrollWidth > innerWidth + 1, img: [...document.querySelectorAll('.shop-brand-shop img')].map(i => Math.round(i.getBoundingClientRect().width)) };
});
// npm run verify:shop-brand-ui -- "Telugu|phone": only those.
const jobs = [], ONLY = process.argv[2] && new RegExp(process.argv[2]);
const job = (name, f) => (!ONLY || ONLY.test(name)) && jobs.push(async () => { let p; try { p = await f(); check(`${name}: no page error`, !p.errs.length, p.errs); } catch (e) { check(name, false, String(e.message).split('\n')[0]); } finally { await p?.context().close(); } });

const LONG = 'Sri Lakshmi Venkateswara Textiles and Handlooms Emporium';
for (const [label, o] of [
  ['wide', { pic: 'wide' }], ['very wide', { pic: 'long' }], ['square', { pic: 'square' }], ['tall', { pic: 'tall' }], ['a long name and a logo', { name: LONG, pic: 'square' }],
  ['a name in Telugu', { pic: 'square', name: 'శ్రీ లక్ష్మి శారీస్' }], ['a name in Hindi', { pic: 'square', name: 'श्री लक्ष्मी साड़ी केंद्र' }], ['a name in Tamil', { pic: 'square', name: 'ஸ்ரீ லட்சுமி புடவை கடை' }], ['one long word', { pic: 'square', name: 'Kanchipuramsilkhouseandsons' }], ['square, dark', { pic: 'square', theme: 'dark' }], ['wide, dark', { pic: 'wide', theme: 'dark' }], 
  ['tablet', { size: 'tablet', pic: 'square' }], ['phone', { size: 'phone', pic: 'square' }], ['phone, wide', { size: 'phone', pic: 'wide' }], ['small phone, long name', { size: 'small', pic: 'square', name: LONG }], ['salesperson', { who: 'sales', pic: 'square' }]
]) job(label, async () => {
  const p = await open(o); await turning(p); await at(p, 4300); await p.waitForTimeout(250); const f = await fits(p), v = await seen(p);
  check(`${label}: the shop's stands alone and fits`, !f.bad && !f.overClose && !f.sideways && v[0] === 0 && v[1] === 1, { f, v });
  // The letters themselves, drawn with room to spare, against what the menu shows: no sign of any script is cut off.
  if (/Telugu|Hindi|Tamil/.test(label)) {
    const name = p.locator('.shop-brand-shop b'), as = () => name.screenshot({ animations: 'allow' });
    const ink = async (png) => p.evaluate(async src => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k] < 128) n++; return n; }, `data:image/png;base64,${png.toString('base64')}`);
    await p.addStyleTag({ content: '.shop-brand-shop img { visibility: hidden; }' }); const shown = await ink(await as());
    await p.addStyleTag({ content: '.shop-brand, .shop-brand-shop b { overflow: visible !important; } .shop-brand-shop b { padding: 14px 14px 14px 14px !important; margin: -10px -12px -9px -14px !important; }' });
    const whole = await ink(await as()); check(`${label}: no part of a letter is cut`, shown > 100 && Math.abs(whole - shown) <= whole * 0.01, { shown, whole });
    await p.evaluate(() => { document.head.lastElementChild.remove(); document.head.lastElementChild.remove(); });
  }
  await p.locator('.crm-sidebar-brand').screenshot({ path: path.join(shots, `brand-${label.replace(/\W+/g, '-')}.png`) });
  await at(p, 1000); const w = await seen(p); check(`${label}: ours in its turn`, w[0] === 1 && w[1] === 0, w); return p;
});
job('time', async () => {
  const p = await open({ pic: 'square' }); await turning(p);
  const log = await p.evaluate(() => new Promise(done => { const e = document.querySelector('.shop-brand'), out = []; let last = ''; const t0 = performance.now(); const id = setInterval(() => { const [a, b] = [...e.children].map(x => +getComputedStyle(x).opacity), now = a > 0.9 ? 'ours' : b > 0.9 ? 'shop' : last; if (now !== last) { out.push([now, Math.round(performance.now() - t0)]); last = now; } if (performance.now() - t0 > 13_500) { clearInterval(id); done(out); } }, 40); }));
  const gaps = log.slice(2).map((x, i) => x[1] - log[i + 1][1]);
  check('on the real clock: ours first, then turns of 3 seconds', log.map(x => x[0]).join().startsWith('ours,shop,ours,shop') && gaps.every(g => g > 2600 && g < 3400), { log, gaps });
  const both = await p.evaluate(() => { const all = [...document.querySelectorAll('.shop-brand > *')], an = all.flatMap(x => x.getAnimations()); an.forEach(a => a.pause()); let worst = 0; for (let t = 0; t < 6000; t += 10) { an.forEach(a => { a.currentTime = t; }); worst = Math.max(worst, Math.min(...all.map(x => +getComputedStyle(x).opacity))); } an.forEach(a => a.play()); return worst; });
  check('one has left before the other comes: never both at once', both < 0.02, both);
  await p.getByTestId('shop-brand').hover(); check('under the mouse it goes on, never stuck half way', await p.evaluate(() => [...document.querySelectorAll('.shop-brand > *')].every(x => getComputedStyle(x).animationPlayState === 'running')));
  await p.getByTestId('shop-brand').click(); await p.waitForURL('**/today'); check('pressing it goes to Today, as before', true); return p;
});
/** Only ours, standing still, and not a word or a letter in the shop's place (the owner took those for a fault). */
const oursOnly = (p) => p.evaluate(() => { const e = document.querySelector('.shop-brand'); return !e.classList.contains('turns') && e.children.length === 1 && !e.innerText.trim() && !e.getAnimations({ subtree: true }).length && e.querySelector('img').naturalWidth > 0; });
for (const [label, o] of [['no logo', {}], ['no logo, dark', { theme: 'dark' }], ['no logo, phone', { size: 'phone' }], ['a picture that will not open', { pic: 'missing' }], ['a picture that will not open, tablet', { size: 'tablet', pic: 'missing' }]]) {
  job(label, async () => { const p = await open(o); await p.waitForTimeout(3800); check(`${label}: only ours, standing still, no words`, await oursOnly(p)); await p.locator('.crm-sidebar-brand').screenshot({ path: path.join(shots, `brand-${label.replace(/\W+/g, '-')}.png`) }); return p; });
}
job('slow picture', async () => { const p = await open({ pic: 'square', slow: 3000 }); await p.waitForTimeout(1200); check('while the picture loads: ours, standing still', !(await p.locator('.shop-brand.turns').count()) && (await seen(p))[0] === 1); await turning(p); check('...then they take turns', true); return p; });
job('no answer', async () => { const p = await open({ answer: 503 }); await p.waitForTimeout(3500); check('the server cannot say: ours alone, and no message about it', !(await p.locator('.shop-brand.turns').count()) && !/shop's logo|not load/i.test(await p.locator('body').innerText())); return p; });
job('logo, no name', async () => { const p = await open({ name: null, pic: 'square' }); await turning(p); check('a logo and no name: the logo alone', (await p.locator('.shop-brand-shop img').getAttribute('alt')) === 'Shop logo' && !(await p.locator('.shop-brand-shop b').count())); return p; });
job('less motion', async () => { const p = await open({ pic: 'square', calm: true }); await turning(p); await p.waitForTimeout(400); const a = await seen(p); check('less motion asked for: the shop\'s, standing still', a[0] === 0 && a[1] === 1 && await p.evaluate(() => [...document.querySelectorAll('.shop-brand > *')].every(e => !e.getAnimations().length)), a); return p; });
job('the real answer', async () => {
  const get = (who, h) => fetch(`${API}/api/v1/shop/brand`, { headers: h ?? { Authorization: `Bearer ${TOKEN[who]}` } }).then(async r => [r.status, await r.json()]);
  const [a, b, c] = [await get('owner'), await get('sales'), await get('x', {})];
  check('the server: the shop\'s own name for the owner and for staff, nobody else', a[0] === 200 && !!a[1].data.name && JSON.stringify(a[1].data) === JSON.stringify(b[1].data) && Object.keys(a[1].data).join() === 'name,logoUrl' && c[0] === 401, [a, b[0], c[0]]);
  const p = await open({ real: true }); await p.waitForTimeout(2500); check('...and the menu follows it: a logo only when there is one', !!a[1].data.logoUrl || await oursOnly(p), a[1].data); return p;
});
await open().then(p => p.context().close()); // the first page is slow to build
await Promise.all(Array.from({ length: Number(process.env.AT_ONCE || 3) }, async () => { while (jobs.length) await jobs.shift()(); }));
console.log(`\nRESULT: ${passed} passed | ${failed} failed`);
await Promise.race([browser.close(), new Promise(r => setTimeout(r, 4000))]); process.exit(failed ? 1 : 0);
