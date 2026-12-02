// Owner-requested CG phone number (not in the prototype).
import { expect, test } from '@playwright/test';
import { body, click, dlg, login, nav, start, toast } from '../e2e/driver';

const X = { extras: true }; // keep the owner-requested additions visible (e2e/parity hide them)

test('hosp: add / edit a CG phone number in บัญชี CG (validation, toast, shown in the list)', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
  await login(page, 'hosp');
  await nav(page, 'บัญชี CG');
  const row = page.locator('details.li', { hasText: 'นางสาวสายใจ ใจดี' });
  await row.locator('summary').click();
  await expect(row.locator('.dd')).toContainText('เบอร์โทร: -');
  await click(row, 'เพิ่มเบอร์โทร');
  await expect(dlg(page).locator('h3')).toHaveText('แก้ไขเบอร์โทร CG');
  await expect(dlg(page)).toContainText('นางสาวสายใจ ใจดี · CG6911001');
  await page.fill('#cgph', 'abc');
  await click(dlg(page), 'บันทึกเบอร์โทร');
  await toast(page, 'เบอร์โทรใช้ได้เฉพาะตัวเลข เว้นวรรค - และ +');
  await expect(row.locator('.dd')).toContainText('เบอร์โทร: -'); // nothing saved

  await click(row, 'เพิ่มเบอร์โทร');
  await page.fill('#cgph', '081-234-5678');
  await click(dlg(page), 'บันทึกเบอร์โทร');
  await toast(page, 'บันทึกเบอร์โทรแล้ว');
  await expect(row.locator('.dd')).toContainText('เบอร์โทร: 081-234-5678');
  await expect(row.getByRole('button', { name: 'แก้ไขเบอร์โทร', exact: true })).toBeVisible();

  // persisted on the server
  await page.reload();
  const row2 = page.locator('details.li', { hasText: 'นางสาวสายใจ ใจดี' });
  await row2.locator('summary').click();
  await expect(row2.locator('.dd')).toContainText('เบอร์โทร: 081-234-5678');
  await expect(row2.locator('input#cgph')).toHaveCount(0);
  await ctx.close();
});

test('hosp: new CG account with a phone number (confirm dialog shows it)', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
  await login(page, 'hosp');
  await nav(page, 'บัญชี CG');
  await click(body(page), 'เพิ่มบัญชี CG');
  await expect(page.locator('#c3')).toBeVisible();
  await page.selectOption('#c1p', 'นาย');
  await page.fill('#c1', 'ทดสอบ เบอร์');
  await page.fill('#c2', 'phone@example.com');
  await page.fill('#c3', '12x');
  await click(body(page), 'สร้างบัญชี CG');
  await toast(page, 'เบอร์โทรใช้ได้เฉพาะตัวเลข เว้นวรรค - และ +');
  await page.fill('#c3', '089 111 2222');
  await click(body(page), 'สร้างบัญชี CG');
  await expect(dlg(page).locator('h3')).toHaveText('ยืนยันสร้างบัญชี CG ไหม?');
  await expect(dlg(page)).toContainText('เบอร์โทร');
  await expect(dlg(page)).toContainText('089 111 2222');
  await click(dlg(page), 'ยืนยันสร้างบัญชี');
  await expect(page.locator('.top > span').first()).toHaveText('บัญชี CG');
  const row = page.locator('details.li', { hasText: 'นายทดสอบ เบอร์' });
  await row.locator('summary').click();
  await expect(row.locator('.dd')).toContainText('เบอร์โทร: 089 111 2222');
  await ctx.close();
});
