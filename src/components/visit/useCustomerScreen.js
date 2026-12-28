import { useEffect, useRef } from 'react';
import toast from 'react-hot-toast';

/** A screen the customer looks at: it covers the staff app, takes staff messages away first, and Escape goes back. */
export function useCustomerScreen(onBack) {
  const back = useRef(onBack);
  useEffect(() => { back.current = onBack; });
  useEffect(() => {
    toast.remove();
    document.body.classList.add('sv-her-open');
    const onKey = (e) => { if (e.key === 'Escape') back.current(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.classList.remove('sv-her-open'); window.removeEventListener('keydown', onKey); };
  }, []);
}
