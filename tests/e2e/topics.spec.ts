import { expect, type Page } from '@playwright/test';
import { body, both, click, dlg, login, nav, toast, top, txt } from './driver';

async function openPatient(page: Page, name: string) {
  await nav(page, 'ข้อมูลผู้ป่วย');
  await page.locator('button.li', { hasText: name }).click();
  await expect(top(page)).toHaveText('รายละเอียดผู้ป่วย');
}
const topicsCard = (page: Page) => page.locator('.card', { has: page.locator('h2', { hasText: '3. หัวข้อในการตรวจ' }) });
const step = (page: Page) => dlg(page).locator('p.ex b').first();

both('topic wizard: measurement preset, ทุกวัน, summary', async (page, _t, log) => {
  await login(page, 'hosp');
  await openPatient(page, 'นางจันทร์ดี มีสุข');
  await click(topicsCard(page), 'เพิ่มหัวข้อ');
  await expect(dlg(page).locator('h3')).toHaveText('เพิ่มหัวข้อการตรวจ');
  await expect(step(page)).toHaveText('ขั้นที่ 1 จาก 3 · เลือกหัวข้อ');
  await expect(dlg(page).locator('summary')).toHaveText('ตั้งค่าขั้นสูง · ช่องที่ต้องกรอก (2 ช่อง ระบบตั้งให้แล้ว)');
  log(await txt(dlg(page)));
  await click(dlg(page), 'วัดชีพจร');
  await expect(dlg(page).locator('summary')).toHaveText('ตั้งค่าขั้นสูง · ช่องที่ต้องกรอก (1 ช่อง ระบบตั้งให้แล้ว)');
  await click(dlg(page), 'วัดความดันโลหิต');
  await click(dlg(page), 'ถัดไป');
  await expect(step(page)).toHaveText('ขั้นที่ 2 จาก 3 · ตั้งวันและเวลา');
  await click(dlg(page), 'ถัดไป');
  await toast(page, 'เลือกช่วงเวลาที่ตรวจอย่างน้อย 1 ช่วง');
  await click(dlg(page), 'เช้า');
  await click(dlg(page), 'เย็น');
  await expect(dlg(page)).toContainText('รวม 61 วัน');
  log(await txt(dlg(page)));
  await click(dlg(page), 'ถัดไป');
  await expect(dlg(page)).toContainText('วัดความดันโลหิต — ทุกวัน — เช้าและเย็น');
  log(await txt(dlg(page)));
  await click(dlg(page), 'บันทึก');
  await toast(page, 'บันทึกหัวข้อแล้ว');
  await expect(page.locator('.mod')).toHaveCount(0);
  await expect(topicsCard(page)).toContainText('วัดความดันโลหิต');
  log(await txt(topicsCard(page)));
});

both('topic wizard: ดูแลการรับประทานยา + เลือกวันประจำ จันทร์+พุธ = 17 วัน, edit (mode detection), cancel', async (page, _t, log) => {
  await login(page, 'hosp');
  await openPatient(page, 'นางจันทร์ดี มีสุข');
  await click(topicsCard(page), 'เพิ่มหัวข้อ');
  await click(dlg(page), 'ดูแลการรับประทานยา');
  await expect(dlg(page)).toContainText('ข้อมูลที่ CG ต้องกรอก');
  await expect(dlg(page).locator('.fb input').first()).toHaveValue('ดูแลการรับประทานยา');
  log(await txt(dlg(page)));
  await click(dlg(page), 'ถัดไป');
  await click(dlg(page), 'กลางวัน');
  await click(dlg(page), 'เลือกวันประจำ');
  await expect(dlg(page)).toContainText('ยังไม่ได้เลือกวัน');
  await click(dlg(page), 'ถัดไป');
  await toast(page, 'เลือกวันประจำอย่างน้อย 1 วัน');
  // calendar mode reached from an empty 'เลือกวันประจำ' -> no days at all
  await dlg(page).locator('summary', { hasText: 'ตัวเลือกเพิ่มเติม' }).click();
  await click(dlg(page), 'เลือกวันที่เองในปฏิทิน');
  await expect(dlg(page)).toContainText('ยังไม่ได้เลือกวัน');
  await click(dlg(page), 'ถัดไป');
  await toast(page, 'เลือกวันที่ต้องตรวจอย่างน้อย 1 วัน');
  await click(dlg(page), 'เลือกวันประจำ');
  await click(dlg(page), 'จันทร์');
  await click(dlg(page), 'พุธ');
  await expect(dlg(page)).toContainText('รวม 17 วัน');
  await click(dlg(page), 'ถัดไป');
  await expect(dlg(page)).toContainText('ดูแลการรับประทานยา — ทุกวันจันทร์ พุธ — กลางวัน');
  log(await txt(dlg(page)));
  await click(dlg(page), 'บันทึก');
  await toast(page, 'บันทึกหัวข้อแล้ว');
  await expect(topicsCard(page).locator('.dt')).toHaveCount(3);
  // edit the topic just created: mode detected as 'เลือกวันประจำ' with จันทร์ + พุธ
  await btn3(page, 2, 'แก้ไข');
  await expect(dlg(page).locator('h3')).toHaveText('แก้ไขหัวข้อการตรวจ');
  await click(dlg(page), 'ถัดไป');
  await expect(dlg(page).locator('button.tg.on')).toHaveText(['กลางวัน', 'เลือกวันประจำ', 'จันทร์', 'พุธ']);
  log(await txt(dlg(page)));
  await click(dlg(page), 'ย้อนกลับ');
  await click(dlg(page), 'ยกเลิก');
  await expect(page.locator('.mod')).toHaveCount(0);
  // edit a seed topic (custom name, Mon/Wed/Fri) -> 'เลือกวันประจำ' จันทร์ พุธ ศุกร์
  await btn3(page, 0, 'แก้ไข');
  await expect(dlg(page).locator('button.tg.on')).toHaveText(['เพิ่มหัวข้อใหม่']);
  log(await txt(dlg(page)));
  await click(dlg(page), 'ถัดไป');
  await expect(dlg(page).locator('button.tg.on')).toHaveText(['เช้า', 'เย็น', 'เลือกวันประจำ', 'จันทร์', 'พุธ', 'ศุกร์']);
  log(await txt(dlg(page)));
});

async function btn3(page: Page, row: number, name: string) {
  await topicsCard(page).locator('.dt').nth(row).getByRole('button', { name, exact: true }).click();
}

both('topic wizard: เพิ่มหัวข้อใหม่ (first field = name), calendar mode, delete', async (page, _t, log) => {
  await login(page, 'hosp');
  await openPatient(page, 'นางจันทร์ดี มีสุข');
  await click(topicsCard(page), 'เพิ่มหัวข้อ');
  await click(dlg(page), 'เพิ่มหัวข้อใหม่');
  await expect(dlg(page).locator('#pmnext')).toBeDisabled();
  await expect(dlg(page)).toContainText('CG จะเห็นช่องเหล่านี้ตอนบันทึกผลการเยี่ยม · ชื่อช่องแรกจะใช้เป็นชื่อหัวข้อ');
  await dlg(page).locator('.fb input').first().fill('วัดน้ำตาลในเลือด');
  await expect(dlg(page).locator('#pmnext')).toBeEnabled();
  await dlg(page).locator('.fb select').first().selectOption('num');
  await dlg(page).locator('input[placeholder="เช่น mmHg"]').fill('mg/dL');
  log(await txt(dlg(page)));
  await click(dlg(page), 'ถัดไป');
  await click(dlg(page), 'เย็น');
  await dlg(page).locator('summary', { hasText: 'ตัวเลือกเพิ่มเติม' }).click();
  await click(dlg(page), 'เลือกวันที่เองในปฏิทิน');
  await expect(dlg(page)).toContainText('รวม 61 วัน');
  await dlg(page).locator('.cal b.wk', { hasText: /^อา$/ }).click();
  await expect(dlg(page)).toContainText('รวม 57 วัน');
  await dlg(page).locator('.cal button', { hasText: /^10$/ }).click();
  await expect(dlg(page)).toContainText('รวม 56 วัน');
  await click(dlg(page), 'ถัดไป ›');
  await expect(dlg(page).locator('.ac b').first()).toHaveText('มกราคม 2570');
  log(await txt(dlg(page)));
  await click(dlg(page), 'เดือนนี้');
  await click(dlg(page), 'ถัดไป');
  await expect(dlg(page)).toContainText('วัดน้ำตาลในเลือด — เลือกเอง 56 วัน — เย็น');
  log(await txt(dlg(page)));
  await click(dlg(page), 'บันทึก');
  await toast(page, 'บันทึกหัวข้อแล้ว');
  await expect(topicsCard(page)).toContainText('วัดน้ำตาลในเลือด');
  await btn3(page, 2, 'ลบ');
  await expect(dlg(page).locator('h3')).toHaveText('ยืนยันลบหัวข้อไหม?');
  expect(await txt(dlg(page))).toBe('ยืนยันลบหัวข้อไหม? หัวข้อที่จะลบ วัดน้ำตาลในเลือด · 1 ครั้งต่อวัน (เย็น) · 56 วัน ยืนยันลบหัวข้อ ยกเลิก');
  log(await txt(dlg(page)));
  await click(dlg(page), 'ยืนยันลบหัวข้อ');
  await toast(page, 'ลบหัวข้อแล้ว');
  await expect(topicsCard(page)).not.toContainText('วัดน้ำตาลในเลือด');
  log(await txt(topicsCard(page)));
});

both('topic wizard: ฝึกการทรงตัวและกายภาพ, field builder validation (names, options)', async (page, _t, log) => {
  await login(page, 'hosp');
  await openPatient(page, 'นางจันทร์ดี มีสุข');
  await click(topicsCard(page), 'เพิ่มหัวข้อ');
  await click(dlg(page), 'ฝึกการทรงตัวและกายภาพ');
  await click(dlg(page), '+ เพิ่มช่องข้อมูล');
  await click(dlg(page), 'ถัดไป');
  await toast(page, 'ตั้งชื่อช่องให้ครบทุกช่อง (ในตั้งค่าขั้นสูง)');
  await dlg(page).locator('.fbh input').nth(1).fill('ระดับการทรงตัว');
  await dlg(page).locator('.fb select').nth(1).selectOption('one');
  await expect(dlg(page).locator('.fb textarea')).toHaveValue('ตัวเลือก 1\nตัวเลือก 2');
  await dlg(page).locator('.fb textarea').fill('ดี');
  await click(dlg(page), 'ถัดไป');
  await toast(page, 'ช่องแบบเลือกต้องมีอย่างน้อย 2 ตัวเลือก (ในตั้งค่าขั้นสูง)');
  await dlg(page).locator('.fb textarea').fill('ดี\nพอใช้\nต้องช่วย');
  await dlg(page).locator('.fb').nth(1).locator('input[type=checkbox]').check();
  log(await txt(dlg(page)));
  await dlg(page).locator('.fb').nth(0).getByRole('button', { name: 'ลบช่อง' }).click();
  await dlg(page).locator('.fb').nth(0).getByRole('button', { name: 'ลบช่อง' }).click();
  await expect(dlg(page).locator('#pmnext')).toBeDisabled();
  await expect(dlg(page)).toContainText('ยังไม่มีช่อง กด “+ เพิ่มช่องข้อมูล”');
  await click(dlg(page), '+ เพิ่มช่องข้อมูล');
  await dlg(page).locator('.fb input').first().fill('ฝึกเดิน');
  await click(dlg(page), 'ถัดไป');
  await click(dlg(page), 'เช้า');
  await click(dlg(page), 'กลางวัน');
  await click(dlg(page), 'เย็น');
  await click(dlg(page), 'ถัดไป');
  await expect(dlg(page)).toContainText('ฝึกการทรงตัวและกายภาพ — ทุกวัน — เช้า กลางวัน และเย็น');
  log(await txt(dlg(page)));
  await click(dlg(page), 'บันทึก');
  await toast(page, 'บันทึกหัวข้อแล้ว');
  log(await txt(body(page)));
});

both('ตัวอย่างแบบฟอร์ม: round switching, interactive, never saved', async (page, _t, log) => {
  await login(page, 'hosp');
  await openPatient(page, 'นางสมพร ใจดี');
  await click(topicsCard(page), 'ตัวอย่างแบบฟอร์ม');
  const pv = page.locator('#pv .dlg');
  await expect(pv.locator('h3')).toHaveText('ตัวอย่างแบบฟอร์มบันทึกผล');
  await expect(pv.locator('button.tg.on')).toHaveText('เช้า');
  await expect(pv.locator('fieldset fieldset')).toHaveCount(2);
  log(await txt(pv));
  await pv.locator('input[data-k=num]').first().fill('120');
  await pv.locator('input[type=checkbox]').first().check();
  await click(pv, 'กลางวัน');
  await expect(pv).toContainText('ไม่มีหัวข้อที่ตรวจในช่วงกลางวัน');
  await click(pv, 'เย็น');
  await expect(pv.locator('fieldset fieldset')).toHaveCount(1);
  await expect(pv.locator('input[data-k=num]').first()).toHaveValue('');
  log(await txt(pv));
  await click(pv, 'ปิด');
  await expect(page.locator('#pv .dlg')).toHaveCount(0);
});
