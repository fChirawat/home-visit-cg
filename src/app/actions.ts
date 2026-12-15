'use server';
// Server Actions — thin wrappers around src/lib/server/ops.ts (permission check + zod + repository).
import { revalidatePath } from 'next/cache';
import { cookies, headers } from 'next/headers';
import { auth } from '@/lib/auth/provider';
import { currentProfile } from '@/lib/auth/session';
import { HOME, ROLE_COOKIE, sign } from '@/lib/auth/sign';
import { repos } from '@/lib/data';
import { loadWorld, worldStamp } from '@/lib/data/world';
import { env } from '@/lib/env';
import { todayParts, zonedParts } from '@/lib/format/thai';
import { zonedToIso } from '@/lib/format/tz';
import * as ops from '@/lib/server/ops';

export type Res<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

async function run<T>(fn: () => Promise<T>): Promise<Res<T>> {
  try {
    const data = await fn();
    revalidatePath('/', 'layout');
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

async function ctx() {
  const R = await repos();
  return { R, me: await currentProfile() };
}

// ---------- auth ----------
async function finishLogin(userId: string) {
  const p = await (await repos()).profiles.byId(userId);
  if (!p) return null;
  (await cookies()).set(ROLE_COOKIE, await sign(p.role, env.sessionSecret()), { httpOnly: true, sameSite: 'lax', path: '/' });
  return HOME[p.role];
}

/** Email or CG code + password. A CG code is resolved to its e-mail on the server. */
export async function signInAction(identifier: string, password: string): Promise<Res<string>> {
  let email = (identifier || '').trim();
  if (/^CG\d+$/i.test(email)) {
    const p = await (await repos()).profiles.byCode(email.toUpperCase());
    if (!p) return { ok: false, error: 'อีเมล/รหัสผ่านไม่ถูกต้อง' };
    email = p.email;
  }
  const id = email && password ? await auth().signIn(email, password) : null;
  const home = id ? await finishLogin(id) : null;
  return home ? { ok: true, data: home } : { ok: false, error: 'อีเมล/รหัสผ่านไม่ถูกต้อง' };
}

const DEMO: Record<string, () => string> = { admin: () => 'admin@example.com', hosp: () => env.demoHosp(), cg: () => env.demoCg() };
/** DEMO_MODE only: role cards sign in as the seeded demo users. */
export async function demoLoginAction(role: string): Promise<Res<string>> {
  if (!env.demo() || !DEMO[role]) return { ok: false, error: 'forbidden' };
  const id = await auth().signIn(DEMO[role](), 'Demo#12345');
  const home = id ? await finishLogin(id) : null;
  return home ? { ok: true, data: home } : { ok: false, error: 'อีเมล/รหัสผ่านไม่ถูกต้อง' };
}

export async function signOutAction(): Promise<Res> {
  await auth().signOut();
  (await cookies()).delete(ROLE_COOKIE);
  return { ok: true };
}

// ---------- admin ----------
export async function createFacility(input: { name: string; code: string; email: string; password: string }) {
  return run(async () => {
    const { R, me } = await ctx();
    await ops.createFacility(R, me, input, (e, pw) => auth().inviteUser(e, pw));
  });
}

// ---------- hosp ----------
/** Where e-mailed links land: APP_URL if set, else the origin the request came from. */
async function setPasswordUrl() {
  const h = await headers();
  const base = env.appUrl() || h.get('origin') || `${h.get('x-forwarded-proto') || 'http'}://${h.get('host')}`;
  return base.replace(/\/+$/, '') + '/set-password';
}

export async function createCg(input: { name: string; email: string; phone?: string; password?: string }) {
  return run(async () => {
    const { R, me } = await ctx();
    // with a password: account created directly (confirmed), no e-mail; without: invitation e-mail → /set-password
    const to = await setPasswordUrl();
    return ops.createCg(R, me, input, (e, pw) => auth().inviteUser(e, pw, pw ? undefined : to), env.cgPrefix());
  });
}
/** owner-requested: e-mail the CG a link to set the password themself */
export async function sendCgPasswordLink(code: string) {
  return run(async () => {
    const { R, me } = await ctx();
    return ops.sendCgPasswordLink(R, me, code, auth(), await setPasswordUrl());
  });
}
/** /set-password page (public): the token comes from the e-mailed link */
export async function setPasswordFromLink(token: string, password: string): Promise<Res> {
  try {
    await ops.setPasswordFromLink(token, password, auth());
    return { ok: true };
  } catch (e) {
    if (e instanceof ops.Invalid) return { ok: false, error: e.message };
    if (e instanceof Error && e.name === 'PasswordRejected') return { ok: false, error: e.message }; // link is fine, retry
    if (e instanceof Error && e.name === 'ZodError') return { ok: false, error: `รหัสผ่านต้องมีอย่างน้อย ${ops.PW_MIN} ตัว` };
    console.error('[set-password] failed:', e);
    return { ok: false, error: ops.LINK_BAD };
  }
}
/** owner-requested: edit a CG account (hosp, own facility) */
export async function updateCg(code: string, input: { name: string; email: string; phone: string }) {
  return run(async () => {
    const { R, me } = await ctx();
    await ops.updateCg(R, me, code, input, auth());
  });
}
/** owner-requested: set a new password for a CG (typed by the hosp user) */
export async function setCgPassword(code: string, password: string) {
  return run(async () => {
    const { R, me } = await ctx();
    await ops.setCgPassword(R, me, code, password, auth());
  });
}
export async function createPatient(input: { name: string; phone: string; address: string }) {
  return run(async () => {
    const { R, me } = await ctx();
    return (await ops.createPatient(R, me, input)).code;
  });
}
export async function updatePatient(code: string, nv: Record<string, string>) {
  return run(async () => {
    const { R, me } = await ctx();
    await ops.updatePatient(R, me, code, nv);
  });
}
export async function updateSymptom(code: string, v: string) {
  return run(async () => {
    const { R, me } = await ctx();
    await ops.updateSymptom(R, me, code, v);
  });
}
export async function assignCaretaker(codes: string[], caretaker: string) {
  return run(async () => {
    const { R, me } = await ctx();
    await ops.assignCaretaker(R, me, codes, caretaker);
  });
}
export async function changeCaretaker(code: string, caretaker: string) {
  return run(async () => {
    const { R, me } = await ctx();
    await ops.changeCaretaker(R, me, code, caretaker);
  });
}
export async function upsertTopic(code: string, topic: unknown) {
  return run(async () => {
    const { R, me } = await ctx();
    await ops.upsertTopic(R, me, code, topic);
  });
}
export async function deleteTopic(topicId: string) {
  return run(async () => {
    const { R, me } = await ctx();
    await ops.deleteTopic(R, me, topicId);
  });
}
/** Notification bell: mark these visits as read for the signed-in user (all devices). */
export async function markNotificationsRead(visitIds: string[]) {
  return run(async () => {
    const { R, me } = await ctx();
    await ops.markNotificationsRead(R, me, visitIds);
  });
}

export async function saveVisitComment(id: string, cm: string) {
  return run(async () => {
    const { R, me } = await ctx();
    await ops.saveVisitComment(R, me, id, cm);
  });
}

// ---------- missed rounds (owner request) ----------
export async function reportMissed(input: { code: string; day: string; round: string; reason: string; note: string; gps: string }) {
  return run(async () => {
    const { R, me } = await ctx();
    await ops.reportMissed(R, me, input);
  });
}
export async function requestUnlock(input: { code: string; day: string; round: string }) {
  return run(async () => {
    const { R, me } = await ctx();
    await ops.requestUnlock(R, me, input);
  });
}
export async function unlockDirect(input: { code: string; day: string; round: string }) {
  return run(async () => {
    const { R, me } = await ctx();
    await ops.unlockDirect(R, me, input);
  });
}
export async function decideUnlock(input: { id: string; ok: boolean; note: string }) {
  return run(async () => {
    const { R, me } = await ctx();
    await ops.decideUnlock(R, me, input);
  });
}

// ---------- visits ----------
export async function submitVisit(input: {
  code: string;
  round: string;
  values: Record<string, string | boolean>;
  paths: Record<string, string>;
  late?: { day: string; time?: string };
}) {
  return run(async () => {
    const { R, me } = await ctx();
    const t = todayParts(),
      z = zonedParts(new Date());
    const iso = zonedToIso(t.TY, t.TM, t.TD, z.hh, z.mm);
    const v = await ops.submitVisit(R, me, input, { iso }, async (pid, dataUrl) => {
      const bytes = Buffer.from(dataUrl.split(',')[1] || '', 'base64');
      return R.files.put(`${pid}/${Date.now()}-signature.png`, new Uint8Array(bytes), 'image/png');
    });
    return v.id;
  });
}

// Owner request ("check first, load only if something changed"): the fingerprint of the caller's data right
// now. LiveSync compares it with the page's own before reloading after a pause; no revalidation here.
export async function dataStamp(): Promise<string | null> {
  try {
    const me = await currentProfile();
    if (!me) return null;
    return worldStamp(await loadWorld(await repos(), me));
  } catch {
    return null;
  }
}

// ---------- facility banner photos (owner-requested) ----------
// Owner request: photos load like the data — the photo list is part of the world (W.photos), so adding or
// deleting a photo reloads the world exactly like any other save (run → revalidatePath).
export async function addFacilityPhoto(fd: FormData) {
  return run(async () => {
    const { R, me } = await ctx();
    const f = fd.get('file');
    if (!(f instanceof File)) throw new ops.Invalid('no file');
    await ops.addFacilityPhoto(R, me, new Uint8Array(await f.arrayBuffer()), f.type);
  });
}
export async function deleteFacilityPhoto(name: string) {
  return run(async () => {
    const { R, me } = await ctx();
    await ops.deleteFacilityPhoto(R, me, name);
  });
}

export async function uploadVisitFile(fd: FormData) {
  return run(async () => {
    const { R, me } = await ctx();
    const f = fd.get('file');
    const code = String(fd.get('code') || '');
    if (!(f instanceof File)) throw new ops.Invalid('no file');
    return ops.uploadVisitFile(R, me, code, f.name, new Uint8Array(await f.arrayBuffer()), f.type);
  });
}
