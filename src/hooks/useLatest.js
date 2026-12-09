import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

/**
 * The newest value, for a listener set up once (Escape closes the sheet with whatever onClose is now). Written after
 * each render, not during it: a render React throws away never leaves its value behind.
 */
export function useLatest(value) {
  const ref = useRef(value);
  useLayoutEffect(() => { ref.current = value; });
  return ref;
}

/** The time now, for "past" and "starting soon": read once, then again every `everyMs`. */
export function useNow(everyMs = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

/**
 * One key per message typed, so a double tap or a retry after a dropped connection sends it once: made when Send is
 * pressed, kept until the server answers (then the next message gets a new one), and new for another person.
 */
export function useSendKey(scope) {
  const key = useRef(null);
  useEffect(() => { key.current = null; }, [scope]);
  return useMemo(() => ({
    take: () => (key.current ??= `${scope}-${Date.now().toString(36)}`),
    answered: () => { key.current = null; }
  }), [scope]);
}
