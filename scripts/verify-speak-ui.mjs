/**
 * Speak to Ezy (approved drawing mockups/speak-to-ezy.html, 28 Dec), in a real browser whose microphone "hears" a sound
 * file: CRM (4008, started with AI_URL=http://127.0.0.1:4092 SPEECH_URL=http://127.0.0.1:4094), the app (5176), the
 * stand-in AI (4092) and the stand-in speech service (4094), on the LOCAL databases. Sounds: made here with ffmpeg, or
 * a folder of the trial's recordings in SOUNDS (te-03-shruti.wav, en-02-neerja.wav).
 *
 *   node scripts/verify-speak-ui.mjs            what it does
 *   node scripts/verify-speak-ui.mjs worst      impatient fingers, a phone in a pocket, slow answers, strange words, the switch
 *   node scripts/verify-speak-ui.mjs sizes      every step on seven sizes, light and dark: nothing covered, cut or too small
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = 'http://localhost:5176', API = 'http://localhost:4008/api/v1', AI = 'http://127.0.0.1:4092', EARS = 'http://127.0.0.1:4094';
const here = path.dirname(fileURLToPath(import.meta.url)), shots = path.join(here, 'screenshots'), backend = path.resolve(here, '..', '..', 'backend');
let passed = 0, failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : `  -- ${JSON.stringify(detail)?.slice(0, 600)}`}`); if (ok) passed += 1; else failed += 1; };
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const TOKEN = Object.fromEntries(['owner', 'sales'].map(w => [w, execFileSync('npm', ['run', '--silent', 'login:test', '--', w], { cwd: backend, encoding: 'utf8', shell: true }).trim()]));
const api = async (method, p, body) => (await fetch(API + p, { method, headers: { Authorization: `Bearer ${TOKEN.owner}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })).json();
const post = (at, p, body) => fetch(`${at}/_stub/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });
const say = (words) => post(EARS, 'say', words), mode = (m) => post(EARS, 'mode', { mode: m });

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'speak-'));
const sound = (name, filter) => { const f = path.join(dir, `${name}.wav`); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', filter, '-ar', '48000', '-ac', '1', f]); return f; };
// A voice-like sound that comes and goes for two seconds, then the shop's own hum. And the hum alone.
const HUM = 'anoisesrc=color=brown:amplitude=0.01:duration=30';
const talk = process.env.SOUNDS ? path.join(process.env.SOUNDS, 'te-03-shruti.wav') : sound('talk', `aevalsrc='if(lt(t,2.4),0.4*sin(2*PI*180*t)*abs(sin(2*PI*2*t)),0)+0.004*random(0)':d=30`);
const quiet = sound('quiet', HUM), endless = sound('endless', `aevalsrc='0.4*sin(2*PI*180*t)*abs(sin(2*PI*2*t))+0.004*random(0)':d=30`);

const launch = (file, ask = false) => chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true, args: ['--use-fake-device-for-media-stream', ...(ask ? [] : ['--use-fake-ui-for-media-stream']), `--use-file-for-fake-audio-capture=${file}%noloop`] });
async function as(browser, { who = 'owner', width = 1280, height = 860, touch = false, theme = 'light', lang = null, init } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  await ctx.addCookies([{ name: 'token', value: TOKEN[who], domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
  await ctx.addInitScript(({ theme }) => {
    localStorage.setItem('crm_theme', theme);
    // Every microphone ever opened, to see that each is let go.
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.mics = [];
    navigator.mediaDevices.getUserMedia = async (c) => { const s = await real(c); window.mics.push(...s.getTracks()); return s; };
    // What is sent: the browser's own list of requests does not show a recording.
    const send = XMLHttpRequest.prototype.send; XMLHttpRequest.prototype.send = function (b) { if (b instanceof Blob) window.sent = b; return send.call(this, b); };
  }, { theme });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage(); page.setDefaultTimeout(15_000);
  page.on('pageerror', e => check(`no page error (${e.message})`, false));
  const asked = []; page.on('request', r => { if (/\/customers\?/.test(r.url())) asked.push(new URL(r.url()).searchParams.get('q')); });
  await page.goto(`${APP}/customers`);
  if (lang) { await page.waitForFunction(() => !!document.querySelector('[data-testid=speak-mic]')); await page.getByTestId('speak-mic').click(); await page.getByTestId('speak-lang-' + lang).waitFor(); }
  return { ctx, page, asked, mic: page.getByTestId('speak-mic'), ezy: page.getByTestId('ezy-speak'), box: page.getByRole('searchbox', { name: 'Search customers' }) };
}
/** A browser with a microphone can be slow to close on a busy computer: not waited for longer than this. */
const shut = (b) => Promise.race([b.close(), wait(4000)]);
const off = (page) => page.evaluate(() => window.mics.length > 0 && window.mics.every(t => t.readyState === 'ended'));
const shot = (page, name) => page.screenshot({ path: path.join(shots, `speak-${name}.png`) });

/** One person, from the first time to the customers found. */
async function theWay() {
  const b = await launch(talk), { page: p, mic, ezy, box, asked } = await as(b);
  let sent = null; p.on('request', r => { if (r.url().includes('/ezy/hear')) sent = { url: r.url(), type: r.headers()['content-type'] }; });
  await mic.click(); await p.getByTestId('speak-lang-te').waitFor();
  check('the first time it asks which language', (await ezy.innerText()).includes('Which language will you speak?') && await p.evaluate(() => window.mics.length === 0));
  await p.getByTestId('speak-lang-te').click(); await p.getByTestId('speak-stop').waitFor(); const t0 = Date.now();
  check('listening, with an example in that language', /Listening/.test(await ezy.innerText()) && /కన్నా ఎక్కువ/.test(await ezy.innerText()) && (await mic.getAttribute('aria-label')) === 'Stop listening');
  const loud = await p.evaluate(async () => { let most = 0; for (let i = 0; i < 30; i++) { most = Math.max(most, Number(document.querySelector('.es-wave')?.style.getPropertyValue('--loud') || 0)); await new Promise(r => setTimeout(r, 60)); } return most; });
  check('the bars follow the voice', loud > 0.15, loud); await shot(p, 'hear');
  await p.getByTestId('speak-words').waitFor({ timeout: 14_000 }); const took = Date.now() - t0;
  check('it stops by itself when they go quiet, before the 15 seconds', took > 3000 && took < 9500, took);
  check('and lets the microphone go', await off(p));
  const words = p.getByTestId('speak-words');
  check('the words stand in the box, the shop’s own spelling', (await words.inputValue()) === '15,000 పైన Indigo కొన్నవాళ్ళు ఎవరు', await words.inputValue());
  check('what was written differently is said', /Heard “ఇండికో”, written as Indigo/.test(await p.getByTestId('speak-fix').innerText()));
  sent.body = Buffer.from(await p.evaluate(async () => [...new Uint8Array(await window.sent.arrayBuffer())]));
  check('a real recording went: Telugu, small, the browser’s own kind', /lang=te/.test(sent.url) && /^audio\/webm/.test(sent.type) && sent.body.length > 4000 && sent.body.length < 120_000, sent && { t: sent.type, n: sent.body.length });
  const file = path.join(dir, 'sent.webm'); fs.writeFileSync(file, sent.body);
  const len = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', file, '-f', 's16le', '-ar', '16000', '-ac', '1', '-'], { maxBuffer: 1e8 }), pcm = new Int16Array(len.buffer, len.byteOffset, len.length >> 1);
  check('with the voice in it', pcm.length / 16000 > 2 && pcm.reduce((m, v) => Math.max(m, Math.abs(v)), 0) > 2000, pcm.length / 16000);
  await shot(p, 'check'); await wait(700);
  check('nothing is searched before they press', asked.every(q => !q), asked);
  await p.getByRole('button', { name: 'Put back' }).click();
  check('Put back: the word as heard, and the line goes', (await words.inputValue()).includes('ఇండికో') && !(await p.getByTestId('speak-fix').count()));

  // Said again, in English; the language is remembered, and can be changed while listening.
  await say({ en: 'Customers who have not come for two months and spent over one thousand.' });
  await p.getByTestId('speak-again').click(); await p.getByTestId('speak-stop').waitFor(); await p.getByTestId('speak-seg-en').click();
  check('changed while listening: the same recording, the new example', /Silk customers who spent over/.test(await ezy.innerText()) && await p.evaluate(() => window.mics.length === 2));
  await wait(400); await p.getByTestId('speak-stop').click(); await words.waitFor();
  check('Stop writes it down at once, in the language chosen last', (await words.inputValue()) === 'Customers who have not come for two months and spent over 1,000.' && /lang=en/.test(sent.url), await words.inputValue());
  check('the button to press next has the focus', await p.getByTestId('speak-find').evaluate(e => e === document.activeElement));
  await words.fill('Customers who have not come for 2 months and spent over 2,000'); await p.getByTestId('speak-find').click();
  await p.getByTestId('filters-on').waitFor(); const on = await p.getByTestId('filters-on').innerText();
  check('Find customers: today’s filters, from the words as they changed them', /2,000/.test(on) && !/1,000/.test(on), on);
  check('the box is empty again and the words are shown under it', (await box.inputValue()) === '' && /2 months/.test(await p.getByTestId('ezy-search').innerText()) && !(await ezy.count())); await shot(p, 'found');

  // A name is looked for as a name.
  await say({ en: 'Lakshmi.' }); await p.reload(); await mic.click(); await p.getByTestId('speak-stop').waitFor();
  check('after a reload the language is remembered', /Silk customers/.test(await ezy.innerText()));
  await wait(300); await mic.click(); await words.waitFor(); await words.press('Enter'); await p.waitForURL(/q=Lakshmi(&|$)/);
  check('one word is a name: the search as always', (await box.inputValue()) === 'Lakshmi' && !(await p.getByTestId('ezy-search').count()));
  await shut(b);
}

/** Telugu needs the AI: the words go to it as they stand in the box. */
async function theAi() {
  const b = await launch(talk), { page: p, mic } = await as(b, { who: 'sales', touch: true, width: 390, height: 844 });
  await mic.click(); await p.getByTestId('speak-lang-hi').click(); await p.getByTestId('speak-stop').waitFor(); await wait(300); await p.getByTestId('speak-stop').click();
  await p.getByTestId('speak-words').waitFor(); await p.getByTestId('speak-find').click();
  await p.getByTestId('filters-on').waitFor({ timeout: 25_000 }); const on = await p.getByTestId('filters-on').innerText();
  check('Hindi, a salesperson’s phone: through the AI to the filters', /20,000/.test(on), on);
  await shut(b);
}

async function stopping() {
  const b = await launch(talk), { page: p, mic, ezy, box } = await as(b, { lang: 'te' });
  await p.getByTestId('speak-cancel').click(); check('Cancel before speaking: as if nothing happened', !(await ezy.count()) && await p.evaluate(() => window.mics.length === 0));
  const start = async () => { if (!(await ezy.count())) await mic.click(); if (await p.getByTestId('speak-lang-te').count()) await p.getByTestId('speak-lang-te').click(); await p.getByTestId('speak-stop').waitFor(); await wait(250); };
  let sent = 0; p.on('request', r => { if (r.url().includes('/ezy/hear')) sent += 1; });
  await start(); await p.getByTestId('speak-cancel').click(); await wait(400); check('Cancel while listening: the microphone goes off and nothing is sent', !(await ezy.count()) && await off(p) && sent === 0, sent);
  await start(); await p.keyboard.press('Escape'); await wait(400); check('Escape does the same', !(await ezy.count()) && await off(p) && sent === 0);
  await start(); await box.fill('Meena'); await wait(900); check('typing instead: listening stops, the typed name is searched', !(await ezy.count()) && await off(p) && sent === 0 && /q=Meena/.test(p.url()));
  await box.fill(''); await wait(500); await start(); await p.evaluate(() => { history.pushState({}, '', '/today'); dispatchEvent(new PopStateEvent('popstate')); }); await wait(600);
  check('another page opened: the microphone goes off', await off(p) && sent === 0, p.url());
  await shut(b);
}

async function noSound() {
  const b = await launch(quiet), { page: p, mic, ezy } = await as(b, { lang: 'hi' });
  await p.route('**/ezy/hear*', r => r.fulfill({ json: { success: true, data: { text: '', changes: [], also: [], asks: false } } }));
  await p.getByTestId('speak-lang-hi').click(); await p.getByTestId('speak-stop').waitFor(); const t0 = Date.now();
  await p.getByTestId('speak-again').waitFor({ timeout: 14_000 }); const took = Date.now() - t0;
  check('nobody speaks: it gives up after eight seconds and says so', took > 7000 && took < 10_500 && /did not hear anything/.test(await ezy.innerText()), { took, t: await ezy.innerText() });
  await p.unroute('**/ezy/hear*'); await p.route('**/ezy/hear*', r => r.fulfill({ status: 503, json: { success: false, message: 'I cannot listen just now. Please type it instead.' } }));
  await p.getByTestId('speak-again').click(); await p.getByTestId('speak-stop').waitFor(); await wait(300); await p.getByTestId('speak-stop').click(); await p.getByTestId('speak-close').waitFor();
  check('the speech service off: plain words, Ezy rests', /cannot listen just now/.test(await ezy.innerText()) && (await ezy.getAttribute('data-mood')) === 'sleep' && !(await p.getByTestId('speak-again').count()));
  await p.getByTestId('speak-close').click();
  await p.unroute('**/ezy/hear*'); await p.route('**/ezy/hear*', r => r.abort()); await mic.click(); await p.getByTestId('speak-stop').waitFor(); await wait(300); await p.getByTestId('speak-stop').click(); await p.getByTestId('speak-close').waitFor();
  check('no internet: the same, and no error of the browser’s', /cannot listen just now/.test(await ezy.innerText())); await p.getByTestId('speak-close').click();
  await p.unroute('**/ezy/hear*'); await p.route('**/ezy/hear*', async r => { await wait(2500); await r.fulfill({ json: { success: true, data: { text: 'too late', changes: [], asks: false } } }).catch(() => {}); });
  await mic.click(); await p.getByTestId('speak-stop').waitFor(); await wait(300); await p.getByTestId('speak-stop').click(); await p.getByText('Writing down what you said').waitFor(); await p.getByTestId('speak-cancel').click(); await wait(2800);
  check('cancelled while writing: a late answer changes nothing', !(await ezy.count()) && !(await p.getByTestId('speak-words').count()));
  await shut(b);
}

async function endlessTalk() {
  const b = await launch(endless), { page: p } = await as(b, { lang: 'te' });
  await p.getByTestId('speak-lang-te').click(); await p.getByTestId('speak-stop').waitFor(); const t0 = Date.now();
  await p.getByTestId('speak-words').waitFor({ timeout: 20_000 }); const took = Date.now() - t0;
  check('somebody who does not stop: 15 seconds at most', took > 14_000 && took < 17_500, took); await shut(b);
}

async function refused() {
  const b = await launch(talk, true), { page: p, ezy } = await as(b, { lang: 'en' });
  await p.getByTestId('speak-lang-en').click(); await p.getByTestId('speak-again').waitFor();
  check('the microphone not allowed: how to allow it, and Try again', /Tap the lock next to the web address, allow Microphone/.test(await ezy.innerText()) && (await p.getByTestId('speak-again').innerText()) === 'Try again', await ezy.innerText());
  await p.context().close();
  const none = await as(b, { lang: 'en', init: () => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('x', 'NotFoundError'); }; } });
  await none.page.getByTestId('speak-lang-en').click(); await none.page.getByTestId('speak-close').waitFor();
  check('no microphone at all', /No microphone was found/.test(await none.ezy.innerText()) && !(await none.page.getByTestId('speak-again').count())); await none.ctx.close();
  const old = await as(b, { init: () => { delete window.MediaRecorder; } }); await old.page.getByTestId('customer-row').first().waitFor().catch(() => {}); await wait(600);
  check('a browser that cannot record: no microphone shown, typing as always', !(await old.mic.count()) && await old.box.isVisible()); await shut(b);
}

/** Worst cases (28 Dec): impatient fingers, a phone in a pocket, a slow answer, a name, strange words, the owner's switch. */
async function worst() {
  const b = await launch(talk), { page: p, ctx, mic, ezy, box, asked } = await as(b, { lang: 'te' }), words = p.getByTestId('speak-words');
  let next = { text: 'silk', changes: [], also: [], asks: true }, status = 200, delay = 0, calls = 0, toEzy = 0;
  p.on('request', r => { if (r.url().includes('/ezy/search')) toEzy += 1; });
  await p.route('**/ezy/hear*', async r => { calls += 1; const n = next, st = status; await wait(delay); await r.fulfill(st === 200 ? { json: { success: true, data: n } } : { status: st, json: { success: false, message: n } }).catch(() => {}); });
  const speakOnce = async () => { if (await p.getByTestId('speak-lang-te').count()) await p.getByTestId('speak-lang-te').click(); else await mic.click(); await p.getByTestId('speak-stop').waitFor(); await wait(250); await p.getByTestId('speak-stop').click(); };
  await p.getByTestId('speak-lang-te').click(); await p.getByTestId('speak-cancel').click(); await wait(300);
  for (let i = 0; i < 9; i++) await mic.click({ delay: 0 }); await wait(1500);
  check('the microphone pressed nine times quickly: one microphone at most, nothing stuck', await p.evaluate(() => window.mics.filter(t => t.readyState === 'live').length) <= 1); if (await ezy.count()) await p.keyboard.press('Escape'); await wait(400);
  check('...and it is off after Escape', await off(p) && !(await ezy.count())); calls = 0;

  await mic.click(); await p.getByTestId('speak-stop').waitFor();
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await wait(500);
  check('the phone locked, or another app opened, while listening: the microphone goes off, nothing is sent', await off(p) && calls === 0 && !(await ezy.count()), calls);
  await mic.click(); await wait(1200); check('allowed only after they had left for another app: not started behind their back', await off(p) && calls === 0 && !(await ezy.count()));
  await p.evaluate(() => { delete document.hidden; });

  await mic.click(); await p.getByTestId('speak-stop').waitFor(); await wait(300); await p.evaluate(() => { const t = window.mics.at(-1); t.stop(); t.dispatchEvent(new Event('ended')); });
  await words.waitFor(); check('a phone call takes the microphone: what was said so far is used', calls === 1); await p.keyboard.press('Escape');

  next = { text: 'Lakshmi', changes: [{ heard: 'లక్ష్మి', written: 'Lakshmi' }], also: ['Laxmi'], asks: false }; await speakOnce(); await words.waitFor();
  check('a name with two spellings: both are offered', /Heard “లక్ష్మి”, written as Lakshmi/.test(await ezy.innerText()) && /Use Laxmi/.test(await p.getByTestId('speak-also').innerText())); await shot(p, 'also');
  await p.getByRole('button', { name: 'Use Laxmi' }).click(); check('the other one taken, the first still there', (await words.inputValue()) === 'Laxmi' && /Use Lakshmi/.test(await p.getByTestId('speak-also').innerText()) && /written as Laxmi/.test(await ezy.innerText()));
  await p.getByTestId('speak-find').click(); await p.waitForURL(/q=Laxmi/); check('and searched as a name', !(await p.getByTestId('ezy-search').count()));
  next = { text: 'Lakshmi Narayana Rao', changes: [], also: [], asks: false }; await speakOnce(); await words.waitFor(); await p.getByTestId('speak-find').click(); await p.waitForURL(/q=Lakshmi(\+|%20)Narayana/);
  await wait(400); check('a name of three words is searched as a name; Ezy is only offered', toEzy === 0, toEzy);

  // What the real service heard for "twenty thousand" in a very loud shop.
  const numbers = p.getByTestId('speak-numbers');
  next = { text: '200 కన్నా ఎక్కువ స్పెండ్ చేసిన Silk Saree కస్టమర్స్.', changes: [{ heard: 'సెల్క్', written: 'Silk' }], also: [], asks: true }; await speakOnce(); await words.waitFor();
  check('an amount heard wrongly is shown large, and doubted', /Amount: ₹200/.test(await numbers.innerText()) && /small amount. Is it right/.test(await numbers.innerText())); await shot(p, 'small-amount');
  await words.fill('20,000 కన్నా ఎక్కువ స్పెండ్ చేసిన Silk Saree కస్టమర్స్'); check('put right by hand: the new amount shows at once, no doubt', /₹20,000/.test(await numbers.innerText()) && !/Is it right/.test(await numbers.innerText())); await p.keyboard.press('Escape');
  next = { text: '20 నెలల కన్నా ఎక్కువ స్పెండ్ చేసిన Silk Saree కస్టమర్స్.', changes: [], also: [], asks: true }; await speakOnce(); await words.waitFor(); check('"20 months" for an amount is shown as a time, and doubted', /Time: 20 months/.test(await numbers.innerText()) && /long time. Is it right/.test(await numbers.innerText())); await p.keyboard.press('Escape');

  next = { text: '$& costs $1 <b>x</b> Zari', changes: [{ heard: "$' <img src=x onerror=alert(1)>", written: 'Zari' }], also: [], asks: true }; await speakOnce(); await words.waitFor(); await p.getByRole('button', { name: /Put back/ }).click();
  check('strange signs are only text, also when put back', (await words.inputValue()) === "$& costs $1 <b>x</b> $' <img src=x onerror=alert(1)>" && !(await p.locator('.crm-search img, .es-fix img').count()), await words.inputValue());
  await words.fill('  '); check('nothing left in the box: Find customers cannot be pressed', await p.getByTestId('speak-find').isDisabled()); await words.press('Enter'); check('...nor with Enter', await words.isVisible()); await p.keyboard.press('Escape');
  const long = 'Vijayawada silk '.repeat(18).trim(); next = { text: long, changes: [], also: [], asks: true }; await speakOnce(); await words.waitFor();
  const fits = await words.evaluate(t => t.scrollHeight <= t.clientHeight + 3 && document.documentElement.scrollWidth <= innerWidth); check('a very long sentence: every word is seen, the page does not widen', fits); await p.keyboard.press('Escape');

  status = 429; next = 'That is a lot at once. Please wait a moment, or type it.'; await speakOnce(); await p.getByTestId('speak-again').waitFor(); check('too often: said, and it can be tried again', /wait a moment/.test(await ezy.innerText()));
  status = 200; next = { text: 'second time', changes: [], also: [], asks: true }; await p.getByTestId('speak-again').click(); await p.getByTestId('speak-stop').waitFor(); await wait(250); await p.getByTestId('speak-stop').click(); await words.waitFor(); check('...and then it works', (await words.inputValue()) === 'second time'); await p.keyboard.press('Escape');
  delay = 2500; next = { text: 'old words', changes: [], also: [], asks: true }; await speakOnce(); await wait(200); await p.getByTestId('speak-cancel').click(); delay = 0; next = { text: 'new words', changes: [], also: [], asks: true }; await speakOnce(); await words.waitFor(); await wait(2700);
  check('cancelled and spoken again: the late first answer does not replace the second', (await words.inputValue()) === 'new words', await words.inputValue()); await p.keyboard.press('Escape');
  await ctx.setOffline(true); await p.unroute('**/ezy/hear*'); await speakOnce(); await p.getByTestId('speak-close').waitFor(); check('no internet at all: plain words, and typing still works', /type it instead/.test(await ezy.innerText())); await p.getByTestId('speak-close').click(); await ctx.setOffline(false); await box.fill('Test'); check('...typing', (await box.inputValue()) === 'Test'); await box.fill('');
  check('nothing was searched that nobody asked for', asked.every(q => !q || /Laxmi|Lakshmi Narayana Rao|Test/.test(q)), asked); await shut(b);
}

/** The owner's switch goes off while somebody on another phone is speaking. Alone, because the switch is the whole shop's. */
async function switchedOff() {
  const b = await launch(endless), { page: p, mic, ezy } = await as(b, { who: 'sales', lang: 'te' }); let sent = 0; p.on('request', r => { if (r.url().includes('/ezy/hear')) sent += 1; });
  await p.getByTestId('speak-lang-te').click(); await p.getByTestId('speak-stop').waitFor(); await api('PUT', '/ezy/switches', { which: 'voice', on: false });
  await mic.waitFor({ state: 'detached', timeout: 6000 }).catch(() => {}); await wait(400);
  check('the owner switches it off while somebody is speaking: the microphone goes off with it', !(await ezy.count()) && await off(p) && sent === 0, { box: await ezy.count(), off: await off(p), sent });
  await api('PUT', '/ezy/switches', { which: 'voice', on: true }); await shut(b);
}

async function theSwitch(b) {
  const { page: p, ctx, mic } = await as(b); await p.goto(`${APP}/ezy`); await p.getByTestId('voice-switch').waitFor();
  const row = p.locator('.ez-sw', { has: p.getByTestId('voice-switch') });
  check('all off: Speak to Ezy waits for the search, and says so', await p.getByTestId('voice-switch').isDisabled() && /Switch on “Search in your own words” first/.test(await row.innerText()));
  check('what it is, where, and whose models', /Telugu, Hindi or English, on the Customers page/.test(await row.innerText()) && /is not kept/.test(await row.innerText()) && /Koyal by Adalat AI and Parakeet by NVIDIA/.test(await row.innerText()));
  await p.getByTestId('search-switch').click(); await p.locator('[data-testid=search-switch][aria-checked=true]').waitFor();
  const c = await as(b); await c.box.waitFor(); await wait(900); check('the search on, speaking off: no microphone', !(await c.mic.count()) && (await c.box.getAttribute('placeholder')) === 'Name, phone, or ask Ezy');
  await p.getByTestId('voice-switch').click(); await p.locator('[data-testid=voice-switch][aria-checked=true]').waitFor(); await row.scrollIntoViewIfNeeded(); await shot(p, 'switch');
  await p.goto(`${APP}/customers`); await mic.waitFor(); check('switched on: the microphone is there', true);
  for (const l of ['hi', 'te', 'ta', 'kn', 'en']) {
    const seen = []; for (const at of ['customers', 'ezy']) { await p.goto(`${APP}/${at}`); await p.evaluate(x => localStorage.setItem('scaleezy_help_lang', x), l); await p.reload(); await p.getByTestId(at === 'customers' ? 'speak-mic' : 'voice-switch').waitFor(); await p.getByTestId('page-help').click(); seen.push(await p.getByTestId('page-help-body').innerText()); }
    const own = { hi: 'रिकॉर्डिंग रखी नहीं', te: 'రికార్డింగ్ దాచబడదు', ta: 'பதிவு சேமிக்கப்படாது', kn: 'ರೆಕಾರ್ಡಿಂಗ್ ಉಳಿಸಲಾಗುವುದಿಲ್ಲ', en: 'recording is not kept' }[l];
    check(`How it works says it, in ${l}`, /Find customers/.test(seen[0]) && seen[1].includes(own), seen.map(s => s.slice(-200)));
  }
  await ctx.close(); await c.ctx.close();
}

const SIZES = [['phone-small', 320, 640, true], ['phone', 390, 844, true], ['phone-wide', 844, 390, true], ['tablet', 820, 1180, true], ['tablet-wide', 1180, 820, true], ['laptop', 1366, 768, false], ['screen', 1920, 1080, false]];
async function sizes() {
  const one = async (name, w, h, touch, theme) => {
    const b = await launch(endless), { page: p, mic } = await as(b, { width: w, height: h, touch, theme });
    await p.route('**/ezy/hear*', r => r.fulfill({ json: { success: true, data: { text: 'Customers from Vijayawada who bought Kanjivaram sarees above 15,000 and have not come back for three months', asks: true, also: ['Vijaya', 'Vijayanagaram'], changes: [{ heard: 'Vijayabada', written: 'Vijayawada' }, { heard: 'Ganji Viram', written: 'Kanjivaram' }] } } }));
    const look = async (step) => {
      await wait(250);
      const bad = await p.evaluate((phone) => {
        const out = [], seen = (e) => e.offsetParent && e.getBoundingClientRect().width > 0;
        const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).map(Number).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        const under = (e) => { for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x).backgroundColor; if (c && !/, 0\)$|transparent/.test(c)) return c; } return 'rgb(255,255,255)'; };
        if (document.documentElement.scrollWidth > innerWidth) out.push('page too wide');
        const box = document.querySelector('.crm-search input, .crm-search textarea').getBoundingClientRect(), end = document.querySelector('.crm-search-end').getBoundingClientRect();
        if (end.right > box.right + 1 || end.top < box.top - 1 || (end.bottom > box.bottom + 1)) out.push(`the microphone is out of its box ${JSON.stringify([box.top, box.bottom, end.top, end.bottom])}`);
        for (const root of document.querySelectorAll('[data-testid=ezy-speak], .crm-search')) {
          const R = root.getBoundingClientRect(), bunny = root.querySelector('canvas')?.getBoundingClientRect();
          for (const e of [...root.querySelectorAll('button, p, b, small, span, textarea')].filter(seen)) {
            const r = e.getBoundingClientRect(), t = (e.innerText || e.getAttribute('aria-label') || e.tagName).slice(0, 30);
            if (r.right > R.right + 1 || r.left < R.left - 1) out.push(`sticks out: ${t}`);
            if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') out.push(`cut: ${t}`);
            if (e.matches('textarea') && e.scrollHeight > e.clientHeight + 2) out.push('words not all seen');
            if (bunny && r.left < bunny.right - 1 && r.right > bunny.left + 1 && r.top < bunny.bottom - 1 && r.bottom > bunny.top + 1) out.push(`Ezy covers: ${t}`);
            if (phone && e.matches('button') && !e.matches('.crm-iconbtn') && r.height < 43.5) out.push(`small: ${t} ${Math.round(r.height)}`);
            if (e.innerText?.trim() && !e.disabled) { const a = lum(getComputedStyle(e).color), z = lum(under(e)), c = (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05); if (c < 4.5) out.push(`faint ${c.toFixed(1)}: ${t}`); }
          }
        }
        return [...new Set(out)];
      }, touch && (w <= 640 || h <= 500));
      check(`${name}, ${theme}, ${step}: nothing covered, cut, faint or too small`, bad.length === 0, bad);
      if (['phone-small', 'phone', 'laptop'].includes(name)) await shot(p, `${step}-${name}-${theme}`);
    };
    await mic.waitFor(); await look('idle'); await mic.click(); await p.getByTestId('speak-lang-te').waitFor(); await look('language');
    await p.getByTestId('speak-lang-te').click(); await p.getByTestId('speak-stop').waitFor(); await wait(500); await look('listening');
    await p.getByTestId('speak-stop').click(); await p.getByTestId('speak-words').waitFor(); await look('checking');
    await p.unroute('**/ezy/hear*'); await p.route('**/ezy/hear*', r => r.fulfill({ json: { success: true, data: { text: '', changes: [], also: [], asks: false } } }));
    await p.getByTestId('speak-again').click(); await p.getByTestId('speak-stop').waitFor(); await wait(200); await p.getByTestId('speak-stop').click(); await p.getByText('did not hear anything').waitFor(); await look('not heard');
    await shut(b);
  };
  const todo = SIZES.flatMap(s => ['light', 'dark'].map(t => [...s, t])); await Promise.all([0, 1, 2, 3].map(async () => { while (todo.length) await one(...todo.shift()); }));
}

const was = (await api('GET', '/ezy')).data;
try {
  if (!was?.canHear) throw new Error('Start CRM with AI_URL=http://127.0.0.1:4092 SPEECH_URL=http://127.0.0.1:4094 and SPEECH_SECRET as the stand-in has it.');
  await post(AI, 'reset'); await post(EARS, 'reset'); await mode('normal'); await api('PUT', '/ezy/switches', { which: 'all', on: false });
  await say({ te: '15,000 పైన ఇండికో కొన్నవాళ్ళు ఎవరు', hi: '20,000 से ज़्यादा खर्च करने वाले कस्टमर्स' });
  await post(AI, 'answer', { has: 'खर्च करने वाले', json: { spent_over: 20000 } });
  if (process.argv[2] === 'worst') { await api('PUT', '/ezy/switches', { which: 'search', on: true }); await api('PUT', '/ezy/switches', { which: 'voice', on: true }); for (const f of [worst, switchedOff]) await f().catch(e => check(`${f.name} finished`, false, e.message)); }
  else if (process.argv[2] === 'sizes') { await api('PUT', '/ezy/switches', { which: 'search', on: true }); await api('PUT', '/ezy/switches', { which: 'voice', on: true }); await sizes(); }
  else {
    const b = await launch(talk); try { await theSwitch(b); } finally { await shut(b); }
    // The words "said" are the same for all at once: the ones that need their own take them one after the other.
    const each = (f) => f().catch(e => check(`${f.name} finished`, false, e.message)); await Promise.all([(async () => { await each(theAi); await each(theWay); })(), each(stopping), each(noSound), each(endlessTalk), each(refused)]);
  }
} catch (e) { failed += 1; console.error(String(e.message).slice(0, 900)); }
finally {
  await post(AI, 'reset'); await post(EARS, 'reset'); await api('PUT', '/ezy/switches', { which: 'all', on: false });
  for (const [k, on] of Object.entries(was?.on ?? {})) if (on) await api('PUT', '/ezy/switches', { which: k, on: true });
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(`\nRESULT: ${passed} passed | ${failed} failed`);
process.exit(failed ? 1 : 0);
