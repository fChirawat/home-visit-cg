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
  await expect(nut).toContainText('ช่องย่อย 9 ช่อง');
  const subs = nut.locator('.fbs > .fbh input');
  await expect(subs).toHaveCount(9);
  expect(await subs.evaluateAll((e) => e.map((x) => (x as HTMLInputElement).value))).toEqual([
    'น้ำหนัก',
    'ส่วนสูง',
    'ค่าดัชนีมวลกาย',
    'รูปร่าง',
    'อาหารที่รับประทาน',
    'สุรา',
    'บุหรี่',
    'สูบวันละ',
    'เลิกมาแล้ว',
  ]);
  await expect(nut.locator('.fbs').nth(3).locator('textarea')).toHaveValue('อ้วน\nผอม\nปกติ');
  // add + remove a sub-field; an empty sub-field name is caught
  await click(nut, '+ เพิ่มช่องย่อย');
  await expect(nut).toContainText('ช่องย่อย 10 ช่อง');
  await click(dlg(page), 'ถัดไป');
  await toast(page, 'ตั้งชื่อช่องให้ครบทุกช่อง');
  await nut.locator('.fbs').last().getByRole('button', { name: 'ลบช่องย่อย' }).click();
  await expect(nut).toContainText('ช่องย่อย 9 ช่อง');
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
    'สูบวันละ (มวน)',
    'เลิกมาแล้ว (ปี)',
  ]);
  await g.locator('label.opt', { hasText: 'ผอม' }).locator('input').check();
  await expect(g.locator('label.opt', { hasText: 'ผอม' }).locator('input')).toBeChecked();
  await expect(pv.locator('.qg')).toHaveCount(8);
  await expect(pv.locator('.qg', { hasText: 'ความปลอดภัย (Safety)' }).locator('input[type=checkbox]')).toHaveCount(8);
  await ctx.close();
});
