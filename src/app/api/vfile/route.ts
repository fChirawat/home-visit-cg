import { NextResponse, type NextRequest } from 'next/server';
import { currentProfile } from '@/lib/auth/session';
import { repos } from '@/lib/data';
import { readVisitFile } from '@/lib/server/ops';

export const dynamic = 'force-dynamic';

/**
 * Owner request: visit files (signatures) load once, then come from the browser's cache. Stored files are
 * never overwritten (each upload gets a new name), so /api/vfile?p=<path> is a stable, cacheable URL.
 */
export async function GET(req: NextRequest) {
  try {
    const f = await readVisitFile(await repos(), await currentProfile(), req.nextUrl.searchParams.get('p'));
    if (!f) return new NextResponse(null, { status: 404 });
    return new NextResponse(Buffer.from(f.bytes), {
      headers: { 'Content-Type': f.type, 'Cache-Control': 'private, max-age=31536000, immutable' },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
