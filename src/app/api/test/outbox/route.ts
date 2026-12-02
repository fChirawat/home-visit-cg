import { NextResponse } from 'next/server';
import { env } from '@/lib/env';
import { memStore } from '@/lib/data/memory';

export const dynamic = 'force-dynamic';

/** Test-only: the set-password links the memory backend "e-mailed". Same guard as /api/test/reset. */
export async function GET() {
  if (env.backend() !== 'memory' || !env.testReset()) return NextResponse.json({ ok: false }, { status: 404 });
  return NextResponse.json({ ok: true, outbox: memStore().outbox });
}
