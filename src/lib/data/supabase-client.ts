import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { env } from '@/lib/env';

/** Per-request client acting as the signed-in user (RLS applies). */
export async function userClient(): Promise<SupabaseClient> {
  const store = await cookies();
  return createServerClient(env.supabaseUrl(), env.supabaseAnon(), {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // called from a Server Component: cookies are read-only there (middleware refreshes them)
        }
      },
    },
  });
}

/** Anonymous, session-less client using the implicit flow (password-reset e-mails opened on another device). */
export function implicitClient(): SupabaseClient {
  return createClient(env.supabaseUrl(), env.supabaseAnon(), { auth: { persistSession: false, autoRefreshToken: false, flowType: 'implicit' } });
}

/** Service-role client (server only): invitations, code lookups, global counters. */
export function adminClient(): SupabaseClient {
  return createClient(env.supabaseUrl(), env.serviceRole(), { auth: { persistSession: false, autoRefreshToken: false } });
}
