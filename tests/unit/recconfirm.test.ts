// Owner request: the send-confirm dialog groups the answers per item; IN HOME SSS items are numbered without "ข้อ".
import { describe, expect, it } from 'vitest';
import { buildBlocks } from '@/components/recconfirm';
import { inhomeFields, INHOME } from '@/lib/domain/inhome';
import { headFields, HEAD_PRE } from '@/lib/domain/visithead';

const vals: Record<string, string> = {
  // header
  f_h_0_1: 'นางแสงเดือน ทองดี',
  f_h_0_3: '88',
  f_h_0_4: '5',
  f_h_0_5: 'บ้านห้วยซ้อ',
  // ข้อ 1 score, ข้อ 3 housing, ข้อ 4 people, ข้อ 6 exam, ข้อ 7 safety
  f_0_0: '12',
  f_0_2_0: 'สะอาด/ระเบียบ',
  f_0_2_2: 'รกรุงรัง',
  f_0_3_0: '4',
  f_0_3_1: 'มี',
  f_0_3_2: '2',
  f_0_3_2_r0_d: 'เบาหวาน',
  f_0_3_2_r0_p: 'พ่อ',
  f_0_3_2_r1_d: 'ความดัน',
  f_0_3_2_r1_p: 'แม่',
  f_0_5_3: '158',
  f_0_5_4: '96',
  f_0_5_5: 'มี',
  f_0_5_6: 'ส้นเท้าขวา',
  f_0_5_7: 'ไม่มี',
  f_0_6_0: 'พื้นห้องน้ำลื่น, บันไดไม่มีราวจับ',
};
const get = (k: string) => vals[k];
const blocks = buildBlocks(
  [
    { t: 'ข้อมูลการเยี่ยม', pre: HEAD_PRE, f: headFields() },
    { t: INHOME, pre: 'f_0', f: inhomeFields(), num: true },
  ],
  get,
  ({ id }) => vals[id] || '-',
  true,
);
const cell = (bi: number, lab: string) => blocks[bi].rows.find((r) => r.lab === lab);

describe('send-confirm summary (owner)', () => {
  it('one block for the header, then one per numbered item without the word ข้อ', () => {
    expect(blocks.map((b) => b.t)).toEqual([
      'ข้อมูลผู้ป่วยและผู้ดูแล',
      '1. การเคลื่อนไหวร่างกาย',
      '2. ภาวะโภชนาการ',
      '3. สภาวะแวดล้อมทั่วไปของบ้าน',
      '4. บุคคลอื่นที่เกี่ยวข้อง',
      '5. การใช้ยา',
      '6. การตรวจร่างกาย',
      '7. ความปลอดภัย',
      '8. จิตวิญญาณ ความเชื่อ ทัศนคติ',
      '9. ความช่วยเหลือ',
      '10. ปัญหาของผู้ป่วยและกิจกรรมที่ทำให้',
    ]);
    expect(blocks.some((b) => b.t.includes('ข้อ '))).toBe(false);
  });
  it('joins บ้านเลขที่ / หมู่ / บ้าน', () => {
    expect(cell(0, 'บ้านเลขที่ / หมู่ / บ้าน')?.v).toBe('88 / 5 / บ้านห้วยซ้อ');
  });
  it('score with its meaning underneath', () => {
    expect(cell(1, 'คะแนน')).toMatchObject({ v: '12 คะแนน', note: 'สามารถทำกิจวัตรประจำวันได้เอง ในระดับปานกลาง' });
  });
  it('ภายในบ้าน / ภายนอกบ้าน become sub-headings', () => {
    expect(blocks[3].rows.map((r) => [r.sub, r.lab])).toEqual([
      ['ภายในบ้าน', 'ความสะอาด'],
      ['ภายในบ้าน', 'สัตว์เลี้ยง'],
      ['ภายนอกบ้าน', 'ความสะอาด'],
      ['ภายนอกบ้าน', 'สัตว์เลี้ยง'],
    ]);
  });
  it('per-person rows become tags', () => {
    expect(cell(4, 'จำนวนคนที่มีโรคประจำตัว')).toMatchObject({ v: '2 คน', tags: ['พ่อ · เบาหวาน', 'แม่ · ความดัน'] });
  });
  it('blood pressure on one line; แผล joined with where; hidden boxes left out', () => {
    expect(cell(6, 'ความดันโลหิต')?.v).toBe('158/96 mmHg');
    expect(cell(6, 'แผล')?.v).toBe('มี · ส้นเท้าขวา');
    expect(cell(6, 'ตำแหน่งแผล')).toBeUndefined();
    expect(cell(6, 'ตำแหน่งที่บวม')).toBeUndefined(); // บวม ไม่มี
  });
  it('several ticks become tags', () => {
    expect(blocks[7].rows[0].tags).toEqual(['พื้นห้องน้ำลื่น', 'บันไดไม่มีราวจับ']);
  });
});
