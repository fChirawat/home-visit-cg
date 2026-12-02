'use client';
// Reloads the role's data (router.refresh → role layout re-runs loadWorld) only when something changed:
//  - a Realtime change event on any table the user can read (debounced, so a burst = one reload);
//  - the tab becomes visible again after being hidden ≥ 60 s (events may have been missed while asleep).
// Own saves need nothing here: server actions already revalidate the layout.
// A new visit recorded by someone else is also queued for the notification box (G.NTF, see Notices.tsx).
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { subscribeChanges } from '@/lib/data/live';
import { markBackground } from './LoadingBar';
import { useG } from './store';

export function LiveSync({ url, anonKey, meId }: { url: string; anonKey: string; meId: string }) {
  const router = useRouter();
  const [G, render] = useG();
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
    const stop = subscribeChanges(url, anonKey, (c) => {
      if (c.table === 'visits' && c.type === 'INSERT' && typeof c.row.id === 'string' && c.row.recorded_by !== meId) {
        G.NTF = [...G.NTF.filter((id) => id !== c.row.id), c.row.id as string].slice(-3);
        render();
      }
      reload();
    });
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
  }, [url, anonKey, meId, router, G, render]);
  return null;
}
