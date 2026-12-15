// Owner request (2026-12-15): missed rounds — server rules (who, which round, the 3-day window, unlocks, late record).
process.env.DATA_BACKEND = 'memory';
process.env.APP_FIXED_TODAY = '2026-12-01';
process.env.APP_TZ = 'Asia/Bangkok';

import { beforeEach, describe, expect, it } from 'vitest';
import { memoryRepos, memStore, resetMemStore } from '@/lib/data/memory';
import type { ProfileRow } from '@/lib/data/rows';
import * as ops from '@/lib/server/ops';
import { loadWorld } from '@/lib/data/world';
import { Engine } from '@/lib/domain/engine';

const R = memoryRepos();
const prof = (email: string) => memStore().profiles.find((p) => p.email === email) as ProfileRow;
const hosp = () => prof('wiang@example.com');
const cg1 = () => prof('saijai@example.com');
const cg2 = () => prof('aree@example.com');
const at = { iso: '2026-12-01T03:00:00.000Z' };
const noSign = async () => 'x';
const vals = { f_0_0: '120', f_0_1: '80', f_0_2: '72', f_0_3: '36.5', f_1_0: true };
/** PT003 (CG saijai) gets appointments on 30 and 29 พ.ย. (1, 2 days ago) and 26 พ.ย. (5 days ago) */
const past = () => {
  const s = memStore();
  const p = s.patients.find((x) => x.code === 'PT003')!;
  for (const t of s.topics.filter((x) => x.patient_id === p.id))
    for (const day of ['2026-11-30', '2026-11-29', '2026-11-26']) s.topicDays.push({ topic_id: t.id, day });
};
const rep = (code: string, day: string, round: string, reason = 'ผู้ป่วยไม่อยู่บ้าน') => ({ code, day, round, reason, note: '', gps: '' });

beforeEach(() => {
  resetMemStore();
  past();
});

describe('missed rounds', () => {
  it('nothing reported: the order-based matching is unchanged', async () => {
    const W = await loadWorld(R, cg1());
    const E = new Engine(W);
    for (const p of E.PT) expect(E.effQ(p, 0, E.TD)).toBe(E.sch(p, 0)[E.TD] || '');
    expect(W.MR).toEqual([]);
  });

  it('report: own patients only, within 3 days, once, valid reason', async () => {
    await expect(ops.reportMissed(R, cg2(), rep('PT003', '2026-11-30', 'ช'))).rejects.toBeInstanceOf(ops.Forbidden);
    // the รพ.สต. reports only for patients it looks after itself
    await expect(ops.reportMissed(R, hosp(), rep('PT003', '2026-11-30', 'ช'))).rejects.toBeInstanceOf(ops.Forbidden);
    await expect(ops.reportMissed(R, cg1(), rep('PT003', '2026-11-30', 'ช', 'อะไรก็ได้'))).rejects.toThrow(/เลือกเหตุผล/);
    await expect(ops.reportMissed(R, cg1(), rep('PT003', '2026-11-26', 'ช'))).rejects.toThrow(/เลยกำหนด/);
    await expect(ops.reportMissed(R, cg1(), rep('PT003', '2026-11-28', 'ช'))).rejects.toThrow(/ไม่มีนัด/);
    await ops.reportMissed(R, cg1(), rep('PT003', '2026-11-30', 'ช', 'อื่นๆ: ฝนตกหนัก'));
    await expect(ops.reportMissed(R, cg1(), rep('PT003', '2026-11-30', 'ช'))).rejects.toThrow(/แจ้งไว้แล้ว/);
    // today: "visited, not recorded" is not a reason; only the next open round
    await expect(ops.reportMissed(R, cg1(), rep('PT003', '2026-12-01', 'ช', 'ไปตรวจแล้ว แต่ยังไม่ได้บันทึก'))).rejects.toThrow(/เลือกเหตุผล/);
    await ops.reportMissed(R, cg1(), rep('PT003', '2026-12-01', 'ช'));
    const E = new Engine(await loadWorld(R, cg1()));
    // the reported round leaves the order-based matching: the next round is now the first one to record
    expect(E.effQ(E.pt('PT003')!, 0, 1)).toBe((E.sch(E.pt('PT003')!, 0)[1] || '').replace('ช', ''));
  });

  it('late record: needs a report, stores the real time and the late flag; GPS / signature not required', async () => {
    const late = { day: '2026-11-30', time: '18:10' };
    await expect(ops.submitVisit(R, cg1(), { code: 'PT003', round: 'ช', values: vals, late }, at, noSign)).rejects.toThrow(/แจ้งไม่ได้ตรวจก่อน/);
    await ops.reportMissed(R, cg1(), rep('PT003', '2026-11-30', 'ช', 'ไปตรวจแล้ว แต่ยังไม่ได้บันทึก'));
    const v = await ops.submitVisit(R, cg1(), { code: 'PT003', round: 'ช', values: vals, late }, at, noSign);
    expect(v.late).toBe(true);
    expect(v.round).toBe('ช');
    expect(v.visited_at).toBe('2026-11-30T11:10:00.000Z');
    // that round is now done; again → rejected
    await expect(ops.submitVisit(R, cg1(), { code: 'PT003', round: 'ช', values: vals, late }, at, noSign)).rejects.toThrow(/แจ้งไม่ได้ตรวจก่อน/);
    const E = new Engine(await loadWorld(R, cg1()));
    const p = E.pt('PT003')!;
    const [MI, d] = E.dayOf('2026-11-30');
    expect(E.apptsOn(p, MI, d).map((a) => [a.c, a.done, !!a.rep])).toEqual([
      ['ช', true, true],
      ['ย', false, false],
    ]);
    // a late visit does not count for today
    expect(E.todayVisits(p).some((x) => x.lt)).toBe(false);
  });

  it('unlock: CG asks, รพ.สต. allows for 1 day (or refuses); then report + late record work', async () => {
    const day = { code: 'PT003', day: '2026-11-26', round: 'ช' };
    await expect(ops.requestUnlock(R, cg1(), { ...day, day: '2026-11-30' })).rejects.toThrow(/ยังไม่ถูกล็อก/);
    await expect(ops.requestUnlock(R, hosp(), day)).rejects.toBeInstanceOf(ops.Forbidden);
    await ops.requestUnlock(R, cg1(), day);
    const u = memStore().unlocks[0];
    expect(u.status).toBe('pending');
    await expect(ops.decideUnlock(R, cg1(), { id: u.id, ok: true })).rejects.toBeInstanceOf(ops.Forbidden);
    await ops.decideUnlock(R, hosp(), { id: u.id, ok: false, note: 'นานเกินไป' });
    expect(memStore().unlocks[0]).toMatchObject({ status: 'denied', note: 'นานเกินไป', until: null });
    await expect(ops.reportMissed(R, cg1(), rep('PT003', '2026-11-26', 'ช'))).rejects.toThrow(/เลยกำหนด/);
    // asked again → allowed
    await ops.requestUnlock(R, cg1(), day);
    await ops.decideUnlock(R, hosp(), { id: u.id, ok: true });
    const until = Date.parse(memStore().unlocks[0].until!);
    expect(until - Date.now()).toBeGreaterThan(23 * 3_600_000);
    await ops.reportMissed(R, cg1(), rep('PT003', '2026-11-26', 'ช', 'ไปตรวจแล้ว แต่ยังไม่ได้บันทึก'));
    await ops.submitVisit(R, cg1(), { code: 'PT003', round: 'ช', values: vals, late: { day: '2026-11-26', time: '08:00' } }, at, noSign);
    // the รพ.สต. may also unlock directly; a day after the unlock ends it is locked again
    await ops.unlockDirect(R, hosp(), { ...day, round: 'ย' });
    const E = new Engine(await loadWorld(R, cg1()));
    const [MI, d] = E.dayOf('2026-11-26');
    expect(E.win(E.pt('PT003')!, MI, d, 'ย', Date.now())).toBe('unlocked');
    expect(E.win(E.pt('PT003')!, MI, d, 'ย', Date.now() + 25 * 3_600_000)).toBe('locked');
  });

  it('bell keys: hosp may mark its facility reports read, not other kinds', async () => {
    await ops.reportMissed(R, cg1(), rep('PT003', '2026-11-30', 'ช'));
    const id = memStore().misses[0].id;
    await ops.markNotificationsRead(R, hosp(), ['mr:' + id, 'ms:2026-11-30']);
    await expect(ops.markNotificationsRead(R, cg2(), ['mr:' + id])).rejects.toBeInstanceOf(ops.Forbidden);
    await expect(ops.markNotificationsRead(R, hosp(), ['td:2026-12-01'])).rejects.toBeInstanceOf(ops.Forbidden);
  });
});
