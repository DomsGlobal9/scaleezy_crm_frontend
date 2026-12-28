/**
 * Our logo and the shop's own, taking turns in the side menu (the owner, 28 Dec), in a real browser: CRM (4008), the app
 * (5176), Inventory (4016), on the LOCAL databases. Only the logo and the name in the server's answer are changed here.
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { readFileSync } from 'node:fs';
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
// The letters Android phones have (Noto Sans), put in the place of Windows' own: NOTO=<folder with @fontsource/noto-sans-telugu, -devanagari, -tamil, -kannada>.
const NOTO = process.env.NOTO ? ['telugu', 'devanagari', 'tamil', 'kannada'].map(k => { const css = readFileSync(path.join(process.env.NOTO, `noto-sans-${k}/files/noto-sans-${k}-${k}-600-normal.woff2`)).toString('base64'); return `@font-face { font-family: "Nirmala UI"; font-weight: 600; src: url(data:font/woff2;base64,${css}); unicode-range: ${{ telugu: 'U+C00-C7F', devanagari: 'U+900-97F', tamil: 'U+B80-BFF', kannada: 'U+C80-CFF' }[k]}; }`; }).join('\n') : null;
if (!NOTO) console.log('LEFT OUT  Indian names in an Android phone\'s letters: started without NOTO');
const SIZE = { laptop: [1366, 860], tablet: [820, 1180], phone: [390, 844], small: [320, 640] };
const browser = await chromium.launch({ channel: 'msedge', headless: true });

async function open({ size = 'laptop', theme = 'light', pic = null, name = 'Meera Silks & Sarees', calm = false, who = 'owner', real = false, answer = 200, slow = 0, noto = false } = {}) {
  const [width, height] = SIZE[size], touch = size !== 'laptop';
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: touch, isMobile: touch, reducedMotion: calm ? 'reduce' : 'no-preference' });
  await ctx.addCookies([{ name: 'token', value: TOKEN[who], domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
  await ctx.addInitScript(t => { try { localStorage.setItem('crm_theme', t); } catch { /* the default then */ } }, theme);
  if (noto) await ctx.addInitScript(css => { const put = () => { const e = document.createElement('style'); e.textContent = css; document.head.append(e); }; if (document.head) put(); else new MutationObserver((_, o) => { if (document.head) { o.disconnect(); put(); } }).observe(document, { childList: true, subtree: true }); }, NOTO);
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
/** One of the two, held there: the page is told it is hidden, which rests the timer, so a picture never lands in the middle of a turn. */
const hold = async (p, whose) => { await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); await p.waitForTimeout(150); await p.evaluate(async w => { const e = document.querySelector('.shop-brand'); e.classList.toggle('theirs', w === 'shop'); e.getBoundingClientRect(); await Promise.all(e.getAnimations({ subtree: true }).map(a => a.finished.catch(() => {}))); }, whose); await p.waitForTimeout(150); };
/** Nothing outside its place, over the close button, or cut at the side. */
const fits = (p) => p.evaluate(() => {
  const box = document.querySelector('.shop-brand').getBoundingClientRect(), x = document.querySelector('.crm-sidebar-close'), c = x && getComputedStyle(x).display !== 'none' ? x.getBoundingClientRect() : null;
  const bad = [...document.querySelectorAll('.shop-brand-shop > *')].map(e => e.getBoundingClientRect()).filter(r => r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1 || r.width < 10 || r.height < 10);
  // Lines of the name that show even a little: a hidden third line must not show at all.
  const b = document.querySelector('.shop-brand-shop b'), lines = [];
  if (b) { const r = document.createRange(); r.selectNodeContents(b); const h = parseFloat(getComputedStyle(b).lineHeight), top = b.getBoundingClientRect().top; for (const q of r.getClientRects()) { const n = Math.round(((q.top + q.bottom) / 2 - top) / h - 0.5); if (!lines.includes(n)) lines.push(n); } if (b.getBoundingClientRect().height > 2 * h + 1 || b.getBoundingClientRect().height > box.height + 1) bad.push(b); }
  return { bad: bad.length, size: b && getComputedStyle(b).fontSize, lines: lines.length, overClose: !!c && c.left < box.right - 1, sideways: document.documentElement.scrollWidth > innerWidth + 1, img: [...document.querySelectorAll('.shop-brand-shop img')].map(i => Math.round(i.getBoundingClientRect().width)) };
});
// npm run verify:shop-brand-ui -- "Telugu|phone": only those.
const jobs = [], ONLY = process.argv[2] && new RegExp(process.argv[2]);
const job = (name, f) => (!ONLY || ONLY.test(name)) && jobs.push(async () => { let p; try { p = await f(); check(`${name}: no page error`, !p.errs.length, p.errs); } catch (e) { check(name, false, String(e.message).split('\n')[0]); } finally { await p?.context().close(); } });

const LONG = 'Sri Lakshmi Venkateswara Textiles and Handlooms Emporium';
for (const [label, o] of [
  ['wide', { pic: 'wide' }], ['very wide', { pic: 'long' }], ['square', { pic: 'square' }], ['tall', { pic: 'tall' }], ['a long name and a logo', { name: LONG, pic: 'square' }],
  ['sign, short', { name: 'SPHL' }], ['sign, middle', { name: 'Meera Silks' }], ['sign, long', {}], ['sign, very long', { name: LONG }], ['sign, wide letters', { name: 'WOMMWW' }], ['sign, thirteen wide', { name: 'MOMMAWWW MAMW' }], ['sign, one long word', { name: 'Kanchipuramsilkhouseandsons' }],
  ['sign, MEERA SAREES', { name: 'MEERA SAREES' }], ['sign, WOMEN FASHION', { name: 'WOMEN FASHION' }], ['sign, WMWMWM', { name: 'WMWMWM' }], ['sign, SRI V', { name: 'SRI VENKATESWARA TEXTILES' }],
  ['sign in Telugu, two letters', { name: 'శ్రీ' }], ['sign in Hindi, one', { name: 'श्री' }], ['sign in Kannada, short', { name: 'ಲಕ್ಷ್ಮಿ' }],
  ...(NOTO ? [['శ్రీ'], ['లక్ష్మి శారీస్'], ['శ్రీ లక్ష్మి శారీస్ విజయవాడ'], ['श्री'], ['श्री लक्ष्मी साड़ी केंद्र'], ['ಲಕ್ಷ್ಮಿ'], ['ஸ்ரீ லட்சுமி சேலைகள்'], ['శ్రీ లక్ష్మి శారీస్ అండ్ సిల్క్స్'], ['ಶ್ರೀ ಲಕ್ಷ್ಮಿ ಸಿಲ್ಕ್ಸ್'], ['ಸಿಲ್ಕ್ಸ್']].map(([n], i) => [`sign on an Android, ${i + 1}`, { name: n, size: 'phone', noto: true }]) : []),
  ['sign in Telugu, two lines', { name: 'శ్రీ లక్ష్మి శారీస్ అండ్ సిల్క్స్' }], ['sign in Kannada, silks', { name: 'ಶ್ರೀ ಲಕ್ಷ್ಮಿ ಸಿಲ್ಕ್ಸ್' }], ['sign in Kannada, one word', { name: 'ಸಿಲ್ಕ್ಸ್' }], ['sign in Hindi, two lines', { name: 'श्री लक्ष्मी साड़ी और सिल्क केंद्र' }],
  ['sign, dark', { name: 'SPHL', theme: 'dark' }], ['sign, dark long', { theme: 'dark' }], ['sign, tablet', { size: 'tablet', name: 'Meera Silks' }], ['sign, phone', { size: 'phone', name: 'SPHL' }], ['sign, small phone', { size: 'small', name: LONG }], ['sign, picture will not open', { pic: 'missing' }],
  ['sign in Telugu, short', { name: 'శ్రీజ' }], ['sign in Telugu, middle', { name: 'లక్ష్మి శారీ' }], ['sign in Telugu, long', { name: 'శ్రీ లక్ష్మి శారీస్ విజయవాడ' }], ['sign in Hindi, short', { name: 'श्रीजी' }], ['sign in Tamil, long', { name: 'ஸ்ரீ லட்சுமி புடவை கடை' }], ['sign in Kannada, middle', { name: 'ಶ್ರೀ ಲಕ್ಷ್ಮಿ' }],
  ['a name in Telugu', { pic: 'square', name: 'శ్రీ లక్ష్మి శారీస్' }], ['a name in Hindi', { pic: 'square', name: 'श्री लक्ष्मी साड़ी केंद्र' }], ['a name in Tamil', { pic: 'square', name: 'ஸ்ரீ லட்சுமி புடவை கடை' }], ['one long word', { pic: 'square', name: 'Kanchipuramsilkhouseandsons' }], ['square, dark', { pic: 'square', theme: 'dark' }], ['wide, dark', { pic: 'wide', theme: 'dark' }], 
  ['tablet', { size: 'tablet', pic: 'square' }], ['phone', { size: 'phone', pic: 'square' }], ['phone, wide', { size: 'phone', pic: 'wide' }], ['small phone, long name', { size: 'small', pic: 'square', name: LONG }], ['salesperson', { who: 'sales', pic: 'square' }]
]) job(label, async () => {
  const p = await open(o); await turning(p); await hold(p, 'shop'); const f = await fits(p), v = await seen(p);
  check(`${label}: the shop's stands alone and fits`, !f.bad && !f.overClose && !f.sideways && v[0] === 0 && v[1] === 1, { f, v });
  // The letters themselves, drawn with room to spare, against what the menu shows: no sign of any script is cut off.
  if (/Telugu|Hindi|Tamil|Kannada|^sign/.test(label) && !/dark|very long|small phone/.test(label)) {
    // The whole head of the menu, not the name alone: a tail may hang a little out of its line and still be seen.
    const head = await p.locator('.crm-sidebar-brand').boundingBox(), as = () => p.screenshot({ animations: 'allow', clip: head });
    const ink = async (png) => p.evaluate(async src => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k] < 128) n++; return n; }, `data:image/png;base64,${png.toString('base64')}`);
    await p.addStyleTag({ content: '.shop-brand-shop img { visibility: hidden; } .shop-brand-shop b { color: #000 !important; }' }); const shown = await ink(await as());
    const text = await p.evaluate(() => { const b = document.querySelector('.shop-brand-shop b'), c = getComputedStyle(b); return b.getBoundingClientRect().width - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight); });
    await p.addStyleTag({ content: `.shop-brand, .shop-brand-shop b { overflow: visible !important; } .shop-brand-shop b { box-sizing: content-box !important; width: ${text}px !important; max-width: none !important; flex-shrink: 0; padding: 14px !important; margin: -14px !important; }` });
    const whole = await ink(await as()); check(`${label}: no part of a letter is cut`, shown > 100 && Math.abs(whole - shown) <= 3, { shown, whole });
    await p.evaluate(() => { document.head.lastElementChild.remove(); document.head.lastElementChild.remove(); });
  }
  if (/^sign.*(SRI V|MEERA|WOMEN|WMW|one long|, middle|, short)/.test(label)) check(`${label}: the whole name is there, no dots`, await p.evaluate(() => { const b = document.querySelector('.shop-brand-shop b'); return b.scrollHeight <= b.clientHeight + 1 && b.scrollWidth <= b.clientWidth + 1; }));
  await p.locator('.crm-sidebar-brand').screenshot({ path: path.join(shots, `brand-${label.replace(/\W+/g, '-')}.png`) });
  await hold(p, 'ours'); const w = await seen(p); check(`${label}: ours in its turn`, w[0] === 1 && w[1] === 0, w); return p;
});
job('time', async () => {
  const p = await open({ pic: 'square' }); await turning(p);
  const log = await p.evaluate(() => new Promise(done => { const e = document.querySelector('.shop-brand'), out = []; let last = ''; const t0 = performance.now(); const id = setInterval(() => { const [a, b] = [...e.children].map(x => +getComputedStyle(x).opacity), now = a > 0.9 ? 'ours' : b > 0.9 ? 'shop' : last; if (now !== last) { out.push([now, Math.round(performance.now() - t0)]); last = now; } if (performance.now() - t0 > 13_500) { clearInterval(id); done(out); } }, 40); }));
  const gaps = log.slice(2).map((x, i) => x[1] - log[i + 1][1]);
  check('on the real clock: ours first, then turns of 3 seconds', log.map(x => x[0]).join().startsWith('ours,shop,ours,shop') && gaps.every(g => g > 2600 && g < 3400), { log, gaps });
  const both = await p.evaluate(() => new Promise(done => { const all = [...document.querySelectorAll('.shop-brand > *')], t0 = performance.now(); let worst = 0, n = 0; const look = () => { worst = Math.max(worst, Math.min(...all.map(x => +getComputedStyle(x).opacity))); n += 1; if (performance.now() - t0 < 6500) requestAnimationFrame(look); else done({ worst, n }); }; look(); }));
  check('one has left before the other comes: never both at once', both.worst < 0.02 && both.n > 60, both);
  const rests = () => p.evaluate(() => new Promise(done => { const e = document.querySelector('.shop-brand'); let n = 0; const o = new MutationObserver(() => { n += 1; }); o.observe(e, { attributes: true }); setTimeout(() => { o.disconnect(); done(n); }, 6500); }));
  await p.getByTestId('shop-brand').hover(); check('under the mouse it goes on', (await rests()) >= 1);
  check('nothing moves between two turns', await p.evaluate(() => new Promise(done => { const e = document.querySelector('.shop-brand'), o = new MutationObserver(() => { o.disconnect(); setTimeout(() => done(!e.getAnimations({ subtree: true }).length), 1200); }); o.observe(e, { attributes: true }); })));
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  check('it rests while the page is hidden', (await rests()) === 0);
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  check('...and goes on when it is seen again', (await rests()) >= 1);
  await p.getByTestId('shop-brand').click(); await p.waitForURL('**/today'); check('pressing it goes to Today, as before', true); return p;
});
/** Only ours, standing still. */
const oursOnly = (p) => p.evaluate(() => { const e = document.querySelector('.shop-brand'); return !e.classList.contains('turns') && e.children.length === 1 && !e.innerText.trim() && !e.getAnimations({ subtree: true }).length && e.querySelector('img').naturalWidth > 0; });
job('the lettering', async () => {
  const p = await open({}); await turning(p); await p.evaluate(() => document.fonts.ready);
  const f = await p.evaluate(() => ({ loaded: [...document.fonts].filter(x => /Fraunces/.test(x.family) && x.status === 'loaded').length, from: performance.getEntriesByType('resource').map(e => e.name).filter(n => /fraunces/i.test(n) && /woff/.test(n)), box: document.querySelectorAll('.shop-brand-letters').length }));
  check('no logo: the name in the shop-sign lettering, from our own site, no letter box', f.loaded === 1 && f.from.length === 1 && f.from[0].startsWith(APP) && !f.box, f); return p;
});
job('neither', async () => { const p = await open({ name: null }); await p.waitForTimeout(3800); check('no name and no logo: only ours, standing still', await oursOnly(p)); return p; });
job('no answer', async () => { const p = await open({ answer: 503 }); await p.waitForTimeout(3800); check('no answer: only ours, standing still', await oursOnly(p)); return p; });
job('slow picture', async () => { const p = await open({ pic: 'square', slow: 3000 }); await p.waitForTimeout(1200); check('while the picture loads: ours, standing still', !(await p.locator('.shop-brand.turns').count()) && (await seen(p))[0] === 1); await turning(p); check('...then they take turns', true); return p; });
job('no answer', async () => { const p = await open({ answer: 503 }); await p.waitForTimeout(3500); check('the server cannot say: ours alone, and no message about it', !(await p.locator('.shop-brand.turns').count()) && !/shop's logo|not load/i.test(await p.locator('body').innerText())); return p; });
job('logo, no name', async () => { const p = await open({ name: null, pic: 'square' }); await turning(p); check('a logo and no name: the logo alone', (await p.locator('.shop-brand-shop img').getAttribute('alt')) === 'Shop logo' && !(await p.locator('.shop-brand-shop b').count())); return p; });
job('less motion', async () => { const p = await open({ pic: 'square', calm: true }); await turning(p); await p.waitForTimeout(400); const a = await seen(p); check('less motion asked for: the shop\'s, standing still', a[0] === 0 && a[1] === 1 && await p.evaluate(() => [...document.querySelectorAll('.shop-brand > *')].every(e => !e.getAnimations().length)), a); return p; });
job('the real answer', async () => {
  const get = (who, h) => fetch(`${API}/api/v1/shop/brand`, { headers: h ?? { Authorization: `Bearer ${TOKEN[who]}` } }).then(async r => [r.status, await r.json()]);
  const [a, b, c] = [await get('owner'), await get('sales'), await get('x', {})];
  check('the server: the shop\'s own name for the owner and for staff, nobody else', a[0] === 200 && !!a[1].data.name && JSON.stringify(a[1].data) === JSON.stringify(b[1].data) && Object.keys(a[1].data).join() === 'name,logoUrl' && c[0] === 401, [a, b[0], c[0]]);
  const p = await open({ real: true }); await turning(p); check('...and the menu shows it', !!a[1].data.logoUrl || (await p.locator('.shop-brand-shop.sign').textContent()) === a[1].data.name, a[1].data); return p;
});
await open().then(p => p.context().close()); // the first page is slow to build
await Promise.all(Array.from({ length: Number(process.env.AT_ONCE || 3) }, async () => { while (jobs.length) await jobs.shift()(); }));
console.log(`\nRESULT: ${passed} passed | ${failed} failed`);
await Promise.race([browser.close(), new Promise(r => setTimeout(r, 4000))]); process.exit(failed ? 1 : 0);
