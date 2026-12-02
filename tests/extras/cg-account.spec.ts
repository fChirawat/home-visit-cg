// Owner-requested CG account management on บัญชี CG (not in the prototype): phone on create, edit name / e-mail /
// phone, reset password. Memory backend.
import { expect, test, type Page } from '@playwright/test';
import { body, click, dlg, login, nav, start, toast } from '../e2e/driver';

const X = { extras: true }; // keep the owner-requested additions visible (e2e/parity hide them)
const row = (p: Page, name: string) => p.locator('details.li', { hasText: name });
async function openRow(p: Page, name: string) {
  const r = row(p, name);
  if (!(await r.evaluate((e) => (e as HTMLDetailsElement).open))) await r.locator('summary').click();
  return r;
}
async function formLogin(p: Page, id: string, pw: string) {
  await p.fill('#l1', id);
  await p.fill('#l2', pw);
  await p.press('#l2', 'Enter');
}

test('edit CG: validation keeps what was typed, no-change toast, save name / e-mail / phone, new e-mail logs in', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
  await login(page, 'hosp');
  await nav(page, 'บัญชี CG');
  let r = await openRow(page, 'นางสาวสายใจ ใจดี');
  await expect(r.locator('.dd')).toContainText('เบอร์โทร: -');

  await click(r, 'แก้ไขข้อมูล');
  await expect(dlg(page).locator('h3')).toHaveText('แก้ไขข้อมูล CG');
  await expect(page.locator('#ecnp')).toHaveValue('นางสาว');
  await expect(page.locator('#ecn')).toHaveValue('สายใจ ใจดี');
  await expect(page.locator('#ece')).toHaveValue('saijai@example.com');
  await click(dlg(page), 'บันทึกข้อมูล');
  await toast(page, 'ไม่มีการเปลี่ยนแปลง');

  await click(r, 'แก้ไขข้อมูล');
  await page.fill('#ecn', 'สายใจ ใจงาม');
  await page.fill('#ece', 'aree@example.com'); // already used by another CG
  await page.fill('#ecp', '081-234-5678');
  await click(dlg(page), 'บันทึกข้อมูล');
  await toast(page, 'อีเมลนี้ถูกใช้แล้ว');
  await expect(dlg(page).locator('h3')).toHaveText('แก้ไขข้อมูล CG'); // re-opened with the typed values
  await expect(page.locator('#ecn')).toHaveValue('สายใจ ใจงาม');
  await expect(page.locator('#ecp')).toHaveValue('081-234-5678');
  await page.fill('#ece', 'bad-email');
  await click(dlg(page), 'บันทึกข้อมูล');
  await toast(page, 'รูปแบบอีเมลไม่ถูกต้อง');
  await page.fill('#ece', 'saijai.new@example.com');
  await page.fill('#ecp', '12x');
  await click(dlg(page), 'บันทึกข้อมูล');
  await toast(page, 'เบอร์โทรใช้ได้เฉพาะตัวเลข เว้นวรรค - และ +');
  await page.fill('#ecp', '081-234-5678');
  await click(dlg(page), 'บันทึกข้อมูล');
  await toast(page, 'บันทึกข้อมูล CG แล้ว');

  r = await openRow(page, 'นางสาวสายใจ ใจงาม');
  await expect(r.locator('summary')).toContainText('CG6911001');
  await expect(r.locator('.dd')).toContainText('อีเมล: saijai.new@example.com');
  await expect(r.locator('.dd')).toContainText('เบอร์โทร: 081-234-5678');

  // the CG now signs in with the new e-mail (same password)
  await page.locator('a.out').click();
  await page.locator('.lg').waitFor();
  await formLogin(page, 'saijai.new@example.com', 'Demo#12345');
  await expect(page.locator('.top b')).toHaveText('นางสาวสายใจ ใจงาม · CG');
  await ctx.close();
});

test('reset CG password: hosp types a new one (min length, must match, show toggle); old stops working, new signs in', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
  await login(page, 'hosp');
  await nav(page, 'บัญชี CG');
  const r = await openRow(page, 'นางอารีย์ สุขใจ');
  await click(r, 'รีเซ็ตรหัสผ่าน');
  await expect(dlg(page).locator('h3')).toHaveText('ตั้งรหัสผ่านใหม่ให้ CG');
  await expect(dlg(page)).toContainText('นางอารีย์ สุขใจ · CG6911002');
  await click(dlg(page), 'ยกเลิก');
  await expect(page.locator('.mod')).toHaveCount(0);

  await click(r, 'รีเซ็ตรหัสผ่าน');
  await page.fill('#npw1', '123');
  await page.fill('#npw2', '123');
  await click(dlg(page), 'ตั้งรหัสผ่านใหม่');
  await toast(page, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัว');
  await expect(dlg(page).locator('h3')).toHaveText('ตั้งรหัสผ่านใหม่ให้ CG'); // re-opened
  await expect(page.locator('#npw1')).toHaveAttribute('type', 'password');
  await page.locator('#npws').check();
  await expect(page.locator('#npw1')).toHaveAttribute('type', 'text');
  await page.fill('#npw1', 'Aree2026');
  await page.fill('#npw2', 'Aree2025');
  await click(dlg(page), 'ตั้งรหัสผ่านใหม่');
  await toast(page, 'รหัสผ่านทั้งสองช่องไม่ตรงกัน');
  await page.fill('#npw1', 'Aree2026');
  await page.fill('#npw2', 'Aree2026');
  await click(dlg(page), 'ตั้งรหัสผ่านใหม่');
  await toast(page, 'ตั้งรหัสผ่านใหม่แล้ว');
  await expect(page.locator('.mod')).toHaveCount(0);

  await page.locator('a.out').click();
  await page.locator('.lg').waitFor();
  await formLogin(page, 'CG6911002', 'Demo#12345');
  await toast(page, 'อีเมล/รหัสผ่านไม่ถูกต้อง');
  await formLogin(page, 'CG6911002', 'Aree2026');
  await expect(page.locator('.top b')).toHaveText('นางอารีย์ สุขใจ · CG');
  await ctx.close();
});
test('new CG account: phone + initial password typed by hosp; the CG signs in right away', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
  await login(page, 'hosp');
  await nav(page, 'บัญชี CG');
  await click(body(page), 'เพิ่มบัญชี CG');
  // visible text only (the prototype's wording stays in the DOM as a hidden [data-ref] span)
  expect((await page.locator('.nt').innerText()).trim()).toBe('รหัสถัดไป: CG6911004 (CG + ปี พ.ศ. 2 หลัก + เดือน + ลำดับ 3 หลัก) CG เข้าสู่ระบบด้วยอีเมลหรือรหัส CG และรหัสผ่านเริ่มต้นนี้');
  await page.selectOption('#c1p', 'นาย');
  await page.fill('#c1', 'ทดสอบ เบอร์');
  await page.fill('#c2', 'phone@example.com');
  await page.fill('#c3', '12x');
  await click(body(page), 'สร้างบัญชี CG');
  await toast(page, 'เบอร์โทรใช้ได้เฉพาะตัวเลข เว้นวรรค - และ +');
  await page.fill('#c3', '089 111 2222');
  await click(body(page), 'สร้างบัญชี CG');
  await toast(page, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัว');
  await page.fill('#c4', 'Start123');
  await click(body(page), 'สร้างบัญชี CG');
  await expect(dlg(page).locator('h3')).toHaveText('ยืนยันสร้างบัญชี CG ไหม?');
  const dtext = await dlg(page).innerText();
  expect(dtext).toContain('อีเมล (ใช้เข้าสู่ระบบ)');
  expect(dtext).not.toContain('ส่งลิงก์');
  await expect(dlg(page)).toContainText('089 111 2222');
  await expect(dlg(page)).toContainText('ตั้งแล้ว 8 ตัว');
  await expect(dlg(page)).not.toContainText('Start123'); // never displayed
  await click(dlg(page), 'ยืนยันสร้างบัญชี');
  await toast(page, 'สร้างบัญชี CG6911004 แล้ว CG เข้าสู่ระบบได้ทันที');
  await expect(page.locator('.top > span').first()).toHaveText('บัญชี CG');
  const r = await openRow(page, 'นายทดสอบ เบอร์');
  await expect(r.locator('.dd')).toContainText('เบอร์โทร: 089 111 2222');

  await page.locator('a.out').click();
  await page.locator('.lg').waitFor();
  await formLogin(page, 'CG6911004', 'Start123');
  await expect(page.locator('.top b')).toHaveText('นายทดสอบ เบอร์ · CG');
  await ctx.close();
});