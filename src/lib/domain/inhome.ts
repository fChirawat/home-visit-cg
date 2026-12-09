// IN HOME SSS template (owner request) — transcribed from the paper form
// "บันทึกการเยี่ยมบ้าน ตามแนวทาง IN HOME SSS สำหรับ…ประจำตัว (CG)". Each main item (ข้อ) is a group of sub-fields (Field.sub).
// Words marked "?" in DECISIONS.md were unreadable on the photo and are best guesses until the owner confirms.
import type { Field } from './types';

export const INHOME = 'IN HOME SSS';

// owner: every field of IN HOME SSS must be filled (conditional ones only while shown; BMI is computed)
const one = (l: string, o: string[]): Field => ({ l, k: 'one', rq: 1, o });
const many = (l: string, o: string[]): Field => ({ l, k: 'many', rq: 1, o });
const num = (l: string, u?: string): Field => ({ l, k: 'num', rq: 1, ...(u ? { u } : {}) });
const text = (l: string): Field => ({ l, k: 'text', rq: 1 });
const grp = (l: string, sub: Field[]): Field => ({ l, k: 'text', rq: 0, sub });

/** family members to pick from (owner, ข้อ 4: "พ่อ แม่ ปู่ย่า อะไรแบบนี้") */
export const FAMILY = ['พ่อ', 'แม่', 'ปู่', 'ย่า', 'ตา', 'ยาย', 'สามี', 'ภรรยา', 'ลูก', 'หลาน', 'พี่', 'น้อง', 'ญาติอื่นๆ'];

/** ข้อ 1: ADL score 0–20 with its meaning per band (owner) */
export const IMMOBILITY: Field = {
  l: 'การเคลื่อนไหวร่างกาย (Immobility impairment)',
  k: 'num',
  rq: 1,
  u: 'คะแนน',
  sc: {
    mn: 0,
    mx: 20,
    bd: [
      [0, 4, 'ไม่สามารถทำกิจวัตรประจำวันได้เอง ต้องการความช่วยเหลือมากที่สุด'],
      [5, 9, 'ไม่สามารถทำกิจวัตรประจำวันได้เอง ต้องการความช่วยเหลือมาก'],
      [10, 14, 'สามารถทำกิจวัตรประจำวันได้เอง ในระดับปานกลาง'],
      [15, 19, 'สามารถทำกิจวัตรประจำวันได้เอง ในระดับมาก'],
      [20, 20, 'สามารถทำกิจวัตรประจำวันได้ตามปกติหรือทำได้มากที่สุด'],
    ],
  },
};

export const INHOME_FIELDS: Field[] = [
  IMMOBILITY,
  // owner (ข้อ 2, 5 parts): 1 น้ำหนัก/ส่วนสูง/ค่าดัชนีมวลกาย (computed) · 2 รูปร่าง · 3 อาหาร · 4 สุรา · 5 บุหรี่ ("…" = type a number)
  grp('ภาวะโภชนาการ (Nutrition)', [
    num('น้ำหนัก', 'กิโลกรัม'),
    { ...num('ส่วนสูง', 'เซนติเมตร'), ln: 1 },
    { l: 'ค่าดัชนีมวลกาย', k: 'num', rq: 0, cb: { k: 'bmi', w: 0, h: 1 }, ln: 1 },
    one('รูปร่าง', ['อ้วน', 'ปกติ', 'ผอม']),
    one('อาหารที่รับประทาน', ['ธรรมดา', 'อ่อน', 'เหลว/สายยาง']),
    one('สุรา', ['ดื่ม', 'ไม่ดื่ม', 'ดื่มบ้าง', 'ดื่มประจำ']),
    one('บุหรี่', ['ไม่สูบ', 'สูบวันละ … มวน', 'เคยแต่เลิกแล้ว', 'เลิกมาแล้ว … ปี']),
  ]),
  // owner (ข้อ 3, 2 parts): 1 ภายในบ้าน (1.1 ความสะอาด, 1.2 สัตว์เลี้ยง) · 2 ภายนอกบ้าน (2.1 ความสะอาด, 2.2 สัตว์เลี้ยง)
  grp('สภาวะแวดล้อมทั่วไปของบ้าน (Housing)', [
    one('ภายในบ้าน · ความสะอาด', ['สะอาด/ระเบียบ', 'สกปรก/รกรุงรัง']),
    one('ภายในบ้าน · สัตว์เลี้ยง', ['มีสัตว์เลี้ยง', 'ไม่มีสัตว์เลี้ยง']),
    one('ภายนอกบ้าน · ความสะอาด', ['สะอาด', 'รกรุงรัง']),
    one('ภายนอกบ้าน · สัตว์เลี้ยง', ['มีสัตว์เลี้ยง', 'ไม่มีสัตว์เลี้ยง']),
  ]),
  // owner (ข้อ 4): family size; chronic disease ไม่มี/มี — only when มี: how many people, and which disease for whom
  grp('บุคคลอื่นที่เกี่ยวข้อง (Other people)', [
    num('สมาชิกครอบครัวจำนวน', 'คน'),
    one('สมาชิกในบ้านมีโรคประจำตัว', ['ไม่มี', 'มี']),
    // required only while shown; typing the number opens one row per person: disease (typed) + who (chosen)
    { ...num('จำนวนคนที่มีโรคประจำตัว', 'คน'), rq: 1, sh: { i: 1, v: 'มี' }, rw: FAMILY },
  ]),
  grp('การใช้ยา (Medication)', [
    one('การใช้ยา', ['ถูกต้อง', 'ไม่ถูกต้อง', 'ลืมกินยา', 'ไม่กินยา']),
    one('การใช้ยาสมุนไพร', ['ใช้', 'ไม่ใช้']),
    one('อาหารเสริม', ['กิน', 'ไม่กิน']),
  ]),
  // owner (ข้อ 6): vital signs; แผล มี/ไม่มี (มี → ตำแหน่ง); บวม asked only when there is a แผล (มี → ตำแหน่ง);
  // ความผิดปกติของร่างกาย มี/ไม่มี (มี → เป็นอะไร). The "ระบุ" boxes are required while shown.
  grp('การตรวจร่างกาย (Examination)', [
    num('อุณหภูมิ', '°C'),
    // owner: อุณหภูมิ ชีพจร หายใจ on one line; the two blood-pressure values on the next line
    { ...num('ชีพจร', 'ครั้ง/นาที'), ln: 1 },
    { ...num('หายใจ', 'ครั้ง/นาที'), ln: 1 },
    num('ความดันโลหิต ตัวบน', 'mmHg'),
    { ...num('ความดันโลหิต ตัวล่าง', 'mmHg'), ln: 1 },
    one('แผล', ['ไม่มี', 'มี']), // 5
    { ...text('ตำแหน่งแผล'), rq: 1, sh: { i: 5, v: 'มี' } },
    { ...one('บวม', ['ไม่มี', 'มี']), sh: { i: 5, v: 'มี' } }, // 7
    { ...text('ตำแหน่งที่บวม'), rq: 1, sh: { i: 7, v: 'มี' } },
    one('ความผิดปกติของร่างกาย (เช่น แขนชา ผิดรูป ตาบอด)', ['ไม่มี', 'มี']), // 9
    { ...text('ระบุว่าเป็นอะไร'), rq: 1, sh: { i: 9, v: 'มี' } },
  ]),
  // owner (ข้อ 7): ไม่มี ends the item; มี opens the checklist (≥1 tick) right under it
  grp('ความปลอดภัย (Safety)', [
    one('มีสิ่งที่อาจทำให้เกิดความไม่ปลอดภัยกับผู้ป่วยไหม', ['ไม่มี', 'มี']),
    {
      ...many('สิ่งใดต่อไปนี้อาจทำให้เกิดความไม่ปลอดภัยกับผู้ป่วย (เลือกได้หลายข้อ)', [
        'ข้าวของวางเกะกะ',
        'พื้นต่างระดับ',
        'ธรณีประตู',
        'พื้นห้องน้ำลื่น',
        'บันไดไม่มีราว',
        'ห้องครัว',
        'เตาหุงข้าว',
        'เครื่องใช้ไฟฟ้า',
      ]),
      sh: { i: 0, v: 'มี' },
    },
  ]),
  // owner (ข้อ 8): ไม่มี ends the item; มี opens the list (≥1 tick); อื่นๆ asks what it is
  grp('จิตวิญญาณ ความเชื่อ ทัศนคติ (Spiritual)', [
    one('การรักษาอื่นร่วมด้วย', ['ไม่มี', 'มี']),
    {
      ...many('การรักษาที่ใช้ร่วมด้วย (เลือกได้หลายข้อ)', ['หมอนวด', 'หมอน้ำมัน', 'พระ', 'ทางไสยศาสตร์', 'หมอดู', 'อื่นๆ']),
      sh: { i: 0, v: 'มี' },
    },
    { ...text('ระบุการรักษาอื่นๆ'), sh: { i: 1, v: 'อื่นๆ' } },
  ]),
  // owner (ข้อ 9): choose any number; ต้องการด้านอุปกรณ์ → must say which
  grp('ความช่วยเหลือ (Service)', [
    many('ความช่วยเหลือของผู้ป่วยและญาติ (เลือกได้หลายข้อ)', [
      'ความช่วยเหลือด้านการรักษาพยาบาล',
      'ต้องการด้านอุปกรณ์',
      'ต้องการความช่วยเหลือเรื่องที่อยู่อาศัย',
      'ต้องการทุนทรัพย์',
    ]),
    { ...text('ระบุอุปกรณ์ที่ต้องการ'), rq: 1, sh: { i: 0, v: 'ต้องการด้านอุปกรณ์' } },
  ]),
  // owner (last item): both boxes under one heading
  grp('ปัญหาของผู้ป่วยและกิจกรรมที่ทำให้', [text('ปัญหาของผู้ป่วย (ระบุ)'), text('กิจกรรมที่ทำให้ (ระบุ)')]),
];

/** a fresh deep copy for a new topic */
export const inhomeFields = (): Field[] => JSON.parse(JSON.stringify(INHOME_FIELDS));
