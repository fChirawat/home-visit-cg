import { expect, test } from '@playwright/test';
import { both, click, login, logout, start, toast, top, txt } from './driver';

both('login (3 roles) / logout, role card + top-right name', async (page, _t, log) => {
  for (const role of ['admin', 'hosp', 'cg']) {
    await login(page, role);
    log(await txt(page.locator('aside.sb')));
    log(await txt(page.locator('.top')));
    await logout(page);
  }
  log(await txt(page.locator('#app')));
});

both('font-size buttons ก / ก+ / ก++', async (page, _t, log) => {
  await login(page, 'hosp');
  for (const [label, px] of [
    ['ตัวอักษรใหญ่', '20px'],
    ['ตัวอักษรใหญ่มาก', '23px'],
    ['ตัวอักษรปกติ', '17px'],
  ]) {
    await page.getByRole('button', { name: label, exact: true }).click();
    const v = await page.evaluate(() => document.body.style.getPropertyValue('--fs'));
    expect(v).toBe(px);
    log(label + '=' + v);
  }
});

// App-only (§14.1 real authentication): wrong credentials, e-mail login, CG-code login
test('real login: wrong password toast, e-mail and CG code sign-in', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app');
  await page.fill('#l1', 'wiang@example.com');
  await page.fill('#l2', 'wrong');
  await page.press('#l2', 'Enter');
  await toast(page, 'อีเมล/รหัสผ่านไม่ถูกต้อง');
  await page.fill('#l2', 'Demo#12345');
  await page.press('#l2', 'Enter');
  await expect(top(page)).toHaveText('หน้าหลัก');
  await expect(page.locator('.top b')).toHaveText('รพ.สต. บ้านเวียง');
  await page.locator('a.out').click();
  await page.locator('.lg').waitFor();
  await page.fill('#l1', 'CG6911001');
  await page.fill('#l2', 'Demo#12345');
  await page.press('#l2', 'Enter');
  await expect(page.locator('.top b')).toHaveText('นางสาวสายใจ ใจดี · CG');
  expect(new URL(page.url()).pathname).toBe('/cg');
  await ctx.close();
});

test('middleware: unauthenticated -> /login, wrong role -> own home', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app');
  await page.goto('/hosp/patients');
  expect(new URL(page.url()).pathname).toBe('/login');
  await login(page, 'cg');
  await page.goto('/hosp');
  expect(new URL(page.url()).pathname).toBe('/cg');
  await page.goto('/admin');
  expect(new URL(page.url()).pathname).toBe('/cg');
  await click(page, 'ตัวอักษรปกติ');
  await ctx.close();
});
