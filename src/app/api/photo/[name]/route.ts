import { NextResponse } from 'next/server';
import { currentProfile } from '@/lib/auth/session';
import { repos } from '@/lib/data';
import { readFacilityPhoto } from '@/lib/server/ops';

export const dynamic = 'force-dynamic';

/**
 * Owner request: banner photos load once, then come from the browser's cache. A photo's name never changes
 * (a new photo gets a new name), so the URL is stable and can be cached for good ("immutable"), privately.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  try {
    const f = await readFacilityPhoto(await repos(), await currentProfile(), (await params).name);
    if (!f) return new NextResponse(null, { status: 404 });
    return new NextResponse(Buffer.from(f.bytes), {
      headers: { 'Content-Type': f.type, 'Cache-Control': 'private, max-age=31536000, immutable' },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
