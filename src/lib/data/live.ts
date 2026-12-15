'use client';
// Supabase Realtime adapter (browser side): calls onChange whenever a row the signed-in user may read changes.
// Requires supabase/migrations/0004_realtime.sql (adds the tables to the `supabase_realtime` publication);
// Realtime applies the same RLS policies as normal reads. Without that migration it simply never fires.
// Kept in src/lib/data so components never import Supabase directly (portability, CLAUDE.md §2).
import { createBrowserClient } from '@supabase/ssr';

const TABLES = ['facilities', 'profiles', 'patients', 'topics', 'topic_days', 'visits', 'notification_reads', 'notification_keys', 'cg_releases', 'missed_reports', 'visit_unlocks'] as const;

export type LiveChange = { table: string; type: 'INSERT' | 'UPDATE' | 'DELETE'; row: Record<string, unknown> };

/** `onReady` fires every time the channel is (re)subscribed — changes made while it was not are not replayed. */
export function subscribeChanges(url: string, key: string, onChange: (c: LiveChange) => void, onReady?: () => void): () => void {
  const sb = createBrowserClient(url, key);
  const ch = sb.channel('hvcg-live');
  for (const table of TABLES)
    ch.on('postgres_changes', { event: '*', schema: 'public', table }, (p) =>
      onChange({ table, type: p.eventType as LiveChange['type'], row: (p.new || {}) as Record<string, unknown> }),
    );
  // The channel's SUBSCRIBED status arrives before the database-change feed is active; the server confirms
  // that separately with a system message (extension 'postgres_changes', status 'ok'), sent on every (re)join.
  ch.on('system', {}, (m: { extension?: string; status?: string }) => {
    if (m?.extension === 'postgres_changes' && m?.status === 'ok') onReady?.();
  });
  ch.subscribe();
  return () => {
    void sb.removeChannel(ch);
  };
}
