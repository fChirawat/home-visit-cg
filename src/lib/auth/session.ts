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
  try {
    const me = await (await repos()).profiles.byId(id);
    return me && me.id === id ? me : null;
  } catch {
    return null; // e.g. token rejected by the database (invalid signature / expired)
  }
}

/** Server-component guard: unauthenticated -> /login, wrong role -> own home. */
export async function requireRole(role: ProfileRow['role']) {
  const me = await currentProfile();
  if (!me) redirect('/api/logout');
  if (me.role !== role) redirect(HOME[me.role]);
  return me;
}

/**
 * May the signed-in user (of `role`) open this patient (by code) / visit (by id)? Same rule as "is it in the
 * user's world": hosp → own facility, cg → patients assigned to them. Profile and item load in parallel.
 */
export async function canOpen(role: ProfileRow['role'], kind: 'patient' | 'visit', key: string): Promise<boolean> {
  try {
    const R = await repos();
    const [me, item] = await Promise.all([currentProfile(), kind === 'patient' ? R.patients.byCode(key) : R.visits.byId(key)]);
    if (!me || me.role !== role || !item) return false;
    const pt = kind === 'patient' ? (item as Awaited<ReturnType<typeof R.patients.byCode>>) : await R.patients.byId((item as { patient_id: string }).patient_id);
    if (!pt) return false;
    if (role === 'hosp') return pt.facility_id === me.facility_id;
    if (role === 'cg') return pt.assigned_cg_id === me.id;
    return false;
  } catch {
    return false; // e.g. malformed id
  }
}

export async function worldFor(role: ProfileRow['role']) {
  const me = await requireRole(role);
  return loadWorld(await repos(), me);
}
