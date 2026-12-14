// Server-side permission matrix (§5.8, §7): server operations reject forbidden calls.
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
const admin = () => prof('admin@example.com');
const hosp = () => prof('wiang@example.com');
const cg1 = () => prof('saijai@example.com');
const cg2 = () => prof('aree@example.com');
const at = { iso: '2026-12-01T03:00:00.000Z' };
const noSign = async () => 'x';
const fullValues = { f_0_0: '120', f_0_1: '80', f_0_2: '72', f_0_3: '36.5', f_1_0: true };

beforeEach(() => resetMemStore());

describe('permission matrix', () => {
  it('admin: only facility management', async () => {
    await expect(ops.createPatient(R, admin(), { name: 'x', phone: '1', address: 'a' })).rejects.toBeInstanceOf(ops.Forbidden);
    await expect(ops.updateSymptom(R, admin(), 'PT001', 'x')).rejects.toBeInstanceOf(ops.Forbidden);
    await ops.createFacility(R, admin(), { name: 'รพ.สต. ใหม่', code: '', email: 'n@example.com', password: 'p' }, async () => 'uid-new');
    expect((await R.facilities.list()).map((f) => f.code)).toContain('HC004');
    expect((await R.facilities.list()).length).toBe(4);
  });

  it('hosp/cg cannot create facilities; unauthenticated is rejected everywhere', async () => {
    await expect(ops.createFacility(R, hosp(), { name: 'a', code: '', email: 'e', password: '' }, async () => 'x')).rejects.toBeInstanceOf(
      ops.Forbidden,
    );
    await expect(ops.createFacility(R, cg1(), { name: 'a', code: '', email: 'e', password: '' }, async () => 'x')).rejects.toBeInstanceOf(
      ops.Forbidden,
    );
    await expect(ops.createPatient(R, null, { name: 'x', phone: '1', address: 'a' })).rejects.toBeInstanceOf(ops.Forbidden);
    await expect(ops.submitVisit(R, null, { code: 'PT001', round: 'ย', values: {} }, at, noSign)).rejects.toBeInstanceOf(ops.Forbidden);
  });

  it('cg: no CRUD on patients / topics / caretaker / CG accounts / comments', async () => {
    await expect(ops.createPatient(R, cg1(), { name: 'x', phone: '1', address: 'a' })).rejects.toBeInstanceOf(ops.Forbidden);
    await expect(ops.updatePatient(R, cg1(), 'PT001', {})).rejects.toBeInstanceOf(ops.Forbidden);
    await expect(ops.updateSymptom(R, cg1(), 'PT001', 'x')).rejects.toBeInstanceOf(ops.Forbidden);
    await expect(ops.upsertTopic(R, cg1(), 'PT001', { n: 'x', s: 'ช', f: [], d: { 0: [5] } })).rejects.toBeInstanceOf(ops.Forbidden);
    const t = (await R.topics.listByPatients([memStore().patients[0].id]))[0];
    await expect(ops.deleteTopic(R, cg1(), t.id)).rejects.toBeInstanceOf(ops.Forbidden);
    await expect(ops.changeCaretaker(R, cg1(), 'PT001', 'HOSP')).rejects.toBeInstanceOf(ops.Forbidden);
    await expect(ops.assignCaretaker(R, cg1(), ['PT001'], 'HOSP')).rejects.toBeInstanceOf(ops.Forbidden);
    await expect(ops.createCg(R, cg1(), { name: 'x', email: 'y', password: 'Start123' }, async () => 'z', '6911')).rejects.toBeInstanceOf(
      ops.Forbidden,
    );
    await expect(ops.saveVisitComment(R, cg1(), memStore().visits[0].id, 'x')).rejects.toBeInstanceOf(ops.Forbidden);
  });

  it('cg: may record only own patients, next round, valid values', async () => {
    // PT002 belongs to CG6911002
    await expect(ops.submitVisit(R, cg1(), { code: 'PT002', round: 'ย', values: fullValues }, at, noSign)).rejects.toThrow(
      /not your patient/,
    );
    // PT001 today: rounds ชย, 1 visit -> current round is ย (sequential); claiming ช is rejected
    await expect(ops.submitVisit(R, cg1(), { code: 'PT001', round: 'ช', values: fullValues }, at, noSign)).rejects.toThrow(/out-of-order/);
    // required / numeric validation on the server
    await expect(
      ops.submitVisit(R, cg1(), { code: 'PT001', round: 'ย', values: { ...fullValues, f_0_3: 'abc' } }, at, noSign),
    ).rejects.toThrow(/ตัวเลข/);
    await expect(ops.submitVisit(R, cg1(), { code: 'PT001', round: 'ย', values: {} }, at, noSign)).rejects.toThrow(/ให้ครบ/);
    const v = await ops.submitVisit(R, cg1(), { code: 'PT001', round: 'ย', values: fullValues }, at, noSign);
    expect(v.answers!.map((a) => `${a.t}|${a.l}|${a.v}`)).toEqual([
      'วัดความดัน ชีพจร อุณหภูมิ|ความดันตัวบน|120 mmHg',
      'วัดความดัน ชีพจร อุณหภูมิ|ความดันตัวล่าง|80 mmHg',
      'วัดความดัน ชีพจร อุณหภูมิ|ชีพจร|72 ครั้ง/นาที',
      'วัดความดัน ชีพจร อุณหภูมิ|อุณหภูมิ|36.5 °C',
    ]);
    expect(v.recorded_by).toBe(cg1().id);
    // all rounds done -> round '' (extra visit) is the only accepted value
    await expect(ops.submitVisit(R, cg1(), { code: 'PT001', round: 'ย', values: fullValues }, at, noSign)).rejects.toThrow(/out-of-order/);
  });

  it('hosp: records only HOSP-assigned patients', async () => {
    await expect(ops.submitVisit(R, hosp(), { code: 'PT002', round: 'ย', values: fullValues }, at, noSign)).rejects.toThrow(
      /HOSP-assigned/,
    );
    await ops.changeCaretaker(R, hosp(), 'PT002', 'HOSP');
    const v = await ops.submitVisit(R, hosp(), { code: 'PT002', round: 'ย', values: fullValues }, at, noSign);
    expect(v.recorded_by_type).toBe('hosp');
    const W = await loadWorld(R, hosp());
    expect(new Engine(W).hCnt(W.PT)).toEqual({ t: 8, d: 5 });
  });

  it('hosp: cannot touch another facility; cg list is facility-scoped', async () => {
    const other = await R.patients.create({
      ...memStore().patients[0],
      code: 'PT900',
      facility_id: memStore().facilities[1].id,
      assignee_type: null,
      assigned_cg_id: null,
    });
    await expect(ops.updateSymptom(R, hosp(), other.code, 'x')).rejects.toThrow(/other facility/);
    await expect(ops.changeCaretaker(R, hosp(), 'PT001', 'CG9999999')).rejects.toBeInstanceOf(ops.Forbidden);
  });

  it('cg world only contains own patients', async () => {
    const W = await loadWorld(R, cg2());
    expect(W.PT.map((p) => p.id).sort()).toEqual(['PT002', 'PT006']);
    expect(W.V.every((v) => ['PT002', 'PT006'].includes(v.p))).toBe(true);
  });

  it('createPatient / createCg codes, assignment requires topics with days', async () => {
    const p = await ops.createPatient(R, hosp(), { name: 'นายทดสอบ', phone: '1', address: 'a' });
    expect(p.code).toBe('PT007');
    expect(await ops.createCg(R, hosp(), { name: 'นางสาวใหม่', email: 'n@x', password: 'Start123' }, async () => 'uid-cg', '6911')).toBe(
      'CG6911004',
    );
    await expect(ops.assignCaretaker(R, hosp(), ['PT007'], 'CG6911001')).rejects.toThrow(/ผู้ป่วยทุกคนต้องมีหัวข้อ/);
    await ops.upsertTopic(R, hosp(), 'PT007', {
      n: 'วัดชีพจร',
      s: 'ยช',
      f: [{ l: 'ชีพจร', k: 'num', rq: 1, u: 'ครั้ง/นาที' }],
      d: { 0: [2, 3], 1: [5] },
    });
    const t = (await R.topics.listByPatients([p.id]))[0];
    expect(t.rounds).toBe('ชย');
    expect(t.days).toEqual(['2026-12-02', '2026-12-03', '2027-01-05']);
    await ops.assignCaretaker(R, hosp(), ['PT007'], 'CG6911001');
    expect((await R.patients.byCode('PT007'))!.assignee_type).toBe('cg');
    await expect(
      ops.upsertTopic(R, hosp(), 'PT007', { n: 'x', s: 'ช', f: [{ l: 'a', k: 'one', rq: 0, o: ['only'] }], d: { 0: [4] } }),
    ).rejects.toThrow(/2 ตัวเลือก/);
    // owner: any number field may open rows (set up in the web) — kept on save; it needs ≥1 choice
    const rowsF = {
      l: 'จำนวนยา',
      k: 'num' as const,
      rq: 0 as const,
      rw: [' เช้า ', '', 'เย็น'],
      rh: [' ชื่อยา ', 'เวลา'] as [string, string],
    };
    await ops.upsertTopic(R, hosp(), 'PT007', { n: 'ยา', s: 'ช', f: [rowsF], d: { 0: [4] } });
    expect(memStore().topics.find((t) => t.name === 'ยา')!.fields[0]).toMatchObject({ rw: ['เช้า', 'เย็น'], rh: ['ชื่อยา', 'เวลา'] });
    await expect(ops.upsertTopic(R, hosp(), 'PT007', { n: 'y', s: 'ช', f: [{ ...rowsF, rw: [' '] }], d: { 0: [4] } })).rejects.toThrow(
      /ตัวเลือกในแถว/,
    );
    await expect(
      ops.upsertTopic(R, hosp(), 'PT007', { n: 'y', s: 'ช', f: [{ ...rowsF, k: 'text' as const }], d: { 0: [4] } }),
    ).rejects.toThrow(/ตัวเลือกในแถว/);
  });

  it('IN HOME SSS groups (owner): sub-fields are saved, validated and answered as "item · sub"', async () => {
    await ops.createPatient(R, hosp(), { name: 'นายทดสอบ', phone: '1', address: 'a' });
    const grp = {
      l: 'ภาวะโภชนาการ (Nutrition)',
      k: 'text' as const,
      rq: 0 as const,
      sub: [
        { l: 'น้ำหนัก', k: 'num' as const, rq: 1 as const, u: 'กิโลกรัม' },
        { l: 'รูปร่าง', k: 'one' as const, rq: 0 as const, o: [' อ้วน ', 'ผอม', ''] },
      ],
    };
    await ops.upsertTopic(R, hosp(), 'PT007', { n: 'IN HOME SSS', s: 'ช', f: [grp], d: { 0: [2] } });
    const saved = memStore().topics.find((t) => t.name === 'IN HOME SSS')!;
    expect(saved.fields[0].sub).toEqual([
      { l: 'น้ำหนัก', k: 'num', rq: 1, u: 'กิโลกรัม', o: [] },
      { l: 'รูปร่าง', k: 'one', rq: 0, o: ['อ้วน', 'ผอม'] },
    ]);
    // a sub-field with fewer than 2 options is rejected
    await expect(
      ops.upsertTopic(R, hosp(), 'PT007', {
        n: 'IN HOME SSS',
        s: 'ช',
        f: [{ ...grp, sub: [{ l: 'a', k: 'one', rq: 0, o: ['x'] }] }],
        d: { 0: [3] },
      }),
    ).rejects.toThrow(/2 ตัวเลือก/);
    // answers: PT001's first topic (scheduled today) becomes a group
    const s = memStore();
    const p1 = s.patients.find((x) => x.code === 'PT001')!;
    const t0 = s.topics.filter((t) => t.patient_id === p1.id).sort((a, b) => a.position - b.position)[0];
    t0.fields = [grp];
    const E = new Engine(await loadWorld(R, hosp()));
    const ok = ops.buildAnswers(E, 'PT001', { ...fullValues, f_0_0_0: '55', f_0_0_1: 'ผอม' });
    expect(ok.bad).toBe(0);
    expect(ok.r.filter((a) => a.t === t0.name)).toEqual([
      { t: t0.name, l: 'ภาวะโภชนาการ (Nutrition) · น้ำหนัก', k: 'num', v: '55 กิโลกรัม' },
      { t: t0.name, l: 'ภาวะโภชนาการ (Nutrition) · รูปร่าง', k: 'one', v: 'ผอม' },
    ]);
    // required sub-field left empty → invalid
    expect(ops.buildAnswers(E, 'PT001', { ...fullValues, f_0_0_1: 'ผอม' }).bad).toBe(1);

    // owner (ข้อ 2): BMI recomputed on the server (client value ignored); a choice with "…" needs its number
    t0.fields = [
      {
        l: 'ภาวะโภชนาการ (Nutrition)',
        k: 'text',
        rq: 0,
        sub: [
          { l: 'น้ำหนัก', k: 'num', rq: 0, u: 'กิโลกรัม' },
          { l: 'ส่วนสูง', k: 'num', rq: 0, u: 'เซนติเมตร' },
          { l: 'ค่าดัชนีมวลกาย', k: 'num', rq: 0, cb: { k: 'bmi', w: 0, h: 1 } },
          { l: 'บุหรี่', k: 'one', rq: 0, o: ['ไม่สูบ', 'สูบวันละ … มวน', 'เลิกมาแล้ว … ปี'] },
        ],
      },
    ];
    const E2 = new Engine(await loadWorld(R, hosp()));
    const nut = (v: Record<string, string>) => ops.buildAnswers(E2, 'PT001', { ...fullValues, ...v });
    const a = nut({ f_0_0_0: '60', f_0_0_1: '160', f_0_0_2: '99.9', f_0_0_3: 'สูบวันละ … มวน', f_0_0_3_x: '10' });
    expect(a.bad).toBe(0);
    expect(a.r.filter((x) => x.t === t0.name).map((x) => x.v)).toEqual(['60 กิโลกรัม', '160 เซนติเมตร', '23.4', 'สูบวันละ 10 มวน']);
    expect(
      nut({ f_0_0_0: '60', f_0_0_3: 'เลิกมาแล้ว … ปี', f_0_0_3_x: '3' })
        .r.filter((x) => x.t === t0.name)
        .map((x) => x.v),
    ).toEqual(['60 กิโลกรัม', '-', '-', 'เลิกมาแล้ว 3 ปี']);
    expect(nut({ f_0_0_3: 'สูบวันละ … มวน' }).bad).toBe(1);
    expect(nut({ f_0_0_3: 'ไม่สูบ' }).bad).toBe(0);

    // owner (ข้อ 4): conditional sub-fields — checked and saved only while "มี" is chosen; ids stay paired with answers
    t0.fields = [
      {
        l: 'บุคคลอื่นที่เกี่ยวข้อง (Other people)',
        k: 'text',
        rq: 0,
        sub: [
          { l: 'สมาชิกครอบครัวจำนวน', k: 'num', rq: 0, u: 'คน' },
          { l: 'สมาชิกในบ้านมีโรคประจำตัว', k: 'one', rq: 0, o: ['ไม่มี', 'มี'] },
          { l: 'จำนวนคนที่มีโรคประจำตัว', k: 'num', rq: 1, u: 'คน', sh: { i: 1, v: 'มี' } },
          { l: 'โรคที่เป็น และเป็นใคร', k: 'text', rq: 1, sh: { i: 1, v: 'มี' } },
          { l: 'รูป', k: 'photo', rq: 0 },
        ],
      },
    ];
    const E3 = new Engine(await loadWorld(R, hosp()));
    const fam = (v: Record<string, string>) => ops.buildAnswers(E3, 'PT001', { ...fullValues, ...v });
    const no = fam({ f_0_0_0: '4', f_0_0_1: 'ไม่มี', f_0_0_2: '9', f_0_0_4: 'a.jpg' });
    expect(no.bad).toBe(0);
    const mine = no.r.map((x, i) => [x, no.ids[i]] as const).filter(([x]) => x.t === t0.name);
    expect(mine.map(([x, id]) => [x.l.split(' · ')[1], x.v, id])).toEqual([
      ['สมาชิกครอบครัวจำนวน', '4 คน', 'f_0_0_0'],
      ['สมาชิกในบ้านมีโรคประจำตัว', 'ไม่มี', 'f_0_0_1'],
      ['รูป', 'a.jpg', 'f_0_0_4'],
    ]);
    expect(fam({ f_0_0_1: 'มี' }).bad).toBe(2);
    const yes = fam({ f_0_0_1: 'มี', f_0_0_2: '2', f_0_0_3: 'พ่อ – เบาหวาน' });
    expect(yes.bad).toBe(0);
    expect(yes.r.filter((x) => x.t === t0.name).map((x) => x.v)).toEqual(['-', 'มี', '2 คน', 'พ่อ – เบาหวาน', '-']);

    // owner (ข้อ 4, v2): the count opens one row per person — disease + who; all rows required; saved as one line
    t0.fields = [
      {
        l: 'บุคคลอื่นที่เกี่ยวข้อง (Other people)',
        k: 'text',
        rq: 0,
        sub: [
          { l: 'สมาชิกในบ้านมีโรคประจำตัว', k: 'one', rq: 0, o: ['ไม่มี', 'มี'] },
          { l: 'จำนวนคนที่มีโรคประจำตัว', k: 'num', rq: 1, u: 'คน', sh: { i: 0, v: 'มี' }, rw: ['พ่อ', 'แม่'] },
        ],
      },
    ];
    const E5 = new Engine(await loadWorld(R, hosp()));
    const rows = (v: Record<string, string>) => ops.buildAnswers(E5, 'PT001', { ...fullValues, f_0_0_0: 'มี', ...v });
    const two = rows({ f_0_0_1: '2', f_0_0_1_r0_d: 'เบาหวาน', f_0_0_1_r0_p: 'พ่อ', f_0_0_1_r1_d: 'ความดันสูง', f_0_0_1_r1_p: 'แม่' });
    expect(two.bad).toBe(0);
    expect(two.r.filter((x) => x.t === t0.name).map((x) => x.v)).toEqual(['มี', '2 คน: เบาหวาน (พ่อ), ความดันสูง (แม่)']);
    expect(rows({ f_0_0_1: '2', f_0_0_1_r0_d: 'เบาหวาน', f_0_0_1_r0_p: 'พ่อ', f_0_0_1_r1_d: 'ความดันสูง' }).bad).toBe(1);
    expect(rows({ f_0_0_1: '1.5', f_0_0_1_r0_d: 'x', f_0_0_1_r0_p: 'พ่อ' }).bad).toBe(1);
    // rows beyond the count are ignored
    expect(
      rows({ f_0_0_1: '1', f_0_0_1_r0_d: 'หอบหืด', f_0_0_1_r0_p: 'แม่', f_0_0_1_r1_d: 'x' })
        .r.filter((x) => x.t === t0.name)
        .map((x) => x.v),
    ).toEqual(['มี', '1 คน: หอบหืด (แม่)']);

    // owner (ข้อ 6): chained — บวม only with a แผล, its position only when บวม = มี; a stale "บวม = มี" is ignored
    t0.fields = [
      {
        l: 'การตรวจร่างกาย (Examination)',
        k: 'text',
        rq: 0,
        sub: [
          { l: 'แผล', k: 'one', rq: 0, o: ['ไม่มี', 'มี'] },
          { l: 'ตำแหน่งแผล', k: 'text', rq: 1, sh: { i: 0, v: 'มี' } },
          { l: 'บวม', k: 'one', rq: 0, o: ['ไม่มี', 'มี'], sh: { i: 0, v: 'มี' } },
          { l: 'ตำแหน่งที่บวม', k: 'text', rq: 1, sh: { i: 2, v: 'มี' } },
        ],
      },
    ];
    const E4 = new Engine(await loadWorld(R, hosp()));
    const exam = (v: Record<string, string>) => ops.buildAnswers(E4, 'PT001', { ...fullValues, ...v });
    const stale = exam({ f_0_0_0: 'ไม่มี', f_0_0_2: 'มี' });
    expect(stale.bad).toBe(0);
    expect(stale.r.filter((x) => x.t === t0.name).map((x) => x.v)).toEqual(['ไม่มี']);
    expect(exam({ f_0_0_0: 'มี', f_0_0_1: 'แขน', f_0_0_2: 'มี' }).bad).toBe(1);
    expect(
      exam({ f_0_0_0: 'มี', f_0_0_1: 'แขน', f_0_0_2: 'มี', f_0_0_3: 'ขา' })
        .r.filter((x) => x.t === t0.name)
        .map((x) => x.v),
    ).toEqual(['มี', 'แขน', 'มี', 'ขา']);
  });
});

describe('notification bell read state (owner-requested)', () => {
  const visitOf = (code: string) => {
    const s = memStore();
    const p = s.patients.find((x) => x.code === code)!;
    return s.visits.find((v) => v.patient_id === p.id)!.id;
  };
  it('marks only visits the caller may see; per user; idempotent; admin/anonymous rejected', async () => {
    const own = visitOf('PT001'); // saijai's patient, hosp HC001
    const other = visitOf('PT002'); // aree's patient
    await ops.markNotificationsRead(R, hosp(), [own, other]);
    expect((await R.notifications.readIds(hosp().id)).sort()).toEqual([own, other].sort());
    await ops.markNotificationsRead(R, hosp(), [own]); // again: no duplicate
    expect((await R.notifications.readIds(hosp().id)).length).toBe(2);
    expect(await R.notifications.readIds(cg1().id)).toEqual([]); // other users unaffected
    await expect(ops.markNotificationsRead(R, cg1(), [other])).rejects.toBeInstanceOf(ops.Forbidden); // not her patient
    await ops.markNotificationsRead(R, cg1(), [own]);
    expect(await R.notifications.readIds(cg1().id)).toEqual([own]);
    await expect(ops.markNotificationsRead(R, admin(), [own])).rejects.toBeInstanceOf(ops.Forbidden);
    await expect(ops.markNotificationsRead(R, null, [own])).rejects.toBeInstanceOf(ops.Forbidden);
    await expect(ops.markNotificationsRead(R, hosp(), ['no-such-visit'])).rejects.toBeInstanceOf(ops.Forbidden);
  });
  it('world carries the read ids', async () => {
    const own = visitOf('PT001');
    await ops.markNotificationsRead(R, hosp(), [own]);
    expect((await loadWorld(R, hosp())).readIds).toEqual([own]);
    expect((await loadWorld(R, cg1())).readIds).toEqual([]); // per user
  });
  it('CG notifications: every assignment to a CG stamps assigned_at (also the same CG again)', async () => {
    const pt = () => memStore().patients.find((x) => x.code === 'PT002')!;
    expect(pt().assigned_at).toBeUndefined(); // seed: unknown
    await ops.changeCaretaker(R, hosp(), 'PT002', 'CG6911002'); // same CG again -> stamped too
    const t0 = pt().assigned_at!;
    expect(t0).toBeTruthy();
    await new Promise((r) => setTimeout(r, 5));
    await ops.changeCaretaker(R, hosp(), 'PT002', 'CG6911001');
    const t1 = pt().assigned_at!;
    expect(t1).not.toBe(t0);
    const W = await loadWorld(R, cg1());
    expect(W.PT.find((p) => p.id === 'PT002')!.asAt).toBe(new Date(t1).toISOString());
    await ops.changeCaretaker(R, hosp(), 'PT002', 'HOSP'); // to รพ.สต.: the stamp stays but is not shown
    expect((await loadWorld(R, hosp())).PT.find((p) => p.id === 'PT002')!.asAt).toBeUndefined();
    await ops.assignCaretaker(R, hosp(), ['PT002'], 'CG6911002');
    expect(pt().assigned_at).not.toBe(t1);
  });
  it('changeCaretaker NONE takes the patient off its CG (hosp only); the CG no longer sees it', async () => {
    await expect(ops.changeCaretaker(R, cg1(), 'PT001', 'NONE')).rejects.toBeInstanceOf(ops.Forbidden);
    await ops.changeCaretaker(R, hosp(), 'PT001', 'NONE');
    const p = memStore().patients.find((x) => x.code === 'PT001')!;
    expect([p.assignee_type, p.assigned_cg_id]).toEqual([null, null]);
    expect((await loadWorld(R, cg1())).PT.map((x) => x.id)).not.toContain('PT001');
    expect((await loadWorld(R, hosp())).PT.find((x) => x.id === 'PT001')!.g).toBe('');
  });
  it('CG notifications: the CG a patient is taken from gets a release notice (move / to รพ.สต. / NONE)', async () => {
    const S = memStore();
    await ops.changeCaretaker(R, hosp(), 'PT001', 'CG6911002'); // saijai -> aree
    await ops.changeCaretaker(R, hosp(), 'PT001', 'CG6911002'); // same CG again: no notice
    await ops.changeCaretaker(R, hosp(), 'PT003', 'HOSP'); // saijai -> รพ.สต.
    await ops.changeCaretaker(R, hosp(), 'PT002', 'NONE'); // aree -> nobody
    const W1 = await loadWorld(R, cg1());
    expect(W1.RL!.map((r) => [r.n, r.to]).sort()).toEqual([
      ['นางบัวคำ แสงดี', 'รพ.สต. บ้านเวียง'],
      ['นางสมพร ใจดี', 'CG: นางอารีย์ สุขใจ'],
    ]);
    expect((await loadWorld(R, cg2())).RL!.map((r) => [r.n, r.to])).toEqual([['นายคำปัน สุขใจ', '']]);
    expect((await loadWorld(R, hosp())).RL).toBeUndefined();
    const key = 'rl:' + W1.RL![0].id;
    await ops.markNotificationsRead(R, cg1(), [key]);
    await expect(ops.markNotificationsRead(R, cg2(), [key])).rejects.toBeInstanceOf(ops.Forbidden); // not hers
    expect(S.releases.length).toBe(3);
  });
  it('CG notifications: adding / editing / deleting a topic of a CG patient stamps schedule_changed_at', async () => {
    const S = memStore();
    const pt = (c: string) => S.patients.find((x) => x.code === c)!;
    expect(pt('PT002').schedule_changed_at).toBeUndefined();
    await ops.upsertTopic(R, hosp(), 'PT002', { n: 'วัดชีพจร', s: 'ช', f: [], d: { '1': [5] } });
    const t1 = pt('PT002').schedule_changed_at!;
    expect(t1).toBeTruthy();
    const W = await loadWorld(R, cg2());
    expect(W.PT.find((p) => p.id === 'PT002')!.scAt).toBe(new Date(t1).toISOString());
    await new Promise((r) => setTimeout(r, 5));
    const tk = S.topics.find((t) => t.patient_id === pt('PT002').id && t.name === 'วัดชีพจร')!;
    await ops.deleteTopic(R, hosp(), tk.id);
    expect(pt('PT002').schedule_changed_at).not.toBe(t1);
    const key = `sc:${pt('PT002').id}:${Date.parse(pt('PT002').schedule_changed_at!)}`;
    await ops.markNotificationsRead(R, cg2(), [key]);
    await expect(ops.markNotificationsRead(R, cg1(), [key])).rejects.toBeInstanceOf(ops.Forbidden); // not hers
    // a patient cared for by รพ.สต. has no CG to tell
    await ops.changeCaretaker(R, hosp(), 'PT003', 'HOSP');
    const h = pt('PT003');
    await ops.upsertTopic(R, hosp(), h.code, { n: 'วัดชีพจร', s: 'ช', f: [], d: { '1': [5] } });
    expect(h.schedule_changed_at).toBeUndefined();
  });
  it('CG notifications: item keys — today summary, own assignments only; hosp cannot use keys', async () => {
    await ops.changeCaretaker(R, hosp(), 'PT002', 'CG6911001');
    const p2 = memStore().patients.find((x) => x.code === 'PT002')!;
    const key = `as:${p2.id}:${Date.parse(p2.assigned_at!)}`;
    await ops.markNotificationsRead(R, cg1(), ['td:2026-12-01', key]);
    expect((await R.notifications.readIds(cg1().id)).sort()).toEqual(['td:2026-12-01', key].sort());
    await expect(ops.markNotificationsRead(R, cg2(), [key])).rejects.toBeInstanceOf(ops.Forbidden); // not hers
    await expect(ops.markNotificationsRead(R, cg1(), ['td:bad'])).rejects.toBeInstanceOf(ops.Forbidden);
    await expect(ops.markNotificationsRead(R, hosp(), ['td:2026-12-01'])).rejects.toBeInstanceOf(ops.Forbidden);
    expect((await loadWorld(R, cg1())).readIds).toContain('td:2026-12-01');
  });
});
describe('CG account management (owner-requested)', () => {
  const auth = () => {
    const calls: string[] = [];
    return {
      calls,
      async updateEmail(id: string, email: string) {
        calls.push(`email:${id}:${email}`);
      },
      async setPassword(id: string, pw: string) {
        calls.push(`pw:${id}:${pw}`);
      },
    };
  };

  it('hosp edits name / email / phone of its own CG; e-mail change also updates the login', async () => {
    const a = auth();
    await ops.updateCg(R, hosp(), 'CG6911001', { name: 'นางสาวสายใจ ใจงาม', email: 'Saijai.New@Example.com', phone: '081-234-5678' }, a);
    const p = memStore().profiles.find((x) => x.code === 'CG6911001')!;
    expect([p.display_name, p.email, p.phone]).toEqual(['นางสาวสายใจ ใจงาม', 'saijai.new@example.com', '081-234-5678']);
    expect(a.calls).toEqual([`email:${p.id}:saijai.new@example.com`]);
    // same e-mail -> no login change
    const b = auth();
    await ops.updateCg(R, hosp(), 'CG6911001', { name: 'x y', email: 'saijai.new@example.com', phone: '' }, b);
    expect(b.calls).toEqual([]);
  });
  it('edit: validation, e-mail already used, permissions', async () => {
    const a = auth();
    await expect(ops.updateCg(R, hosp(), 'CG6911001', { name: 'a', email: 'aree@example.com', phone: '' }, a)).rejects.toThrow(
      'อีเมลนี้ถูกใช้แล้ว',
    );
    await expect(ops.updateCg(R, hosp(), 'CG6911001', { name: 'a', email: 'not-an-email', phone: '' }, a)).rejects.toThrow();
    await expect(ops.updateCg(R, hosp(), 'CG6911001', { name: '', email: 'a@b.co', phone: '' }, a)).rejects.toThrow();
    await expect(ops.updateCg(R, hosp(), 'CG6911001', { name: 'a', email: 'a@b.co', phone: 'abc' }, a)).rejects.toThrow();
    await expect(ops.updateCg(R, cg1(), 'CG6911001', { name: 'a', email: 'a@b.co', phone: '' }, a)).rejects.toBeInstanceOf(ops.Forbidden);
    await expect(ops.updateCg(R, admin(), 'CG6911001', { name: 'a', email: 'a@b.co', phone: '' }, a)).rejects.toBeInstanceOf(ops.Forbidden);
    await expect(ops.updateCg(R, hosp(), 'HC001', { name: 'a', email: 'a@b.co', phone: '' }, a)).rejects.toBeInstanceOf(ops.Forbidden);
    const other = { ...hosp(), facility_id: 'another-facility' };
    await expect(ops.updateCg(R, other, 'CG6911001', { name: 'a', email: 'a@b.co', phone: '' }, a)).rejects.toBeInstanceOf(ops.Forbidden);
    expect(a.calls).toEqual([]); // nothing reached the auth system
  });
  it('set a new password: typed by hosp, min 6 chars, only hosp of the same facility', async () => {
    const a = auth();
    await ops.setCgPassword(R, hosp(), 'CG6911002', 'NewPass9', a);
    expect(a.calls).toEqual([`pw:${cg2().id}:NewPass9`]);
    await expect(ops.setCgPassword(R, hosp(), 'CG6911002', '12345', a)).rejects.toThrow(); // too short
    await expect(ops.setCgPassword(R, cg1(), 'CG6911002', 'NewPass9', a)).rejects.toBeInstanceOf(ops.Forbidden);
    await expect(ops.setCgPassword(R, admin(), 'CG6911002', 'NewPass9', a)).rejects.toBeInstanceOf(ops.Forbidden);
    await expect(ops.setCgPassword(R, { ...hosp(), facility_id: 'x' }, 'CG6911002', 'NewPass9', a)).rejects.toBeInstanceOf(ops.Forbidden);
    expect(a.calls.length).toBe(1);
  });
  it('createCg: typed initial password + phone', async () => {
    const made: string[] = [];
    const code = await ops.createCg(
      R,
      hosp(),
      { name: 'นายทดสอบ', email: 't@example.com', phone: '089 111 2222', password: 'Start123' },
      async (e, pw) => (made.push(`${e}:${pw}`), 'uid-cg-new'),
      '6911',
    );
    expect(made).toEqual(['t@example.com:Start123']); // account created with the typed initial password
    expect(prof('t@example.com').phone).toBe('089 111 2222');
    expect(code).toBe('CG6911004');
    await expect(
      ops.createCg(R, hosp(), { name: 'x', email: 'x@example.com', phone: 'no', password: 'Start123' }, async () => 'uid-x', '6911'),
    ).rejects.toThrow();
    await expect(
      ops.createCg(R, hosp(), { name: 'x', email: 'x@example.com', password: '12345' }, async () => 'uid-x', '6911'),
    ).rejects.toThrow(); // too short
  });
  it('createCg without a password = invitation e-mail (createUser gets no password)', async () => {
    const made: string[] = [];
    const code = await ops.createCg(
      R,
      hosp(),
      { name: 'นายเชิญ', email: 'inv@example.com' },
      async (e, pw) => (made.push(`${e}:${pw ?? 'INVITE'}`), 'uid-inv'),
      '6911',
    );
    expect(made).toEqual(['inv@example.com:INVITE']);
    expect(code).toBe('CG6911004');
    expect(prof('inv@example.com').role).toBe('cg');
  });
  it('send set-password link: own-facility CG only, to the CG e-mail on file', async () => {
    const sent: string[] = [];
    const a = { sendPasswordLink: async (e: string, to: string) => void sent.push(`${e}>${to}`) };
    expect(await ops.sendCgPasswordLink(R, hosp(), 'CG6911002', a, 'http://h/set-password')).toBe(cg2().email);
    expect(sent).toEqual([`${cg2().email}>http://h/set-password`]);
    await expect(ops.sendCgPasswordLink(R, cg1(), 'CG6911002', a, 'x')).rejects.toBeInstanceOf(ops.Forbidden);
    await expect(ops.sendCgPasswordLink(R, admin(), 'CG6911002', a, 'x')).rejects.toBeInstanceOf(ops.Forbidden);
    await expect(ops.sendCgPasswordLink(R, { ...hosp(), facility_id: 'x' }, 'CG6911002', a, 'x')).rejects.toBeInstanceOf(ops.Forbidden);
    expect(sent.length).toBe(1);
  });
  it('set password from link: valid token sets that account only; bad token / short password rejected', async () => {
    const calls: string[] = [];
    const a = {
      userFromLinkToken: async (t: string) => (t === 'good' ? 'uid-1' : null),
      setPassword: async (id: string, pw: string) => void calls.push(`${id}:${pw}`),
    };
    await ops.setPasswordFromLink('good', 'Mine1234', a);
    expect(calls).toEqual(['uid-1:Mine1234']);
    await expect(ops.setPasswordFromLink('bad', 'Mine1234', a)).rejects.toThrow(ops.LINK_BAD);
    await expect(ops.setPasswordFromLink('good', '123', a)).rejects.toThrow();
    expect(calls.length).toBe(1);
  });
});

// Owner request: daily job — keeps the database active; when visit files pass 80 % of the limit, the oldest
// photos (never signatures, never facility banner photos) are deleted until at most 60 % is used.
describe('daily maintenance (storage clean-up)', () => {
  const put = (path: string, kb: number) => memStore().files.set(path, { bytes: new Uint8Array(kb * 1024), type: 'image/jpeg' });
  const KB = 1024;
  it('below 80 %: nothing is deleted', async () => {
    put('p1/1700000000001-a.jpg', 300);
    put('p1/1700000000002-b.jpg', 400);
    const r = await ops.dailyMaintenance(R, 1000 * KB);
    expect(r).toEqual({ before: 700 * KB, after: 700 * KB, removed: 0 });
    expect(memStore().files.size).toBe(2);
  });
  it('above 80 %: oldest photos go first until <= 60 %; signatures and banner photos stay', async () => {
    put('p2/1700000000005-new.jpg', 200);
    put('p1/1700000000001-old.jpg', 200);
    put('p1/1700000000002-sig-signature.png', 300);
    put('p3/1700000000003-mid.jpg', 200);
    put('facility-photos/f1/1700000000000-abc123.jpg', 500);
    const r = await ops.dailyMaintenance(R, 1000 * KB); // visit files 900 KB > 800 KB
    expect(r.before).toBe(900 * KB);
    expect(r.removed).toBe(2);
    expect(r.after).toBe(500 * KB);
    const left = [...memStore().files.keys()].sort();
    expect(left).toEqual(['facility-photos/f1/1700000000000-abc123.jpg', 'p1/1700000000002-sig-signature.png', 'p2/1700000000005-new.jpg']);
  });
});