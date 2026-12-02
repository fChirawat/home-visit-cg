'use client';
// Reloads the role's data (router.refresh → role layout re-runs loadWorld) only when something changed:
//  - a Realtime change event on any table the user can read (debounced, so a burst = one reload);
//  - the tab becomes visible again after being hidden ≥ 60 s (events may have been missed while asleep).
// Own saves need nothing here: server actions already revalidate the layout.
// The notification bell (Bell.tsx) reads the reloaded world, so new visits show up there automatically.
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { subscribeChanges } from '@/lib/data/live';
import { markBackground } from './LoadingBar';

export function LiveSync({ url, anonKey }: { url: string; anonKey: string }) {
  const router = useRouter();
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    let hiddenAt = 0;
    const reload = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        markBackground();
        router.refresh();
      }, 400);
    };
    // Changes made before the channel is (re)subscribed are not replayed: reload once when it becomes ready,
    // unless it connected right after the data was loaded (nothing can have been missed in that window).
    const mountedAt = Date.now();
    let readyCount = 0;
    const onReady = () => {
      readyCount++;
      if (readyCount > 1 || Date.now() - mountedAt > 1500) reload();
    };
    const stop = subscribeChanges(url, anonKey, reload, onReady);
    const onVis = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt >= 60_000) reload();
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
