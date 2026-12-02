import 'server-only';
import { randomUUID } from 'node:crypto';
import { cookies } from 'next/headers';
import { env } from '@/lib/env';
import { memStore } from '@/lib/data/memory';
import { adminClient, userClient } from '@/lib/data/supabase-client';
import { SESSION_COOKIE, sign, unsign } from './sign';

/** Auth abstraction so the app can move off Supabase Auth later (see README). */
export interface AuthProvider {
  signIn(email: string, password: string): Promise<string | null>; // -> user id
  signOut(): Promise<void>;
  getSession(): Promise<string | null>; // -> user id
  /** Create the auth user. With `password` the account is usable immediately, otherwise an invite e-mail is sent. */
  inviteUser(email: string, password?: string): Promise<string>;
  /** owner-requested CG account management */
  updateEmail(userId: string, email: string): Promise<void>;
  setPassword(userId: string, password: string): Promise<void>;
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
  async inviteUser(_email, password) {
    const id = randomUUID();
    if (password) memStore().passwords.set(id, password);
    return id;
  },
  async updateEmail() {
    // memory sign-in looks the user up by profiles.email, which the caller updates
  },
  async setPassword(userId, password) {
    memStore().passwords.set(userId, password);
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
  async inviteUser(email, password) {
    const a = adminClient();
    if (password) {
      const r = await a.auth.admin.createUser({ email, password, email_confirm: true });
      if (r.error || !r.data.user) throw new Error(r.error?.message || 'createUser failed');
      return r.data.user.id;
    }
    const r = await a.auth.admin.inviteUserByEmail(email);
    if (r.error || !r.data.user) throw new Error(r.error?.message || 'invite failed');
    return r.data.user.id;
  },
  async updateEmail(userId, email) {
    // email_confirm: the new address is usable for sign-in immediately (no confirmation mail)
    const r = await adminClient().auth.admin.updateUserById(userId, { email, email_confirm: true });
    if (r.error) throw new Error(r.error.message);
  },
  async setPassword(userId, password) {
    const r = await adminClient().auth.admin.updateUserById(userId, { password });
    if (r.error) throw new Error(r.error.message);
  },
};

export const auth = (): AuthProvider => (env.backend() === 'memory' ? memoryAuth : supabaseAuth);
