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
    const kind = page.locator('.hfk');
    const list = page.locator('.hfm');
    // the prototype's single selects are not shown in the app
    await expect(page.locator('.hflt select').first()).toBeHidden();
    // first choose what to filter by: no names yet
    await expect(kind).toContainText('กรองตาม');
    await expect(list).toHaveCount(0);
    // CG → only the CG list
    await kind.getByRole('button', { name: 'CG', exact: true }).click();
    await expect(list).toHaveCount(1);
    await expect(list.locator('legend')).toHaveText('CG · ทั้งหมด');
    // typing a name narrows the list (typed key by key: the box keeps focus)
    const q = list.locator('input.hfq');
    await q.pressSequentially('อารีย์');
    await expect(list.locator('label')).toHaveCount(1);
    await expect(list.locator('label')).toHaveText('นางอารีย์ สุขใจ');
    await q.pressSequentially('xyz');
    await expect(list).toContainText('ไม่พบรายชื่อ');
    await q.fill('');
    expect(await list.locator('label').count()).toBeGreaterThan(1);
    await list.getByText('นางสาวสายใจ ใจดี', { exact: true }).click();
    const one = await todayCount(page);
    await list.getByText('นางอารีย์ สุขใจ', { exact: true }).click();
    await expect(list.locator('legend')).toHaveText('CG (เลือก 2)');
    const two = await todayCount(page);
    expect(one).not.toBe(all);
    expect(two).not.toBe(one);
    // ผู้ป่วย → only the patient list (every patient); the CG ticks are dropped
    await kind.getByRole('button', { name: 'ผู้ป่วย', exact: true }).click();
    await expect(list).toHaveCount(1);
    await expect(list.locator('legend')).toHaveText('ผู้ป่วย · ทั้งหมด');
    expect(await todayCount(page)).toBe(all);
    const pt = list;
    const names = await pt.locator('label span').allInnerTexts();
    expect(names).toEqual(expect.arrayContaining(['นางบัวคำ แสงดี', 'นางสมพร ใจดี', 'นายคำปัน สุขใจ', 'นายแก้ว สุขใจ']));
    await pt.getByText('นางสมพร ใจดี', { exact: true }).click();
    // search keeps earlier ticks that are out of view
    await pt.locator('input.hfq').pressSequentially('คำปัน');
    await expect(pt.locator('label')).toHaveCount(1);
    await pt.getByText('นายคำปัน สุขใจ', { exact: true }).click();
    await expect(pt.locator('legend')).toHaveText('ผู้ป่วย (เลือก 2)');
    // ticked names show on top as chips (even the one hidden by the search); × takes one off
    await expect(pt.locator('.hfc')).toHaveText(['นางสมพร ใจดี×', 'นายคำปัน สุขใจ×']);
    await pt.getByRole('button', { name: 'เอา นางสมพร ใจดี ออก' }).click();
    await expect(pt.locator('legend')).toHaveText('ผู้ป่วย (เลือก 1)');
    await expect(pt.locator('.hfc')).toHaveText(['นายคำปัน สุขใจ×']);
    await pt.locator('input.hfq').fill('');
    await pt.getByText('นางสมพร ใจดี', { exact: true }).click();
    await expect(pt.locator('legend')).toHaveText('ผู้ป่วย (เลือก 2)');
    await expect(page.locator('.hcal .hdy.today em')).toHaveText('2/4 งาน');
    await expect(page.getByRole('button', { name: /^ตัวกรอง \(กำลังใช้\)/ })).toBeVisible();
    // the day popup follows the filter (close the panel first: on a phone it covers the grid)
    await page.getByRole('button', { name: /^ตัวกรอง/ }).click();
    await expect(page.locator('.hfm').first()).toBeHidden();
    await page.locator('.hcal .hdy.today').click();
    await expect(page.locator('.dlg .hpp')).toHaveCount(2);
    await page.locator('.dlg').getByRole('button', { name: 'ปิด', exact: true }).click();
    // reopening shows the kind in use; ล้างตัวกรอง resets to the CG / ผู้ป่วย choice
    await page.getByRole('button', { name: /^ตัวกรอง/ }).click();
    await expect(pt.locator('legend')).toHaveText('ผู้ป่วย (เลือก 2)');
    await page.getByRole('button', { name: 'ล้างตัวกรอง', exact: true }).click();
    expect(await todayCount(page)).toBe(all);
    await expect(list).toHaveCount(0);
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
  await expect(page.locator('.hfk')).toHaveCount(0);
  await expect(page.locator('.hfm')).toHaveCount(1);
  const names = await page.locator('.hfm label span').allInnerTexts();
  expect(names.sort()).toEqual(['นางบัวคำ แสงดี', 'นางสมพร ใจดี'].sort());
  await page.locator('.hfm').getByText('นางสมพร ใจดี', { exact: true }).click();
  await expect(page.locator('.hcal .hdy.today em')).toHaveText('1/2 งาน');
  await ctx.close();
});
