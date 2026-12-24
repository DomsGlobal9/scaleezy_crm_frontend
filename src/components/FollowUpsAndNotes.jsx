import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Loader2, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePermission } from '../hooks/usePermission';
import { useAddFollowUp, useAddNote, useAddSuggestion, useChangeFollowUp, useChangeNote, useDeleteFollowUp, useDeleteNote, useFollowUpDone, useFollowUps, useNotes, useStaff } from '../hooks/useWork';
import ConfirmDialog from './common/ConfirmDialog';
import { addDays, dayWords, localToday } from '../utils/days';
import Select from './common/Select';
import FollowUpTag from './FollowUpTag';
import NoteSuggestion from './NoteSuggestion';

/**
 * The customer page's follow-ups and notes (approved mockup, 27 Oct; shorter, 28 Oct): open
 * follow-ups as swing tags, adding one (what, when, who) from "Add", the last few done, and notes
 * from "Write". Whoever wrote one (or the owner) can correct or delete it (21 Dec). Beside the tabs on a laptop; a tab on a phone.
 */
const WHEN = [
  { key: 'today', label: 'Today', days: 0 },
  { key: 'tomorrow', label: 'Tomorrow', days: 1 },
  { key: 'week', label: 'In a week', days: 7 }
];

export default function FollowUpsAndNotes({ customerId, after = null }) {
  const { user } = useAuth();
  const { can } = usePermission();
  const canWrite = can('crm:customer:update');
  const followUps = useFollowUps(customerId);
  const notes = useNotes(customerId);
  const staff = useStaff();
  const done = useFollowUpDone();
  const today = followUps.data?.today ?? localToday();
  // The boxes for writing open on asking (the owner, 28 Oct: the page was too long). Arriving from
  // Today's "Add follow-up" (?followup=1), the follow-up box is open already.
  const [params] = useSearchParams();
  const [adding, setAdding] = useState(!!params.get('followup'));
  const askedAt = params.get('followup');
  useEffect(() => { if (askedAt) setAdding(true); }, [askedAt]);
  // The same for a note, from the phone's Note button at the top of the page (?note=, 24 Dec).
  const noteAt = params.get('note');
  const [writing, setWriting] = useState(!!noteAt);
  useEffect(() => { if (noteAt) setWriting(true); }, [noteAt]);
  // The one open for changing (its id), and what is being asked about: { kind: 'note' | 'followup', id, body }.
  const [editing, setEditing] = useState(null);
  // A suggestion from a note being changed before it is added (24 Dec).
  const [changing, setChanging] = useState(null);
  const [all, setAll] = useState(false);
  const [asking, setAsking] = useState(null);
  const deleteNote = useDeleteNote();
  const deleteFollowUp = useDeleteFollowUp();
  const remove = asking?.kind === 'note' ? deleteNote : deleteFollowUp;
  const open = followUps.data?.open ?? [];
  // Nothing either way: one short card with both buttons, not two cards saying "nothing" (18 Dec: the owner found the
  // customer page's side column ran far below the page, "like an A4 sheet").
  const quiet = !!followUps.data && !!notes.data && open.length === 0 && !adding && !writing
    && (followUps.data.recentlyDone ?? []).length === 0 && notes.data.length === 0;
  if (quiet) {
    return (
      <aside className="cp-rail" data-testid="work-card">
        <section className="crm-card wk-card wk-quiet" aria-labelledby="fu-h" data-testid="notes">
          <div className="wk-head"><h2 id="fu-h">Follow-ups and notes</h2></div>
          <p className="crm-muted wk-none">None yet.</p>
          {canWrite && (
            <div className="wk-quiet-acts">
              <button type="button" className="btn-secondary cp-btn" onClick={() => setAdding(true)} aria-label="New follow-up"><Plus size={14} aria-hidden="true" /> Add follow-up</button>
              <button type="button" className="btn-secondary cp-btn" onClick={() => setWriting(true)} aria-label="New note"><Plus size={14} aria-hidden="true" /> Write a note</button>
            </div>
          )}
        </section>
        {/* The same key in both layouts: the cards below move, they are not built again (an open menu closed by itself). */}
        <Fragment key="after">{after}</Fragment>
      </aside>
    );
  }

  return (
    <aside className="cp-rail" data-testid="work-card">
      <section className="crm-card wk-card" aria-labelledby="fu-h">
        <div className="wk-head">
          <h2 id="fu-h">Follow-ups{followUps.data && open.length > 0 ? <span className="wk-count">{open.length}</span> : null}</h2>
          {canWrite && !adding && !changing && <button type="button" className="si-link wk-add" onClick={() => setAdding(true)} aria-label="New follow-up"><Plus size={14} aria-hidden="true" /> Add</button>}
        </div>
        {followUps.isLoading ? <p className="crm-muted"><Loader2 size={14} className="animate-spin" /> Loading…</p> : followUps.isError ? (
          <p className="crm-muted wk-none" role="alert" data-testid="fu-error">Follow-ups could not be loaded. <button type="button" className="si-link" onClick={() => followUps.refetch()}>Try again</button></p>
        ) : (
          <>
            {open.length === 0 && !adding && !changing && <p className="crm-muted wk-none">Nothing to do for them.</p>}
            {open.length > 0 && (
              <div className="fu-list">
                {open.map(f => (editing === f.id
                  ? <FollowUpForm key={f.id} customerId={customerId} followUp={f} today={today} me={user} staff={staff.data ?? []} onClose={() => setEditing(null)} />
                  : <FollowUpTag key={f.id} followUp={f} today={today} canAct={canWrite} busy={done.isPending}
                    onDone={() => done.mutate({ id: f.id, done: true })}
                    onEdit={canWrite && f.mayEdit ? () => setEditing(f.id) : undefined}
                    onDelete={canWrite && f.mayDelete ? () => setAsking({ kind: 'followup', id: f.id, body: f.body }) : undefined} />
                ))}
              </div>
            )}
          </>
        )}
        {canWrite && changing && <FollowUpForm key={changing.id} customerId={customerId} suggested={changing} today={today} me={user} staff={staff.data ?? []} onClose={() => setChanging(null)} />}
        {canWrite && adding && !changing && <FollowUpForm customerId={customerId} today={today} me={user} staff={staff.data ?? []} onClose={() => setAdding(false)} />}
        {(followUps.data?.recentlyDone ?? []).length > 0 && (
          <details className="wk-done">
            <summary>Done lately ({followUps.data.recentlyDone.length})</summary>
            <div className="fu-list">
              {followUps.data.recentlyDone.map(f => (
                <FollowUpTag key={f.id} followUp={f} today={today} canAct={canWrite} busy={done.isPending}
                  onUndo={() => done.mutate({ id: f.id, done: false })}
                  onDelete={canWrite && f.mayDelete ? () => setAsking({ kind: 'followup', id: f.id, body: f.body }) : undefined} />
              ))}
            </div>
          </details>
        )}
      </section>

      <section className="crm-card wk-card" aria-labelledby="notes-h">
        <div className="wk-head">
          <h2 id="notes-h">Notes</h2>
          {canWrite && !writing && <button type="button" className="si-link wk-add" onClick={() => setWriting(true)} aria-label="New note"><Plus size={14} aria-hidden="true" /> Write</button>}
        </div>
        {canWrite && writing && <AddNote customerId={customerId} onClose={() => setWriting(false)} />}
        <div className="wk-notes" data-testid="notes">
          {notes.isLoading && <p className="crm-muted"><Loader2 size={14} className="animate-spin" /> Loading…</p>}
          {notes.isError && <p className="crm-muted wk-none" role="alert" data-testid="notes-error">Notes could not be loaded. <button type="button" className="si-link" onClick={() => notes.refetch()}>Try again</button></p>}
          {(notes.data ?? []).slice(0, all ? undefined : 5).map(n => (editing === n.id
            ? <EditNote key={n.id} note={n} onClose={() => setEditing(null)} />
            : (
              <div key={n.id} className="wk-note" data-testid="note">
                <p>{n.body}</p>
                <span className="crm-muted">{[n.byName, dayShort(n.at)].filter(Boolean).join(', ')}
                  {n.editedAt && <span data-testid="note-edited"> · edited {dayShort(n.editedAt)}{n.editedBy && n.editedBy !== n.byName ? ` by ${n.editedBy}` : ''}</span>}</span>
                {canWrite && n.mine && (
                  <span className="wk-links">
                    <button type="button" className="si-link" onClick={() => setEditing(n.id)} aria-label={`Edit note: ${n.body.slice(0, 60)}`} data-testid="note-edit">Edit</button>
                    <button type="button" className="si-link" onClick={() => setAsking({ kind: 'note', id: n.id, body: n.body })} aria-label={`Delete note: ${n.body.slice(0, 60)}`} data-testid="note-delete">Delete</button>
                  </span>
                )}
                {canWrite && n.suggestion && changing?.id !== n.suggestion.id && (
                  <NoteSuggestion customerId={customerId} suggestion={n.suggestion} today={today} me={user} onChange={() => { setAdding(false); setChanging(n.suggestion); }} />
                )}
              </div>
            )))}
          {/* An older note could not be reached to correct it (only five were shown). */}
          {(notes.data ?? []).length > 5 && !all && <button type="button" className="si-link" onClick={() => setAll(true)} data-testid="notes-all">Show all {notes.data.length} notes</button>}
          {notes.data && notes.data.length === 0 && !writing && <p className="crm-muted wk-none">No notes yet.</p>}
        </div>
      </section>
      <Fragment key="after">{after}</Fragment>
      {asking && (
        <ConfirmDialog title={asking.kind === 'note' ? 'Delete this note?' : 'Delete this follow-up?'} yes="Yes, delete it" no="Keep it" danger busy={remove.isPending} testid="work-delete"
          onYes={() => remove.mutate(asking.id, { onSettled: () => setAsking(null) })} onClose={() => setAsking(null)}>
          <p className="wk-quote">“{asking.body.length > 140 ? `${asking.body.slice(0, 140)}…` : asking.body}”</p>
          <p>{asking.kind === 'note' ? 'It cannot be brought back.' : 'It cannot be brought back. If it was done, tick it instead, so the record stays.'}</p>
        </ConfirmDialog>
      )}
    </aside>
  );
}

const dayShort = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** Correct a note. What it said when opened goes along, so a change somebody else made meanwhile is never lost. */
function EditNote({ note, onClose }) {
  const save = useChangeNote();
  const [body, setBody] = useState(note.body);
  const [seen] = useState(note.body);
  const [error, setError] = useState('');
  return (
    <form className="wk-form" noValidate data-testid="note-form" onSubmit={(e) => {
      e.preventDefault();
      if (!body.trim()) { setError('Write the note first, or delete it.'); return; }
      setError('');
      save.mutate({ id: note.id, body: body.trim(), seen }, { onSuccess: onClose, onError: (x) => setError(x?.message || 'The note could not be changed. Try again.') });
    }}>
      <textarea className="input-field" rows={3} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} aria-label="Edit the note" autoFocus />
      {error && <p className="si-error" role="alert">{error}</p>}
      <div className="wk-buttons">
        <button type="submit" className="btn-primary wk-save" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</button>
        <button type="button" className="btn-secondary wk-save" onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}

/** A follow-up, added; or, given one, its words, day and person changed; or one suggested from a note, corrected and added. */
function FollowUpForm({ customerId, followUp: was = null, suggested = null, today, me, staff, onClose }) {
  const change = useChangeFollowUp();
  const add = useAddFollowUp(customerId);
  const addSuggested = useAddSuggestion(customerId);
  const [body, setBody] = useState(was?.body ?? suggested?.body ?? '');
  const [when, setWhen] = useState(was ? 'pick' : suggested ? WHEN.find(w => addDays(today, w.days) === suggested.dueOn)?.key ?? 'pick' : 'tomorrow');
  const [day, setDay] = useState(was?.dueOn ?? suggested?.dueOn ?? addDays(today, 1));
  const [who, setWho] = useState(was ? (was.assigneeId !== me?.id ? was.assigneeId ?? '' : '')
    // For whoever wrote the note, while they are in the shop.
    : suggested && suggested.forId !== me?.id && staff.some(s => s.id === suggested.forId) ? suggested.forId : '');
  const formId = was?.id ?? suggested?.id ?? customerId;
  const saving = add.isPending || change.isPending || addSuggested.isPending;
  const [error, setError] = useState('');
  // Opened by "Add" (or arriving from Today's "Add follow-up"): the box is ready to type in.
  const box = useRef(null);
  useEffect(() => { box.current?.focus(); box.current?.scrollIntoView({ block: 'nearest' }); }, []);

  const people = useMemo(() => {
    const others = staff.filter(s => s.id !== me?.id);
    // The one it is for may have left the shop: still named, never quietly changed to somebody else.
    if (was?.assigneeId && was.assigneeId !== me?.id && !others.some(s => s.id === was.assigneeId)) others.push({ id: was.assigneeId, name: was.assigneeName ?? 'Someone who left' });
    return [{ id: '', name: `Me (${me?.name ?? 'you'})` }, ...others];
  }, [staff, me, was]);

  const dueOn = when === 'pick' ? day : addDays(today, WHEN.find(w => w.key === when)?.days ?? 1);

  const submit = (e) => {
    e.preventDefault();
    if (!body.trim()) { setError('Write what needs doing.'); return; }
    if (!dueOn || (dueOn < today && dueOn !== was?.dueOn)) { setError('Choose today or a later day.'); return; }
    setError('');
    if (was) {
      const to = who || me?.id;
      const next = { ...(body.trim() !== was.body ? { body: body.trim() } : {}), ...(dueOn !== was.dueOn ? { dueOn } : {}), ...(to !== was.assigneeId ? { assigneeId: to } : {}) };
      if (!Object.keys(next).length) { onClose(); return; }
      change.mutate({ id: was.id, ...next }, { onSuccess: onClose, onError: (x) => setError(x?.message || 'The follow-up could not be changed. Try again.') });
      return;
    }
    if (suggested) {
      addSuggested.mutate({ id: suggested.id, body: body.trim(), dueOn, assigneeId: who || me?.id }, { onSuccess: onClose, onError: (x) => setError(x?.message || 'The follow-up could not be saved. Try again.') });
      return;
    }
    add.mutate({ body: body.trim(), dueOn, ...(who ? { assigneeId: who } : {}) }, {
      onSuccess: () => { setBody(''); setWhen('tomorrow'); setWho(''); }
    });
  };

  return (
    <form className="wk-form" onSubmit={submit} noValidate data-testid={was ? 'fu-form' : suggested ? 'ns-form' : undefined}>
      <label className="wk-label" htmlFor={`fu-body-${formId}`}>{was ? 'Change this follow-up' : 'Add a follow-up'}</label>
      <textarea ref={box} id={`fu-body-${formId}`} className="input-field" rows={2} maxLength={500} value={body}
        onChange={(e) => setBody(e.target.value)} placeholder="For example: call when the maroon Kanchipuram in L arrives" />
      <span className="wk-label" id={`fu-when-${formId}`}>When</span>
      <div className="cp-chips" role="radiogroup" aria-labelledby={`fu-when-${formId}`}>
        {WHEN.map(w => (
          <button key={w.key} type="button" role="radio" aria-checked={when === w.key} className={`cp-chip${when === w.key ? ' on' : ''}`} onClick={() => setWhen(w.key)}>{w.label}</button>
        ))}
        <button type="button" role="radio" aria-checked={when === 'pick'} className={`cp-chip${when === 'pick' ? ' on' : ''}`} onClick={() => setWhen('pick')}>Pick a day</button>
      </div>
      {when === 'pick' && (
        <input type="date" className="input-field" aria-label="Due day" min={was && was.dueOn < today ? was.dueOn : today} max={addDays(today, 366)} value={day} onChange={(e) => setDay(e.target.value)} />
      )}
      <span className="wk-hint">{dueOn ? `Due ${dayWords(dueOn, today)}` : ''}</span>
      <label className="wk-label" htmlFor={`fu-who-${formId}`}>Who</label>
      <Select id={`fu-who-${formId}`} value={who} onChange={(e) => setWho(e.target.value)} aria-label="Who">
        {people.map(p => <option key={p.id || 'me'} value={p.id}>{p.name}</option>)}
      </Select>
      {error && <p className="si-error" role="alert">{error}</p>}
      <div className="wk-buttons">
        <button type="submit" className="btn-primary wk-save" disabled={saving}>{saving ? 'Saving…' : was ? 'Save' : 'Save follow-up'}</button>
        <button type="button" className="btn-secondary wk-save" onClick={onClose}>{was ? 'Cancel' : 'Close'}</button>
      </div>
    </form>
  );
}

function AddNote({ customerId, onClose }) {
  const add = useAddNote(customerId);
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  return (
    <form className="wk-form" noValidate onSubmit={(e) => {
      e.preventDefault();
      if (!body.trim()) { setError('Write the note first.'); return; }
      setError('');
      add.mutate(body.trim(), { onSuccess: () => setBody('') });
    }}>
      <textarea className="input-field" rows={2} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)}
        placeholder="Write a note for the team" aria-label="Write a note for the team" autoFocus />
      {error && <p className="si-error" role="alert">{error}</p>}
      <span className="wk-hint">You or the owner can correct it later. Every note is also on the timeline.</span>
      <div className="wk-buttons">
        <button type="submit" className="btn-primary wk-save" disabled={add.isPending}>{add.isPending ? 'Saving…' : 'Save note'}</button>
        <button type="button" className="btn-secondary wk-save" onClick={onClose}>Close</button>
      </div>
    </form>
  );
}
