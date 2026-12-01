import 'server-only';
import { redirect } from 'next/navigation';
import { repos } from '@/lib/data';
import type { ProfileRow } from '@/lib/data/rows';
import { loadWorld } from '@/lib/data/world';
import { auth } from './provider';
import { HOME } from './sign';

export async function currentProfile(): Promise<ProfileRow | null> {
  const id = await auth().getSession();
  if (!id) return null;
  return (await repos()).profiles.byId(id);
}

/** Server-component guard: unauthenticated -> /login, wrong role -> own home. */
export async function requireRole(role: ProfileRow['role']) {
  const me = await currentProfile();
  if (!me) redirect('/api/logout');
  if (me.role !== role) redirect(HOME[me.role]);
  return me;
}

export async function worldFor(role: ProfileRow['role']) {
  const me = await requireRole(role);
  return loadWorld(await repos(), me);
}
