/**
 * One short recording from the microphone (Speak to Ezy, 28 Dec). It stops by itself when the person goes quiet, and at
 * 15 seconds. The microphone is let go the moment it stops, whatever happened, so no phone keeps showing that it is on.
 */
const LONGEST = 15_000, QUIET = 1_400, NOTHING_YET = 8_000;
const KINDS = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'];

export const canRecord = () => typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof window.MediaRecorder === 'function';

/**
 * Call it from the press itself: an iPhone lets sound be measured only then. Resolves once it is listening:
 * { done, stop, cancel }; `done` is the recording, or null when cancelled. `onLevel` hears how loud it is, 0 to 1.
 */
export async function record({ onLevel, gone }) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  let sound = null, stream = null;
  try { sound = Ctx ? new Ctx() : null; } catch { /* then it stops by the button or the clock */ }
  const letGo = () => { stream?.getTracks().forEach(t => t.stop()); if (sound && sound.state !== 'closed') sound.close().catch(() => {}); };
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    // Closed while the browser was still asking.
    if (gone()) { letGo(); return null; }
    const mimeType = KINDS.find(k => window.MediaRecorder.isTypeSupported?.(k));
    const rec = new window.MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 32_000 });
    const parts = []; let cancelled = false, timer = null;
    rec.ondataavailable = (e) => { if (e.data?.size) parts.push(e.data); };
    const stop = () => { clearInterval(timer); if (rec.state !== 'inactive') rec.stop(); };
    const done = new Promise((resolve) => {
      rec.onstop = () => { clearInterval(timer); letGo(); resolve(cancelled ? null : new Blob(parts, { type: rec.mimeType || mimeType || 'audio/mp4' })); };
      rec.onerror = () => { stop(); };
    });
    // Unplugged, or a phone call took it: what was said so far is used.
    stream.getAudioTracks()[0].onended = stop;
    rec.start();

    let ears = null;
    if (sound) {
      try { sound.resume?.().catch(() => {}); ears = sound.createAnalyser(); ears.fftSize = 1024; sound.createMediaStreamSource(stream).connect(ears); } catch { ears = null; }
    }
    const heard = ears && new Uint8Array(ears.fftSize), began = performance.now();
    let room = null, spoke = 0, last = began;
    timer = setInterval(() => {
      const now = performance.now();
      if (now - began >= LONGEST) return stop();
      // Not measuring (some phones hold it back): the button and the clock are enough.
      if (!ears || sound.state !== 'running') return undefined;
      ears.getByteTimeDomainData(heard);
      let sum = 0; for (const v of heard) sum += ((v - 128) / 128) ** 2;
      const loud = Math.sqrt(sum / heard.length);
      onLevel?.(Math.min(1, loud * 7));
      // How loud the shop itself is, learnt as it goes: quick to go down, slow to go up.
      room = room === null ? loud : loud < room ? room * 0.7 + loud * 0.3 : room * 0.995 + loud * 0.005;
      if (loud > Math.max(0.012, room * 2.2)) { spoke += 1; last = now; }
      // Three short looks are a word; one is a knock. Somebody who thought first and is just starting is not cut off.
      if (now - last >= QUIET && (spoke >= 3 || now - began >= NOTHING_YET)) stop();
      return undefined;
    }, 60);
    return { done, stop, cancel: () => { cancelled = true; stop(); } };
  } catch (e) { letGo(); throw e; }
}
