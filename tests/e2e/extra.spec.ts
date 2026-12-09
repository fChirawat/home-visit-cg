import { expect, type Page } from '@playwright/test';
import { body, both, click, dlg, login, nav, toast, top, txt } from './driver';

const topicsCard = (page: Page) => page.locator('.card', { has: page.locator('h2', { hasText: '3. หัวข้อในการตรวจ' }) });

both('edit patient without prefix -> เลือกคำนำหน้าและกรอกชื่อก่อน', async (page, _t, log) => {
  await login(page, 'hosp');
  await nav(page, 'ข้อมูลผู้ป่วย');
  await page.locator('button.li', { hasText: 'นายบุญมา มีสุข' }).click();
  const c1 = page.locator('.card', { has: page.locator('h2', { hasText: '1. ข้อมูลผู้ป่วย' }) });
  await click(c1, 'แก้ไข');
  log(await txt(c1));
  await page.selectOption('#f1p', '');
  await click(c1, 'บันทึกข้อมูล');
  await toast(page, 'เลือกคำนำหน้าและกรอกชื่อก่อน');
  await click(c1, 'ยกเลิก');
  await expect(c1.getByRole('button', { name: 'แก้ไข', exact: true })).toHaveCount(1);
});

both('caretaker dialog for a patient without caretaker: เลือกผู้ดูแลก่อน, จะมอบหมาย … ให้ …', async (page, _t, log) => {
  await login(page, 'hosp');
  await nav(page, 'ข้อมูลผู้ป่วย');
  await click(body(page), 'เพิ่มผู้ป่วย');
  await page.selectOption('#p1p', 'เด็กหญิง');
  await page.fill('#p1', 'ใหม่ ล่าสุด');
  await page.fill('#p2', '090');
  await page.fill('#p3', 'ที่อยู่');
  await click(body(page), 'บันทึกผู้ป่วย');
  await click(dlg(page), 'ยืนยันเพิ่มผู้ป่วย');
  await expect(top(page)).toHaveText('ข้อมูลผู้ป่วย');
  await page.locator('button.li', { hasText: 'เด็กหญิงใหม่ ล่าสุด' }).click();
  await expect(top(page)).toHaveText('รายละเอียดผู้ป่วย');
  log(await txt(body(page)));
  await click(body(page), 'เลือกผู้ดูแล');
  await expect(page.locator('#cmt')).toHaveText('เลือกผู้ดูแลก่อน');
  await expect(page.locator('#cmb')).toHaveText('ยืนยัน');
  await page.locator('#cmb').click();
  await toast(page, 'เลือกผู้ดูแลก่อน');
  await dlg(page).locator('label.row', { hasText: 'นางอารีย์ สุขใจ' }).locator('input').check();
  await expect(page.locator('#cmt')).toHaveText('จะมอบหมาย เด็กหญิงใหม่ ล่าสุด ให้ นางอารีย์ สุขใจ');
  await expect(page.locator('#cmb')).toHaveText('ยืนยันมอบหมายให้ นางอารีย์ สุขใจ');
  log(await txt(dlg(page)));
  await click(dlg(page), 'ยกเลิก');
  await expect(page.locator('.mod')).toHaveCount(0);
});

async function addGpsTopic(page: Page, t: string) {
  await login(page, 'hosp');
  await nav(page, 'ข้อมูลผู้ป่วย');
  await page.locator('button.li', { hasText: 'นางจันทร์ดี มีสุข' }).click();
  await click(topicsCard(page), 'เพิ่มหัวข้อ');
  await click(dlg(page), 'เพิ่มหัวข้อใหม่');
  // app (owner request): the fields are on step 2 of 4
  if (t === 'app') await click(dlg(page), 'ถัดไป');
  await dlg(page).locator('.fbh input').first().fill('พิกัดบ้าน');
  await dlg(page).locator('.fbh select').first().selectOption('gps');
  await click(dlg(page), 'ถัดไป');
  await click(dlg(page), 'เช้า');
  // app: days are picked on the calendar only (owner request); the Reference defaults to ทุกวัน
  if (t === 'app') await dlg(page).locator('.cal b.wk', { hasText: /^จ$/ }).click();
  await click(dlg(page), 'ถัดไป');
  await click(dlg(page), 'บันทึก');
  await toast(page, 'บันทึกหัวข้อแล้ว');
  await expect(page.locator('.mod')).toHaveCount(0);
  await click(topicsCard(page), 'ตัวอย่างแบบฟอร์ม');
  const pv = page.locator('#pv .dlg');
  await expect(pv.locator('button.tg.on')).toHaveText('เช้า');
  return pv;
}

both(
  'gps field: permission denied -> ขอตำแหน่งไม่สำเร็จ…',
  async (page, t, log) => {
    const pv = await addGpsTopic(page, t);
    log(await txt(pv));
    await pv.getByRole('button', { name: 'ใช้ตำแหน่งปัจจุบัน', exact: true }).click();
    await toast(page, 'ขอตำแหน่งไม่สำเร็จ ตรวจสอบว่าอนุญาตให้เข้าถึงตำแหน่งแล้ว');
  },
  undefined,
  { noGeo: true },
);

both(
  'gps field: unsupported device -> อุปกรณ์นี้ไม่รองรับพิกัดตำแหน่ง',
  async (page, t, log) => {
    const pv = await addGpsTopic(page, t);
    await pv.getByRole('button', { name: 'ใช้ตำแหน่งปัจจุบัน', exact: true }).click();
    await toast(page, 'อุปกรณ์นี้ไม่รองรับพิกัดตำแหน่ง');
    log(await txt(pv));
  },
  undefined,
  { init: "Object.defineProperty(Navigator.prototype,'geolocation',{get:()=>undefined,configurable:true})" },
);

both('back navigation restores the calendar day popup (bk + NH snapshot)', async (page, _t, log) => {
  await login(page, 'cg');
  await nav(page, 'ปฏิทิน');
  await page.locator('.hcal button.today').click();
  const pop = page.locator('#ov .dlg');
  await expect(pop.locator('h3')).toHaveText('วันที่ 1 ธันวาคม 2569');
  await click(pop, 'ดูบันทึก');
  await expect(top(page)).toHaveText('รายละเอียดการเยี่ยม');
  log(await txt(body(page)));
  await click(body(page), 'กลับ');
  await expect(top(page)).toHaveText('ปฏิทิน');
  await expect(page.locator('#ov .dlg h3')).toHaveText('วันที่ 1 ธันวาคม 2569');
  await expect(page.locator('.hcal button.sel')).toHaveCount(1);
  log(await txt(page.locator('#ov .dlg')));
});

both('back navigation restores the patient-calendar popup and month', async (page, _t, log) => {
  await login(page, 'hosp');
  await nav(page, 'ข้อมูลผู้ป่วย');
  await page.locator('button.li', { hasText: 'นางสมพร ใจดี' }).click();
  await page
    .locator('.ccw .cal button', { hasText: /^1ตรวจ/ })
    .first()
    .click();
  const pop = page.locator('#ov .dlg');
  await expect(pop.locator('h3')).toHaveText('วันที่ 1 ธันวาคม 2569');
  log(await txt(pop));
  await click(pop, 'ดูบันทึก');
  await expect(top(page)).toHaveText('รายละเอียดบันทึก');
  await expect(page.locator('nav a.on')).toHaveText('ปฏิทิน');
  log(await txt(body(page)));
  await click(body(page), 'กลับ');
  await expect(top(page)).toHaveText('รายละเอียดผู้ป่วย');
  await expect(page.locator('#ov .dlg h3')).toHaveText('วันที่ 1 ธันวาคม 2569');
  await click(page.locator('#ov .dlg'), 'ปิด');
  await expect(page.locator('#ov .dlg')).toHaveCount(0);
  await click(body(page), 'กลับ');
  await expect(top(page)).toHaveText('ข้อมูลผู้ป่วย');
});
