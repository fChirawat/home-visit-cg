// Owner-requested input behaviour: number fields accept numbers only; "แสดงรหัสผ่าน" stays as set while typing.
import { expect, test } from '@playwright/test';
import { body, click, dlg, login, nav, start } from '../e2e/driver';

const X = { extras: true };

test('record form: a number field drops letters as they are typed (Thai digits converted)', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
  await login(page, 'cg');
  await nav(page, 'งานที่ได้รับมอบหมาย');
  await page.locator('button.li', { hasText: 'นางบัวคำ แสงดี' }).click();
  await click(body(page), 'บันทึกการเยี่ยม · รอบเช้า');
  await click(body(page), 'ถัดไป'); // owner: step 1 is the header
  const f = page.locator('#f_0_0'); // ความดันตัวบน (num)
  await f.pressSequentially('1a2b0ก');
  await expect(f).toHaveValue('120');
  await f.fill('');
  await f.pressSequentially('-3.6.5x');
  await expect(f).toHaveValue('-3.65');
  await f.fill('๑๒๐');
  await expect(f).toHaveValue('120');
  await f.fill('abc');
  await expect(f).toHaveValue('');
  await ctx.close();
});

test('แสดงรหัสผ่าน: ticked before typing stays shown; clearing the text keeps it shown; untick hides', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
  await login(page, 'hosp');
  await nav(page, 'บัญชี CG');
  const r = page.locator('details.li', { hasText: 'นางอารีย์ สุขใจ' });
  await r.locator('summary').click();
  await click(r, 'รีเซ็ตรหัสผ่าน');
  await page.locator('#npws').check();
  await expect(page.locator('#npw1')).toHaveAttribute('type', 'text');
  await page.locator('#npw1').pressSequentially('Abc123');
  await page.locator('#npw2').pressSequentially('Abc123');
  await expect(page.locator('#npw1')).toHaveAttribute('type', 'text');
  await expect(page.locator('#npw2')).toHaveAttribute('type', 'text');
  await page.locator('#npw1').click();
  await page.locator('#npw1').press('End');
  for (let i = 0; i < 6; i++) await page.locator('#npw1').press('Backspace');
  await expect(page.locator('#npw1')).toHaveValue('');
  await expect(page.locator('#npw1')).toHaveAttribute('type', 'text');
  await page.locator('#npws').uncheck();
  await expect(page.locator('#npw2')).toHaveAttribute('type', 'password');
  await expect(page.locator('#npw2')).toHaveValue('Abc123'); // value kept when toggling
  await click(dlg(page), 'ยกเลิก');

  // same on เพิ่มบัญชี CG
  await click(body(page), 'เพิ่มบัญชี CG');
  await page.locator('#c4s').check();
  await page.locator('#c4').pressSequentially('Start1');
  await expect(page.locator('#c4')).toHaveAttribute('type', 'text');
  await ctx.close();
});
