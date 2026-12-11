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
  // owner: every item says its number
  await expect(q.locator('.ql')).toHaveText('1. การเคลื่อนไหวร่างกาย (Immobility impairment) *');
  // owner: the criteria are always shown (no click needed)
  await expect(q.locator('.scr li')).toHaveCount(5);
  await expect(q.locator('.scr li').first()).toBeVisible();
  const inp = q.locator('input[data-k=num]');
  const band = q.locator('.scb');
  await expect(band).toHaveText('');
  // owner order: heading → ใส่คะแนน 0–20 → เกณฑ์คะแนน (5 lines) → the score box
  expect(
    await q.evaluate((el) =>
      [...el.querySelectorAll('.ql, .sch, .scr > small, .scr li, input[data-k=num]')].map((x) =>
        x.tagName === 'INPUT' ? '[ช่องใส่คะแนน]' : (x as HTMLElement).innerText.trim(),
      ),
    ),
  ).toEqual([
    '1. การเคลื่อนไหวร่างกาย (Immobility impairment) *',
    'ใส่คะแนน 0–20',
    'เกณฑ์คะแนน',
    '0–4 คะแนน: ไม่สามารถทำกิจวัตรประจำวันได้เอง ต้องการความช่วยเหลือมากที่สุด',
    '5–9 คะแนน: ไม่สามารถทำกิจวัตรประจำวันได้เอง ต้องการความช่วยเหลือมาก',
    '10–14 คะแนน: สามารถทำกิจวัตรประจำวันได้เอง ในระดับปานกลาง',
    '15–19 คะแนน: สามารถทำกิจวัตรประจำวันได้เอง ในระดับมาก',
    '20 คะแนน: สามารถทำกิจวัตรประจำวันได้ตามปกติหรือทำได้มากที่สุด',
    '[ช่องใส่คะแนน]',
  ]);
  for (const [v, t] of [
    ['0', '0 คะแนน · ไม่สามารถทำกิจวัตรประจำวันได้เอง ต้องการความช่วยเหลือมากที่สุด'],
    ['9', '9 คะแนน · ไม่สามารถทำกิจวัตรประจำวันได้เอง ต้องการความช่วยเหลือมาก'],
    ['12', '12 คะแนน · สามารถทำกิจวัตรประจำวันได้เอง ในระดับปานกลาง'],
    ['15', '15 คะแนน · สามารถทำกิจวัตรประจำวันได้เอง ในระดับมาก'],
    ['20', '20 คะแนน · สามารถทำกิจวัตรประจำวันได้ตามปกติหรือทำได้มากที่สุด'],
  ]) {
    await inp.fill(v);
    await expect(band).toHaveText(t);
  }
  // the band of the typed score is highlighted
  await inp.fill('12');
  await expect(q.locator('.scr li.on')).toHaveText('10–14 คะแนน: สามารถทำกิจวัตรประจำวันได้เอง ในระดับปานกลาง');
  // owner: never past 20 — typing 21 (or 99, 150) stops at 20
  for (const v of ['21', '99', '150']) {
    await inp.fill('');
    await inp.pressSequentially(v);
    await expect(inp).toHaveValue('20');
  }
  await expect(band).toHaveText('20 คะแนน · สามารถทำกิจวัตรประจำวันได้ตามปกติหรือทำได้มากที่สุด');
  // letters, '.' and '-' are dropped: only whole numbers
  await inp.fill('');
  await inp.pressSequentially('1a.5');
  await expect(inp).toHaveValue('15');
  await ctx.close();
});

test('IN HOME SSS: items from the paper form with sub-fields (wizard + form preview)', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, { extras: true });
  await login(page, 'hosp');
  await nav(page, 'ข้อมูลผู้ป่วย');
  await page.locator('button.li', { hasText: 'นางจันทร์ดี มีสุข' }).click();
  await click(topicsCard(page), 'เพิ่มหัวข้อ');
  await click(dlg(page), 'ถัดไป');
  await expect(dlg(page)).toContainText('IN HOME SSS · 10 ข้อ');
  const nut = dlg(page)
    .locator('.fbg')
    .filter({ has: page.locator('input[aria-label="ชื่อข้อ 2"]') });
  await expect(nut.locator('input[aria-label="ชื่อข้อ 2"]')).toHaveValue('ภาวะโภชนาการ (Nutrition)');
  // owner (ข้อ 2, 5 parts): weight, height, BMI (computed), รูปร่าง, อาหาร, สุรา, บุหรี่
  await expect(nut).toContainText('ช่องย่อย 7 ช่อง');
  // height and BMI sit on the same line as weight (editable tick)
  expect(
    await nut.locator('.fbs').evaluateAll((e) => e.map((x) => (x.querySelector('.lnk input') as HTMLInputElement | null)?.checked ?? null)),
  ).toEqual([null, true, true, false, false, false, false]);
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
  // a plain item can be turned into a group (and back)
  await click(dlg(page).locator('.fb:not(.fbs)').first(), '+ เพิ่มช่องย่อย');
  await expect(dlg(page).locator('.fbg').first()).toContainText('ช่องย่อย 1 ช่อง');
  await dlg(page).locator('.fbg').first().getByRole('button', { name: 'ลบช่องย่อย' }).click();
  await expect(dlg(page).locator('.fbg')).toHaveCount(9);
  // ข้อ 4: the count field carries the list of family members to pick from (editable)
  await expect(dlg(page).locator('.rwl textarea')).toHaveValue('พ่อ\nแม่\nปู่\nย่า\nตา\nยาย\nสามี\nภรรยา\nลูก\nหลาน\nพี่\nน้อง\nญาติอื่นๆ');
  await click(dlg(page), 'ถัดไป');
  await click(dlg(page), 'เช้า');
  await dlg(page).locator('.cal b.wk', { hasText: /^จ$/ }).click();
  await click(dlg(page), 'ถัดไป');
  await click(dlg(page), 'บันทึก');
  await toast(page, 'บันทึกหัวข้อแล้ว');

  // form preview: group headings with their sub-fields
  await click(topicsCard(page), 'ตัวอย่างแบบฟอร์ม');
  const pv = page.locator('#pv .dlg');
  // owner: a bigger form pop-up (up to 1000px wide)
  expect((await pv.boundingBox())!.width).toBeGreaterThan(900);
  const g = pv.locator('.qg', { hasText: 'ภาวะโภชนาการ (Nutrition)' });
  await expect(g.locator('> .ql')).toHaveText('2. ภาวะโภชนาการ (Nutrition)');
  // every item heading carries its number
  await expect(pv.locator('fieldset').last().locator('> .qf > .ql')).toHaveText([
    '1. การเคลื่อนไหวร่างกาย (Immobility impairment) *',
    '2. ภาวะโภชนาการ (Nutrition)',
    '3. สภาวะแวดล้อมทั่วไปของบ้าน (Housing)',
    '4. บุคคลอื่นที่เกี่ยวข้อง (Other people)',
    '5. การใช้ยา (Medication)',
    '6. การตรวจร่างกาย (Examination)',
    '7. ความปลอดภัย (Safety)',
    '8. จิตวิญญาณ ความเชื่อ ทัศนคติ (Spiritual)',
    '9. ความช่วยเหลือ (Service)',
    '10. ปัญหาของผู้ป่วยและกิจกรรมที่ทำให้',
  ]);
  await expect(g.locator('.qf .ql')).toHaveText([
    'น้ำหนัก * (กิโลกรัม)',
    'ส่วนสูง * (เซนติเมตร)',
    'ค่าดัชนีมวลกาย',
    'รูปร่าง *',
    'อาหารที่รับประทาน *',
    'สุรา *',
    'บุหรี่ *',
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
  // owner: weight, height and BMI on one line
  const row = g.locator('.qrow');
  await expect(row.locator('.qf .ql')).toHaveText(['น้ำหนัก * (กิโลกรัม)', 'ส่วนสูง * (เซนติเมตร)', 'ค่าดัชนีมวลกาย']);
  const ys = await row.locator('input').evaluateAll((e) => e.map((x) => Math.round(x.getBoundingClientRect().top)));
  expect(new Set(ys).size).toBe(1);
  // also on a phone (390px): still one line, each box at least 80px wide
  const vp = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  const boxes = await row
    .locator('input')
    .evaluateAll((e) => e.map((x) => x.getBoundingClientRect()).map((r) => [Math.round(r.top), r.width]));
  expect(new Set(boxes.map((b) => b[0])).size).toBe(1);
  expect(Math.min(...boxes.map((b) => b[1]))).toBeGreaterThanOrEqual(80);
  if (vp) await page.setViewportSize(vp);
  // owner: the answers of รูปร่าง / อาหาร / สุรา / บุหรี่ (and every choice item) sit side by side
  for (const q of ['รูปร่าง', 'อาหารที่รับประทาน', 'สุรา']) {
    const tops = await g
      .locator('.qf', { has: page.locator('.ql', { hasText: new RegExp('^' + q + ' \\*$') }) })
      .locator('.orow > label.opt')
      .evaluateAll((e) => e.map((x) => Math.round(x.getBoundingClientRect().top)));
    expect(tops.length).toBeGreaterThan(2);
    expect([q, Math.max(...tops) - Math.min(...tops)]).toEqual([q, 0]);
  }
  // บุหรี่ is too long for one line in this 780px pop-up: side by side, wrapping only when full (2 lines at most)
  const smk = await g
    .locator('.qf', { has: page.locator('.ql', { hasText: /^บุหรี่ \*$/ }) })
    .locator('.orow > label.opt')
    .evaluateAll((e) => e.map((x) => Math.round(x.getBoundingClientRect().top)));
  expect(smk[0]).toBe(smk[1]);
  expect(new Set(smk).size).toBeLessThanOrEqual(2);
  const bmiBox = g.locator('input[data-calc=bmi]');
  await expect(bmiBox).toHaveAttribute('readonly', '');
  await g.locator('.qf', { hasText: 'น้ำหนัก * (กิโลกรัม)' }).locator('input').fill('60');
  await expect(bmiBox).toHaveValue('');
  await g.locator('.qf', { hasText: 'ส่วนสูง * (เซนติเมตร)' }).locator('input').fill('160');
  await expect(bmiBox).toHaveValue('23.4');
  await g.locator('.qf', { hasText: 'น้ำหนัก * (กิโลกรัม)' }).locator('input').fill('72');
  await expect(bmiBox).toHaveValue('28.1');
  await g.locator('.qf', { hasText: 'ส่วนสูง * (เซนติเมตร)' }).locator('input').fill('');
  await expect(bmiBox).toHaveValue('');
  // a choice with "…" is typed in right where the "…" is, once chosen
  await g.locator('label.opt', { hasText: 'ผอม' }).locator('input').check();
  await expect(g.locator('label.opt', { hasText: 'ผอม' }).locator('input')).toBeChecked();
  await g.locator('label.opt', { hasText: 'ไม่สูบ' }).locator('input').check();
  await expect(g.locator('.obx')).toHaveCount(0);
  await g.locator('label.opt', { hasText: 'สูบวันละ … มวน' }).locator('input[type=radio]').check();
  const smoke = g.locator('label.opt', { has: page.locator('input[value="สูบวันละ … มวน"]') });
  await expect(smoke.locator('input.obx')).toHaveCount(1);
  await smoke.locator('input.obx').pressSequentially('1a0');
  await expect(smoke.locator('input.obx')).toHaveValue('10');
  await expect(g.locator('input.obx')).toHaveCount(1);
  await g.locator('input[type=radio][value="เลิกมาแล้ว … ปี"]').check();
  const quit = g.locator('label.opt', { has: page.locator('input[value="เลิกมาแล้ว … ปี"]') });
  await expect(quit.locator('input.obx')).toHaveValue('');
  await expect(smoke).toHaveText('สูบวันละ … มวน');
  await expect(g.locator('input.obx')).toHaveCount(1);
  // ข้อ 3 (owner): inside / outside the house, each with cleanliness + pets
  const h = pv.locator('.qg', { hasText: 'สภาวะแวดล้อมทั่วไปของบ้าน (Housing)' });
  await expect(h.locator('.qf .ql')).toHaveText([
    'ภายในบ้าน · ความสะอาด *',
    'ภายในบ้าน · สัตว์เลี้ยง *',
    'ภายนอกบ้าน · ความสะอาด *',
    'ภายนอกบ้าน · สัตว์เลี้ยง *',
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
  await expect(o4.locator('.qf .ql')).toHaveText(['สมาชิกครอบครัวจำนวน * (คน)', 'สมาชิกในบ้านมีโรคประจำตัว *']);
  await o4.locator('input[type=radio][value="มี"]').check();
  await expect(o4.locator('.qf .ql')).toHaveText([
    'สมาชิกครอบครัวจำนวน * (คน)',
    'สมาชิกในบ้านมีโรคประจำตัว *',
    'จำนวนคนที่มีโรคประจำตัว * (คน)',
  ]);
  // typing the number opens one row per person: disease (typed) + who (chosen)
  const cnt = o4.locator('.qf', { has: page.locator('.ql', { hasText: 'จำนวนคนที่มีโรคประจำตัว' }) }).locator('input[data-k=num]');
  await cnt.fill('2');
  await expect(o4.locator('.prr')).toHaveCount(2);
  await expect(o4.locator('.prr').first().locator('input')).toHaveAttribute('placeholder', 'เป็นโรคอะไร');
  await expect(o4.locator('.prr').first().locator('select option')).toHaveText([
    'เลือกคนในบ้าน',
    'พ่อ',
    'แม่',
    'ปู่',
    'ย่า',
    'ตา',
    'ยาย',
    'สามี',
    'ภรรยา',
    'ลูก',
    'หลาน',
    'พี่',
    'น้อง',
    'ญาติอื่นๆ',
  ]);
  await o4.locator('.prr').nth(0).locator('input').fill('เบาหวาน');
  await o4.locator('.prr').nth(0).locator('select').selectOption('พ่อ');
  await o4.locator('.prr').nth(1).locator('select').selectOption('แม่');
  await expect(o4.locator('.prr').nth(1).locator('select')).toHaveValue('แม่');
  await cnt.fill('3');
  await expect(o4.locator('.prr')).toHaveCount(3);
  await expect(o4.locator('.prr').nth(0).locator('input')).toHaveValue('เบาหวาน');
  await cnt.fill('1');
  await expect(o4.locator('.prr')).toHaveCount(1);
  // owner: never more people with a disease than the family size — typing more stops at it
  const fam = o4.locator('.qf', { has: page.locator('.ql', { hasText: 'สมาชิกครอบครัวจำนวน' }) }).locator('input');
  await fam.fill('4');
  await cnt.fill('9');
  await expect(cnt).toHaveValue('4');
  await expect(o4.locator('.prr')).toHaveCount(4);
  // lowering the family size lowers the count with it
  await fam.fill('2');
  await expect(cnt).toHaveValue('2');
  await expect(o4.locator('.prr')).toHaveCount(2);
  await o4.locator('input[type=radio][value="ไม่มี"]').check();
  await expect(o4.locator('.qf .ql')).toHaveCount(2);
  await expect(o4.locator('.prr')).toHaveCount(0);
  // ข้อ 6 (owner): แผล มี → ตำแหน่ง + บวม; บวม มี → ตำแหน่ง; ความผิดปกติ มี → ระบุ (chained: no แผล hides บวม and its box)
  const ex = pv.locator('.qg', { hasText: 'การตรวจร่างกาย (Examination)' });
  const exl = ex.locator('.qf .ql');
  const base = [
    'อุณหภูมิ * (°C)',
    'ชีพจร * (ครั้ง/นาที)',
    'หายใจ * (ครั้ง/นาที)',
    'ความดันโลหิต ตัวบน * (mmHg)',
    'ความดันโลหิต ตัวล่าง * (mmHg)',
    'แผล *',
    'ความผิดปกติของร่างกาย (เช่น แขนชา ผิดรูป ตาบอด) *',
  ];
  await expect(exl).toHaveText(base);
  // owner: อุณหภูมิ ชีพจร หายใจ on one line, the two blood-pressure values on the next
  await expect(ex.locator('.qrow')).toHaveCount(2);
  await expect(ex.locator('.qrow').nth(0).locator('.ql')).toHaveText(base.slice(0, 3));
  await expect(ex.locator('.qrow').nth(1).locator('.ql')).toHaveText(base.slice(3, 5));
  for (const r of [0, 1]) {
    const ys = await ex
      .locator('.qrow')
      .nth(r)
      .locator('input')
      .evaluateAll((e) => e.map((x) => Math.round(x.getBoundingClientRect().top)));
    expect(new Set(ys).size).toBe(1);
  }
  await expect(ex.locator('.qrow').nth(1).locator('input').first()).toHaveAttribute('data-k', 'num');
  const pick = (q: string, v: string) =>
    ex
      .locator('.ql', { hasText: new RegExp('^' + q) })
      .locator('xpath=..')
      .locator(`> .orow > label.opt input[type=radio][value="${v}"]`)
      .check();
  await pick('แผล', 'มี');
  await expect(exl).toHaveText([...base.slice(0, 6), 'ตำแหน่งแผล *', 'บวม *', base[6]]);
  await pick('บวม', 'มี');
  await expect(exl).toHaveText([...base.slice(0, 6), 'ตำแหน่งแผล *', 'บวม *', 'ตำแหน่งที่บวม *', base[6]]);
  await pick('แผล', 'ไม่มี');
  await expect(exl).toHaveText(base);
  await pick('ความผิดปกติ', 'มี');
  await expect(exl).toHaveText([...base, 'ระบุว่าเป็นอะไร *']);
  // ข้อ 7 (owner): only the 8-choice checklist, not required
  const sf = pv.locator('.qg', { hasText: 'ความปลอดภัย (Safety)' });
  await expect(sf.locator('.qf .ql')).toHaveText(['สิ่งใดต่อไปนี้อาจทำให้เกิดความไม่ปลอดภัยกับผู้ป่วย (เลือกได้หลายข้อ)']);
  await expect(sf.locator('input[type=radio]')).toHaveCount(0);
  await expect(sf.locator('label.opt')).toHaveText([
    'ข้าวของวางเกะกะ',
    'พื้นต่างระดับ',
    'ธรณีประตู',
    'พื้นห้องน้ำลื่น',
    'บันไดไม่มีราวจับ',
    'ห้องครัว',
    'เตาหุงข้าว',
    'เครื่องใช้ไฟฟ้า',
  ]);
  await sf.locator('input[value="ธรณีประตู"]').check();
  await sf.locator('input[value="เตาหุงข้าว"]').check();
  await expect(sf.locator('input[type=checkbox]:checked')).toHaveCount(2);
  // ข้อ 8 (owner): only the list, not required; อื่นๆ asks what it is
  const sp = pv.locator('.qg', { hasText: 'จิตวิญญาณ ความเชื่อ ทัศนคติ (Spiritual)' });
  await expect(sp.locator('.qf .ql')).toHaveText(['การรักษาที่ใช้ร่วมด้วย (เลือกได้หลายข้อ)']);
  await expect(sp.locator('input[type=radio]')).toHaveCount(0);
  await expect(sp.locator('label.opt')).toHaveText(['หมอนวด', 'หมอน้ำมัน', 'พระ', 'ทางไสยศาสตร์', 'หมอดู', 'อื่นๆ']);
  await sp.locator('input[type=checkbox][value="อื่นๆ"]').check();
  await expect(sp.locator('label.opt:has(input[value="อื่นๆ"]) + .oaf .ql')).toHaveText('ระบุการรักษาอื่นๆ *');
  await sp.locator('input[type=checkbox][value="อื่นๆ"]').uncheck();
  await expect(sp.locator('.qf .ql')).toHaveCount(1);
  // ข้อ 9 (owner): ticking ต้องการด้านอุปกรณ์ asks which equipment (required)
  const sv = pv.locator('.qg', { hasText: 'ความช่วยเหลือ (Service)' });
  await expect(sv.locator('label.opt')).toHaveText([
    'ความช่วยเหลือด้านการรักษาพยาบาล',
    'ต้องการด้านอุปกรณ์',
    'ต้องการความช่วยเหลือเรื่องที่อยู่อาศัย',
    'ต้องการทุนทรัพย์',
  ]);
  await expect(sv.locator('.qf .ql')).toHaveText(['ความช่วยเหลือของผู้ป่วยและญาติ (เลือกได้หลายข้อ) *']);
  await sv.locator('input[value="ต้องการทุนทรัพย์"]').check();
  await expect(sv.locator('.qf .ql')).toHaveCount(1);
  await sv.locator('input[value="ต้องการด้านอุปกรณ์"]').check();
  await expect(sv.locator('.qf .ql')).toHaveText(['ความช่วยเหลือของผู้ป่วยและญาติ (เลือกได้หลายข้อ) *', 'ระบุอุปกรณ์ที่ต้องการ *']);
  // the box sits right under the ticked option, not at the end of the item
  await expect(sv.locator('label.opt:has(input[value="ต้องการด้านอุปกรณ์"]) + .oaf .ql')).toHaveText('ระบุอุปกรณ์ที่ต้องการ *');
  await sv.locator('input[value="ต้องการด้านอุปกรณ์"]').uncheck();
  await expect(sv.locator('.qf .ql')).toHaveCount(1);
  // last item: both boxes under one heading
  const last = pv.locator('.qg', { hasText: 'ปัญหาของผู้ป่วยและกิจกรรมที่ทำให้' });
  await expect(last.locator('> .ql')).toHaveText('10. ปัญหาของผู้ป่วยและกิจกรรมที่ทำให้');
  await expect(last.locator('.qf .ql')).toHaveText(['ปัญหาของผู้ป่วย (ระบุ) *', 'กิจกรรมที่ทำให้ (ระบุ) *']);
  await expect(pv.locator('.qg')).toHaveCount(9);
  await ctx.close();
});

test('a number field set up in the web opens one row per unit typed (owner request)', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, { extras: true });
  await login(page, 'hosp');
  await nav(page, 'ข้อมูลผู้ป่วย');
  await page.locator('button.li', { hasText: 'นางจันทร์ดี มีสุข' }).click();
  await click(topicsCard(page), 'เพิ่มหัวข้อ');
  await click(dlg(page), 'เพิ่มหัวข้อใหม่');
  await click(dlg(page), 'ถัดไป');
  const card = dlg(page).locator('.fb').first();
  await card.locator('.fbh input').fill('จำนวนยาที่ใช้');
  await card.locator('.fbh select').selectOption('num');
  await expect(card.locator('.rwb')).toHaveCount(0);
  await card.locator('.rwk input').check();
  await card.getByLabel('ข้อความในช่องพิมพ์ของแถว').fill('ชื่อยา');
  await card.getByLabel('ข้อความในช่องเลือกของแถว').fill('เวลาที่กิน');
  // no choices → caught before the next step
  await card.locator('.rwl textarea').fill('');
  await click(dlg(page), 'ถัดไป');
  await toast(page, 'ช่องที่เพิ่มแถวตามจำนวน ต้องมีตัวเลือกในแถวอย่างน้อย 1 ตัวเลือก');
  await card.locator('.rwl textarea').fill('เช้า\nกลางวัน\n\nเย็น');
  await click(dlg(page), 'ถัดไป');
  await click(dlg(page), 'เช้า');
  await dlg(page).locator('.cal b.wk', { hasText: /^จ$/ }).click();
  await click(dlg(page), 'ถัดไป');
  await click(dlg(page), 'บันทึก');
  await toast(page, 'บันทึกหัวข้อแล้ว');

  await click(topicsCard(page), 'ตัวอย่างแบบฟอร์ม');
  const pv = page.locator('#pv .dlg');
  const q = pv.locator('.qf', { has: page.locator('.ql', { hasText: /^จำนวนยาที่ใช้$/ }) });
  await q.locator('input[data-k=num]').fill('3');
  await expect(q.locator('.prr')).toHaveCount(3);
  await expect(q.locator('.prr').first().locator('input')).toHaveAttribute('placeholder', 'ชื่อยา');
  await expect(q.locator('.prr').first().locator('select option')).toHaveText(['เวลาที่กิน', 'เช้า', 'กลางวัน', 'เย็น']);
  await q.locator('input[data-k=num]').fill('1');
  await expect(q.locator('.prr')).toHaveCount(1);
  // ticking it off again removes the setting
  await click(pv, 'ปิด');
  await topicsCard(page).locator('.dt').last().getByRole('button', { name: 'แก้ไข', exact: true }).click();
  await click(dlg(page), 'ถัดไป');
  const c2 = dlg(page).locator('.fb').first();
  await expect(c2.locator('.rwk input')).toBeChecked();
  await expect(c2.locator('.rwl textarea')).toHaveValue('เช้า\nกลางวัน\nเย็น');
  await c2.locator('.rwk input').uncheck();
  await expect(c2.locator('.rwb')).toHaveCount(0);
  await ctx.close();
});

test('patient calendar: nothing from the page paints over the day pop-up (owner-reported bug)', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, { extras: true });
  await login(page, 'hosp');
  await nav(page, 'ข้อมูลผู้ป่วย');
  await page.locator('button.li', { hasText: 'นางสมพร ใจดี' }).click();
  await page.locator('.ccw .cal button:not([disabled])').first().click();
  const d = page.locator('.mod .dlg').last();
  await expect(d).toBeVisible();
  // the live calendar has faded (disabled, opacity .35) days under the pop-up: make every day such a cell
  await page.evaluate(() => document.querySelectorAll('.ccw .cal button').forEach((x) => x.setAttribute('disabled', '')));
  const b = (await d.boundingBox())!;
  // every sampled point inside the pop-up belongs to the pop-up (not a calendar cell behind it)
  const outside = await page.evaluate(
    ({ x, y, w, h }) => {
      const bad: string[] = [];
      for (let i = 1; i < 10; i++)
        for (let j = 1; j < 6; j++) {
          const e = document.elementFromPoint(x + (w * i) / 10, y + (h * j) / 6);
          if (!e || !e.closest('.mod')) bad.push(e ? e.tagName + ':' + (e.textContent || '').trim().slice(0, 10) : 'none');
        }
      return bad;
    },
    { x: b.x, y: b.y, w: b.width, h: b.height },
  );
  expect(outside).toEqual([]);
  await ctx.close();
});

test('visit record: "พิมพ์ PDF" beside กลับ prints an A4-landscape sheet (owner request)', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, { extras: true });
  await login(page, 'hosp');
  await nav(page, 'ปฏิทิน');
  await page.locator('.hcal button.today').click();
  await click(page.locator('#ov .dlg'), 'ดูบันทึก');
  await expect(page.locator('.top')).toContainText('รายละเอียดบันทึก');
  const head = page.locator('.body .hd').first();
  await expect(head.getByRole('button')).toHaveText(['กลับ', 'พิมพ์ PDF', 'ข้อมูลผู้ป่วย']);
  // the sheet is hidden on screen
  await expect(page.locator('.prt')).toBeHidden();
  // clicking prints (stubbed) with a file name of the patient + date
  await page.evaluate(() => {
    (window as unknown as { printed: string[] }).printed = [];
    window.print = () => (window as unknown as { printed: string[] }).printed.push(document.title);
  });
  await click(page, 'พิมพ์ PDF');
  const printed = await page.evaluate(() => (window as unknown as { printed: string[] }).printed);
  expect(printed).toHaveLength(1);
  expect(printed[0]).toMatch(/^บันทึกการเยี่ยม .+ \d+ .+ \d{4} \d\d:\d\d$/);
  // print view: only the sheet, A4 landscape
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.prt')).toBeVisible();
  await expect(page.locator('.app')).toBeHidden();
  await expect(page.locator('.prt .pt1')).toHaveText('บันทึกการเยี่ยมบ้าน');
  // owner: 7 header lines like the paper form
  await expect(page.locator('.prt .pt2')).toHaveText('โรงพยาบาลส่งเสริมสุขภาพตำบลบ้านเวียง อำเภอเชียงของ จังหวัดเชียงราย');
  await expect(page.locator('.prt .phl')).toHaveCount(4);
  await expect(page.locator('.prt .phl').nth(0)).toContainText('วันที่ติดตามเยี่ยม');
  await expect(page.locator('.prt .phl').nth(0).locator('.pck')).toHaveCount(6);
  await expect(page.locator('.prt .phl').nth(1)).toContainText('ตำบลบ้านเวียง อำเภอเชียงของ จังหวัดเชียงราย');
  await expect(page.locator('.prt .phl').nth(3).locator('.pck')).toHaveCount(6);
  await expect(page.locator('.prt .pt7')).toHaveText('การประเมินผู้ป่วยจากการเยี่ยมบ้าน');
  await expect(page.locator('.prt .pbx')).toContainText('สัญญาณชีพ');
  const pdf = await page.pdf({ preferCSSPageSize: true });
  const box = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(pdf.toString('latin1'))!;
  expect(Number(box[1])).toBeGreaterThan(Number(box[2])); // landscape
  expect(Math.round(Number(box[1]))).toBe(842); // A4 long side (pt)
  await ctx.close();
});
