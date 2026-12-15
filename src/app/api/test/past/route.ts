import { NextResponse } from 'next/server';
import { env } from '@/lib/env';
import { memStore } from '@/lib/data/memory';
import { todayParts } from '@/lib/format/thai';

export const dynamic = 'force-dynamic';

/**
 * Test-only (owner request: missed rounds): give every topic of a patient appointments on past days, which the
 * topic wizard never allows. Body { code: 'PT001', back: [1, 2, 5] } = yesterday, 2 and 5 days ago.
 * Same guard as /api/test/reset.
 */
export async function POST(req: Request) {
  if (env.backend() !== 'memory' || !env.testReset()) return NextResponse.json({ ok: false }, { status: 404 });
  const { code, back } = (await req.json()) as { code: string; back: number[] };
  const s = memStore();
  const p = s.patients.find((x) => x.code === code);
  if (!p) return NextResponse.json({ ok: false }, { status: 400 });
  const T = todayParts();
  for (const t of s.topics.filter((x) => x.patient_id === p.id))
    for (const b of back) {
      const day = new Date(Date.UTC(T.TY, T.TM, T.TD - b)).toISOString().slice(0, 10);
      if (!s.topicDays.some((d) => d.topic_id === t.id && d.day === day)) s.topicDays.push({ topic_id: t.id, day });
    }
  return NextResponse.json({ ok: true });
}
