import 'server-only';
import { repos } from '@/lib/data';
import { loadWorld, worldStamp } from '@/lib/data/world';
import { requireRole } from '@/lib/auth/session';
import type { Role } from '@/lib/domain/types';
import { env } from '@/lib/env';
import { LiveSync } from './LiveSync';
import { StoreProvider } from './store';
import { WorldProvider } from './world';

/** Role layout body: loads the world once (session + role guard included) and keeps it fresh via LiveSync. */
export async function RoleShell({ role, children }: { role: Role; children: React.ReactNode }) {
  const me = await requireRole(role);
  const world = await loadWorld(await repos(), me);
  const live = env.backend() === 'supabase';
  return (
    <StoreProvider>
      <WorldProvider world={world}>
        {children}
        {live ? <LiveSync url={env.supabaseUrl()} anonKey={env.supabaseAnon()} stamp={worldStamp(world)} /> : null}
      </WorldProvider>
    </StoreProvider>
  );
}
