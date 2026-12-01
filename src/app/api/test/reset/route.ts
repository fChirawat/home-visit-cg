import { NextResponse } from 'next/server';
import { env } from '@/lib/env';
import { resetMemStore } from '@/lib/data/memory';

export const dynamic = 'force-dynamic';

/** Test-only: re-seed the in-memory store. Enabled only with DATA_BACKEND=memory and ENABLE_TEST_RESET=1. */
export async function POST() {
  if (env.backend() !== 'memory' || !env.testReset()) return NextResponse.json({ ok: false }, { status: 404 });
  resetMemStore();
  return NextResponse.json({ ok: true });
}
