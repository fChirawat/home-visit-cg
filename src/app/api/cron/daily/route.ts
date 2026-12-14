import { NextResponse, type NextRequest } from 'next/server';
import { serviceRepos } from '@/lib/data';
import { env } from '@/lib/env';
import { dailyMaintenance } from '@/lib/server/ops';

export const dynamic = 'force-dynamic';

/**
 * Owner request (no one maintains the site after hand-over): run once a day by Vercel Cron (vercel.json).
 * Keeps the free Supabase project active and deletes the oldest visit photos when storage is nearly full.
 * Vercel sends `Authorization: Bearer $CRON_SECRET`; without CRON_SECRET set the job is refused.
 */
export async function GET(req: NextRequest) {
  const secret = env.cronSecret();
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  try {
    const r = await dailyMaintenance(serviceRepos(), env.storageLimitMb() * 1024 * 1024);
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
