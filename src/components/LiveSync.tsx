'use client';
// Reloads the role's data (router.refresh → role layout re-runs loadWorld) only when something changed:
//  - a Realtime change event on any table the user can read (debounced, so a burst = one reload);
//  - the tab becomes visible again after being hidden ≥ 60 s, or the live channel reconnects (events may have
//    been missed meanwhile). Owner request ("check first"): in these two cases the page first asks the server
//    for a short fingerprint of its data (dataStamp) and reloads only if it differs from the one it has — when
//    nothing changed, nothing is reloaded and the screen stays as it is.
// Own saves need nothing here: server actions already revalidate the layout.
// The notification bell (Bell.tsx) reads the reloaded world, so new visits show up there automatically.
import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { dataStamp } from '@/app/actions';
import { subscribeChanges } from '@/lib/data/live';
import { markBackground } from './LoadingBar';

export function LiveSync({ url, anonKey, stamp }: { url: string; anonKey: string; stamp: string }) {
  const router = useRouter();
  const current = useRef(stamp);
  current.current = stamp; // updated by every reload of the layout
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    let hiddenAt = 0;
    let checking = false;
    const reload = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        markBackground();
        router.refresh();
      }, 400);
    };
    // "maybe missed something": compare fingerprints first, reload only when they differ
    const check = () => {
      clearTimeout(t);
      t = setTimeout(async () => {
        if (checking) return;
        checking = true;
        try {
          const s = await dataStamp();
          if (s === null || s !== current.current) {
            markBackground();
            router.refresh();
          }
        } finally {
          checking = false;
        }
      }, 400);
    };
    // Changes made before the channel is (re)subscribed are not replayed: check once when it becomes ready,
    // unless it connected right after the data was loaded (nothing can have been missed in that window).
    const mountedAt = Date.now();
    let readyCount = 0;
    const onReady = () => {
      readyCount++;
      if (readyCount > 1 || Date.now() - mountedAt > 1500) check();
    };
    const stop = subscribeChanges(url, anonKey, reload, onReady);
    const onVis = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt >= 60_000) check();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      stop();
      clearTimeout(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [url, anonKey, router]);
  return null;
}
