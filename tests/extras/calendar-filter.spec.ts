// Owner-requested: the calendar filter ticks several CGs / patients at once (computer + phone);
// on a phone วันนี้ and ตัวกรอง sit on one line. Memory backend, today = 2026-12-01.
import { expect, test, type Page } from '@playwright/test';
import { login, start } from '../e2e/driver';

const X = { extras: true };
const todayCount = (page: Page) => page.locator('.hcal .hdy.today em').innerText();

for (const width of [1100, 390]) {
  test(`hosp calendar: tick several CGs and patients (${width}px)`, async ({ browser, baseURL }) => {
    const { ctx, page } = await start(browser, baseURL!, 'app', width, X);
    await login(page, 'hosp');
    await page.goto('/hosp/calendar');
    const all = await todayCount(page); // '4/8 งาน'
    await page.getByRole('button', { name: /^ตัวกรอง/ }).click();
    const cg = page.locator('.hfm').nth(0);
    const pt = page.locator('.hfm').nth(1);
    // the prototype's single selects are not shown in the app
    await expect(page.locator('.hflt select').first()).toBeHidden();
    await expect(cg.locator('legend')).toHaveText('CG · ทั้งหมด');
    // no patient names until a CG is ticked
    await expect(pt.locator('label')).toHaveCount(0);
    await expect(pt).toContainText('เลือก CG ก่อน จึงจะแสดงรายชื่อผู้ป่วย');
    await cg.getByText('นางสาวสายใจ ใจดี', { exact: true }).click();
    const one = await todayCount(page);
    await cg.getByText('นางอารีย์ สุขใจ', { exact: true }).click();
    await expect(cg.locator('legend')).toHaveText('CG (เลือก 2)');
    const two = await todayCount(page);
    expect(one).not.toBe(all);
    expect(two).not.toBe(one);
    // patients offered = patients of the ticked CGs only
    const names = await pt.locator('label span').allInnerTexts();
    expect(names.sort()).toEqual(['นางบัวคำ แสงดี', 'นางสมพร ใจดี', 'นายคำปัน สุขใจ', 'นายแก้ว สุขใจ'].sort());
    await pt.getByText('นางสมพร ใจดี', { exact: true }).click();
    await pt.getByText('นายคำปัน สุขใจ', { exact: true }).click();
    await expect(pt.locator('legend')).toHaveText('ผู้ป่วย (เลือก 2)');
    await expect(page.locator('.hcal .hdy.today em')).toHaveText('2/4 งาน');
    await expect(page.getByRole('button', { name: /^ตัวกรอง \(กำลังใช้\)/ })).toBeVisible();
    // the day popup follows the filter (close the panel first: on a phone it covers the grid)
    await page.getByRole('button', { name: /^ตัวกรอง/ }).click();
    await expect(page.locator('.hfm').first()).toBeHidden();
    await page.locator('.hcal .hdy.today').click();
    await expect(page.locator('.dlg .hpp')).toHaveCount(2);
    await page.locator('.dlg').getByRole('button', { name: 'ปิด', exact: true }).click();
    // un-ticking a CG drops its ticked patients
    await page.getByRole('button', { name: /^ตัวกรอง/ }).click();
    await cg.getByText('นางอารีย์ สุขใจ', { exact: true }).click();
    await expect(pt.locator('legend')).toHaveText('ผู้ป่วย (เลือก 1)');
    // un-ticking the last CG hides the names again (and drops their ticks)
    await cg.getByText('นางสาวสายใจ ใจดี', { exact: true }).click();
    await expect(pt.locator('label')).toHaveCount(0);
    await expect(pt.locator('legend')).toHaveText('ผู้ป่วย · ทั้งหมด');
    expect(await todayCount(page)).toBe(all);
    await cg.getByText('นางอารีย์ สุขใจ', { exact: true }).click();
    await page.getByRole('button', { name: 'ล้างตัวกรอง', exact: true }).click();
    expect(await todayCount(page)).toBe(all);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await ctx.close();
  });
}

test('phone: วันนี้ and ตัวกรอง on one line', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 390, X);
  await login(page, 'hosp');
  await page.goto('/hosp/calendar');
  const a = await page.locator('.hmid').getByRole('button', { name: 'วันนี้', exact: true }).boundingBox();
  const b = await page.getByRole('button', { name: /^ตัวกรอง/ }).boundingBox();
  expect(Math.abs(a!.y - b!.y)).toBeLessThan(4);
  expect(a!.x).toBeLessThan(b!.x);
  await ctx.close();
});

test('CG calendar: tick several own patients (no CG list)', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
  await login(page, 'cg');
  await page.goto('/cg/calendar');
  await page.getByRole('button', { name: /^ตัวกรอง/ }).click();
  await expect(page.locator('.hfm')).toHaveCount(1);
  const names = await page.locator('.hfm label span').allInnerTexts();
  expect(names.sort()).toEqual(['นางบัวคำ แสงดี', 'นางสมพร ใจดี'].sort());
  await page.locator('.hfm').getByText('นางสมพร ใจดี', { exact: true }).click();
  await expect(page.locator('.hcal .hdy.today em')).toHaveText('1/2 งาน');
  await ctx.close();
});
