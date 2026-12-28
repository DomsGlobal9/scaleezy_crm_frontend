import { useCallback, useEffect, useState } from 'react';
import { useAddFollowUp } from '../hooks/useWork';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Loader2, Check } from 'lucide-react';
import { useFinishVisit, usePieces, useSetItem, useSetPicks, useTryOnNow, useTryOnOffered, useVisit } from '../hooks/useSales';
import { forgetPicks, useVisitPicks } from '../hooks/useVisitPicks';
import { useStores } from '../hooks/useCounter';
import { readStore } from '../components/WhatTheyWear';
import { rangeWord, rangesOf } from '../utils/customerFilters';
import LoadFailed from '../components/LoadFailed';
import SalesCues from '../components/SalesCues';
import RecordHeader from '../components/common/RecordHeader';
import Price from '../components/visit/Price';
import ShowThem from '../components/visit/ShowThem';
import TryOnRoom, { TriedTag } from '../components/visit/TryOnRoom';
import { photoStyle } from '../components/visit/photo';

/**
 * Serving one customer (the owner's OK, 11 Nov): ask what she wants, show her the pieces in stock in this
 * store (swiped one by one, or all together), try them on in Try-On on their own phone where the shop has it, bring them,
 * and note how each went. The screens they look at (components/visit) have the shop's name and the pieces only: no menu, no
 * stock counts, nothing about them. No shelves: a piece is found by its photo and the number on its price tag.
 */
/** A day from today, as the shop's calendar says it (YYYY-MM-DD). */
const dayFromToday = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// Each step's name, and the short one a phone shows so the four fit on one row (the owner's rule 5; 18 Dec).
const STEPS = [['ask', 'What they want', 'Want'], ['show', 'Show them', 'Show'], ['try', 'Try on', 'Try'], ['bring', 'Bring these', 'Bring'], ['how', 'How did it go', 'Result']];
const SWATCH = { Pink: '#e0569b', Orange: '#ee8a3c', Red: '#c62f3a', Gold: '#c9a227', Yellow: '#e8c93b', Green: '#3f9d4e', Blue: '#2f6fd0', Purple: '#7d4bc4', Brown: '#8a5a3b', White: '#f4f1ea', Grey: '#8b8f96', Black: '#1b1b1b', Maroon: '#7a1f33', Beige: '#d8c3a5', Cream: '#efe4c8', Multicolour: 'conic-gradient(#e0569b,#e8c93b,#3f9d4e,#2f6fd0,#e0569b)' };
const REASONS = [['price', 'Price'], ['colour', 'Colour'], ['fit', 'Fit'], ['fabric', 'Fabric'], ['think', 'Will think']];

export default function SalesVisit() {
  const { id } = useParams();
  const navigate = useNavigate();
  const visit = useVisit(id);
  const v = visit.data;
  const stores = useStores();
  // The step is in the address, so a reload stays on it.
  const [params, setParams] = useSearchParams();
  const asked = params.get('step');
  const step = STEPS.some(([k]) => k === asked) ? asked : 'ask';
  const setStep = useCallback((k) => setParams({ step: k }, { replace: true }), [setParams]);
  const [fresh, setFresh] = useState(false); // "Try on" was pressed with a new choice of pieces
  const kept = useVisitPicks(id, v?.items);
  const tryOn = useTryOnOffered(id, !!v && !v.endedAt);
  const [ask, setAsk] = useState(null);
  const [locationId, setLocationId] = useState(null);
  useEffect(() => { if (v && ask === null) setAsk(v.ask ?? {}); }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (v && locationId === null) setLocationId(v.locationId || readStore() || ''); }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (v?.items?.some(i => i.picked) && !asked && ask === null) setStep('bring'); }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
  const pieces = usePieces(id, ask, locationId && !v?.locationId ? locationId : undefined, !!v && ask !== null && !!(v.locationId || locationId));
  const finish = useFinishVisit(id);
  const addFollowUp = useAddFollowUp(visit.data?.customer?.id);

  if (visit.isLoading) return <main className="crm-page"><div className="crm-card crm-row crm-muted"><Loader2 size={16} className="animate-spin" /> Loading…</div></main>;
  if (visit.isError) return <main className="crm-page"><div className="crm-card"><LoadFailed what="this visit" error={visit.error} onRetry={() => visit.refetch()} /></div></main>;
  const who = v.customer?.name ?? 'Customer without a phone';
  const picked = v.items.filter(i => i.picked);
  const done = async (follow = null) => {
    try {
      // "Follow up?" (the owner's flows, 18 Dec): a yes puts them on To do today on that day.
      if (follow && v.customer) await addFollowUp.mutateAsync({ body: 'Follow up after their visit', dueOn: dayFromToday(follow === 'week' ? 7 : 1) });
      await finish.mutateAsync(); forgetPicks(id); toast.success(v.customer ? `Saved on ${v.customer.firstName}'s timeline.` : 'Finished.'); navigate('/sales'); }
    catch (err) { toast.error(err?.message || 'Could not finish. Try again.'); }
  };
  if (v.endedAt) {
    return (
      <main className="crm-page sv-page">
        <Link to="/sales" className="cp-back"><ArrowLeft size={14} /> Shop floor</Link>
        <div className="crm-card"><h2>{who}: finished</h2><p className="crm-muted">This visit is saved{v.customer ? ' on their timeline' : ''}.</p></div>
      </main>
    );
  }
  const noStore = !v.locationId && !locationId;
  const steps = STEPS.filter(([k]) => k !== 'try' || tryOn.data?.available || v.tryOn);
  // A step that has nothing to work with (an old address, or the picks were taken off): back to what they want.
  const now = (step === 'show' && noStore) || ((step === 'bring' || step === 'how') && !picked.length) || (step === 'try' && !picked.length && !v.tryOn) ? 'ask' : step;

  return (
    <main className="crm-page sv-page">
      <div className="crm-card sv-who">
        <RecordHeader help="visit" back={{ to: '/sales', label: 'Shop floor' }} title={who} className="sv-rh" meta={[<>with {v.staffName ?? 'you'}{v.storeName ? ` · ${v.storeName}` : ''}</>]}
          actions={v.customer && <Link className="btn-secondary" to={`/customers/${v.customer.id}`}>Full story</Link>} />
        <SalesCues cues={v.cues} max={5} />
      </div>

      <nav className="sv-steps" aria-label="Serving steps">
        {steps.map(([k, long, short], i) => (
          <button key={k} type="button" className={`sv-step${now === k ? ' on' : ''}`} aria-current={now === k ? 'step' : undefined} onClick={() => setStep(k)} disabled={(k === 'show' && noStore) || (['try', 'bring', 'how'].includes(k) && picked.length === 0)}>
            <span>{i + 1}</span><b className="sv-long">{long}</b><b className="sv-short" aria-hidden="true">{short}</b>
          </button>
        ))}
      </nav>

      {noStore && (
        <div className="crm-card sd-small sd-warn" role="alert">
          {stores.data && stores.data.length === 0 ? 'This shop has no stores yet, so there is no stock to show. The owner adds stores in Inventory.'
            : stores.isError ? <>Your stores could not be loaded. <button type="button" className="si-link" onClick={() => stores.refetch()}>Try again</button></>
            : 'Choose your store: the pieces shown are the ones in stock there.'}
          {(stores.data ?? []).length > 0 && <div style={{ marginTop: 8 }}>{stores.data.map(s => <button key={s.id} type="button" className="sd-chip" onClick={() => setLocationId(s.id)}>{s.name}</button>)}</div>}
          {stores.isLoading && <p className="crm-muted"><Loader2 size={14} className="animate-spin" /> Loading your stores…</p>}
        </div>
      )}

      {now === 'ask' && ask !== null && !noStore && <Ask ask={ask} setAsk={setAsk} pieces={pieces} onShow={() => setStep('show')} note={tryOn.data?.message} />}
      {now === 'show' && kept.picks && <ShowThem v={v} pieces={pieces} kept={kept} tryOn={tryOn.data} onBack={() => setStep('ask')} onBring={() => setStep('bring')} onTry={() => { setFresh(true); setStep('try'); }} />}
      {now === 'try' && <TryOnRoom v={v} max={tryOn.data?.max} fresh={fresh} onOpened={() => setFresh(false)} onMore={() => { setFresh(false); setStep('show'); }} onBring={(visitNow) => { setFresh(false); kept.saved(visitNow.items); setStep('bring'); }} />}
      {now === 'bring' && <Bring v={v} tryOn={!!tryOn.data?.available} onAdd={() => setStep('ask')} onNext={() => setStep('how')} onPicks={kept.saved} />}
      {now === 'how' && <How v={v} onFinish={done} finishing={finish.isPending} />}
    </main>
  );
}

/** The same word, whatever its capitals: "saree" remembered from a customer lights the "Saree" chip. */
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

function Chips({ label, values, chosen, onToggle, word = (x) => x, swatch = false, testid }) {
  if (!values?.length) return null;
  return (
    <div className="sd-field"><span>{label}</span>
      <div className="sd-chips" data-testid={testid}>
        {values.map(x => {
          const on = chosen.some(c => same(c, x));
          return (
            <button key={x} type="button" aria-pressed={on} className={`sd-chip${on ? ' on' : ''}`} onClick={() => onToggle(x)}>
              {swatch && <i className="sv-sw" style={{ background: SWATCH[x] ?? '#ccc' }} aria-hidden="true" />}{word(x)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** What she is looking for: filled in from what she buys, changed as she speaks; the count updates as you tap. */
function Ask({ ask, setAsk, pieces, onShow, note }) {
  const o = pieces.data?.options;
  const toggle = (key) => (x) => setAsk(a => { const cur = a[key] ?? []; return { ...a, [key]: cur.some(y => same(y, x)) ? cur.filter(y => !same(y, x)) : [...cur, x] }; });
  const bands = rangesOf(o?.bands ?? []);
  return (
    <section className="crm-card sv-ask" data-testid="sv-ask">
      <h2>What are they looking for?</h2>
      {pieces.isError && <p className="si-error" role="alert">{pieces.error?.message}</p>}
      {!o && pieces.isLoading && <p className="crm-muted"><Loader2 size={14} className="animate-spin" /> Looking in this store…</p>}
      {o && <>
        <Chips label="Kind" values={o.kinds} chosen={ask.kinds ?? []} onToggle={toggle('kinds')} testid="sv-kinds" />
        <div className="sd-field"><span>Price</span>
          <div className="sd-chips" data-testid="sv-bands">
            {bands.map(b => <button key={b} type="button" aria-pressed={ask.band === b} className={`sd-chip${ask.band === b ? ' on' : ''}`} onClick={() => setAsk(a => ({ ...a, band: a.band === b ? null : b }))}>{rangeWord(b).replace(' and above', ' or more')}</button>)}
          </div>
        </div>
        <Chips label="Colour" values={o.colours} chosen={ask.colours ?? []} onToggle={toggle('colours')} swatch testid="sv-colours" />
        <Chips label="Fabric" values={o.fabrics} chosen={ask.fabrics ?? []} onToggle={toggle('fabrics')} testid="sv-fabrics" />
        <Chips label="Size" values={o.sizes} chosen={ask.sizes ?? []} onToggle={toggle('sizes')} testid="sv-sizes" />
      </>}
      <button type="button" className="btn-primary sv-wide" disabled={!pieces.data || pieces.data.count === 0} onClick={onShow} data-testid="sv-show">
        {pieces.data ? (pieces.data.count === 0 ? 'Nothing in this store fits. Take something off.' : `Show them ${pieces.data.count} ${pieces.data.count === 1 ? 'piece' : 'pieces'}`) : 'Show them'}
      </button>
      <p className="crm-muted sd-small">Only pieces in stock in this store.</p>
      {note && <p className="crm-muted sd-small" data-testid="sv-try-note">{note}</p>}
    </section>
  );
}

/**
 * A piece in the staff's lists, one thing to a line: its name with the whole width, then the price with what happened on
 * their phone, the colour and size, and the number on its price tag (28 Dec: side by side, a phone broke all of them).
 */
function PieceWords({ i, more }) {
  const kind = [i.colour, i.size].filter(Boolean).join(', ');
  return (
    <div className="sv-words">
      <strong>{i.title}</strong>
      {(i.price !== null || i.triedOn || i.loved) && <div className="sv-words-line">{i.price !== null && <span className="sv-price"><Price p={i} /></span>}<TriedTag i={i} /></div>}
      {more && kind && <div className="crm-muted sd-small">{kind}</div>}
      {more && i.sku && <div className="crm-muted sd-small">Tag {i.sku}</div>}
    </div>
  );
}

/** Bring these: photo, name and the number on its price tag; tick each as you bring it. */
function Bring({ v, tryOn, onAdd, onNext, onPicks }) {
  const setItem = useSetItem(v.id);
  const setPicks = useSetPicks(v.id);
  // What they tried on since the QR was put away: looked at once, when this step opens.
  useTryOnNow(v.id, !!v.tryOn && !v.tryOn.ended, false);
  // Tried on or loved, but not being brought: one tap away, and never lost.
  const also = v.items.filter(i => !i.picked && (i.triedOn || i.loved));
  const picked = v.items.filter(i => i.picked);
  const all = picked.length > 0 && picked.every(i => i.brought);
  // Why "Try on" was missing or had fewer: said here, on the salesperson's screen, never on the customer's.
  const bare = tryOn ? picked.filter(i => !i.photo) : [];
  const tick = (i) => setItem.mutate({ itemId: i.id, brought: !i.brought });
  const bringToo = async (i) => {
    try { onPicks((await setPicks.mutateAsync([...picked.map(x => x.variantId), i.variantId])).items); }
    catch (e) { toast.error(e?.message || 'Could not save that.'); }
  };
  return (
    <section className="crm-card sv-bring" data-testid="sv-bring">
      <h2>Bring {picked.length} for {v.customer?.firstName ?? 'them'}</h2>
      <p className="crm-muted sd-small">Find each by its photo and the number on its price tag.</p>
      {bare.length > 0 && <p className="crm-muted sd-small" data-testid="sv-no-photo">{bare.length === 1 ? `${bare[0].title} has no photo, so it cannot be tried on their phone. Add one in Inventory.` : `${bare.length} of these have no photo, so they cannot be tried on their phone. Add photos in Inventory.`}</p>}
      <ul className="sv-list">
        {picked.map(i => (
          <li key={i.id} className={i.brought ? 'done' : ''}>
            <button type="button" className={`sv-box corner${i.brought ? ' on' : ''}`} role="checkbox" aria-checked={i.brought} aria-label={`Brought ${i.title}`} onClick={() => tick(i)} data-testid="sv-brought">{i.brought && <Check size={14} />}</button>
            <div className="sv-thumb" style={photoStyle(i.photo)} />
            <PieceWords i={i} more />
          </li>
        ))}
      </ul>
      {also.length > 0 && (
        <div className="sv-also" data-testid="sv-also">
          <h3>Also tried on</h3>
          <ul className="sv-list">
            {also.map(i => (
              <li key={i.id}><div className="sv-thumb" style={photoStyle(i.photo)} /><PieceWords i={i} />
                <button type="button" className="btn-secondary" disabled={setPicks.isPending} onClick={() => bringToo(i)} data-testid="sv-bring-too">Bring too</button></li>
            ))}
          </ul>
        </div>
      )}
      <div className="sd-actions">
        <button type="button" className="btn-secondary" onClick={onAdd}>Add more</button>
        <button type="button" className="btn-primary" onClick={onNext} data-testid="sv-to-how">{all ? 'Brought them all' : 'Trying them on'}</button>
      </div>
    </section>
  );
}

/** How each went: bought, tried and not for her (why), or did not try. Finishing puts it on her timeline. */
function How({ v, onFinish, finishing }) {
  const setItem = useSetItem(v.id);
  const [follow, setFollow] = useState(null);
  const picked = v.items.filter(i => i.picked);
  const put = (i, body) => setItem.mutate({ itemId: i.id, ...body });
  const bought = picked.filter(i => i.outcome === 'bought');
  return (
    <section className="crm-card sv-how" data-testid="sv-how">
      <h2>How did they go?</h2>
      <ul className="sv-list">
        {picked.map(i => (
          <li key={i.id} className="sv-how-row">
            <div className="sv-thumb" style={photoStyle(i.photo)} />
            <PieceWords i={i} />
            <div className="sv-answers">
              <div className="sd-chips sv-went" role="radiogroup" aria-label={`How ${i.title} went`}>
                {[['bought', 'Bought'], ['not_for_her', 'Tried, not for them'], ['not_tried', "Didn't try"]].map(([k, l]) => (
                  <button key={k} type="button" role="radio" aria-checked={i.outcome === k} className={`sd-chip${i.outcome === k ? ' on' : ''}`} onClick={() => put(i, { outcome: k })} data-testid={`sv-${k}`}>{l}</button>
                ))}
              </div>
              {i.outcome === 'not_for_her' && (
                <div className="sd-chips sv-why" role="radiogroup" aria-label="Why">
                  {REASONS.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={i.reason === k} className={`sd-chip small${i.reason === k ? ' on' : ''}`} onClick={() => put(i, { reason: k })} data-testid={`sv-why-${k}`}>{l}</button>)}
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
      {bought.length > 0 && <p className="sd-small">Bill {bought.length === 1 ? 'it' : 'them'} at the till: {bought.map(i => i.sku ? `Tag ${i.sku}` : i.title).join(', ')}.</p>}
      {v.customer && (
        <div className="sv-follow" data-testid="sv-follow">
          <span>Follow up?</span>
          <div className="sd-chips" role="radiogroup" aria-label="Follow up?">
            {[[null, 'No'], ['tomorrow', 'Tomorrow'], ['week', 'Next week']].map(([k, l]) => (
              <button key={l} type="button" role="radio" aria-checked={follow === k} className={`sd-chip${follow === k ? ' on' : ''}`} onClick={() => setFollow(k)} data-testid={`sv-follow-${k ?? 'no'}`}>{l}</button>
            ))}
          </div>
        </div>
      )}
      <button type="button" className="btn-primary sv-wide" disabled={finishing} onClick={() => onFinish(follow)} data-testid="sv-finish">{finishing ? <Loader2 size={14} className="animate-spin" /> : v.customer ? `Finish and save on ${v.customer.firstName}'s timeline` : 'Finish'}</button>
    </section>
  );
}
