import { describe, expect, it } from 'vitest';
import { HEAD_T, headLabel, headValues, relationOf, tambonOf } from '@/lib/domain/visithead';
import type { Patient } from '@/lib/domain/types';

const p = {
  id: 'PT001',
  n: 'นางสมพร ใจดี',
  ph: '',
  ad: '',
  age: '68',
  sex: '',
  cid: '',
  grp: '',
  dz: 'เบาหวาน',
  rn: 'นายลุง ใจดี',
  rr: 'ลุง',
  rp: '089',
  d: 'ปวดเข่า',
  g: 'HOSP',
  tk: [],
  hn: '12',
  mo: '3',
  vl: 'บ้านเวียง',
  ra: '70',
} as Patient;

describe('record-form header (owner)', () => {
  it('pulls from the patient when there is no earlier header', () => {
    const v = headValues(p);
    expect(v).toMatchObject({ f_h_0_1: 'นางสมพร ใจดี', f_h_0_2: '68', f_h_0_3: '12', f_h_0_4: '3', f_h_0_5: 'บ้านเวียง' });
    expect(v).toMatchObject({ f_h_0_6: 'เบาหวาน', f_h_0_7: 'ปวดเข่า', f_h_0_8: 'นายลุง ใจดี', f_h_0_9: '70', f_h_0_11: '089' });
    // "ลุง" is not one of the choices: อื่นๆ ระบุ + the word
    expect(v.f_h_0_10).toBe('อื่นๆ ระบุ …');
    expect(v.f_h_0_10_x).toBe('ลุง');
  });
  it('pulls from the last saved header when there is one', () => {
    const a = (l: string, v: string) => ({ t: HEAD_T, l: headLabel(l), k: 'text', v });
    const v = headValues(p, [
      a('ประเภทการเยี่ยม', 'ผู้พิการ, ผู้ป่วยเรื้อรัง'),
      a('อายุ', '69 ปี'),
      a('บ้านเลขที่', '-'),
      a('ความสัมพันธ์กับผู้ป่วย', 'อื่นๆ ระบุ เพื่อนบ้าน'),
    ]);
    // owner: ประเภทการเยี่ยม is one choice now — an older header with two types is not carried over
    expect(v).toEqual({ f_h_0_2: '69', f_h_0_10: 'อื่นๆ ระบุ …', f_h_0_10_x: 'เพื่อนบ้าน' });
    expect(headValues(p, [a('ประเภทการเยี่ยม', 'ผู้พิการ')])).toEqual({ f_h_0_0: 'ผู้พิการ' });
  });
  it('maps the free-text relationship and the ตำบล', () => {
    expect(relationOf('แม่')).toEqual(['บิดา/มารดา', '']);
    expect(relationOf('บุตร')).toEqual(['บุตร', '']);
    expect(relationOf('ภรรยา')).toEqual(['สามี/ภรรยา', '']);
    expect(relationOf('')).toEqual(['', '']);
    expect(tambonOf('รพ.สต. บ้านเวียง')).toBe('บ้านเวียง');
  });
});
