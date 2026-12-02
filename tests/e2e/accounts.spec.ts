import { expect } from '@playwright/test';
import { body, both, click, dlg, login, nav, toast, top, txt } from './driver';

both('add CG account (code CG6911004, confirm, toast)', async (page, t, log) => {
  await login(page, 'hosp');
  await nav(page, 'บัญชี CG');
  log(await txt(body(page)));
  await click(body(page), 'เพิ่มบัญชี CG');
  await expect(top(page)).toHaveText('เพิ่มบัญชี CG');
  await expect(body(page)).toContainText('รหัสถัดไป: CG6911004 (CG + ปี พ.ศ. 2 หลัก + เดือน + ลำดับ 3 หลัก)');
  await click(body(page), 'สร้างบัญชี CG');
  await toast(page, 'กรอกชื่อและอีเมลก่อน');
  await page.fill('#c1', 'ใจงาม ดีมาก');
  await page.fill('#c2', 'jai@example.com');
  await click(body(page), 'สร้างบัญชี CG');
  await toast(page, 'เลือกคำนำหน้าก่อน');
  await page.selectOption('#c1p', 'นางสาว');
  // app only (owner decision): the initial password field is an addition, hidden here (data-extra) -> set it directly
  if (t === 'app') await page.locator('#c4').evaluate((e) => ((e as HTMLInputElement).value = 'Start123'));
  await click(body(page), 'สร้างบัญชี CG');
  await expect(dlg(page).locator('h3')).toHaveText('ยืนยันสร้างบัญชี CG ไหม?');
  log(await txt(dlg(page)));
  await click(dlg(page), 'ยืนยันสร้างบัญชี');
  // the prototype's toast mentions the invitation e-mail; the app creates the account with the typed password
  await toast(page, t === 'ref' ? 'สร้างบัญชี CG6911004 และส่งอีเมลให้ตั้งรหัสผ่าน (ตัวอย่าง)' : 'สร้างบัญชี CG6911004 แล้ว CG เข้าสู่ระบบได้ทันที');
  await expect(top(page)).toHaveText('บัญชี CG');
  await expect(body(page)).toContainText('CG 4 คน');
  log(await txt(body(page)));
});

both('add facility account (admin)', async (page, _t, log) => {
  await login(page, 'admin');
  log(await txt(body(page)));
  await click(body(page), 'เพิ่มบัญชี รพ.สต.');
  await expect(top(page)).toHaveText('เพิ่มบัญชี รพ.สต.');
  await click(body(page), 'สร้างบัญชี');
  await toast(page, 'กรอกชื่อหน่วยและอีเมลก่อน');
  await page.fill('#a1', 'รพ.สต. ทดสอบ');
  await page.fill('#a2', 'HC009');
  await page.fill('#a3', 'test-hc@example.com');
  await page.fill('#a4', 'Init#12345');
  await click(body(page), 'สร้างบัญชี');
  await expect(dlg(page).locator('h3')).toHaveText('ยืนยันสร้างบัญชี รพ.สต. ไหม?');
  log(await txt(dlg(page)));
  await click(dlg(page), 'ยืนยันสร้างบัญชี');
  await toast(page, 'สร้างบัญชีแล้ว');
  await expect(top(page)).toHaveText('หน้าหลัก');
  await expect(page.locator('.st')).toContainText('บัญชีทั้งหมด4');
  log(await txt(body(page)));
  await click(page.locator('.fb'), 'ระงับใช้งาน');
  log(await txt(page.locator('#lst')));
});
