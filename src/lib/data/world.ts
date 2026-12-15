import 'server-only';
import { createHash } from 'node:crypto';
import { nextCgCode } from '@/lib/domain/engine';
import type { Patient, Topic, Visit, World } from '@/lib/domain/types';
import { env } from '@/lib/env';
import { todayParts, visitDateStr, zonedParts } from '@/lib/format/thai';
import type { Repos, TopicWithDays } from './repos';
import type { PatientRow, ProfileRow, VisitRow } from './rows';

/** Converts a real date 'YYYY-MM-DD' to [monthOffset, day] relative to today's month. */
export function dayToOffset(day: string, TY: number, TM: number): [number, number] {
  const [y, m, d] = day.split('-').map(Number);
  return [(y - TY) * 12 + (m - 1 - TM), d];
}
/** Inverse of dayToOffset. */
export function offsetToDay(off: number, d: number, TY: number, TM: number) {
  const x = new Date(Date.UTC(TY, TM + off, 1));
  return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function topicToRef(t: TopicWithDays, TY: number, TM: number): Topic {
  const d: Record<number, number[]> = {};
  for (const day of t.days) {
    const [o, n] = dayToOffset(day, TY, TM);
    (d[o] = d[o] || []).push(n);
  }
  return { id: t.id, n: t.name, s: t.rounds, f: t.fields || [], d };
}

export function patientToRef(p: PatientRow, cgCode: (id: string | null) => string, tk: Topic[]): Patient {
  return {
    uid: p.id,
    id: p.code,
    n: p.name,
    ph: p.phone,
    ad: p.address,
    age: p.age,
    sex: p.sex,
    cid: p.citizen_id,
    grp: p.level_group,
    dz: p.disease,
    rn: p.relative_name,
    rr: p.relative_relation,
    rp: p.relative_phone,
    d: p.symptom,
    ...(p.house_no ? { hn: p.house_no } : {}),
    ...(p.moo ? { mo: p.moo } : {}),
    ...(p.village ? { vl: p.village } : {}),
    ...(p.caregiver_age ? { ra: p.caregiver_age } : {}),
    ...(p.home_loc ? { lc: p.home_loc } : {}),
    g: p.assignee_type === 'hosp' ? 'HOSP' : p.assignee_type === 'cg' ? cgCode(p.assigned_cg_id) : '',
    tk,
    ...(p.assignee_type === 'cg' && p.assigned_at ? { asAt: new Date(p.assigned_at).toISOString() } : {}),
    ...(p.assignee_type === 'cg' && p.schedule_changed_at ? { scAt: new Date(p.schedule_changed_at).toISOString() } : {}),
  };
}

export function visitToRef(v: VisitRow, code: string, cgCode: (id: string | null) => string): Visit {
  const z = zonedParts(new Date(v.visited_at));
  const L = v.legacy;
  return {
    id: v.id,
    p: code,
    g: v.recorded_by_type === 'hosp' ? 'HOSP' : cgCode(v.recorded_by),
    d: visitDateStr(z.y, z.m, z.d, z.hh, z.mm),
    s: v.status,
    bp: L ? L.bp : '-',
    hr: L ? L.hr : '-',
    tp: L ? L.tp : '-',
    sy: L ? L.sy : '-',
    ac: L ? L.ac : '-',
    nt: L ? L.nt : '-',
    ev: L ? L.ev : (v.answers || []).filter((a) => a.k === 'photo' && a.v !== '-').length,
    cm: v.comment || '',
    ...(v.answers ? { r: v.answers } : {}),
    at: v.visited_at,
    ...(v.late ? { lt: 1 as const, c: v.round || '', sa: new Date(v.created_at).toISOString() } : {}),
  };
}

/**
 * Owner request ("check first, load only if something changed"): a short fingerprint of a loaded world.
 * The page compares it with the one it already has before reloading after a pause (LiveSync).
 */
export function worldStamp(W: World): string {
  return createHash('sha1').update(JSON.stringify(W)).digest('base64url');
}

/** Loads the permission-filtered world for a signed-in profile. */
export async function loadWorld(R: Repos, me: ProfileRow): Promise<World> {
  const today = todayParts();
  const base: World = {
    today,
    role: me.role,
    me: me.code || '',
    meName: me.display_name,
    hospName: '',
    PT: [],
    V: [],
    CGS: [],
    AC: [],
    nextCgCode: '',
    demo: env.demo(),
  };
  if (me.role === 'admin') {
    base.AC = (await R.facilities.list()).map((f) => ({ uid: f.id, n: f.name, c: f.code, e: f.email, s: f.status }));
    return base;
  }
  const fid = me.facility_id!;
  // independent queries run in parallel (each one is a network round trip on the Supabase backend)
  const [fac, cgs, pts, cgCount, photos] = await Promise.all([
    R.facilities.byId(fid),
    R.profiles.listCgs(fid),
    me.role === 'hosp' ? R.patients.listByFacility(fid) : R.patients.listByCg(me.id),
    me.role === 'hosp' ? R.profiles.countCgs() : Promise.resolve(0),
    // owner request: the banner photos load with the data (names only; the images have stable cached URLs)
    R.photos.list(fid).catch(() => [] as string[]),
  ]);
  base.hospName = fac?.name || '';
  base.photos = photos;
  base.CGS = cgs.map((g) => ({ uid: g.id, c: g.code || '', n: g.display_name, e: g.email, ph: g.phone || '' }));
  const codeById = new Map(cgs.map((g) => [g.id, g.code || '']));
  const cgCode = (id: string | null) => (id ? codeById.get(id) || '' : '');
  pts.sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
  const ids = pts.map((p) => p.id);
  const [topics, visits, readIds, rel, misses, unlocks] = await Promise.all([
    R.topics.listByPatients(ids),
    R.visits.listByPatients(ids),
    R.notifications.readIds(me.id),
    me.role === 'cg' ? R.notifications.releases(me.id) : Promise.resolve([]),
    // owner request: missed-round reports / unlocks (empty if the tables do not exist yet)
    R.misses.listByPatients(ids).catch(() => []),
    R.misses.unlocks(ids).catch(() => []),
  ]);
  base.readIds = readIds;
  if (me.role === 'cg')
    base.RL = rel.map((r) => ({ id: r.id, n: r.patient_name, to: r.to_name, at: new Date(r.created_at).toISOString() }));
  base.PT = pts.map((p) =>
    patientToRef(
      p,
      cgCode,
      topics
        .filter((t) => t.patient_id === p.id)
        .sort((a, b) => a.position - b.position)
        .map((t) => topicToRef(t, today.TY, today.TM)),
    ),
  );
  const codeOfPt = new Map(pts.map((p) => [p.id, p.code]));
  base.V = visits.map((v) => visitToRef(v, codeOfPt.get(v.patient_id) || '', cgCode));
  const nameOf = (id: string | null, type?: string) =>
    type === 'hosp' ? base.hospName : (cgs.find((g) => g.id === id)?.display_name ?? (id === me.id ? me.display_name : ''));
  base.MR = misses
    .filter((r) => codeOfPt.has(r.patient_id))
    .map((r) => ({
      id: r.id,
      p: codeOfPt.get(r.patient_id)!,
      day: String(r.day).slice(0, 10),
      c: r.round,
      why: r.reason,
      nt: r.note,
      gps: r.gps,
      g: r.reported_by_type === 'hosp' ? 'HOSP' : cgCode(r.reported_by),
      by: nameOf(r.reported_by, r.reported_by_type),
      at: new Date(r.created_at).toISOString(),
    }));
  base.UL = unlocks
    .filter((u) => codeOfPt.has(u.patient_id))
    .map((u) => ({
      id: u.id,
      p: codeOfPt.get(u.patient_id)!,
      day: String(u.day).slice(0, 10),
      c: u.round,
      st: u.status,
      by: u.requested_by ? nameOf(u.requested_by) : '',
      at: new Date(u.requested_at || u.decided_at || u.created_at || Date.now()).toISOString(),
      nt: u.note,
      ...(u.decided_at ? { dat: new Date(u.decided_at).toISOString() } : {}),
      ...(u.until ? { until: new Date(u.until).toISOString() } : {}),
    }));
  // signatures stored in FileStore -> a stable URL (owner request: the browser keeps it, loaded only once)
  for (const v of base.V) for (const a of v.r || []) if (a.path && a.k === 'sign') a.url = '/api/vfile?p=' + encodeURIComponent(a.path);
  if (me.role === 'hosp') base.nextCgCode = nextCgCode(cgCount, today, env.cgPrefix());
  return base;
}
