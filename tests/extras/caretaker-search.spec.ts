// Owner-requested: type a name / CG code to narrow the caretaker list on มอบหมายงาน (step 2 เลือกผู้ดูแล)
// and in the patient page's เลือกผู้ดูแล dialog. Memory backend (seed: PT001 นางสมพร ใจดี → saijai).
import { expect, test } from '@playwright/test';
import { login, start } from '../e2e/driver';

const X = { extras: true };

for (const width of [1100, 390]) {
  test(`มอบหมายงาน step 2: type to find the caretaker (${width}px)`, async ({ browser, baseURL }) => {
    const { ctx, page } = await start(browser, baseURL!, 'app', width, X);
    await login(page, 'hosp');
    await page.goto('/hosp/assign');
    await page.locator('.card label.row').first().click();
    await page.getByRole('button', { name: 'ถัดไป', exact: true }).click();
    const rows = page.locator('.card label.row');
    const all = await rows.count();
    expect(all).toBeGreaterThan(2);
    const q = page.getByRole('searchbox', { name: 'พิมพ์ชื่อหรือรหัส CG' });
    await q.pressSequentially('อารีย์'); // key by key: the box keeps focus
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('นางอารีย์ สุขใจ');
    // by CG code
    await q.fill('CG6911001');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('นางสาวสายใจ ใจดี');
    await rows.first().click();
    // the chosen one stays visible whatever is typed
    await q.fill('zzz');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('นางสาวสายใจ ใจดี');
    await q.fill('ใครก็ไม่รู้');
    await expect(rows).toHaveCount(1);
    await q.fill('');
    await expect(rows).toHaveCount(all);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await ctx.close();
  });
}

for (const width of [1100, 390]) {
  test(`มอบหมายงาน step 1: type to find patients (${width}px)`, async ({ browser, baseURL }) => {
    const { ctx, page } = await start(browser, baseURL!, 'app', width, X);
    await login(page, 'hosp');
    await page.goto('/hosp/assign');
    const rows = page.locator('.card label.row');
    const all = await rows.count();
    const q = page.getByRole('searchbox', { name: 'พิมพ์ชื่อหรือรหัสผู้ป่วย' });
    await q.pressSequentially('สมพร'); // key by key: the box keeps focus
    await expect(rows).toHaveCount(1);
    await rows.first().click();
    // by patient code; the earlier tick (now hidden) stays ticked and is listed
    await q.fill('PT002');
    await expect(rows).toHaveCount(1);
    await rows.first().click();
    await expect(page.locator('.aps')).toHaveText(/^เลือกแล้ว 2 คน: นางสมพร ใจดี, /);
    await q.fill('zzz');
    await expect(rows).toHaveCount(0);
    await expect(page.locator('.card')).toContainText('ไม่พบรายชื่อ');
    await q.fill('');
    await expect(rows).toHaveCount(all);
    await expect(page.locator('.card label.row.sel')).toHaveCount(2);
    await page.getByRole('button', { name: 'ถัดไป', exact: true }).click();
    await expect(page.locator('.sm').first()).toContainText('นางสมพร ใจดี');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await ctx.close();
  });
}

test('มอบหมายงาน step 2: nothing matches → ไม่พบรายชื่อ', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
  await login(page, 'hosp');
  await page.goto('/hosp/assign');
  await page.locator('.card label.row').first().click();
  await page.getByRole('button', { name: 'ถัดไป', exact: true }).click();
  await page.getByRole('searchbox', { name: 'พิมพ์ชื่อหรือรหัส CG' }).fill('zzz');
  await expect(page.locator('.card label.row')).toHaveCount(0);
  await expect(page.locator('.card')).toContainText('ไม่พบรายชื่อ');
  await ctx.close();
});

test('patient page เลือกผู้ดูแล dialog: type to find the caretaker', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
  await login(page, 'hosp');
  await page.goto('/hosp/patients/PT001');
  await page.getByRole('button', { name: 'เปลี่ยนผู้ดูแล', exact: true }).click();
  const d = page.locator('.dlg', { hasText: 'เลือกผู้ดูแล' });
  const rows = d.locator('label.row:not(.cmno)');
  const all = await rows.count();
  const q = d.getByRole('searchbox', { name: 'พิมพ์ชื่อหรือรหัส CG' });
  await q.pressSequentially('อารีย์');
  // the current caretaker stays listed + the match
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toContainText('นางอารีย์ สุขใจ');
  await rows.nth(1).click();
  await expect(d.locator('#cmt')).toHaveText('จะเปลี่ยนผู้ดูแลของ นางสมพร ใจดี จาก นางสาวสายใจ ใจดี เป็น นางอารีย์ สุขใจ');
  await expect(q).toHaveValue('อารีย์'); // the typed text survives picking
  await q.fill('');
  await expect(rows).toHaveCount(all);
  await d.getByRole('button', { name: 'ยกเลิก', exact: true }).click();
  await ctx.close();
});
