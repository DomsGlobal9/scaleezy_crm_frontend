import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Loader2, Star } from 'lucide-react';
import Select from './common/Select';
import LoadFailed from './LoadFailed';
import { HowItWorks, HowSteps, Lede, filled } from './SettingsHelp';
import { parcelSetting, duesSetting, referralSetting, bagSetting, keptSetting, emailSetting, useLevels, useSaveLevels, rupees } from '../hooks/useNext';
import { useUsesServices } from '../hooks/useBoutique';

/**
 * The owner's switches for the next features (the mockups approved 19 Nov), under Automatic messages: parcel updates
 * (C10), money owed reminders (C7), bring a friend (C8). Each starts off. And the shop's levels (C9), its own section.
 */
function Switch({ id, title, on, busy, onFlip, children, testid }) {
  return (
    <div className="pe-sw-row">
      <div><h3 id={id}>{title}</h3>{children}</div>
      <button type="button" role="switch" aria-checked={!!on} aria-labelledby={id} className={`pe-toggle${on ? ' on' : ''}`} disabled={busy} onClick={onFlip} data-testid={testid} />
    </div>
  );
}

const STEP_WORDS = {
  SHIPPED: { b: 'On its way', span: 'When the courier picks it up.', em: 'once' },
  OUT_FOR_DELIVERY: { b: 'Out for delivery', span: 'The morning it is out with the delivery person.', em: 'once' },
  MISSED: { b: 'Missed delivery', span: 'The courier came and could not deliver. The link lets them pick another time.', em: 'at most once a day' },
  RETURNING: { b: 'Going back to the shop', span: 'After failed tries, the parcel is returning. They can reply to sort it out.', em: 'once' },
  DELIVERED: { b: 'Delivered', span: 'When it arrives.', em: 'once' }
};

/** Parcel updates (C10, 19 Nov; more steps and a tick for each, 7 Dec). Shown only to clients with ScaleEzy Logistics. */
export function Parcel({ shop }) {
  const s = parcelSetting.use();
  const save = parcelSetting.useSave();
  const [error, setError] = useState(null);
  if (s.isError) return <LoadFailed what="this setting" error={s.error} onRetry={() => s.refetch()} />;
  if (!s.data) return null;
  // Without Logistics there is no parcel to tell anyone about: nothing shows, and nothing nudges (the owner, 9 Dec).
  if (!s.data.available) return null;
  const put = async (body, said) => {
    setError(null);
    try { await save.mutateAsync(body); if (said) toast.success(said); }
    catch (e) { setError(e?.message || 'Could not save.'); }
  };
  const steps = s.data.steps ?? [];
  const flipStep = (k) => {
    const next = steps.includes(k) ? steps.filter(x => x !== k) : [...steps, k];
    put({ steps: next }, `${STEP_WORDS[k].b}: ${next.includes(k) ? 'customers hear about it' : 'no message'}.`);
  };
  return (
    <>
      <Switch id="pe-parcel" title="Parcel updates" on={s.data.on} busy={save.isPending} onFlip={() => put({ on: !s.data.on }, !s.data.on ? 'From now on, customers hear where their parcel is.' : 'Parcel updates are off.')} testid="parcel-switch">
        <p className="sh-plain">Online buyers hear where their parcel is: on its way, out for delivery, delivered, and if anything goes wrong.</p>
      </Switch>
      <fieldset className="nx-steps" aria-label="Which steps send a message" data-testid="parcel-steps">
        <legend className="sh-plain">Which steps send a message</legend>
        {(s.data.allSteps ?? Object.keys(STEP_WORDS)).map(k => (
          <label key={k} className="nx-step">
            <input type="checkbox" checked={steps.includes(k)} disabled={save.isPending} onChange={() => flipStep(k)} data-testid={`parcel-step-${k}`} />
            <span><b>{STEP_WORDS[k].b}</b><span>{STEP_WORDS[k].span}</span></span>
            <em>{STEP_WORDS[k].em}</em>
          </label>
        ))}
      </fieldset>
      <HowItWorks testid="how-parcel" rows={[
        ['When', 'The moment the courier\'s update reaches Inventory, between 10 am and 8 pm. An update at night waits for the morning, and is left out if a later step has already happened (no "out for delivery" after "delivered").'],
        ['Who gets it', 'The customer who ordered. It is about their own order, so it goes even if they did not agree to offers, and it never counts as an offer.'],
        ['Who never does', 'Anyone who replied STOP.'],
        ['Never sent', 'Packed, booked, a problem the courier is fixing, a new delivery time being arranged: you see these on the order; the customer is not messaged.'],
        ['From when', 'Steps that happen after you turn a step on.']
      ]} message={{ text: filled('Hello {name}, your order SO-1042 from {shop} is out for delivery today. Track it: delhivery.com/t/4419…', shop), foot: 'Missed: "…the courier could not deliver your order SO-1042 today. Pick another time here: … or reply to this message and we will help."' }} />
      {error && <p className="pe-err" role="alert">{error}</p>}
    </>
  );
}

/** Bag reminders (approved 7 Dec): one reminder to a signed-in online shopper who asked for it. Needs Inventory's online shop. */
export function Bags({ shop }) {
  const s = bagSetting.use();
  const save = bagSetting.useSave();
  const [error, setError] = useState(null);
  if (s.isError) return <LoadFailed what="this setting" error={s.error} onRetry={() => s.refetch()} />;
  if (!s.data) return null;
  const d = s.data;
  const put = async (body, said) => {
    setError(null);
    try { await save.mutateAsync(body); if (said) toast.success(said); }
    catch (e) { setError(e?.message || 'Could not save.'); }
  };
  const hours = (n) => `${n} hour${n === 1 ? '' : 's'} after their last change`;
  return (
    <>
      <Switch id="pe-bags" title="Bag reminders" on={d.on} busy={save.isPending} onFlip={() => put({ on: !d.on }, !d.on ? 'Shoppers who asked will get a reminder about their bag.' : 'Bag reminders are off.')} testid="bags-switch">
        <p className="sh-plain">A shopper who left pieces in their online bag gets one reminder, if they asked for it.</p>
        <HowItWorks testid="how-bags" rows={[
          ['When', `${hours(d.afterHours)}, if they have not ordered, between 10 am and 8 pm.`],
          ['Who gets it', 'Only shoppers who signed in with their WhatsApp code and ticked "Message me on WhatsApp about my bag". That tick is its own yes, for bag reminders only. It is not a yes to offers.'],
          ['Who never does', 'Anyone who replied STOP, anyone who already ordered, a bag whose pieces are all sold out, or a shop that has stopped taking orders. Never more than the shop\'s weekly limit.'],
          ['How often', d.againDays ? `Once per bag. If they change the bag later, at most one more, ${d.againDays} days after the first.` : 'Once per bag.'],
          ['Checked again', 'Just before sending, CRM reads the bag fresh from Inventory: today\'s prices, what is still in stock, whether they ordered meanwhile.'],
          ['A new shopper', 'Someone who has never bought becomes a customer here when they tick the box, so the reminder and a later order are on one page.'],
          ['Your staff see', '"Bag reminder on WhatsApp · 2 pieces" on the customer\'s page, and "Ordered after the bag reminder" when they buy.']
        ]} message={{ text: filled('Hi {name}, you left 2 pieces in your bag at {shop}: Kanchipuram silk saree, maroon, and 1 more. Both are still in stock. Your bag: …', shop), foot: 'With a photo of the first piece. If only one is left of a piece, it says "Only 1 left of the maroon."' }} />
      </Switch>
      <div className="nx-sched">
        <label className="pe-field"><span>Send it</span>
          <Select value={String(d.afterHours)} onChange={(e) => put({ afterHours: Number(e.target.value) }, 'Saved.')} aria-label="Send it">
            {[1, 2, 4, 6, 12, 24].map(n => <option key={n} value={n}>{hours(n)}</option>)}
          </Select>
        </label>
        <label className="pe-field"><span>If they change the bag again</span>
          <Select value={String(d.againDays)} onChange={(e) => put({ againDays: Number(e.target.value) }, 'Saved.')} aria-label="If they change the bag again">
            <option value="0">No second reminder</option>
            {[3, 7, 14].map(n => <option key={n} value={n}>One more, after {n} days</option>)}
          </Select>
        </label>
      </div>
      {error && <p className="pe-err" role="alert">{error}</p>}
    </>
  );
}

/** Kept order reminders (approved 7 Dec): the day before the collect-by day, while it has not been collected. */
export function Kept({ shop }) {
  const s = keptSetting.use();
  const save = keptSetting.useSave();
  const [error, setError] = useState(null);
  if (s.isError) return <LoadFailed what="this setting" error={s.error} onRetry={() => s.refetch()} />;
  if (!s.data) return null;
  const flip = async () => {
    setError(null);
    try { await save.mutateAsync({ on: !s.data.on }); toast.success(!s.data.on ? 'Customers will be reminded the day before a kept order should be collected.' : 'Kept order reminders are off.'); }
    catch (e) { setError(e?.message || 'Could not save.'); }
  };
  return (
    <>
      <Switch id="pe-kept" title="Kept order reminders" on={s.data.on} busy={save.isPending} onFlip={flip} testid="kept-switch">
        <p className="sh-plain">The day before a kept order should be collected, the customer gets a reminder.</p>
        <HowItWorks testid="how-kept" rows={[
          ['When', 'The day before the collect-by day you set at the till, between 10 am and 8 pm.'],
          ['Who gets it', 'The customer the order is kept for. It is about their own order, so it goes even if they did not agree to offers, and it never counts as an offer.'],
          ['Who never does', 'Anyone who replied STOP, and anyone who already collected it. An order with no collect-by day gets no reminder.'],
          ['Checked again', 'Just before sending: collected meanwhile, or the day moved, and it is not sent.']
        ]} message={{ text: filled('Hello {name}, a reminder from {shop}: your order SO-1042 is kept for you. Please collect it by tomorrow, Tue 9 Dec.', shop) }} />
      </Switch>
      {error && <p className="pe-err" role="alert">{error}</p>}
    </>
  );
}

/**
 * Email when WhatsApp can't reach them (approved 15 Dec, mockups/email.html): only the main messages, only to customers
 * WhatsApp can't reach, never both ways. The list is this shop's own (no boutique lines for a retail shop, no parcels
 * without Logistics). Needs the shop's own address for replies.
 */
export function EmailBackup() {
  const s = emailSetting.use();
  const save = emailSetting.useSave();
  const [reply, setReply] = useState(null);
  const [error, setError] = useState(null);
  if (s.isError) return <LoadFailed what="this setting" error={s.error} onRetry={() => s.refetch()} />;
  if (!s.data) return <div className="crm-row crm-muted" aria-busy="true"><Loader2 size={16} className="animate-spin" /> Loading…</div>;
  const d = s.data;
  const typed = reply ?? d.replyTo ?? '';
  const put = async (body, said) => {
    setError(null);
    try { await save.mutateAsync(body); setReply(null); if (said) toast.success(said); }
    catch (e) { setError(e?.message || 'Could not save.'); }
  };
  const flip = () => put({ on: !d.on, ...(reply !== null ? { replyTo: reply } : {}) }, !d.on ? 'Customers WhatsApp can\'t reach will get these by email.' : 'Nothing is sent by email any more.');
  return (
    <>
      <Switch id="pe-email" title="Email when WhatsApp can't reach them" on={d.on} busy={save.isPending || !d.available} onFlip={flip} testid="email-switch">
        <p className="sh-plain">When a customer has no WhatsApp number, or the WhatsApp didn't go, these go by email instead:</p>
        <ul className="pe-email-list" data-testid="email-messages">{d.messages.map(m => <li key={m}>{m}</li>)}</ul>
        <HowItWorks testid="how-email" rows={[
          ['Who gets it', 'Customers with an email and no WhatsApp number, or whose WhatsApp didn\'t go. Never both ways.'],
          ['What never goes by email', 'Offers, wishes, new arrivals, win-back, bag reminders, picks and rating asks. They stay WhatsApp only.'],
          ['Who never does', 'Anyone who replied STOP on WhatsApp, pressed "Stop these emails", or whose email came back.'],
          ['How it looks', `Sent as ${d.sentAs ?? 'your shop'}, from ScaleEzy's email address. Replies come to the address below.`]
        ]} />
      </Switch>
      {!d.available && <p className="pe-note" data-testid="email-not-set-up">Email sending isn't set up on this server yet, so this can't be turned on.</p>}
      <label className="pe-field">
        <span>Replies go to</span>
        <div className="pe-link-row">
          <input className="ms-input" type="email" value={typed} onChange={(e) => setReply(e.target.value)} placeholder="yourshop@gmail.com" inputMode="email" autoComplete="email" aria-label="Replies go to" data-testid="email-reply" />
          {reply !== null && reply !== (d.replyTo ?? '') && (
            <button type="button" className="btn-primary ms-small" disabled={save.isPending} onClick={() => put({ on: d.on, replyTo: reply }, 'The reply address is saved.')} data-testid="email-reply-save">Save</button>
          )}
        </div>
      </label>
      {d.on && <p className="pe-hint" data-testid="email-week">This week: {d.week.sent} sent by email{d.week.bad ? ` · ${d.week.bad} address${d.week.bad === 1 ? '' : 'es'} didn't work` : ''}</p>}
      {error && <p className="pe-err" role="alert" data-testid="email-error">{error}</p>}
    </>
  );
}

export function Dues({ shop }) {
  const s = duesSetting.use();
  const save = duesSetting.useSave();
  const [error, setError] = useState(null);
  if (s.isError) return <LoadFailed what="this setting" error={s.error} onRetry={() => s.refetch()} />;
  if (!s.data) return null;
  const d = s.data;
  const put = async (body, said) => {
    setError(null);
    try { await save.mutateAsync({ on: d.on, ...body }); if (said) toast.success(said); }
    catch (e) { setError(e?.message || 'Could not save.'); }
  };
  const days = (n) => `${n} day${n === 1 ? '' : 's'}`;
  return (
    <>
      <Switch id="pe-dues" title="Money owed reminders" on={d.on} busy={save.isPending} onFlip={() => put({ on: !d.on }, !d.on ? 'Gentle reminders of money owed are on.' : 'Reminders of money owed are off.')} testid="dues-switch">
        <p className="sh-plain">A customer who still owes money gets a gentle reminder, with a link to pay when there is one.</p>
        <HowItWorks testid="how-dues" rows={[
          ['When', 'On the schedule below, counted from the bill.'],
          ['Who gets it', 'Customers with kept orders or "pay later" bills that are not fully paid.'],
          ['Who never does', 'Anyone who replied STOP. Never more than the schedule.'],
          ['Paying', 'Bills bought online get a pay link from your own Razorpay. Till bills are paid at the counter.'],
          ['Your staff', 'Can also press "Remind now" on a customer\'s page.']
        ]} message={{ text: filled('Hello {name}, a gentle reminder from {shop}: ₹2,400 is still due. Pay online here: {link} Or pay at the shop when you next come in. Thank you!', shop), foot: 'Reply STOP to stop these messages.' }} />
      </Switch>
      <div className="nx-sched">
        <label className="pe-field"><span>First reminder</span>
          <Select value={String(d.firstDays)} onChange={(e) => put({ firstDays: Number(e.target.value) }, 'Saved.')} aria-label="First reminder">
            {[3, 7, 10, 14, 21, 30].map(n => <option key={n} value={n}>{days(n)} after the bill</option>)}
          </Select>
        </label>
        <label className="pe-field"><span>Then every</span>
          <Select value={String(d.everyDays)} onChange={(e) => put({ everyDays: Number(e.target.value) }, 'Saved.')} aria-label="Then every">
            {[7, 14, 21, 30].map(n => <option key={n} value={n}>{days(n)}</option>)}
          </Select>
        </label>
        <label className="pe-field"><span>At most</span>
          <Select value={String(d.times)} onChange={(e) => put({ times: Number(e.target.value) }, 'Saved.')} aria-label="At most">
            {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n} time{n === 1 ? '' : 's'}</option>)}
          </Select>
        </label>
      </div>
      {d.payLinkProblem
        ? <p className="nx-warn" role="status" data-testid="dues-paylink-problem"><b>Pay links can't be made yet:</b> your shop's Razorpay is not connected. Connect it in Inventory, Settings → Payments. Until then, reminders ask customers to pay at the shop.</p>
        : <p className="pe-hint" data-testid="dues-paylink-ok">Bills bought online get a pay link from your own Razorpay in the reminder; till bills are paid at the counter.</p>}
      {error && <p className="pe-err" role="alert">{error}</p>}
    </>
  );
}

export function Referral() {
  const boutique = useUsesServices(); // a retail shop is told nothing about boutique work
  const s = referralSetting.use();
  const save = referralSetting.useSave();
  const [points, setPoints] = useState('');
  const [error, setError] = useState(null);
  useEffect(() => { if (s.data) setPoints(String(s.data.points)); }, [s.data]);
  if (s.isError) return <LoadFailed what="this setting" error={s.error} onRetry={() => s.refetch()} />;
  if (!s.data) return null;
  const put = async (body, said) => {
    setError(null);
    try { await save.mutateAsync({ on: s.data.on, ...body }); toast.success(said); }
    catch (e) { setError(e?.message || 'Could not save.'); }
  };
  const n = Number(points);
  return (
    <>
      <Switch id="pe-referral" title="Bring a friend" on={s.data.on} busy={save.isPending} onFlip={() => put({ on: !s.data.on }, !s.data.on ? 'Bring a friend is on.' : 'Bring a friend is off.')} testid="referral-switch">
        <p className="sh-plain">Customers bring friends with a code, and both get points when the friend buys.</p>
        <HowItWorks testid="how-referral" rows={[
          ['How', 'Each customer has a short code, like ANJALI-7K2, on their page. They share it with a friend.'],
          ['When', `A new customer says whose code brought them (at the counter, or on their page), and their first bill${boutique ? ' or boutique order' : ''} comes in.`],
          ['What they get', 'Both get the points you set below, in Inventory\'s points.'],
          ['Rules', 'One friend counts once. Nobody can bring themselves, or someone on their own number.']
        ]} />
      </Switch>
      <label className="pe-field nx-points"><span>Points each</span>
        <div className="pe-link-row">
          <input className="ms-input" inputMode="numeric" value={points} onChange={(e) => setPoints(e.target.value.replace(/\D/g, ''))} aria-label="Points each" data-testid="referral-points" />
          {points !== String(s.data.points) && <button type="button" className="btn-primary ms-small" disabled={!n || save.isPending} onClick={() => put({ points: n }, `Both get ${n} points from now.`)}>Save</button>}
        </div>
      </label>
      {error && <p className="pe-err" role="alert">{error}</p>}
    </>
  );
}

export default function NextSettings({ shop }) {
  return (<><Parcel shop={shop} /><Dues shop={shop} /><Referral /></>);
}

/** C9: the shop's levels are its groups with a spending rule, each with a points rate and a perk. */
export function LevelsSettings() {
  const boutique = useUsesServices();
  const q = useLevels();
  const save = useSaveLevels();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { if (q.data) setRows(q.data.groups.map(g => ({ ...g, points: g.pointsPer100 ?? '', perk: g.perk ?? '' }))); }, [q.data]);
  if (q.isLoading || !rows) return <p className="crm-muted"><Loader2 size={14} className="animate-spin" /> Loading…</p>;
  if (q.isError) return <LoadFailed what="the levels" error={q.error} onRetry={() => q.refetch()} />;
  const setRow = (key, patch) => setRows(r => r.map(x => x.key === key ? { ...x, ...patch } : x));
  const submit = async () => {
    setError(null);
    const levels = rows.filter(r => r.isLevel).map(r => ({ key: r.key, pointsPer100: Number(r.points), perk: r.perk.trim() || null }));
    if (levels.some(l => !Number.isInteger(l.pointsPer100) || l.pointsPer100 < 0 || l.pointsPer100 > 100)) return setError('Give each level\'s points for every ₹100 as a whole number from 0 to 100.');
    try { await save.mutateAsync(levels); toast.success(levels.length ? 'Levels saved. Points at the till follow them now.' : 'No levels now.'); }
    catch (e) { setError(e?.message || 'Could not save.'); }
  };
  return (
    <div className="nx-levels" data-testid="levels-settings">
      <h2><Star size={18} aria-hidden="true" /> Customer levels</h2>
      <Lede>Reward customers who spend more: a level like Silver or Gold gives them more points on every bill.</Lede>
      <HowSteps testid="levels-steps" steps={[
        ['Make a group with a spending rule', 'In Customer groups, for example "spent ₹25,000 in a year".'],
        ['Customers join by themselves', `Their bills in the shop and online${boutique ? ', and boutique work,' : ''} count. They leave if they stop spending.`],
        ['They earn more points', 'At the till and online. Staff see the level and its perk on their page.']
      ]} />
      <p className="pe-hint">A level is one of your groups with a spending rule ("spent ₹25,000 in a year"). Customers in it earn its points at the till and online, never less than your usual {q.data.normalPointsPer100 ?? 1} per ₹100, and see its perk on their page.{q.data.loyaltyOn === false ? ' Points are off in Inventory, so levels earn nothing until you switch points on there.' : ''}</p>
      {rows.length === 0 ? <p className="sh-none" data-testid="levels-none"><b>You have no levels yet.</b> None of your groups has a spending rule. Give a group one (Customer groups, Rules) and it can be a level. <Link to="/groups">Open Customer groups</Link></p> : (
        <ul className="nx-lv-list">
          {rows.map(r => (
            <li key={r.key} className={r.isLevel ? 'on' : ''}>
              <label className="nx-lv-name"><input type="checkbox" checked={r.isLevel} onChange={(e) => setRow(r.key, { isLevel: e.target.checked, points: r.points === '' ? 1 : r.points })} data-testid="level-on" />
                <span><b>{r.name}</b><small>From {rupees(r.minSpend)} in {r.days >= 360 && r.days <= 370 ? 'a year' : `${r.days} days`}</small></span>
              </label>
              {r.isLevel && (
                <div className="nx-lv-fields">
                  <label className="pe-field"><span>Points per ₹100</span><input className="ms-input" inputMode="numeric" value={r.points} onChange={(e) => setRow(r.key, { points: e.target.value.replace(/\D/g, '').slice(0, 3) })} data-testid="level-points" /></label>
                  <label className="pe-field"><span>Perk (optional)</span><input className="ms-input" maxLength={80} value={r.perk} onChange={(e) => setRow(r.key, { perk: e.target.value })} placeholder="Free fall and pico" /></label>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && <p className="pe-err" role="alert">{error}</p>}
      {rows.length > 0 && <div className="pe-btns"><button type="button" className="btn-primary" disabled={save.isPending} onClick={submit} data-testid="levels-save">{save.isPending && <Loader2 size={14} className="animate-spin" />} Save levels</button></div>}
    </div>
  );
}
