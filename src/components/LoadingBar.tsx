'use client';
// User-requested addition (not in the Reference, see DECISIONS.md): a thin top progress bar shown while the
// app waits for the server — page navigations (RSC fetches) and server actions (save / login / logout ...).
// It watches window.fetch for Next.js' own request headers, so no call site needs to change.
// Idle state renders nothing visible, so the Reference layout/screenshots are unaffected.
import { useEffect, useState } from 'react';

const SHOW_DELAY = 120; // ms: skip the bar for instant responses (no flicker)
const MIN_VISIBLE = 300; // ms: once shown, keep it long enough to be noticed
const HIDE_GRACE = 400; // ms: chained requests (save → navigate → refresh) keep one continuous bar

let bgUntil = 0;
/** The next page-data request (within 1 s) is a silent background reload (LiveSync): no bar for it. */
export function markBackground() {
  bgUntil = Date.now() + 1000;
}

function isAppRequest(input: RequestInfo | URL, init?: RequestInit): boolean {
  const h = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  if (h.has('next-router-prefetch')) return false; // background prefetch, not a user click
  if (!h.has('next-action') && Date.now() < bgUntil) {
    bgUntil = 0;
    return false;
  }
  return h.has('rsc') || h.has('next-action');
}

export function LoadingBar() {
  const [on, setOn] = useState(false);

  useEffect(() => {
    let n = 0;
    let shownAt = 0;
    let showT: ReturnType<typeof setTimeout> | undefined;
    let hideT: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      if (n++ > 0) return;
      clearTimeout(hideT);
      if (shownAt) return; // still visible from the previous request
      showT = setTimeout(() => {
        shownAt = Date.now();
        setOn(true);
      }, SHOW_DELAY);
    };
    const end = () => {
      if (--n > 0) return;
      n = 0;
      clearTimeout(showT);
      if (!shownAt) return;
      hideT = setTimeout(
        () => {
          shownAt = 0;
          setOn(false);
        },
        Math.max(HIDE_GRACE, MIN_VISIBLE - (Date.now() - shownAt)),
      );
    };

    const orig = window.fetch;
    const patched: typeof fetch = (input, init) => {
      if (!isAppRequest(input, init)) return orig(input, init);
      start();
      // RSC responses stream: fetch resolves on headers, so wait for the body (read from a clone).
      return orig(input, init).then(
        (res) => {
          if (res.body) res.clone().arrayBuffer().then(end, end);
          else end();
          return res;
        },
        (err) => {
          end();
          throw err;
        },
      );
    };
    window.fetch = patched;
    return () => {
      if (window.fetch === patched) window.fetch = orig;
      clearTimeout(showT);
      clearTimeout(hideT);
    };
  }, []);

  return on ? <div className="ldb" role="progressbar" aria-label="กำลังโหลด" /> : null;
}
