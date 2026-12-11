// Owner request: every visit record form starts with a header to fill in (like the paper IN HOME SSS form) —
// type of visit, patient, address, disease / current symptoms, caregiver. A "ดึงข้อมูลเดิม" button fills it from
// the patient's last saved header, or from what the รพ.สต. entered in "1. ข้อมูลผู้ป่วย". The PDF prints it on top.
// Stored with the visit's answers under the topic name HEAD_T (only when something was filled in).
import { hasBlank, splitBlank } from './engine';
import type { Answer, Field, Patient } from './types';

export const HEAD_T = 'ข้อมูลการเยี่ยม';
export const HEAD_G = 'ข้อมูลผู้ป่วยและผู้ดูแล';
/** field-id prefix of the header in the record form (topics use f_<topic index>) */
export const HEAD_PRE = 'f_h';
export const VISIT_TYPES = [
  'ผู้ป่วยประคับประคอง',
  'ผู้พิการ',
  'ผู้สูงอายุติดเตียง',
  'ผู้สูงอายุติดบ้าน',
  'ผู้สูงอายุติดสังคม',
  'ผู้ป่วยเรื้อรัง',
];
export const RELATIONS = ['บิดา/มารดา', 'สามี/ภรรยา', 'บุตร', 'หลาน', 'ญาติ', 'อื่นๆ ระบุ …'];

const t = (l: string, ln?: 1): Field => ({ l, k: 'text', rq: 0, ...(ln ? { ln } : {}) });
const SUB: Field[] = [
  { l: 'ประเภทการเยี่ยม', k: 'one', rq: 0, o: VISIT_TYPES }, // 0 — owner: one choice only
  t('ชื่อ-สกุล ผู้ป่วย'), // 1
  { l: 'อายุ', k: 'num', rq: 0, u: 'ปี', ln: 1 }, // 2
  t('บ้านเลขที่'), // 3
  t('หมู่', 1), // 4
  t('บ้าน', 1), // 5
  t('โรคที่เป็น'), // 6
  t('อาการปัจจุบัน', 1), // 7
  t('ชื่อผู้ดูแล'), // 8
  { l: 'อายุผู้ดูแล', k: 'num', rq: 0, u: 'ปี', ln: 1 }, // 9
  { l: 'ความสัมพันธ์กับผู้ป่วย', k: 'one', rq: 0, o: RELATIONS }, // 10
  t('โทรศัพท์'), // 11
];
/** the header as one group field (so "same line" works like in IN HOME SSS) */
export const headFields = (): Field[] => [{ l: HEAD_G, k: 'text', rq: 0, sub: SUB.map((f) => ({ ...f, o: f.o ? [...f.o] : undefined })) }];
export const headLabel = (l: string) => `${HEAD_G} · ${l}`;
const hid = (si: number) => `${HEAD_PRE}_0_${si}`;

/** a saved header answer by its field name ('' when not filled) */
export const headAns = (rows: Answer[] | undefined, l: string) => {
  const a = (rows || []).find((x) => x.t === HEAD_T && x.l === headLabel(l));
  return a && a.v !== '-' ? a.v : '';
};

/** the free-text relationship of "1. ข้อมูลผู้ป่วย" as one of the choices (else อื่นๆ ระบุ …) */
export function relationOf(rr: string): [string, string] {
  const s = rr.trim();
  if (!s) return ['', ''];
  const hit = (ws: string[]) => ws.some((w) => s.includes(w));
  if (hit(['บิดา', 'มารดา', 'พ่อ', 'แม่'])) return ['บิดา/มารดา', ''];
  if (hit(['สามี', 'ภรรยา', 'ภริยา'])) return ['สามี/ภรรยา', ''];
  if (hit(['บุตร', 'ลูก'])) return ['บุตร', ''];
  if (hit(['หลาน'])) return ['หลาน', ''];
  if (s === 'ญาติ') return ['ญาติ', ''];
  return [RELATIONS[5], s];
}

/** record-form values of the header: from the last saved header if there is one, else from the patient */
export function headValues(p: Patient, last?: Answer[]): Record<string, string> {
  const v: Record<string, string> = {};
  const rows = (last || []).filter((a) => a.t === HEAD_T);
  if (rows.length) {
    SUB.forEach((f, si) => {
      let s = headAns(rows, f.l);
      if (!s) return;
      if (f.k === 'num' && f.u && s.endsWith(' ' + f.u)) s = s.slice(0, -(f.u.length + 1));
      if (f.k === 'one' && !(f.o || []).includes(s)) {
        const bo = (f.o || []).find((o) => hasBlank(o) && s.startsWith(splitBlank(o)[0].trim()));
        if (!bo) return;
        v[hid(si) + '_x'] = s.slice(splitBlank(bo)[0].trim().length).trim();
        s = bo;
      }
      v[hid(si)] = s;
    });
    return v;
  }
  const [rel, other] = relationOf(p.rr || '');
  const from: [number, string][] = [
    [1, p.n],
    [2, (p.age || '').replace(/\s*ปี$/, '')],
    [3, p.hn || ''],
    [4, p.mo || ''],
    [5, p.vl || ''],
    [6, p.dz],
    [7, p.d],
    [8, p.rn],
    [9, (p.ra || '').replace(/\s*ปี$/, '')],
    [10, rel],
    [11, p.rp],
  ];
  from.forEach(([si, s]) => s && (v[hid(si)] = s));
  if (other) v[hid(10) + '_x'] = other;
  return v;
}

/** ตำบล of a รพ.สต. from its name ("รพ.สต. บ้านเวียง" → "บ้านเวียง") */
export const tambonOf = (facility: string) => facility.replace(/^\s*(รพ\.สต\.|โรงพยาบาลส่งเสริมสุขภาพตำบล)\s*/, '').trim();
