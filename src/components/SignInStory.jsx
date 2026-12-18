import { useEffect, useState } from 'react';
import { Check, Phone, MessageCircle } from 'lucide-react';
import CrmLogo from './CrmLogo';

/**
 * The sign-in page's side panel (18 Dec, the owner: "professional", "the animation is too simple", logo in the corner,
 * no dots): a small To do today, worked through like a real morning. A promise kept on WhatsApp, a piece back in stock
 * on WhatsApp, a regular called; each row done in turn, the day's progress filling; then again, slowly.
 * A drawing, never real customers. Not on phones (styles/sign-in.css). With less motion asked for: one still picture.
 */
const ROWS = [
  { why: 'You promised · due today', tone: 'amber', name: 'Meena Rao', what: 'Call when the alteration is ready', how: 'whatsapp',
    out: 'Hello Meena, your blouse alteration is ready. Collect it any time today.', back: 'Thank you! I will come by 5.' },
  { why: 'Back in stock · saved 12 days ago', tone: 'lime', name: 'Lakshmi Devi', what: 'Kanchi silk saree · maroon', how: 'whatsapp',
    out: 'Hello Lakshmi, the maroon Kanchi silk saree you saved is back in stock. Shall we keep it aside for you?', back: 'Yes please, I will come on Saturday!' },
  { why: 'Not seen in 75 days', tone: 'blue', name: 'Gayathri Iyer', what: 'Used to come every month', how: 'call' }
];
// One row's beats (ms from the row's start), then the next row; after the last, "all done", then again.
const BEATS = { typeFrom: 700, typeMs: 1500, sent: 2400, read: 2900, reply: 3600, done: 4500, next: 5400 };
const CALL = { ring: 600, talk: 1500, done: 4200, next: 5000 };
const REST = 2600;

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function SignInStory() {
  // The clock: which row, and how far into it. Reduced motion: row 2, its conversation complete, one row done.
  const still = reduced();
  const [row, setRow] = useState(still ? 1 : 0);
  const [t, setT] = useState(still ? 99_999 : 0);
  useEffect(() => {
    if (still) return undefined;
    let start = performance.now(), r = 0, frame;
    const tick = (now) => {
      const el = now - start;
      const len = r < ROWS.length ? (ROWS[r].how === 'call' ? CALL.next : BEATS.next) : REST;
      if (el >= len) { r = r < ROWS.length ? r + 1 : 0; start = now; setRow(r); setT(0); }
      else setT(el);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [still]);

  const finished = row >= ROWS.length;
  const current = finished ? null : ROWS[row];
  const doneCount = finished ? ROWS.length : row + (current && t >= (current.how === 'call' ? CALL.done : BEATS.done) ? 1 : 0);

  return (
    <aside className="sn-panel" data-testid="signin-panel">
      <CrmLogo height={30} className="sn-panel-logo" />
      <div className="sn-demo" aria-hidden="true">
        <div className="sn-win">
          <div className="sn-win-head">
            <span><b>To do today</b><small>Friday · 3 people to talk to</small></span>
            <span className="sn-prog"><span>{finished ? 'All done' : `${doneCount} of 3 done`}</span><i><em style={{ width: `${(doneCount / 3) * 100}%` }} /></i></span>
          </div>
          <ol className="sn-rows">
            {ROWS.map((r, i) => {
              const isDone = i < row || (i === row && doneCount > i);
              return (
                <li key={r.name} className={`sn-row${i === row ? ' on' : ''}${isDone ? ' done' : ''}`}>
                  <span className="sn-num">{isDone ? <Check size={13} strokeWidth={3} /> : i + 1}</span>
                  <span className="sn-row-text"><small className={`sn-tone ${r.tone}`}>{r.why}</small><b>{r.name}</b><span>{r.what}</span></span>
                  <span className={`sn-chip ${r.how}`}>{isDone ? 'Done' : r.how === 'call' ? <><Phone size={12} /> Call</> : <><MessageCircle size={12} /> WhatsApp</>}</span>
                </li>
              );
            })}
          </ol>
        </div>
        <Conversation row={current} t={t} finished={finished} />
      </div>
      <div className="sn-panel-foot">
        <p className="sn-say">Who to talk to today, why, and what to say.</p>
        <p className="sn-say-sub">Promises kept, pieces back in stock, regulars welcomed back: on every phone in the shop.</p>
      </div>
    </aside>
  );
}

/** The phone side of the current row: the WhatsApp being written, sent and read, and the answer; or the call. */
function Conversation({ row, t, finished }) {
  if (finished || !row) {
    return (
      <div className="sn-phone sn-allday" key="all">
        <span className="sn-all-icon"><Check size={18} strokeWidth={3} /></span>
        <span><b>Everyone on today's list, reached.</b><small>2 on WhatsApp · 1 on a call</small></span>
      </div>
    );
  }
  if (row.how === 'call') {
    const secs = Math.max(0, Math.floor((t - CALL.talk) / 1000 * 9));
    return (
      <div className="sn-phone" key={row.name}>
        <div className="sn-chat-head"><span className="sn-avatar">GI</span><span><b>{row.name}</b><small>{t < CALL.talk ? 'Calling…' : t < CALL.done ? `On a call · 0:${String(secs).padStart(2, '0')}` : 'Call ended · 2 min'}</small></span></div>
        <div className={`sn-call${t >= CALL.talk && t < CALL.done ? ' live' : ''}`}><Phone size={18} /></div>
      </div>
    );
  }
  const typed = row.out.slice(0, Math.max(0, Math.min(row.out.length, Math.round(((t - BEATS.typeFrom) / BEATS.typeMs) * row.out.length))));
  const initials = row.name.split(' ').map(w => w[0]).join('');
  return (
    <div className="sn-phone" key={row.name}>
      <div className="sn-chat-head"><span className="sn-avatar">{initials}</span><span><b>{row.name}</b><small>{t >= BEATS.read && t < BEATS.reply ? 'typing…' : 'WhatsApp'}</small></span></div>
      <div className="sn-msgs">
        {t >= BEATS.typeFrom && (
          <div className="sn-msg out">{typed}{t < BEATS.sent && <span className="sn-caret" />}
            {t >= BEATS.sent && <span className={`sn-ticks${t >= BEATS.read ? ' read' : ''}`}><Check size={12} strokeWidth={3} />{t >= BEATS.read && <Check size={12} strokeWidth={3} />}</span>}
          </div>
        )}
        {t >= BEATS.reply && <div className="sn-msg in">{row.back}</div>}
      </div>
    </div>
  );
}
