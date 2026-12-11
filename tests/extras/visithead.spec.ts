// Owner request: every record form starts with a header (type of visit, patient, address, disease, caregiver) with a
// header filled in on opening; the patient page holds บ้านเลขที่ / หมู่ / บ้าน / อายุผู้ดูแล; the PDF prints the paper header.
import { expect, test } from '@playwright/test';
import { click, dlg, login, nav, start, toast } from '../e2e/driver';

test('record form header: pull from the patient, tick the type of visit, saved and printed', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, { extras: true });
  await login(page, 'hosp');
  await nav(page, 'ข้อมูลผู้ป่วย');
  await page.locator('button.li', { hasText: 'นายคำปัน สุขใจ' }).click();
  // new patient fields
  const info = page.locator('.card', { has: page.locator('h2', { hasText: '1. ข้อมูลผู้ป่วย' }) });
  await click(info, 'แก้ไข');
  await page.fill('#f12', '45');
  await page.fill('#f13', '7');
  await page.fill('#f14', 'บ้านดอนมหาวัน');
  await page.fill('#f15', '62');
  await click(info, 'บันทึกข้อมูล');
  await expect(dlg(page)).toContainText('บ้านเลขที่');
  await expect(dlg(page)).toContainText('อายุผู้ดูแล');
  await click(dlg(page), 'ยืนยันบันทึก');
  await toast(page, 'บันทึกข้อมูลแล้ว');
  await expect(info).toContainText('บ้านดอนมหาวัน');
  // รพ.สต. takes care of him, so it can record
  await click(page.locator('.body'), 'เปลี่ยนผู้ดูแล');
  await dlg(page).locator('label.row', { hasText: 'รพ.สต. (ดูแลเอง)' }).locator('input').check();
  await page.locator('#cmb').click();
  await toast(page, 'บันทึกผู้ดูแลแล้ว');
  await nav(page, 'หน้าหลัก');
  const card = page.locator('.card', { has: page.locator('h2', { hasText: 'นัดเยี่ยมวันนี้' }) });
  await click(card, 'บันทึกการเยี่ยม');
  // the header comes first
  const hd = page.locator('.vhd');
  await expect(hd).toBeVisible();
  await expect(hd).toContainText('ประเภทการเยี่ยม');
  // owner: one choice only — 6 radio buttons, no checkboxes
  await expect(hd.locator('input[type=radio][name="o_f_h_0_0"]')).toHaveCount(6);
  await expect(hd.locator('input[type=checkbox]')).toHaveCount(0);
  // owner: filled in on opening (no button), choices side by side
  await expect(hd.getByRole('button', { name: 'ดึงข้อมูลเดิม' })).toHaveCount(0);
  await expect(hd.locator('.orow')).toHaveCount(2);
  await expect(page.locator('#f_h_0_1')).toHaveValue('นายคำปัน สุขใจ');
  await expect(page.locator('#f_h_0_3')).toHaveValue('45');
  await expect(page.locator('#f_h_0_4')).toHaveValue('7');
  await expect(page.locator('#f_h_0_5')).toHaveValue('บ้านดอนมหาวัน');
  await expect(page.locator('#f_h_0_9')).toHaveValue('62');
  // owner: ประเภทการเยี่ยม takes one choice only
  await expect(hd.locator('input[type=checkbox][value="ผู้สูงอายุติดบ้าน"]')).toHaveCount(0);
  await hd.locator('input[type=radio][value="ผู้พิการ"]').check();
  await hd.locator('input[type=radio][value="ผู้สูงอายุติดบ้าน"]').check();
  await expect(hd.locator('input[type=radio][value="ผู้พิการ"]')).not.toBeChecked();
  // owner: 3 choices per row
  const ys = await hd.locator('input[name="o_f_h_0_0"]').evaluateAll((es) => es.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(ys).size).toBe(2);
  expect(ys[0]).toBe(ys[2]);
  // owner: one step at a time — the header, then the topic; send only at the last step
  const bar = page.locator('.rsb');
  await expect(bar).toContainText('ขั้นที่ 1 จาก 2 · ข้อมูลผู้ป่วยและผู้ดูแล');
  await expect(page.locator('#bsend')).toBeHidden();
  await expect(page.locator('#f_0_0')).toBeHidden();
  await click(bar, 'ถัดไป');
  await expect(hd).toBeHidden();
  await expect(bar).toContainText('ขั้นที่ 2 จาก 2');
  await expect(page.locator('#bsend')).toBeVisible();
  for (const [id, v] of [
    ['#f_0_0', '130'],
    ['#f_0_1', '85'],
    ['#f_0_2', '70'],
    ['#f_0_3', '36.4'],
  ])
    await page.fill(id, v);
  // owner: no draft button — kept automatically
  await expect(page.getByRole('button', { name: 'บันทึก (ยังไม่ส่ง)', exact: true })).toBeHidden();
  await expect(page.locator('#bsend')).toBeEnabled();
  await page.locator('#bsend').click();
  await expect(dlg(page).locator('details.cfb summary').first()).toContainText('ข้อมูลผู้ป่วยและผู้ดูแล');
  await click(dlg(page), 'ยืนยันส่ง');
  await toast(page, 'ส่งผลการเยี่ยมเรียบร้อย');
  // the saved visit shows the header; the PDF ticks the chosen type
  const latest = page.locator('.card', { has: page.locator('h2', { hasText: 'บันทึกล่าสุด' }) });
  await latest.locator('.dt').first().locator('a', { hasText: 'ดูบันทึก' }).click();
  await expect(page.locator('.body')).toContainText('ผู้สูงอายุติดบ้าน');
  // owner: two boxes ผู้ป่วย / ผู้ดูแล, the type as a tag, no repeated "ข้อมูลผู้ป่วยและผู้ดูแล ·"
  const vh = page.locator('.vhd');
  await expect(vh.locator('.vht i')).toHaveText(['ผู้สูงอายุติดบ้าน']);
  await expect(vh.locator('.vhc h4')).toHaveText(['ผู้ป่วย', 'ผู้ดูแล']);
  await expect(vh.locator('.vhc').first().locator('.vhr', { hasText: 'ชื่อ-สกุล' }).locator('b')).toHaveText('นายคำปัน สุขใจ');
  await expect(vh.locator('.vhc').first().locator('.vhr', { hasText: 'ที่อยู่' }).locator('b')).toContainText('บ้านดอนมหาวัน');
  await expect(vh).not.toContainText('ข้อมูลผู้ป่วยและผู้ดูแล ·');
  await page.emulateMedia({ media: 'print' });
  const l = page.locator('.prt .phl');
  await expect(l.nth(0).locator('.pck.on')).toHaveCount(1);
  await expect(l.nth(0).locator('.phk', { has: page.locator('.pck.on') })).toHaveText('ผู้สูงอายุติดบ้าน');
  await expect(l.nth(1)).toContainText('นายคำปัน สุขใจ');
  await expect(l.nth(1)).toContainText('บ้านดอนมหาวัน');
  await expect(l.nth(3)).toContainText('62');
  // owner: a header line never breaks in two (the phone number used to wrap under itself) and fits the sheet
  for (const w of [1123, 950]) {
    await page.setViewportSize({ width: w, height: 794 });
    const hs = await l.evaluateAll((es) => es.map((e) => [e.getBoundingClientRect().height, e.scrollWidth - e.clientWidth]));
    for (const [h, over] of hs) {
      expect(h).toBeLessThan(28);
      expect(over).toBeLessThanOrEqual(0);
    }
  }
  // the header is not repeated inside the box
  await expect(page.locator('.prt .pbx')).not.toContainText('ประเภทการเยี่ยม');
  await ctx.close();
});
