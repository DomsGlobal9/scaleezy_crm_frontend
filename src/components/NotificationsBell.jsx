import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bell, CalendarCheck2, DoorOpen, Users, Inbox, PartyPopper, Star, X } from 'lucide-react';
import { api } from '../lib/api';
import { useLeads } from '../hooks/useBookings';
import { useReviewStats } from '../hooks/useReviews';

/**
 * The top bar's bell (the mockup approved 29 Oct): what needs the person signed in now -- their
 * follow-ups due, people waiting at the door, new leads, reviews waiting, duplicates to review -- each a tap to where
 * it is done (leads and reviews since 18 Dec, so the bell counts what the menu's badges count).
 * Asked again every minute. Sends nothing to anyone.
 */
const plural = (n, one, many) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;

export default function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const q = useQuery({ queryKey: ['notifications'], queryFn: async () => (await api.get('/notifications')).data, refetchInterval: 60_000 });

  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    window.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', away); window.removeEventListener('keydown', key); };
  }, [open]);

  const d = q.data;
  // What the menu's badges count, the bell counts too (18 Dec): new leads and reviews waiting as well.
  const leads = useLeads('new', true).data?.counts?.new ?? 0;
  const stats = useReviewStats(true).data;
  const reviews = (stats?.needsReply ?? 0) + (stats?.feedbackOpen ?? 0);
  const total = (d?.total ?? 0) + leads + reviews;
  const close = () => setOpen(false);
  return (
    <div className="tb-bell" ref={wrap}>
      <button type="button" className={`crm-iconbtn tb-ib${open ? ' on' : ''}`} onClick={() => setOpen(o => !o)} aria-haspopup="dialog" aria-expanded={open}
        aria-label={total ? `Notifications: ${plural(total, 'thing needs', 'things need')} you` : 'Notifications: nothing needs you'} data-testid="bell">
        <Bell size={18} />
        {total > 0 && <span className="tb-dot" aria-hidden="true">{total > 99 ? '99+' : total}</span>}
      </button>
      {/* On a phone the panel is a sheet from the bottom: tapping the dimmed page closes it and presses nothing behind. */}
      {open && <div className="tb-shade" aria-hidden="true" onMouseDown={close} data-testid="bell-shade" />}
      {open && (
        <div className="tb-drop tb-notes" role="dialog" aria-label="Needs you now" data-testid="bell-panel">
          <div className="tb-notes-head"><h3>Needs you now</h3><button type="button" className="crm-iconbtn" onClick={close} aria-label="Close" data-testid="bell-close"><X size={18} /></button></div>
          {q.isError ? <p className="tb-empty">This could not be checked just now.</p>
            : !d ? <p className="tb-empty">Checking…</p>
            : total === 0 ? <p className="tb-empty">Nothing needs you right now.</p>
            : (
              <>
                {d.followUps.count > 0 && (
                  <Link to="/today" className="tb-note" onClick={close}>
                    <span className="tb-i" aria-hidden="true"><CalendarCheck2 size={16} /></span>
                    <span><b>{plural(d.followUps.count, 'follow-up', 'follow-ups')} due{d.followUps.items.some(f => f.late) ? ', some late' : ' today'}</b>
                      <small>{d.followUps.items.map(f => `${f.customer}: ${f.body}`).join(' · ')}</small></span>
                  </Link>
                )}
                {d.waiting.count > 0 && (
                  <Link to="/sales" className="tb-note" onClick={close}>
                    <span className="tb-i" aria-hidden="true"><DoorOpen size={16} /></span>
                    <span><b>{plural(d.waiting.count, 'waiting', 'waiting')} at the door</b>
                      <small>{d.waiting.items.map(w => `${w.name}${w.store ? `, ${w.store}` : ''}, waiting ${w.minutes} ${w.minutes === 1 ? 'minute' : 'minutes'}`).join(' · ')}</small></span>
                  </Link>
                )}
                {leads > 0 && (
                  <Link to="/leads" className="tb-note" onClick={close}>
                    <span className="tb-i" aria-hidden="true"><Inbox size={16} /></span>
                    <span><b>{plural(leads, 'new lead', 'new leads')}</b><small>Asked the shop and nobody has answered yet</small></span>
                  </Link>
                )}
                {reviews > 0 && (
                  <Link to="/reviews" className="tb-note" onClick={close}>
                    <span className="tb-i" aria-hidden="true"><Star size={16} /></span>
                    <span><b>{plural(reviews, 'review or feedback', 'reviews and feedback')} waiting</b><small>A reply, or a look at what an unhappy customer said</small></span>
                  </Link>
                )}
                {d.festivals?.count > 0 && (
                  <Link to="/festivals" className="tb-note" onClick={close}>
                    <span className="tb-i" aria-hidden="true"><PartyPopper size={16} /></span>
                    <span><b>{plural(d.festivals.count, 'festival needs', 'festivals need')} a date</b><small>{d.festivals.items.map(f => `${f.name}, ${f.year}`).join(' · ')}</small></span>
                  </Link>
                )}
                {d.duplicates?.count > 0 && (
                  <Link to="/duplicates" className="tb-note" onClick={close}>
                    <span className="tb-i" aria-hidden="true"><Users size={16} /></span>
                    <span><b>{plural(d.duplicates.count, 'duplicate', 'duplicates')} to review</b><small>Same phone or email, maybe the same person</small></span>
                  </Link>
                )}
              </>
            )}
        </div>
      )}
    </div>
  );
}
