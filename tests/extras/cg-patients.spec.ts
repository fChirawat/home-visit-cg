// Owner-requested (บัญชี CG): "จัดการผู้ป่วยที่ดูแล" — see who a CG cares for, move a patient to another caretaker,
// take a patient off the CG, add a patient to the CG. Memory backend (seed: saijai CG6911001 has PT001 + PT003).
import { expect, test } from '@playwright/test';
import { login, start, toast } from '../e2e/driver';

const X = { extras: true };

test('CG accounts: manage the patients a CG cares for (move / take off / add / open)', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
  await login(page, 'hosp');
  await page.goto('/hosp/cg');
  const row = page.locator('details.li', { hasText: 'CG6911001' });
  await row.locator('summary').click(); // rows are collapsed: tap the CG to see details + actions
  await row.getByRole('button', { name: 'จัดการผู้ป่วยที่ดูแล', exact: true }).click();
  const d = page.locator('.dlg');
  await expect(d.locator('h3')).toHaveText('ผู้ป่วยที่ CG ดูแล');
  await expect(d).toContainText('นางสาวสายใจ ใจดี · CG6911001');
  await expect(d).toContainText('ดูแลอยู่ 2 คน');
  const pr = (name: string) => d.locator('.cgpr', { hasText: name });

  // move PT001 to aree
  await pr('นางสมพร ใจดี').getByRole('button', { name: 'เปลี่ยนผู้ดูแล', exact: true }).click();
  await pr('นางสมพร ใจดี').getByRole('button', { name: 'ยืนยันเปลี่ยนผู้ดูแล', exact: true }).click();
  await toast(page, 'เลือกผู้ดูแลก่อน');
  await pr('นางสมพร ใจดี').getByLabel('ผู้ดูแลใหม่').selectOption('CG6911002');
  await expect(pr('นางสมพร ใจดี')).toContainText('จะเปลี่ยนผู้ดูแลของ นางสมพร ใจดี จาก CG: นางสาวสายใจ ใจดี เป็น CG: นางอารีย์ สุขใจ');
  await pr('นางสมพร ใจดี').getByRole('button', { name: 'ยืนยันเปลี่ยนผู้ดูแล', exact: true }).click();
  await toast(page, 'บันทึกผู้ดูแลแล้ว');
  await expect(d).toContainText('ดูแลอยู่ 1 คน');
  await expect(pr('นางสมพร ใจดี')).toHaveCount(0);

  // take PT003 off (no caretaker)
  await pr('นางบัวคำ แสงดี').getByRole('button', { name: 'นำออก', exact: true }).click();
  await expect(pr('นางบัวคำ แสงดี')).toContainText('ผู้ป่วยจะยังไม่มีผู้ดูแล');
  await pr('นางบัวคำ แสงดี').getByRole('button', { name: 'ยืนยันนำออก', exact: true }).click();
  await toast(page, 'นำ นางบัวคำ แสงดี ออกจาก CG แล้ว');
  await expect(d).toContainText('ดูแลอยู่ 0 คน');
  await expect(d).toContainText('ยังไม่มีผู้ป่วยในความดูแล');

  // add PT001 back (from aree)
  await d.getByRole('button', { name: 'เพิ่มผู้ป่วย', exact: true }).click();
  await toast(page, 'เลือกผู้ป่วยก่อน');
  const pick = d.getByLabel('เพิ่มผู้ป่วยให้ CG นี้');
  await expect(pick.locator('option', { hasText: 'นางบัวคำ แสงดี (ยังไม่มีผู้ดูแล)' })).toHaveCount(1);
  await pick.selectOption('PT001');
  await expect(d).toContainText('จะเปลี่ยนผู้ดูแลของ นางสมพร ใจดี จาก CG: นางอารีย์ สุขใจ เป็น CG: นางสาวสายใจ ใจดี');
  await d.getByRole('button', { name: 'เพิ่มผู้ป่วย', exact: true }).click();
  await toast(page, 'เพิ่ม นางสมพร ใจดี ให้ CG: นางสาวสายใจ ใจดี แล้ว');
  await expect(d).toContainText('ดูแลอยู่ 1 คน');

  // close -> the list row shows it; PT003 now has no caretaker
  await d.getByRole('button', { name: 'ปิด', exact: true }).click();
  await expect(page.locator('.dlg')).toHaveCount(0);
  await expect(row).toContainText('ผู้ป่วย: นางสมพร ใจดี');
  await expect(row.locator('.chip')).toHaveText('1 คน');
  await page.goto('/hosp/patients');
  await expect(page.locator('button.li', { hasText: 'นางบัวคำ แสงดี' })).toContainText('ยังไม่มี CG ดูแล');

  // the patient name in the dialog opens the patient page
  await page.goto('/hosp/cg');
  await row.locator('summary').click();
  await row.getByRole('button', { name: 'จัดการผู้ป่วยที่ดูแล', exact: true }).click();
  await pr('นางสมพร ใจดี').locator('b.pl2').click();
  await expect(page).toHaveURL(/\/hosp\/patients\/PT001$/);
  await expect(page.locator('.dlg')).toHaveCount(0);
  await ctx.close();
});
