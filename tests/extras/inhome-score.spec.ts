// Owner-requested: IN HOME SSS ข้อ 1 (การเคลื่อนไหวร่างกาย) is a 0–20 score; the meaning of the score is shown
// automatically. Checked in the topic wizard (criteria on the card) and in ตัวอย่างแบบฟอร์ม (live meaning, range check).
import { expect, test, type Page } from '@playwright/test';
import { click, dlg, login, nav, start, toast } from '../e2e/driver';

const topicsCard = (page: Page) => page.locator('.card', { has: page.locator('h2', { hasText: '3. หัวข้อในการตรวจ' }) });

test('IN HOME SSS ข้อ 1: score 0–20 with automatic meaning', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, { extras: true });
  await login(page, 'hosp');
  await nav(page, 'ข้อมูลผู้ป่วย');
  await page.locator('button.li', { hasText: 'นางจันทร์ดี มีสุข' }).click();
  await click(topicsCard(page), 'เพิ่มหัวข้อ');
  await click(dlg(page), 'ถัดไป');
  const c1 = dlg(page).locator('.fb').first();
  await expect(c1.locator('.fbh input')).toHaveValue('การเคลื่อนไหวร่างกาย (Immobility impairment)');
  await expect(c1.locator('.fbh select')).toHaveValue('num');
  await expect(c1.locator('input[placeholder="เช่น mmHg"]')).toHaveValue('คะแนน');
  await expect(c1.locator('.scl li')).toHaveText([
    '0–4 คะแนน: ไม่สามารถทำกิจวัตรประจำวันได้เอง ต้องการความช่วยเหลือมากที่สุด',
    '5–9 คะแนน: ไม่สามารถทำกิจวัตรประจำวันได้เอง ต้องการความช่วยเหลือมาก',
    '10–14 คะแนน: สามารถทำกิจวัตรประจำวันได้เอง ในระดับปานกลาง',
    '15–19 คะแนน: สามารถทำกิจวัตรประจำวันได้เอง ในระดับมาก',
    '20 คะแนน: สามารถทำกิจวัตรประจำวันได้ตามปกติหรือทำได้มากที่สุด',
  ]);
  // the other 8 items are still plain text fields
  await expect(dlg(page).locator('.scl')).toHaveCount(1);
  await click(dlg(page), 'ถัดไป');
  await click(dlg(page), 'เช้า');
  await dlg(page).locator('.cal b.wk', { hasText: /^จ$/ }).click();
  await click(dlg(page), 'ถัดไป');
  await click(dlg(page), 'บันทึก');
  await toast(page, 'บันทึกหัวข้อแล้ว');

  await click(topicsCard(page), 'ตัวอย่างแบบฟอร์ม');
  const pv = page.locator('#pv .dlg');
  await expect(pv.locator('button.tg.on')).toHaveText('เช้า');
  const q = pv.locator('.qf', { hasText: 'การเคลื่อนไหวร่างกาย (Immobility impairment)' });
  await expect(q.locator('.ql')).toHaveText('การเคลื่อนไหวร่างกาย (Immobility impairment) (คะแนน)');
  const inp = q.locator('input[data-k=num]');
  const band = q.locator('.scb');
  await expect(band).toHaveText('ใส่คะแนน 0–20');
  for (const [v, t] of [
    ['0', '0 คะแนน · ไม่สามารถทำกิจวัตรประจำวันได้เอง ต้องการความช่วยเหลือมากที่สุด'],
    ['9', '9 คะแนน · ไม่สามารถทำกิจวัตรประจำวันได้เอง ต้องการความช่วยเหลือมาก'],
    ['12', '12 คะแนน · สามารถทำกิจวัตรประจำวันได้เอง ในระดับปานกลาง'],
    ['15', '15 คะแนน · สามารถทำกิจวัตรประจำวันได้เอง ในระดับมาก'],
    ['20', '20 คะแนน · สามารถทำกิจวัตรประจำวันได้ตามปกติหรือทำได้มากที่สุด'],
    ['25', 'ต้องเป็นคะแนน 0–20'],
  ]) {
    await inp.fill(v);
    await expect(band).toHaveText(t);
  }
  // letters, '.' and '-' are dropped: only whole numbers
  await inp.fill('');
  await inp.pressSequentially('1a.5');
  await expect(inp).toHaveValue('15');
  await q.locator('summary', { hasText: 'ดูเกณฑ์คะแนน' }).click();
  await expect(q.locator('li')).toHaveCount(5);
  await ctx.close();
});

test('IN HOME SSS: items from the paper form with sub-fields (wizard + form preview)', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, { extras: true });
  await login(page, 'hosp');
  await nav(page, 'ข้อมูลผู้ป่วย');
  await page.locator('button.li', { hasText: 'นางจันทร์ดี มีสุข' }).click();
  await click(topicsCard(page), 'เพิ่มหัวข้อ');
  await click(dlg(page), 'ถัดไป');
  await expect(dlg(page)).toContainText('IN HOME SSS · 11 ข้อ');
  const nut = dlg(page)
    .locator('.fbg')
    .filter({ has: page.locator('input[aria-label="ชื่อข้อ 2"]') });
  await expect(nut.locator('input[aria-label="ชื่อข้อ 2"]')).toHaveValue('ภาวะโภชนาการ (Nutrition)');
  // owner (ข้อ 2, 5 parts): weight, height, BMI (computed), รูปร่าง, อาหาร, สุรา, บุหรี่
  await expect(nut).toContainText('ช่องย่อย 7 ช่อง');
  const subs = nut.locator('.fbs > .fbh input');
  await expect(subs).toHaveCount(7);
  expect(await subs.evaluateAll((e) => e.map((x) => (x as HTMLInputElement).value))).toEqual([
    'น้ำหนัก',
    'ส่วนสูง',
    'ค่าดัชนีมวลกาย',
    'รูปร่าง',
    'อาหารที่รับประทาน',
    'สุรา',
    'บุหรี่',
  ]);
  await expect(nut.locator('.fbs').nth(2).locator('.cbn')).toHaveText(
    'คำนวณให้อัตโนมัติจากน้ำหนัก (กก.) และส่วนสูง (ซม.) ของข้อนี้ — CG ไม่ต้องกรอก',
  );
  await expect(nut.locator('.fbs').nth(3).locator('textarea')).toHaveValue('อ้วน\nปกติ\nผอม');
  await expect(nut.locator('.fbs').nth(4).locator('textarea')).toHaveValue('ธรรมดา\nอ่อน\nเหลว/สายยาง');
  await expect(nut.locator('.fbs').nth(5).locator('textarea')).toHaveValue('ดื่ม\nไม่ดื่ม\nดื่มบ้าง\nดื่มประจำ');
  await expect(nut.locator('.fbs').nth(6).locator('textarea')).toHaveValue('ไม่สูบ\nสูบวันละ … มวน\nเคยแต่เลิกแล้ว\nเลิกมาแล้ว … ปี');
  // add + remove a sub-field; an empty sub-field name is caught
  await click(nut, '+ เพิ่มช่องย่อย');
  await expect(nut).toContainText('ช่องย่อย 8 ช่อง');
  await click(dlg(page), 'ถัดไป');
  await toast(page, 'ตั้งชื่อช่องให้ครบทุกช่อง');
  await nut.locator('.fbs').last().getByRole('button', { name: 'ลบช่องย่อย' }).click();
  await expect(nut).toContainText('ช่องย่อย 7 ช่อง');
  // a plain item can be turned into a group
  const last = dlg(page).locator('.fb:not(.fbs)').last();
  await click(last, '+ เพิ่มช่องย่อย');
  await expect(dlg(page).locator('.fbg').last()).toContainText('ช่องย่อย 1 ช่อง');
  await dlg(page).locator('.fbg').last().getByRole('button', { name: 'ลบช่องย่อย' }).click();
  await expect(dlg(page).locator('.fbg')).toHaveCount(8);
  await click(dlg(page), 'ถัดไป');
  await click(dlg(page), 'เช้า');
  await dlg(page).locator('.cal b.wk', { hasText: /^จ$/ }).click();
  await click(dlg(page), 'ถัดไป');
  await click(dlg(page), 'บันทึก');
  await toast(page, 'บันทึกหัวข้อแล้ว');

  // form preview: group headings with their sub-fields
  await click(topicsCard(page), 'ตัวอย่างแบบฟอร์ม');
  const pv = page.locator('#pv .dlg');
  const g = pv.locator('.qg', { hasText: 'ภาวะโภชนาการ (Nutrition)' });
  await expect(g.locator('> .ql')).toHaveText('ภาวะโภชนาการ (Nutrition)');
  await expect(g.locator('.qf .ql')).toHaveText([
    'น้ำหนัก (กิโลกรัม)',
    'ส่วนสูง (เซนติเมตร)',
    'ค่าดัชนีมวลกาย',
    'รูปร่าง',
    'อาหารที่รับประทาน',
    'สุรา',
    'บุหรี่',
  ]);
  await expect(g.locator('label.opt')).toHaveText([
    'อ้วน',
    'ปกติ',
    'ผอม',
    'ธรรมดา',
    'อ่อน',
    'เหลว/สายยาง',
    'ดื่ม',
    'ไม่ดื่ม',
    'ดื่มบ้าง',
    'ดื่มประจำ',
    'ไม่สูบ',
    'สูบวันละ … มวน',
    'เคยแต่เลิกแล้ว',
    'เลิกมาแล้ว … ปี',
  ]);
  // BMI is computed while typing (read-only); it clears when a value is missing
  const bmiBox = g.locator('input[data-calc=bmi]');
  await expect(bmiBox).toHaveAttribute('readonly', '');
  await g.locator('.qf', { hasText: 'น้ำหนัก (กิโลกรัม)' }).locator('input').fill('60');
  await expect(bmiBox).toHaveValue('');
  await g.locator('.qf', { hasText: 'ส่วนสูง (เซนติเมตร)' }).locator('input').fill('160');
  await expect(bmiBox).toHaveValue('23.4');
  await g.locator('.qf', { hasText: 'น้ำหนัก (กิโลกรัม)' }).locator('input').fill('72');
  await expect(bmiBox).toHaveValue('28.1');
  await g.locator('.qf', { hasText: 'ส่วนสูง (เซนติเมตร)' }).locator('input').fill('');
  await expect(bmiBox).toHaveValue('');
  // a choice with "…" asks for the number; others do not
  await g.locator('label.opt', { hasText: 'ผอม' }).locator('input').check();
  await expect(g.locator('label.opt', { hasText: 'ผอม' }).locator('input')).toBeChecked();
  await g.locator('label.opt', { hasText: 'ไม่สูบ' }).locator('input').check();
  await expect(g.locator('.obx')).toHaveCount(0);
  await g.locator('label.opt', { hasText: 'สูบวันละ … มวน' }).locator('input').check();
  await expect(g.locator('.obx')).toContainText('พิมพ์จำนวน: สูบวันละ … มวน');
  await g.locator('.obx input').pressSequentially('1a0');
  await expect(g.locator('.obx input')).toHaveValue('10');
  await g.locator('label.opt', { hasText: 'เลิกมาแล้ว … ปี' }).locator('input').check();
  await expect(g.locator('.obx')).toContainText('พิมพ์จำนวน: เลิกมาแล้ว … ปี');
  await expect(g.locator('.obx input')).toHaveValue('');
  // ข้อ 3 (owner): inside / outside the house, each with cleanliness + pets
  const h = pv.locator('.qg', { hasText: 'สภาวะแวดล้อมทั่วไปของบ้าน (Housing)' });
  await expect(h.locator('.qf .ql')).toHaveText([
    'ภายในบ้าน · ความสะอาด',
    'ภายในบ้าน · สัตว์เลี้ยง',
    'ภายนอกบ้าน · ความสะอาด',
    'ภายนอกบ้าน · สัตว์เลี้ยง',
  ]);
  await expect(h.locator('label.opt')).toHaveText([
    'สะอาด/ระเบียบ',
    'สกปรก/รกรุงรัง',
    'มีสัตว์เลี้ยง',
    'ไม่มีสัตว์เลี้ยง',
    'สะอาด',
    'รกรุงรัง',
    'มีสัตว์เลี้ยง',
    'ไม่มีสัตว์เลี้ยง',
  ]);
  // ข้อ 4 (owner): the disease boxes appear only when "มี" is chosen
  const o4 = pv.locator('.qg', { hasText: 'บุคคลอื่นที่เกี่ยวข้อง (Other people)' });
  await expect(o4.locator('.qf .ql')).toHaveText(['สมาชิกครอบครัวจำนวน (คน)', 'สมาชิกในบ้านมีโรคประจำตัว']);
  await o4.locator('input[type=radio][value="มี"]').check();
  await expect(o4.locator('.qf .ql')).toHaveText([
    'สมาชิกครอบครัวจำนวน (คน)',
    'สมาชิกในบ้านมีโรคประจำตัว',
    'จำนวนคนที่มีโรคประจำตัว * (คน)',
    'โรคที่เป็น และเป็นใคร (เช่น พ่อ – เบาหวาน, แม่ – ความดันสูง) *',
  ]);
  await o4.locator('input[type=radio][value="ไม่มี"]').check();
  await expect(o4.locator('.qf .ql')).toHaveCount(2);
  // ข้อ 6 (owner): แผล มี → ตำแหน่ง + บวม; บวม มี → ตำแหน่ง; ความผิดปกติ มี → ระบุ (chained: no แผล hides บวม and its box)
  const ex = pv.locator('.qg', { hasText: 'การตรวจร่างกาย (Examination)' });
  const exl = ex.locator('.qf .ql');
  const base = [
    'อุณหภูมิ (°C)',
    'ชีพจร (ครั้ง/นาที)',
    'หายใจ (ครั้ง/นาที)',
    'ความดันโลหิต (mmHg)',
    'แผล',
    'ความผิดปกติของร่างกาย (เช่น แขนชา ผิดรูป ตาบอด)',
  ];
  await expect(exl).toHaveText(base);
  const pick = (q: string, v: string) =>
    ex
      .locator('.qf', { has: page.locator('.ql', { hasText: new RegExp('^' + q) }) })
      .locator(`input[type=radio][value="${v}"]`)
      .check();
  await pick('แผล', 'มี');
  await expect(exl).toHaveText([...base.slice(0, 5), 'ตำแหน่งแผล *', 'บวม', base[5]]);
  await pick('บวม', 'มี');
  await expect(exl).toHaveText([...base.slice(0, 5), 'ตำแหน่งแผล *', 'บวม', 'ตำแหน่งที่บวม *', base[5]]);
  await pick('แผล', 'ไม่มี');
  await expect(exl).toHaveText(base);
  await pick('ความผิดปกติ', 'มี');
  await expect(exl).toHaveText([...base, 'ระบุว่าเป็นอะไร *']);
  // ข้อ 7 (owner): 8 choices, any number
  const sf = pv.locator('.qg', { hasText: 'ความปลอดภัย (Safety)' });
  await expect(sf.locator('.qf .ql')).toHaveText(['สิ่งใดต่อไปนี้อาจทำให้เกิดความไม่ปลอดภัยกับผู้ป่วย (เลือกได้หลายข้อ)']);
  await expect(sf.locator('label.opt')).toHaveText([
    'ข้าวของวางเกะกะ',
    'พื้นต่างระดับ',
    'ธรณีประตู',
    'พื้นห้องน้ำลื่น',
    'บันไดไม่มีราว',
    'ห้องครัว',
    'เตาหุงข้าว',
    'เครื่องใช้ไฟฟ้า',
  ]);
  await sf.locator('input[value="ธรณีประตู"]').check();
  await sf.locator('input[value="เตาหุงข้าว"]').check();
  await expect(sf.locator('input:checked')).toHaveCount(2);
  // ข้อ 8 (owner): any number of other treatments
  const sp = pv.locator('.qg', { hasText: 'จิตวิญญาณ ความเชื่อ ทัศนคติ (Spiritual)' });
  await expect(sp.locator('.qf .ql')).toHaveText(['การรักษาอื่นร่วมด้วย (เลือกได้หลายข้อ)']);
  await expect(sp.locator('label.opt')).toHaveText(['หมอนวด', 'หมอน้ำมัน', 'พระ', 'ทางไสยศาสตร์', 'หมอดู', 'อื่นๆ']);
  await expect(sp.locator('input[type=checkbox]')).toHaveCount(6);
  // ข้อ 9 (owner): ticking ต้องการด้านอุปกรณ์ asks which equipment (required)
  const sv = pv.locator('.qg', { hasText: 'ความช่วยเหลือ (Service)' });
  await expect(sv.locator('label.opt')).toHaveText([
    'ความช่วยเหลือด้านการรักษาพยาบาล',
    'ต้องการด้านอุปกรณ์',
    'ต้องการความช่วยเหลือเรื่องที่อยู่อาศัย',
    'ต้องการทุนทรัพย์',
  ]);
  await expect(sv.locator('.qf .ql')).toHaveText(['ความช่วยเหลือของผู้ป่วยและญาติ (เลือกได้หลายข้อ)']);
  await sv.locator('input[value="ต้องการทุนทรัพย์"]').check();
  await expect(sv.locator('.qf .ql')).toHaveCount(1);
  await sv.locator('input[value="ต้องการด้านอุปกรณ์"]').check();
  await expect(sv.locator('.qf .ql')).toHaveText(['ความช่วยเหลือของผู้ป่วยและญาติ (เลือกได้หลายข้อ)', 'ระบุอุปกรณ์ที่ต้องการ *']);
  await sv.locator('input[value="ต้องการด้านอุปกรณ์"]').uncheck();
  await expect(sv.locator('.qf .ql')).toHaveCount(1);
  // last items: free text
  await expect(pv.locator('.qf:not(.qg) > .ql', { hasText: 'ปัญหาของผู้ป่วย (ระบุ)' })).toHaveCount(1);
  await expect(pv.locator('.qf:not(.qg) > .ql', { hasText: 'กิจกรรมที่ทำให้ (ระบุ)' })).toHaveCount(1);
  await expect(pv.locator('.qg')).toHaveCount(8);
  await expect(pv.locator('.qg', { hasText: 'ความปลอดภัย (Safety)' }).locator('input[type=checkbox]')).toHaveCount(8);
  await ctx.close();
});
