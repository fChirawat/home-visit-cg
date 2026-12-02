'use client';
// Supabase Realtime adapter (browser side): calls onChange whenever a row the signed-in user may read changes.
// Requires supabase/migrations/0004_realtime.sql (adds the tables to the `supabase_realtime` publication);
// Realtime applies the same RLS policies as normal reads. Without that migration it simply never fires.
// Kept in src/lib/data so components never import Supabase directly (portability, CLAUDE.md §2).
import { createBrowserClient } from '@supabase/ssr';

const TABLES = ['facilities', 'profiles', 'patients', 'topics', 'topic_days', 'visits'] as const;

export type LiveChange = { table: string; type: 'INSERT' | 'UPDATE' | 'DELETE'; row: Record<string, unknown> };

export function subscribeChanges(url: string, key: string, onChange: (c: LiveChange) => void): () => void {
  const sb = createBrowserClient(url, key);
  const ch = sb.channel('hvcg-live');
  for (const table of TABLES)
    ch.on('postgres_changes', { event: '*', schema: 'public', table }, (p) =>
      onChange({ table, type: p.eventType as LiveChange['type'], row: (p.new || {}) as Record<string, unknown> }),
    );
  ch.subscribe();
  return () => {
    void sb.removeChannel(ch);
  };
}
