import 'server-only';
import { env } from '@/lib/env';
import { memoryRepos } from './memory';
import { postgresRepos } from './postgres';
import type { Repos } from './repos';
import { supabaseRepos } from './supabase';
import { adminClient, userClient } from './supabase-client';

/** Repository set for the current request, chosen by DATA_BACKEND. */
export async function repos(): Promise<Repos> {
  const b = env.backend();
  if (b === 'memory') return memoryRepos();
  if (b === 'postgres') return postgresRepos();
  return supabaseRepos(await userClient(), adminClient());
}

/** Repository set with no signed-in user (service role) — only for the daily maintenance job. */
export function serviceRepos(): Repos {
  const b = env.backend();
  if (b === 'memory') return memoryRepos();
  if (b === 'postgres') return postgresRepos();
  return supabaseRepos(adminClient(), adminClient());
}
