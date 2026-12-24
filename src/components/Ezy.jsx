import { useEffect, useRef } from 'react';

/**
 * Ezy the bunny, the AI helper by ScaleEzy (the owner chose it on 24 Dec; mockups/ezy-bunny.html). It stands wherever
 * the AI wrote something, and what it does always matches what is happening:
 *   ready     it has something for you        read / write   it is working
 *   done      you used it: a full turn        sorry          you said it is not right
 *   unsure    it needs you                    sleep          it is resting (off, or not answering)
 *   hello     a first wave                    idle           nothing waiting
 * Only read and write go on; everything else settles after a few seconds, so it never distracts somebody who is
 * working, and with nothing moving no timer runs. Somebody who asked their device for less motion gets one still picture.
 *
 * Each movement is one picture file (public/ezy, 8 frames in a row), loaded the first time it is needed.
 */
const MOODS = {
  idle: { frames: 48, fps: 16, times: 4, still: 0, big: true },
  hello: { frames: 30, fps: 20, times: 1, then: 'idle', still: 5, big: true },
  read: { frames: 40, fps: 14, still: 0 },
  write: { frames: 45, fps: 15, still: 0 },
  ready: { frames: 30, fps: 18, times: 3, still: 0, big: true },
  done: { frames: 40, fps: 26, times: 1, then: 'idle', still: 31, big: true },
  sorry: { frames: 40, fps: 14, times: 2, still: 0, big: true },
  unsure: { frames: 36, fps: 14, times: 3, still: 0 },
  sleep: { frames: 45, fps: 12, times: 4, still: 15, big: true }
};
const COLS = 8;
const pictures = new Map();
const shown = new Set();
let timer = 0;
const calm = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: true };

function picture(mood, size) {
  const cell = size > 72 && MOODS[mood].big ? 216 : 128;
  const key = `${mood}-${cell}`;
  if (!pictures.has(key)) {
    const img = new Image();
    img.onload = wake;
    img.src = `/ezy/${key}.webp`;
    pictures.set(key, { img, cell });
  }
  return pictures.get(key);
}

/** One frame. Until its picture has come the one before stays, so nothing flickers. */
function paint(o, frame) {
  const { img, cell } = picture(o.mood, o.size);
  if (!img.complete || !img.naturalWidth) return false;
  const { canvas } = o, c = canvas.getContext('2d');
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.imageSmoothingQuality = 'high';
  c.drawImage(img, (frame % COLS) * cell, Math.floor(frame / COLS) * cell, cell, cell, 0, 0, canvas.width, canvas.height);
  canvas.dataset.frame = String(frame);
  o.frame = frame;
  return true;
}

function step(now) {
  timer = 0;
  let moving = false;
  for (const o of shown) {
    if (o.settled) continue;
    const m = MOODS[o.mood];
    if (calm.matches) { o.settled = paint(o, m.still); continue; }
    if (o.since === null) { if (!paint(o, 0)) continue; o.since = now; }
    const at = Math.floor(((now - o.since) / 1000) * m.fps);
    if (m.times && at >= m.times * m.frames) {
      if (m.then) { o.mood = m.then; o.since = null; picture(o.mood, o.size); moving = true; } else o.settled = paint(o, m.still);
      continue;
    }
    if (at % m.frames !== o.frame) paint(o, at % m.frames);
    moving = true;
  }
  if (moving) wake();
}
function wake() { if (!timer) timer = window.requestAnimationFrame(step); }

/** `onTap`: only on Ezy's own page, where nothing lies near it. Play, not a control, so it stays out of the reading order. */
export default function Ezy({ mood = 'idle', size = 56, className = '', onTap }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    canvas.width = canvas.height = Math.round(size * Math.min(2, window.devicePixelRatio || 1));
    const o = { canvas, mood, size, since: null, frame: -1, settled: false };
    shown.add(o);
    picture(mood, size);
    wake();
    return () => { shown.delete(o); };
  }, [mood, size]);
  return <canvas ref={ref} className={`ezy ${onTap ? 'ezy-tap' : ''} ${className}`.trim().replace(/\s+/g, ' ')} onClick={onTap} style={{ width: size, height: size }} data-ezy={mood} aria-hidden="true" />;
}
