import 'server-only';
import { randomUUID } from 'node:crypto';
import { cookies } from 'next/headers';
import { env } from '@/lib/env';
import { memStore } from '@/lib/data/memory';
import { adminClient, implicitClient, userClient } from '@/lib/data/supabase-client';
import { SESSION_COOKIE, sign, unsign } from './sign';

/** Auth abstraction so the app can move off Supabase Auth later (see README). */
export interface AuthProvider {
  signIn(email: string, password: string): Promise<string | null>; // -> user id
  signOut(): Promise<void>;
  getSession(): Promise<string | null>; // -> user id
  /** Create the auth user. With `password` the account is usable immediately, otherwise an invite e-mail is
   *  sent whose link lands on `redirectTo` (the /set-password page). */
  inviteUser(email: string, password?: string, redirectTo?: string): Promise<string>;
  /** owner-requested CG account management */
  updateEmail(userId: string, email: string): Promise<void>;
  setPassword(userId: string, password: string): Promise<void>;
  /** owner-requested: e-mail a one-time "set your password" link that lands on `redirectTo` */
  sendPasswordLink(email: string, redirectTo: string): Promise<void>;
  /** the user id behind the access token carried by an invite/recovery link (null = invalid/expired) */
  userFromLinkToken(token: string): Promise<string | null>;
}

/** The password itself was refused (the link/token is fine): the message is Thai and safe to show. */
export class PasswordRejected extends Error {
  name = 'PasswordRejected';
}

/** Supabase's mailer errors are English; the free mailer is limited to a few e-mails per hour. */
function mailError(m: string): Error {
  if (/rate limit/i.test(m)) return new Error('ส่งอีเมลเกินจำนวนที่ระบบอนุญาตต่อชั่วโมง ลองใหม่ภายหลัง หรือใช้วิธีตั้งรหัสผ่านเอง');
  if (/already (been )?registered|already exists/i.test(m)) return new Error('อีเมลนี้ถูกใช้แล้ว');
  return new Error(m);
}

/** memory backend: links are not e-mailed, they are kept here (read by tests through /api/test/outbox). */
function memLink(email: string, userId: string, redirectTo: string | undefined, type: 'invite' | 'recovery') {
  const token = 'mem-' + randomUUID();
  const s = memStore();
  s.linkTokens.set(token, userId);
  s.outbox.push({ email, type, link: (redirectTo || '/set-password') + '#access_token=' + token + '&type=' + type });
}

const memoryAuth: AuthProvider = {
  async signIn(email, password) {
    const s = memStore();
    const p = s.profiles.find((x) => x.email.toLowerCase() === email.toLowerCase());
    if (!p || s.passwords.get(p.id) !== password) return null;
    (await cookies()).set(SESSION_COOKIE, await sign(p.id, env.sessionSecret()), { httpOnly: true, sameSite: 'lax', path: '/' });
    return p.id;
  },
  async signOut() {
    (await cookies()).delete(SESSION_COOKIE);
  },
  async getSession() {
    return unsign((await cookies()).get(SESSION_COOKIE)?.value, env.sessionSecret());
  },
  async inviteUser(email, password, redirectTo) {
    const id = randomUUID();
    if (password) memStore().passwords.set(id, password);
    else memLink(email, id, redirectTo, 'invite');
    return id;
  },
  async updateEmail() {
    // memory sign-in looks the user up by profiles.email, which the caller updates
  },
  async setPassword(userId, password) {
    memStore().passwords.set(userId, password);
  },
  async sendPasswordLink(email, redirectTo) {
    const p = memStore().profiles.find((x) => x.email.toLowerCase() === email.toLowerCase());
    if (p) memLink(email, p.id, redirectTo, 'recovery');
  },
  async userFromLinkToken(token) {
    const s = memStore();
    const id = s.linkTokens.get(token) ?? null;
    s.linkTokens.delete(token); // one-time, like Supabase links
    return id;
  },
};

const supabaseAuth: AuthProvider = {
  async signIn(email, password) {
    const db = await userClient();
    const r = await db.auth.signInWithPassword({ email, password });
    return r.error || !r.data.user ? null : r.data.user.id;
  },
  async signOut() {
    await (await userClient()).auth.signOut();
  },
  async getSession() {
    // Reads the session cookie locally (network only when the access token must be refreshed) instead of
    // auth.getUser(), which costs one extra round trip on every page. The id is NOT trusted on its own:
    // currentProfile() loads the profile through the user's client, and PostgREST verifies the JWT
    // signature + RLS (prof_self_read) — a forged/invalid token yields no profile → treated as logged out.
    const r = await (await userClient()).auth.getSession();
    return r.data.session?.user.id ?? null;
  },
  async inviteUser(email, password, redirectTo) {
    const a = adminClient();
    if (password) {
      const r = await a.auth.admin.createUser({ email, password, email_confirm: true });
      if (r.error || !r.data.user) throw mailError(r.error?.message || 'createUser failed');
      return r.data.user.id;
    }
    // invite links use the implicit flow: Supabase redirects to redirectTo#access_token=…&type=invite
    const r = await a.auth.admin.inviteUserByEmail(email, redirectTo ? { redirectTo } : undefined);
    if (r.error || !r.data.user) throw mailError(r.error?.message || 'invite failed');
    return r.data.user.id;
  },
  async sendPasswordLink(email, redirectTo) {
    // implicit flow on purpose: the link is opened by the CG on another device, so a PKCE code verifier
    // stored in the sender's (hosp user's) browser would be useless
    const r = await implicitClient().auth.resetPasswordForEmail(email, { redirectTo });
    if (r.error) throw mailError(r.error.message);
  },
  async userFromLinkToken(token) {
    if (!token) return null;
    const r = await adminClient().auth.getUser(token); // verifies the JWT with Supabase Auth
    return r.error || !r.data.user ? null : r.data.user.id;
  },
  async updateEmail(userId, email) {
    // email_confirm: the new address is usable for sign-in immediately (no confirmation mail)
    const r = await adminClient().auth.admin.updateUserById(userId, { email, email_confirm: true });
    if (r.error) throw new Error(r.error.message);
  },
  async setPassword(userId, password) {
    const r = await adminClient().auth.admin.updateUserById(userId, { password });
    if (r.error) {
      console.error('[auth] setPassword failed:', r.error.code, r.error.message);
      if (r.error.code === 'same_password') throw new PasswordRejected('รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม');
      if (r.error.code === 'weak_password') throw new PasswordRejected('รหัสผ่านง่ายเกินไป ลองใช้ตัวอักษรผสมตัวเลขและยาวขึ้น');
      throw new Error(r.error.message);
    }
  },
};

export const auth = (): AuthProvider => (env.backend() === 'memory' ? memoryAuth : supabaseAuth);
