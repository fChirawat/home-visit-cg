// Mutations: (1) session profile given, (2) permission matrix checked in code, (3) zod validation,
// (4) repository call. Server actions in src/app/actions.ts are thin wrappers (+ revalidatePath).
import { z } from 'zod';
import { INHOME } from '@/lib/domain/inhome';
import { HEAD_PRE, HEAD_T, headFields } from '@/lib/domain/visithead';
import type { Leaf } from '@/lib/domain/engine';
import {
  Engine,
  NUM_RE,
  blankBad,
  bmi,
  leafOn,
  rowsBad,
  ROWS_NEED,
  rowsShown,
  defF,
  leaves,
  MISS_WHY,
  UNLOCK_MS,
  numShown,
  oneShown,
  scoreBad,
  nextCgCode,
  nextPatientCode,
  tdays,
} from '@/lib/domain/engine';
import type { Answer, Field } from '@/lib/domain/types';
import { todayParts } from '@/lib/format/thai';
import { zonedToIso } from '@/lib/format/tz';
import type { Repos } from '@/lib/data/repos';
import type { PatientRow, ProfileRow } from '@/lib/data/rows';
import { loadWorld, offsetToDay } from '@/lib/data/world';

export class Forbidden extends Error {
  constructor(m = 'forbidden') {
    super(m);
  }
}
export class Invalid extends Error {}

const need = (me: ProfileRow | null, ...roles: ProfileRow['role'][]) => {
  if (!me || !roles.includes(me.role)) throw new Forbidden();
  return me;
};

async function ownPatient(R: Repos, me: ProfileRow, code: string): Promise<PatientRow> {
  const p = await R.patients.byCode(code);
  if (!p) throw new Forbidden('no patient');
  if (me.role === 'hosp' && p.facility_id !== me.facility_id) throw new Forbidden('other facility');
  if (me.role === 'cg' && p.assigned_cg_id !== me.id) throw new Forbidden('not your patient');
  if (me.role === 'admin') throw new Forbidden();
  return p;
}

// ---------- admin ----------
export const FacilityIn = z.object({
  name: z.string().trim().min(1),
  code: z.string().trim(),
  email: z.string().trim().min(1),
  password: z.string(),
});
export async function createFacility(
  R: Repos,
  me0: ProfileRow | null,
  raw: unknown,
  invite: (email: string, pw?: string) => Promise<string>,
) {
  need(me0, 'admin');
  const i = FacilityIn.parse(raw);
  const all = await R.facilities.list();
  const code = i.code || 'HC' + String(all.length + 1).padStart(3, '0');
  const f = await R.facilities.create({ code, name: i.name, email: i.email, status: 'เปิดใช้งาน' });
  const uid = await invite(i.email, i.password || undefined);
  await R.profiles.create({ id: uid, role: 'hosp', facility_id: f.id, code, display_name: i.name, email: i.email, status: 'active' });
  return f;
}

// ---------- hosp: accounts ----------
/** owner-requested CG phone: digits, spaces, '-', '+' only; '' = not given */
export const PHONE_RE = /^[0-9+\-\s]{0,20}$/;
const Phone = z.string().trim().regex(PHONE_RE);
// owner decision: by default the hosp user sets the CG's initial password (the CG can sign in right away);
// without a password an invitation e-mail is sent and the CG sets it on /set-password.
export const CgIn = z.object({
  name: z.string().trim().min(1),
  email: z.string().trim().min(1),
  phone: Phone.optional(),
  password: z.string().min(6).max(72).optional(),
});
export async function createCg(
  R: Repos,
  me0: ProfileRow | null,
  raw: unknown,
  createUser: (email: string, password?: string) => Promise<string>,
  prefix: string,
) {
  const me = need(me0, 'hosp');
  const i = CgIn.parse(raw);
  const code = nextCgCode(await R.profiles.countCgs(), todayParts(), prefix);
  const uid = await createUser(i.email, i.password || undefined);
  await R.profiles.create({
    id: uid,
    role: 'cg',
    facility_id: me.facility_id,
    code,
    display_name: i.name,
    email: i.email,
    status: 'active',
    ...(i.phone ? { phone: i.phone } : {}),
  });
  return code;
}

async function ownCg(R: Repos, me: ProfileRow, code: unknown) {
  const cg = await R.profiles.byCode(z.string().parse(code));
  if (!cg || cg.role !== 'cg' || cg.facility_id !== me.facility_id) throw new Forbidden('cg');
  return cg;
}

/** owner-requested: hosp edits name / e-mail / phone of a CG of its own facility (e-mail also changes the login). */
export const CgEditIn = z.object({ name: z.string().trim().min(1), email: z.string().trim().toLowerCase().email(), phone: Phone });
export async function updateCg(
  R: Repos,
  me0: ProfileRow | null,
  code: unknown,
  raw: unknown,
  auth: { updateEmail(userId: string, email: string): Promise<void> },
) {
  const me = need(me0, 'hosp');
  const cg = await ownCg(R, me, code);
  const i = CgEditIn.parse(raw);
  const emailChanged = i.email !== cg.email.toLowerCase();
  if (emailChanged) {
    const taken = await R.profiles.byEmail(i.email);
    if (taken && taken.id !== cg.id) throw new Invalid('อีเมลนี้ถูกใช้แล้ว');
    await auth.updateEmail(cg.id, i.email);
  }
  try {
    await R.profiles.update(cg.id, { display_name: i.name, email: emailChanged ? i.email : cg.email, phone: i.phone });
  } catch (e) {
    if (emailChanged) await auth.updateEmail(cg.id, cg.email).catch(() => undefined); // keep login and profile in step
    throw e;
  }
}

/** owner-requested: hosp sets a new password (typed by the hosp user) for a CG of its own facility. */
export const PW_MIN = 6; // Supabase Auth default minimum
export const NewPassword = z.string().min(PW_MIN).max(72);
export async function setCgPassword(
  R: Repos,
  me0: ProfileRow | null,
  code: unknown,
  password: unknown,
  auth: { setPassword(userId: string, password: string): Promise<void> },
) {
  const me = need(me0, 'hosp');
  const cg = await ownCg(R, me, code);
  await auth.setPassword(cg.id, NewPassword.parse(password));
}

/** owner-requested: e-mail the CG a one-time link to set the password themself. Returns the address used. */
export async function sendCgPasswordLink(
  R: Repos,
  me0: ProfileRow | null,
  code: unknown,
  auth: { sendPasswordLink(email: string, redirectTo: string): Promise<void> },
  redirectTo: string,
) {
  const me = need(me0, 'hosp');
  const cg = await ownCg(R, me, code);
  await auth.sendPasswordLink(cg.email, redirectTo);
  return cg.email;
}

/** /set-password: whoever holds a valid invite/recovery link token sets the password of THAT account only. */
export const LINK_BAD = 'ลิงก์นี้ใช้ไม่ได้หรือหมดอายุแล้ว ขอให้ รพ.สต. ส่งลิงก์ใหม่';
export async function setPasswordFromLink(
  token: unknown,
  password: unknown,
  auth: { userFromLinkToken(token: string): Promise<string | null>; setPassword(userId: string, password: string): Promise<void> },
) {
  const pw = NewPassword.parse(password);
  const uid = await auth.userFromLinkToken(z.string().max(4096).parse(token));
  if (!uid) throw new Invalid(LINK_BAD);
  await auth.setPassword(uid, pw);
}

// ---------- hosp: patients ----------
export const PatientIn = z.object({ name: z.string().trim().min(1), phone: z.string().trim().min(1), address: z.string().trim().min(1) });
export async function createPatient(R: Repos, me0: ProfileRow | null, raw: unknown) {
  const me = need(me0, 'hosp');
  const i = PatientIn.parse(raw);
  return R.patients.create({
    code: nextPatientCode(await R.patients.countAll()),
    facility_id: me.facility_id!,
    name: i.name,
    phone: i.phone,
    address: i.address,
    age: '',
    sex: '',
    citizen_id: '',
    level_group: '',
    disease: '',
    relative_name: '',
    relative_relation: '',
    relative_phone: '',
    symptom: '',
    assignee_type: null,
    assigned_cg_id: null,
  });
}

export const PatientEditIn = z.object({
  n: z.string().min(1),
  ph: z.string(),
  ad: z.string(),
  age: z.string(),
  sex: z.string(),
  cid: z.string(),
  grp: z.string(),
  dz: z.string(),
  rn: z.string(),
  rr: z.string(),
  rp: z.string(),
  // owner-requested (0012)
  hn: z.string().default(''),
  mo: z.string().default(''),
  vl: z.string().default(''),
  ra: z.string().default(''),
  // owner request (0013): house position "lat, lng" or empty
  lc: z
    .string()
    .regex(/^(-?\d{1,3}\.\d+, -?\d{1,3}\.\d+)?$/)
    .default(''),
});
export async function updatePatient(R: Repos, me0: ProfileRow | null, code: string, raw: unknown) {
  const me = need(me0, 'hosp');
  const p = await ownPatient(R, me, code);
  const v = PatientEditIn.parse(raw);
  await R.patients.update(p.id, {
    name: v.n,
    phone: v.ph,
    address: v.ad,
    age: v.age,
    sex: v.sex,
    citizen_id: v.cid,
    level_group: v.grp,
    disease: v.dz,
    relative_name: v.rn,
    relative_relation: v.rr,
    relative_phone: v.rp,
    house_no: v.hn,
    moo: v.mo,
    village: v.vl,
    caregiver_age: v.ra,
    home_loc: v.lc,
  });
}

export async function updateSymptom(R: Repos, me0: ProfileRow | null, code: string, raw: unknown) {
  const me = need(me0, 'hosp');
  const p = await ownPatient(R, me, code);
  await R.patients.update(p.id, { symptom: z.string().parse(raw) });
}

async function caretakerPatch(R: Repos, me: ProfileRow, caretaker: string) {
  if (caretaker === 'HOSP') return { assignee_type: 'hosp' as const, assigned_cg_id: null };
  const cg = await R.profiles.byCode(caretaker);
  if (!cg || cg.role !== 'cg' || cg.facility_id !== me.facility_id) throw new Forbidden('cg not in facility');
  return { assignee_type: 'cg' as const, assigned_cg_id: cg.id };
}

export async function assignCaretaker(R: Repos, me0: ProfileRow | null, codes: unknown, caretaker: unknown) {
  const me = need(me0, 'hosp');
  const cs = z.array(z.string()).min(1).parse(codes);
  const patch = await caretakerPatch(R, me, z.string().min(1).parse(caretaker));
  const ps = await Promise.all(cs.map((c) => ownPatient(R, me, c)));
  // every selected patient must have >=1 topic with >=1 day (go3)
  const tks = await R.topics.listByPatients(ps.map((p) => p.id));
  if (!ps.every((p) => tks.some((t) => t.patient_id === p.id && t.days.length)))
    throw new Invalid('ผู้ป่วยทุกคนต้องมีหัวข้อการตรวจและวันตรวจอย่างน้อย 1 หัวข้อ');
  for (const p of ps) {
    await R.patients.update(p.id, withAssignedAt(p, patch));
    await releaseOld(R, me, p, patch.assigned_cg_id, patch.assignee_type === 'hosp');
  }
}

/** owner-requested CG notification: the patient's previous CG is told it no longer cares for the patient. */
async function releaseOld(R: Repos, me: ProfileRow, p: PatientRow, newCgId: string | null, toHosp = false) {
  if (p.assignee_type !== 'cg' || !p.assigned_cg_id || p.assigned_cg_id === newCgId) return;
  const to = newCgId
    ? 'CG: ' + ((await R.profiles.byId(newCgId))?.display_name || '')
    : toHosp
      ? (await R.facilities.byId(me.facility_id!))?.name || ''
      : '';
  await R.notifications.release({
    cg_id: p.assigned_cg_id,
    facility_id: me.facility_id!,
    patient_code: p.code,
    patient_name: p.name,
    to_name: to,
  });
}

/** caretaker = CG code | 'HOSP' | 'NONE' (owner-requested, from the CG accounts page: take the patient off the CG). */
export async function changeCaretaker(R: Repos, me0: ProfileRow | null, code: unknown, caretaker: unknown) {
  const me = need(me0, 'hosp');
  const p = await ownPatient(R, me, z.string().parse(code));
  const c = z.string().min(1).parse(caretaker);
  if (c === 'NONE') {
    await R.patients.update(p.id, { assignee_type: null, assigned_cg_id: null });
    return releaseOld(R, me, p, null);
  }
  const patch = await caretakerPatch(R, me, c);
  await R.patients.update(p.id, withAssignedAt(p, patch));
  await releaseOld(R, me, p, patch.assigned_cg_id, patch.assignee_type === 'hosp');
}

/** owner-requested CG notification: stamp every assignment to a CG (also a repeated one to the same CG). */
function withAssignedAt(_p: PatientRow, patch: { assignee_type: 'cg' | 'hosp'; assigned_cg_id: string | null }) {
  if (patch.assignee_type !== 'cg') return patch;
  return { ...patch, assigned_at: new Date().toISOString() };
}

/** owner-requested CG notification: a topic (appointment) of a CG's patient was added / edited / deleted. */
async function scheduleChanged(R: Repos, p: PatientRow) {
  if (p.assignee_type === 'cg') await R.patients.update(p.id, { schedule_changed_at: new Date().toISOString() });
}

// ---------- hosp: topics ----------
const LeafIn = z.object({
  l: z.string().trim().min(1),
  k: z.enum(['text', 'num', 'check', 'photo', 'one', 'many', 'gps', 'sign']),
  rq: z.union([z.literal(0), z.literal(1)]),
  u: z.string().optional(),
  o: z.array(z.string()).optional(),
  sc: z.object({ mn: z.number().int(), mx: z.number().int(), bd: z.array(z.tuple([z.number(), z.number(), z.string()])) }).optional(),
  // owner: a number that opens one row per unit (typed box + choice), settable in the wizard on any number field
  rw: z.array(z.string()).optional(),
  rh: z.tuple([z.string(), z.string()]).optional(),
});
// owner request (IN HOME SSS): a main item may hold sub-fields (one level only); a sub-field may be a computed BMI
const SubIn = LeafIn.extend({
  cb: z.object({ k: z.literal('bmi'), w: z.number().int().min(0), h: z.number().int().min(0) }).optional(),
  sh: z.object({ i: z.number().int().min(0), v: z.string() }).optional(),
  ln: z.union([z.literal(0), z.literal(1)]).optional(),
});
const FieldIn = LeafIn.extend({ sub: z.array(SubIn).optional() });
export const TopicIn = z.object({
  id: z.string().optional(),
  n: z.string().trim().min(1),
  s: z.string().regex(/^[ชกย]{1,3}$/),
  f: z.array(FieldIn),
  d: z.record(z.string(), z.array(z.number().int().min(1).max(31))),
});
export async function upsertTopic(R: Repos, me0: ProfileRow | null, code: string, raw: unknown) {
  const me = need(me0, 'hosp');
  const p = await ownPatient(R, me, code);
  const t = TopicIn.parse(raw);
  const clean = <T extends Field>(z0: T): T => ({
    ...z0,
    l: z0.l.trim(),
    o: (z0.o || []).map((s) => s.trim()).filter(Boolean),
    ...(z0.rw ? { rw: z0.rw.map((s) => s.trim()).filter(Boolean) } : {}),
    ...(z0.rh ? { rh: z0.rh.map((s) => s.trim()) as [string, string] } : {}),
  });
  const f: Field[] = t.f.map((z0) => {
    const c = clean(z0);
    if (z0.sub) c.sub = z0.sub.map(clean);
    return c;
  });
  const flat = f.flatMap((x) => (x.sub && x.sub.length ? x.sub : [x]));
  if (flat.some((x) => (x.k === 'one' || x.k === 'many') && (x.o || []).length < 2))
    throw new Invalid('ช่องแบบเลือกต้องมีอย่างน้อย 2 ตัวเลือก');
  if (flat.some((x) => x.rw && (x.k !== 'num' || !x.rw.length))) throw new Invalid(ROWS_NEED);
  const s = [...'ชกย'].filter((c) => t.s.includes(c)).join('');
  const { TY, TM } = todayParts();
  const days = [...new Set(Object.entries(t.d).flatMap(([o, ds]) => ds.map((d) => offsetToDay(Number(o), d, TY, TM))))].sort();
  if (!days.length) throw new Invalid('เลือกวันที่ต้องตรวจอย่างน้อย 1 วัน');
  if (t.id) {
    const cur = await R.topics.byId(t.id);
    if (!cur || cur.patient_id !== p.id) throw new Forbidden('topic');
    await R.topics.update(t.id, { name: t.n, rounds: s, fields: f }, days);
  } else {
    const n = (await R.topics.listByPatients([p.id])).length;
    await R.topics.create(
      {
        patient_id: p.id,
        position: n ? Math.max(...(await R.topics.listByPatients([p.id])).map((x) => x.position)) + 1 : 0,
        name: t.n,
        rounds: s,
        fields: f,
      },
      days,
    );
  }
  await scheduleChanged(R, p);
}

export async function deleteTopic(R: Repos, me0: ProfileRow | null, topicId: unknown) {
  const me = need(me0, 'hosp');
  const t = await R.topics.byId(z.string().parse(topicId));
  if (!t) throw new Forbidden('topic');
  const p = await R.patients.byId(t.patient_id);
  if (!p || p.facility_id !== me.facility_id) throw new Forbidden('topic');
  await R.topics.delete(t.id);
  await scheduleChanged(R, p);
}

// ---------- visits ----------
export const SubmitIn = z.object({
  code: z.string(),
  round: z.string(),
  values: z.record(z.string(), z.union([z.string(), z.boolean()])),
  paths: z.record(z.string(), z.string()).default({}),
  // owner request: a late record of a reported round — the day and the time it was really visited
  late: z
    // time: required for a past day; a reported round of TODAY (owner request) is recorded now, no time asked
    .object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional() })
    .optional(),
});

/** Builds answers exactly like the Reference doRec() and validates like saveRec(). */
export function buildAnswers(
  E: Engine,
  code: string,
  values: Record<string, string | boolean>,
  late?: { MI: number; d: number; c: string; same?: boolean },
) {
  const p = E.pt(code)!;
  // owner request: a late record uses the topics of the missed day / round; GPS is not asked, a signature is optional
  const sp = late ? E.recSpecAt(p, late.MI, late.d, late.c) : E.recSpec(p);
  const r: Answer[] = [];
  const ids: string[] = []; // field id of each answer (hidden conditional fields are skipped)
  let bad = 0;
  // owner: the header of every record form (type of visit, patient, caregiver) — saved only when filled in
  const head: Answer[] = [],
    headIds: string[] = [];
  const parts: [string, Leaf[], Answer[], string[]][] = [[HEAD_T, leaves(headFields(), HEAD_PRE), head, headIds]];
  sp.T.forEach((o) => parts.push([o.t.n, leaves(o.t.f || [], 'f_' + o.ti, o.t.n === INHOME), r, ids]));
  parts.forEach(([tn, lfs, out, outIds]) =>
    lfs.forEach((lf) => {
      const { id, f, lab, x, calc } = lf;
      // owner: a conditional sub-field whose condition is not met is neither checked nor saved
      if (!leafOn(lf, (k) => values[k])) return;
      // owner: BMI is never trusted from the client — recomputed from weight / height
      const raw = calc ? bmi(String(values[calc[0]] ?? ''), String(values[calc[1]] ?? '')) : values[id];
      const xv = x ? String(values[x] ?? '') : '';
      const v0 = f.k === 'check' ? !!raw : String(raw ?? '').trim();
      // a same-day record of a reported round is checked like a normal record
      const loose = !!late && !late.same;
      if (loose && f.k === 'gps') {
        out.push({ t: tn, l: lab, k: f.k, v: '-' });
        outIds.push(id);
        return;
      }
      let invalid = !!f.rq && !(loose && f.k === 'sign') && !v0;
      if (!invalid && f.k === 'num' && v0 && !NUM_RE.test(String(v0))) invalid = true;
      if (!invalid && f.k === 'num' && scoreBad(f, String(v0))) invalid = true;
      if (!invalid && x && blankBad(String(v0), xv)) invalid = true;
      // owner (ข้อ 4): a count with per-person rows — whole number, every row filled
      if (!invalid && f.rw && v0 && (!/^\d+$/.test(String(v0)) || rowsBad(id, v0, (k) => values[k]))) invalid = true;
      if (invalid) bad++;
      let v = f.k === 'check' ? (raw ? 'ทำแล้ว' : 'ไม่ได้ทำ') : String(raw ?? '').trim();
      if (f.k === 'num') v = f.rw ? rowsShown(f, id, v, (k) => values[k]) : numShown(f, v);
      if (x) v = oneShown(v, xv);
      out.push({ t: tn, l: lab, k: f.k, v: v || '-' });
      outIds.push(id);
    }),
  );
  if (head.some((a) => a.v !== '-')) {
    r.unshift(...head);
    ids.unshift(...headIds);
  }
  return { sp, r, bad, ids };
}

export async function submitVisit(
  R: Repos,
  me0: ProfileRow | null,
  raw: unknown,
  at: { iso: string },
  storeSign: (patientId: string, dataUrl: string) => Promise<string>,
) {
  const me = need(me0, 'cg', 'hosp');
  const i = SubmitIn.parse(raw);
  const p = await ownPatient(R, me, i.code);
  if (me.role === 'hosp' && p.assignee_type !== 'hosp') throw new Forbidden('hosp may record only HOSP-assigned patients');
  const W = await loadWorld(R, me);
  const E = new Engine(W);
  let late: { MI: number; d: number; c: string; same?: boolean } | undefined, visitedAt = at.iso;
  if (i.late) {
    const pt = E.pt(i.code)!;
    const [MI, d] = E.dayOf(i.late.day);
    const a = E.apptsOn(pt, MI, d).find((z) => z.c === i.round);
    if (!a || !a.rep || a.done) throw new Invalid('ต้องแจ้งไม่ได้ตรวจก่อน จึงจะบันทึกย้อนหลังได้');
    const w = E.win(pt, MI, d, i.round, Date.now());
    if (w === 'today') late = { MI, d, c: i.round, same: true }; // owner request: recorded now, same day
    else {
      if (w !== 'open' && w !== 'unlocked') throw new Invalid('เลยกำหนดบันทึกย้อนหลังแล้ว');
      if (!i.late.time) throw new Invalid('เลือกเวลาที่ไปตรวจจริงก่อน');
      late = { MI, d, c: i.round };
      const [hh, mm] = i.late.time.split(':').map(Number),
        M = E.mon(MI);
      visitedAt = zonedToIso(M.y, M.m, d, hh, mm);
    }
  }
  const { sp, r, bad, ids } = buildAnswers(E, i.code, i.values, late);
  if (sp.c !== i.round) throw new Invalid('out-of-order round');
  if (bad) throw new Invalid('กรอกช่องที่มี * ให้ครบ และช่องตัวเลขต้องเป็นตัวเลข');
  // evidence files: photos were uploaded beforehand (paths), signatures are uploaded here
  for (let k = 0; k < r.length; k++) {
    const a = r[k],
      id = ids[k];
    if (a.k === 'photo' && i.paths[id]) a.path = i.paths[id];
    if (a.k === 'sign' && a.v !== '-' && a.v.startsWith('data:image/png')) {
      a.path = await storeSign(p.id, a.v);
      a.v = 'ลายเซ็น';
    }
  }
  return R.visits.create({
    patient_id: p.id,
    recorded_by_type: me.role === 'hosp' ? 'hosp' : 'cg',
    recorded_by: me.id,
    visited_at: visitedAt,
    round: sp.c || null,
    status: 'ตรวจแล้ว',
    answers: r,
    legacy: null,
    comment: '',
    ...(late ? { late: true } : {}),
  });
}

export async function saveVisitComment(R: Repos, me0: ProfileRow | null, id: unknown, cm: unknown) {
  const me = need(me0, 'hosp');
  const v = await R.visits.byId(z.string().parse(id));
  if (!v) throw new Forbidden('visit');
  const p = await R.patients.byId(v.patient_id);
  if (!p || p.facility_id !== me.facility_id) throw new Forbidden('visit');
  await R.visits.setComment(v.id, z.string().parse(cm));
}

export async function uploadVisitFile(R: Repos, me0: ProfileRow | null, code: string, name: string, bytes: Uint8Array, type: string) {
  const me = need(me0, 'cg', 'hosp');
  const p = await ownPatient(R, me, code);
  if (me.role === 'hosp' && p.assignee_type !== 'hosp') throw new Forbidden();
  const safe = name.replace(/[^\w.-]+/g, '_').slice(-80);
  return R.files.put(`${p.id}/${Date.now()}-${safe}`, bytes, type || 'application/octet-stream');
}

// ---------- daily maintenance (owner request: nobody looks after the site after hand-over) ----------
/** Clean-up starts above HIGH of the storage limit and removes the oldest visit photos down to LOW. */
export const STORE_HIGH = 0.8;
export const STORE_LOW = 0.6;
const stamp = (path: string) => Number(/(?:^|\/)(\d{10,})-/.exec(path)?.[1] ?? 0);
/**
 * 1) a small database read every day, so a free Supabase project is never paused for inactivity;
 * 2) when visit files take more than STORE_HIGH of `limitBytes`, delete the oldest PHOTOS (never signatures)
 *    until they take at most STORE_LOW. Visit records themselves are never touched.
 */
export async function dailyMaintenance(R: Repos, limitBytes: number) {
  await R.facilities.list();
  const files = await R.files.list();
  let total = files.reduce((s, f) => s + f.size, 0);
  const before = total;
  const gone: string[] = [];
  if (total > limitBytes * STORE_HIGH) {
    const photos = files.filter((f) => !/-signature\.png$/.test(f.path)).sort((a, b) => stamp(a.path) - stamp(b.path));
    for (const f of photos) {
      if (total <= limitBytes * STORE_LOW) break;
      gone.push(f.path);
      total -= f.size;
    }
    if (gone.length) await R.files.remove(gone);
  }
  return { before, after: total, removed: gone.length };
}

// ---------- facility banner photos (owner-requested) ----------
export const PHOTO_MAX = 10;
export const PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const PhotoName = z.string().regex(/^\d{13}-[a-z0-9]{6}\.(jpg|png|webp)$/);

function photoOwner(me0: ProfileRow | null) {
  const me = need(me0, 'hosp');
  if (!me.facility_id) throw new Forbidden('facility');
  return me.facility_id;
}
/** hosp sees its own photos; a CG sees (read-only) the photos of the รพ.สต. it belongs to. */
export async function listFacilityPhotos(R: Repos, me0: ProfileRow | null) {
  const me = need(me0, 'hosp', 'cg');
  if (!me.facility_id) throw new Forbidden('facility');
  return R.photos.list(me.facility_id);
}
/** one banner photo of the caller's own facility (hosp or its CG) */
export async function readFacilityPhoto(R: Repos, me0: ProfileRow | null, name: unknown) {
  const me = need(me0, 'hosp', 'cg');
  if (!me.facility_id) throw new Forbidden('facility');
  return R.photos.get(me.facility_id, PhotoName.parse(name));
}
/** a visit file ('{patient}/{file}': signature / photo) — hosp: its facility's patients; cg: its own patients */
export async function readVisitFile(R: Repos, me0: ProfileRow | null, path: unknown) {
  const me = need(me0, 'hosp', 'cg');
  const p0 = z.string().regex(/^[\w-]{1,64}\/[\w.-]{1,120}$/).parse(path);
  const pt = await R.patients.byId(p0.split('/')[0]);
  if (!pt) throw new Forbidden('file');
  if (me.role === 'hosp' ? pt.facility_id !== me.facility_id : pt.assigned_cg_id !== me.id) throw new Forbidden('file');
  return R.files.get(p0);
}
export async function addFacilityPhoto(R: Repos, me0: ProfileRow | null, bytes: Uint8Array, type: string) {
  const fid = photoOwner(me0);
  const ext = PHOTO_TYPES[type];
  if (!ext) throw new Invalid('type');
  if (!bytes.length || bytes.length > PHOTO_BYTES) throw new Invalid('size');
  if ((await R.photos.list(fid)).length >= PHOTO_MAX) throw new Invalid('max');
  await R.photos.put(fid, `${Date.now()}-${Math.random().toString(36).slice(2, 8).padEnd(6, '0')}.${ext}`, bytes, type);
}
export async function deleteFacilityPhoto(R: Repos, me0: ProfileRow | null, name: unknown) {
  await R.photos.remove(photoOwner(me0), PhotoName.parse(name));
}

// ---------- missed rounds (owner request) ----------
export const MissIn = z.object({
  code: z.string(),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  round: z.enum(['ช', 'ก', 'ย']),
  reason: z.string().trim().min(1).max(200),
  note: z.string().trim().max(500).default(''),
  gps: z.string().trim().max(60).default(''),
});
/** The CG (or the รพ.สต. for its own patients) tells why a round was not visited. */
export async function reportMissed(R: Repos, me0: ProfileRow | null, raw: unknown, now = Date.now()) {
  const me = need(me0, 'cg', 'hosp');
  const i = MissIn.parse(raw);
  const pr = await ownPatient(R, me, i.code);
  if (me.role === 'hosp' && pr.assignee_type !== 'hosp') throw new Forbidden('hosp may report only HOSP-assigned patients');
  const why = i.reason;
  if (!MISS_WHY.includes(why) && !/^อื่นๆ: .{1,190}$/.test(why)) throw new Invalid('เลือกเหตุผล');
  const E = new Engine(await loadWorld(R, me));
  const p = E.pt(i.code)!;
  const [MI, d] = E.dayOf(i.day);
  const L = E.apptsOn(p, MI, d),
    a = L.find((z) => z.c === i.round);
  if (!a) throw new Invalid('ไม่มีนัดตรวจรอบนี้');
  if (a.done || a.rep) throw new Invalid('รอบนี้บันทึกหรือแจ้งไว้แล้ว');
  const w = E.win(p, MI, d, i.round, now);
  if (w === 'future' || w === 'locked') throw new Invalid('เลยกำหนดแจ้งแล้ว ขอ รพ.สต. ปลดล็อกก่อน');
  if (w === 'today') {
    // today: only the next round still open, and "visited, not recorded" makes no sense (record it now)
    if (L.find((z) => !z.done && !z.rep) !== a) throw new Invalid('out-of-order round');
    if (why === MISS_WHY[0]) throw new Invalid('เลือกเหตุผล');
  }
  await R.misses.create({
    patient_id: pr.id,
    day: i.day,
    round: i.round,
    reason: why,
    note: i.note,
    gps: i.gps,
    reported_by: me.id,
    reported_by_type: me.role === 'hosp' ? 'hosp' : 'cg',
  });
}

export const RoundIn = z.object({ code: z.string(), day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), round: z.enum(['ช', 'ก', 'ย']) });
async function lockedRound(R: Repos, me: ProfileRow, raw: unknown, now: number) {
  const i = RoundIn.parse(raw);
  const pr = await ownPatient(R, me, i.code);
  const E = new Engine(await loadWorld(R, me));
  const p = E.pt(i.code)!;
  const [MI, d] = E.dayOf(i.day);
  const a = E.apptsOn(p, MI, d).find((z) => z.c === i.round);
  if (!a || a.done) throw new Invalid('ไม่มีรอบที่ต้องปลดล็อก');
  if (E.win(p, MI, d, i.round, now) !== 'locked') throw new Invalid('รอบนี้ยังไม่ถูกล็อก');
  return { i, pr, prev: E.unlockOf(p, MI, d, i.round) };
}
/** A CG asks the รพ.สต. to unlock a round past the 3 days. */
export async function requestUnlock(R: Repos, me0: ProfileRow | null, raw: unknown, now = Date.now()) {
  const me = need(me0, 'cg');
  const { i, pr, prev } = await lockedRound(R, me, raw, now);
  if (prev?.st === 'pending') return;
  await R.misses.saveUnlock({
    patient_id: pr.id,
    day: i.day,
    round: i.round,
    status: 'pending',
    requested_by: me.id,
    requested_at: new Date(now).toISOString(),
    note: '',
    decided_by: null,
    decided_at: null,
    until: null,
  });
}
/** The รพ.สต. unlocks a round by itself (from the calendar), without a request. */
export async function unlockDirect(R: Repos, me0: ProfileRow | null, raw: unknown, now = Date.now()) {
  const me = need(me0, 'hosp');
  const { i, pr, prev } = await lockedRound(R, me, raw, now);
  await R.misses.saveUnlock({
    patient_id: pr.id,
    day: i.day,
    round: i.round,
    status: 'approved',
    requested_by: prev?.st === 'pending' ? (await R.misses.unlockById(prev.id))?.requested_by ?? null : null,
    requested_at: prev?.st === 'pending' ? prev.at : null,
    note: '',
    decided_by: me.id,
    decided_at: new Date(now).toISOString(),
    until: new Date(now + UNLOCK_MS).toISOString(),
  });
}
export const DecideIn = z.object({ id: z.string().min(1).max(64), ok: z.boolean(), note: z.string().trim().max(500).default('') });
/** The รพ.สต. allows (open for 1 day) or refuses (optional note) a CG's request. */
export async function decideUnlock(R: Repos, me0: ProfileRow | null, raw: unknown, now = Date.now()) {
  const me = need(me0, 'hosp');
  const i = DecideIn.parse(raw);
  const u = await R.misses.unlockById(i.id);
  if (!u) throw new Forbidden('unlock');
  const p = await R.patients.byId(u.patient_id);
  if (!p || p.facility_id !== me.facility_id) throw new Forbidden('unlock');
  if (u.status !== 'pending') throw new Invalid('คำขอนี้ตัดสินแล้ว');
  await R.misses.saveUnlock({
    patient_id: u.patient_id,
    day: String(u.day).slice(0, 10),
    round: u.round,
    status: i.ok ? 'approved' : 'denied',
    requested_by: u.requested_by,
    requested_at: u.requested_at,
    note: i.ok ? '' : i.note,
    decided_by: me.id,
    decided_at: new Date(now).toISOString(),
    until: i.ok ? new Date(now + UNLOCK_MS).toISOString() : null,
  });
}

// ---------- notification bell (owner-requested) ----------
export const ReadIn = z.array(z.string().min(1).max(64)).max(200);
/** Marks visits as read in the caller's bell. Only visits the caller may see are accepted (as RLS in 0006). */
export const KEY_TODAY = /^td:\d{4}-\d{2}-\d{2}$/;
export const KEY_ASSIGN = /^(?:as|sc):([\w-]{1,40}):\d{1,15}$/;
export const KEY_RELEASE = /^rl:([\w-]{1,40})$/;
export const KEY_MISS = /^(mr|ur|ud):([\w-]{1,40})(?::\d{1,15})?$/;
export const KEY_MSUM = /^ms:\d{4}-\d{2}-\d{2}$/;
export async function markNotificationsRead(R: Repos, me0: ProfileRow | null, raw: unknown) {
  const me = need(me0, 'hosp', 'cg');
  const all = [...new Set(ReadIn.parse(raw))];
  // CG items that are not visits (owner-requested): today's appointments, assignment of one of MY patients
  const keys = all.filter((k) => /^(td|as|sc|rl|mr|ms|ur|ud):/.test(k));
  const ids = all.filter((k) => !keys.includes(k));
  if (keys.length) {
    for (const k of keys) {
      // owner request (missed rounds): reports / requests / decisions of patients the caller may see, daily summary
      const m = KEY_MISS.exec(k);
      if (m) {
        const row = m[1] === 'mr' ? await R.misses.byId(m[2]) : await R.misses.unlockById(m[2]);
        const p = row ? await R.patients.byId(row.patient_id) : null;
        const mine = !!p && (me.role === 'hosp' ? p.facility_id === me.facility_id : p.assigned_cg_id === me.id);
        if (!mine) throw new Forbidden('key');
        continue;
      }
      if (me.role === 'hosp' && KEY_MSUM.test(k)) continue;
      if (me.role !== 'cg') throw new Forbidden('key');
      const a = KEY_ASSIGN.exec(k);
      const rl = KEY_RELEASE.exec(k);
      const ok =
        KEY_TODAY.test(k) ||
        (a && (await R.patients.byId(a[1]))?.assigned_cg_id === me.id) ||
        (rl && (await R.notifications.releaseById(rl[1]))?.cg_id === me.id);
      if (!ok) throw new Forbidden('key');
    }
    await R.notifications.markKeys(me.id, keys);
  }
  if (!ids.length) return;
  const ok = await Promise.all(
    ids.map(async (id) => {
      const v = await R.visits.byId(id);
      const p = v ? await R.patients.byId(v.patient_id) : null;
      if (!p) return false;
      return me.role === 'hosp' ? p.facility_id === me.facility_id : p.assigned_cg_id === me.id;
    }),
  );
  if (ok.some((x) => !x)) throw new Forbidden('visit');
  await R.notifications.markRead(me.id, ids);
}

export { defF, tdays };
