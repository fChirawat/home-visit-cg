// Owner-requested phone layout (src/styles/mobile.css, ≤640px): one-line top bar, menu as a bottom tab bar with every
// item visible, no sideways scrolling, นัดเยี่ยมวันนี้ as cards, dialogs as a bottom sheet. Computer layout unchanged.
import { expect, test, type Page } from '@playwright/test';
import { login, start } from '../e2e/driver';

const X = { extras: true };

async function noSideways(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
}

test('phone (390px): bottom tab bar, compact top bar, no sideways scroll', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 390, X);
  await login(page, 'hosp');
  for (const url of ['/hosp', '/hosp/cg', '/hosp/patients', '/hosp/patients/PT001', '/hosp/assign', '/hosp/calendar']) {
    await page.goto(url);
    await page.locator('.body h1').first().waitFor();
    await noSideways(page);
  }
  // every menu item is inside the screen, in one row at the bottom
  const nav = page.locator('nav');
  expect(await nav.evaluate((n) => getComputedStyle(n).position)).toBe('fixed');
  const vh = page.viewportSize()!.height;
  const boxes = await nav.locator('a').evaluateAll((as) => as.map((a) => a.getBoundingClientRect().toJSON()));
  expect(boxes).toHaveLength(5);
  for (const b of boxes) {
    expect(b.left).toBeGreaterThanOrEqual(0);
    expect(b.right).toBeLessThanOrEqual(390);
    expect(b.bottom).toBeLessThanOrEqual(vh + 1);
    expect(b.top).toBeGreaterThan(vh - 100);
  }
  // logo on one line
  const logo = await page.locator('.logo').boundingBox();
  expect(logo!.height).toBeLessThan(40);
  // tab bar navigates
  await nav.getByText('ข้อมูลผู้ป่วย', { exact: true }).click();
  await expect(page).toHaveURL(/\/hosp\/patients$/);
  await expect(nav.locator('a.on')).toHaveText('ข้อมูลผู้ป่วย');
  await ctx.close();
});

test('phone: นัดเยี่ยมวันนี้ rows are cards (no header row) and dialogs open as a full-width sheet', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 390, X);
  await login(page, 'hosp');
  await page.goto('/hosp');
  await page.locator('.hpg').first().waitFor();
  await expect(page.locator('.hpg tr:has(th)').first()).toBeHidden();
  expect(
    await page
      .locator('.hpg tr')
      .nth(1)
      .evaluate((r) => getComputedStyle(r).display),
  ).toBe('grid');
  await noSideways(page);
  await page.goto('/hosp/patients/PT001');
  await page.getByRole('button', { name: 'เปลี่ยนผู้ดูแล', exact: true }).click();
  const d = await page.locator('.dlg', { hasText: 'เลือกผู้ดูแล' }).boundingBox();
  expect(d!.width).toBeGreaterThanOrEqual(389);
  expect(Math.round(d!.y + d!.height)).toBeGreaterThanOrEqual(899);
  await ctx.close();
});

test('phone: ปฏิทิน shows the month grid like a computer; tapping a day opens its list', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 390, X);
  await login(page, 'hosp');
  await page.goto('/hosp/calendar');
  await expect(page.locator('.hcal')).toBeVisible();
  await expect(page.locator('.hag')).toBeHidden();
  await expect(page.locator('.hcal .hdy')).toHaveCount(31);
  // 7 columns inside the screen
  const xs = await page.locator('.hcal .hdy').evaluateAll((bs) => bs.slice(0, 14).map((b) => b.getBoundingClientRect().right));
  for (const x of xs) expect(x).toBeLessThanOrEqual(390);
  await noSideways(page);
  await page.locator('.hcal .hdy.today').click();
  await expect(page.locator('.dlg h3')).toHaveText('วันที่ 1 ธันวาคม 2569');
  await ctx.close();
});

test('computer (1100px): sidebar menu stays as before', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
  await login(page, 'hosp');
  expect(await page.locator('nav').evaluate((n) => getComputedStyle(n).position)).toBe('static');
  await expect(page.locator('.top > span').first()).toBeVisible();
  await ctx.close();
});
