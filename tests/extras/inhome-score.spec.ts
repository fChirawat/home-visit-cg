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
  await expect(c1.locator('.fbh input')).toHaveValue('I – Immobility (การเคลื่อนไหวร่างกาย)');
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
  const q = pv.locator('.qf', { hasText: 'I – Immobility (การเคลื่อนไหวร่างกาย)' });
  await expect(q.locator('.ql')).toHaveText('I – Immobility (การเคลื่อนไหวร่างกาย) (คะแนน)');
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
