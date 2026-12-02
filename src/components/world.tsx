'use client';
// The permission-filtered data set ("world") is loaded ONCE per role layout and shared by every page of that
// role. Client-side navigation re-renders only the page segment, so changing pages needs no database work;
// the world is reloaded only when data changes (server action → revalidatePath, or LiveSync → router.refresh).
import { useContext } from 'react';
import type { World } from '@/lib/domain/types';
import { sharedContext } from './store';

const Ctx = sharedContext<World>('__hvcg_world_ctx');

export function WorldProvider({ world, children }: { world: World; children: React.ReactNode }) {
  return <Ctx.Provider value={world}>{children}</Ctx.Provider>;
}

export const useWorld = () => useContext(Ctx)!;
