import { inhomeFields } from '@/lib/domain/inhome';
// Owner-requested score fields (IN HOME SSS ข้อ 1): range check, band meaning, saved value.
import { describe, expect, it } from 'vitest';
import {
  blankBad,
  bmi,
  condMet,
  groupNumbered,
  leaves,
  numbered,
  hasBlank,
  numShown,
  oneShown,
  scoreBad,
  scoreBand,
  scoreMsg,
} from '@/lib/domain/engine';
import type { Field } from '@/lib/domain/types';

const F: Field = {
  l: 'การเคลื่อนไหวร่างกาย (Immobility impairment)',
  k: 'num',
  rq: 0,
  u: 'คะแนน',
  sc: {
    mn: 0,
    mx: 20,
    bd: [
      [0, 4, 'มากที่สุด'],
      [5, 9, 'มาก'],
      [10, 14, 'ปานกลาง'],
      [15, 19, 'ระดับมาก'],
      [20, 20, 'ปกติ'],
    ],
  },
};

describe('score fields', () => {
  it('bands cover every edge', () => {
    expect([0, 4, 5, 9, 10, 14, 15, 19, 20].map((n) => scoreBand(F, String(n)))).toEqual([
      'มากที่สุด',
      'มากที่สุด',
      'มาก',
      'มาก',
      'ปานกลาง',
      'ปานกลาง',
      'ระดับมาก',
      'ระดับมาก',
      'ปกติ',
    ]);
    expect(scoreBand(F, '')).toBe('');
    expect(scoreBand(F, '21')).toBe('');
    expect(scoreBand(F, '4.5')).toBe('');
  });
  it('range / whole-number check; empty is left to the required rule', () => {
    expect(['0', '20', ''].map((v) => scoreBad(F, v))).toEqual([false, false, false]);
    expect(['21', '-1', '4.5', 'x'].map((v) => scoreBad(F, v))).toEqual([true, true, true, true]);
    expect(scoreMsg(F)).toBe('คะแนน “การเคลื่อนไหวร่างกาย (Immobility impairment)” ต้องเป็นเลขจำนวนเต็ม 0–20');
  });
  it('saved value = score + unit + (meaning); plain num fields unchanged', () => {
    expect(numShown(F, '12')).toBe('12 คะแนน (ปานกลาง)');
    expect(numShown(F, '')).toBe('');
    const plain: Field = { l: 'ชีพจร', k: 'num', rq: 1, u: 'ครั้ง/นาที' };
    expect(numShown(plain, '80')).toBe('80 ครั้ง/นาที');
    expect(scoreBad(plain, '999')).toBe(false);
  });
});

describe('BMI and choices with a blank (owner, IN HOME SSS ข้อ 2)', () => {
  it('bmi = kg / m², 1 decimal; empty until both are valid', () => {
    expect(bmi('60', '160')).toBe('23.4');
    expect(bmi('72.5', '170')).toBe('25.1');
    expect(['', 'x', '0'].map((w) => bmi(w, '160'))).toEqual(['', '', '']);
    expect(bmi('60', '')).toBe('');
  });
  it('blank marker … (or ...) is filled with the typed number', () => {
    expect(hasBlank('สูบวันละ … มวน')).toBe(true);
    expect(hasBlank('สูบวันละ ... มวน')).toBe(true);
    expect(hasBlank('ไม่สูบ')).toBe(false);
    expect(oneShown('สูบวันละ … มวน', ' 10 ')).toBe('สูบวันละ 10 มวน');
    expect(oneShown('ไม่สูบ', '10')).toBe('ไม่สูบ');
    expect(blankBad('เลิกมาแล้ว … ปี', '')).toBe(true);
    expect(blankBad('เลิกมาแล้ว … ปี', '2')).toBe(false);
    expect(blankBad('', '')).toBe(false);
  });
});

describe('show-conditions (owner, IN HOME SSS)', () => {
  it('match a single answer or one tick of a multi-choice answer', () => {
    expect(condMet('มี', 'มี')).toBe(true);
    expect(condMet('ไม่มี', 'มี')).toBe(false);
    expect(condMet('ต้องการทุนทรัพย์, ต้องการด้านอุปกรณ์', 'ต้องการด้านอุปกรณ์')).toBe(true);
    expect(condMet('ต้องการทุนทรัพย์', 'ต้องการด้านอุปกรณ์')).toBe(false);
    expect(condMet(undefined, 'มี')).toBe(false);
  });
});

describe('numbered IN HOME SSS labels (owner)', () => {
  it('prefix "ข้อ N." on the item, kept for its sub-fields', () => {
    const fs: Field[] = [
      { l: 'การเคลื่อนไหวร่างกาย', k: 'num', rq: 0 },
      { l: 'ภาวะโภชนาการ', k: 'text', rq: 0, sub: [{ l: 'น้ำหนัก', k: 'num', rq: 0 }] },
    ];
    expect(leaves(fs, 'f_0', true).map((x) => [x.id, x.lab])).toEqual([
      ['f_0_0', '1. การเคลื่อนไหวร่างกาย'], // owner: saved without the word "ข้อ"
      ['f_0_1_0', '2. ภาวะโภชนาการ · น้ำหนัก'],
    ]);
    expect(leaves(fs, 'f_0').map((x) => x.lab)).toEqual(['การเคลื่อนไหวร่างกาย', 'ภาวะโภชนาการ · น้ำหนัก']);
  });
});

describe('IN HOME SSS: every field required (owner)', () => {
  it('all fields and sub-fields are บังคับกรอก except the computed BMI and the ข้อ 7/8 checklists', () => {
    const fs = inhomeFields();
    const all = fs.flatMap((f) => (f.sub ? f.sub : [f]));
    expect(all.filter((f) => !f.rq).map((f) => f.l)).toEqual([
      'ค่าดัชนีมวลกาย',
      'สิ่งใดต่อไปนี้อาจทำให้เกิดความไม่ปลอดภัยกับผู้ป่วย (เลือกได้หลายข้อ)',
      'การรักษาที่ใช้ร่วมด้วย (เลือกได้หลายข้อ)',
    ]);
  });
});

describe('IN HOME SSS visit detail grouping (owner)', () => {
  it('one heading per ข้อ, sub-fields beneath in order', () => {
    const rows = [
      { l: 'ข้อ 1. การเคลื่อนไหวร่างกาย (Immobility impairment)', v: '12 คะแนน' },
      { l: 'ข้อ 2. ภาวะโภชนาการ (Nutrition) · น้ำหนัก', v: '55 กิโลกรัม' },
      { l: 'ข้อ 2. ภาวะโภชนาการ (Nutrition) · บุหรี่', v: 'สูบวันละ 5 มวน' },
      { l: 'ข้อ 3. สภาวะแวดล้อมทั่วไปของบ้าน (Housing) · ภายในบ้าน · ความสะอาด', v: 'สะอาด' },
      { l: 'ข้อ 7. ความปลอดภัย (Safety) · สิ่งใดต่อไปนี้อาจทำให้เกิดความไม่ปลอดภัยกับผู้ป่วย (เลือกได้หลายข้อ)', v: 'ธรณีประตู' },
    ];
    expect(numbered(rows)).toBe(true);
    expect(numbered([{ l: 'ชีพจร' }])).toBe(false);
    // owner: visits saved now carry no "ข้อ" — grouped the same way
    const now = rows.map((a) => ({ ...a, l: a.l.replace(/^ข้อ /, '') }));
    expect(numbered(now)).toBe(true);
    expect(groupNumbered(now).map((it) => [it.h, it.r.length])).toEqual([
      ['1. การเคลื่อนไหวร่างกาย (Immobility impairment)', 1],
      ['2. ภาวะโภชนาการ (Nutrition)', 2],
      ['3. สภาวะแวดล้อมทั่วไปของบ้าน (Housing)', 1],
      ['7. ความปลอดภัย (Safety)', 1],
    ]);
    expect(groupNumbered(rows)).toEqual([
      { h: 'ข้อ 1. การเคลื่อนไหวร่างกาย (Immobility impairment)', r: [{ l: '', v: '12 คะแนน' }] },
      {
        h: 'ข้อ 2. ภาวะโภชนาการ (Nutrition)',
        r: [
          { l: 'น้ำหนัก', v: '55 กิโลกรัม' },
          { l: 'บุหรี่', v: 'สูบวันละ 5 มวน' },
        ],
      },
      { h: 'ข้อ 3. สภาวะแวดล้อมทั่วไปของบ้าน (Housing)', r: [{ l: 'ภายในบ้าน · ความสะอาด', v: 'สะอาด' }] },
      { h: 'ข้อ 7. ความปลอดภัย (Safety)', r: [{ l: 'สิ่งใดต่อไปนี้อาจทำให้เกิดความไม่ปลอดภัยกับผู้ป่วย', v: 'ธรณีประตู' }] },
    ]);
  });
});
