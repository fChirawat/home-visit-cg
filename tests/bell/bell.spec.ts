// Owner-requested notification bell (not in the Reference, so it runs on its own server with NOTIFY_BELL=true;
// e2e/parity keep comparing the Reference-identical mode). Memory backend, today = 2026-12-01.
import { expect, test } from '@playwright/test';
import { login, start, toast } from '../e2e/driver';

const bell = (p: import('@playwright/test').Page) => p.locator('.top .bell');
const badge = (p: import('@playwright/test').Page) => p.locator('.top .bell .bdg');

test('hosp: badge counts visits recorded by CGs, panel lists them, opening marks read, item opens the visit', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app');
  // nothing seen yet in this browser (otherwise the default is "start of today"); set on the login page,
  // because logging in is a client-side navigation (no new document for an init script)
  await page.evaluate(() => localStorage.setItem('hvcg-bell-seen:hosp:HC001', JSON.stringify({ b: 1, ids: [] })));
  await login(page, 'hosp');
  await expect(bell(page)).toBeVisible();
  await expect(badge(page)).toBeVisible();
  const n = Number((await badge(page).innerText()).replace('9+', '10'));
  expect(n).toBeGreaterThan(0);

  await bell(page).click();
  const panel = page.locator('.bpn');
  await expect(panel.locator('.bph')).toHaveText('การแจ้งเตือน');
  const items = panel.locator('.bit');
  if (n <= 9) expect(await items.count()).toBe(n);
  else expect(await items.count()).toBeGreaterThanOrEqual(10);
  await expect(items.first()).toContainText('บันทึกผลการเยี่ยม · โดย CG: ');
  await expect(panel.locator('.bit.un')).toHaveCount(await items.count()); // all were unread when opened
  await expect(badge(page)).toHaveCount(0); // opening marks everything read
  for (const t of await items.allInnerTexts()) expect(t).not.toContain('โดย รพ.สต.'); // own (HOSP) records excluded

  const first = (await items.first().locator('b').innerText()).trim();
  await items.first().click();
  await expect(page).toHaveURL(/\/hosp\/visits\//);
  await expect(page.locator('.top span').first()).toHaveText('รายละเอียดบันทึก');
  await expect(page.locator('.body')).toContainText(first);
  await expect(panel).toHaveCount(0);

  await page.reload();
  await expect(bell(page)).toBeVisible();
  await expect(badge(page)).toHaveCount(0); // read state survives a reload

  // Escape / outside click close the panel; empty state text
  await bell(page).click();
  await expect(panel).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await bell(page).click();
  await page.locator('.body').click({ position: { x: 5, y: 5 } });
  await expect(panel).toHaveCount(0);
  await ctx.close();
});

// Regression: after "mark all read" a NEW visit must still raise the badge, even though the data contains
// visits dated later than now (a "seen up to newest time" mark used to swallow it).
test('hosp: a visit a CG sends after the bell was read raises the badge again', async ({ browser, baseURL }) => {
  const h = await start(browser, baseURL!, 'app');
  await h.page.evaluate(() => localStorage.setItem('hvcg-bell-seen:hosp:HC001', JSON.stringify({ b: 1, ids: [] })));
  await login(h.page, 'hosp');
  await bell(h.page).click();
  await h.page.keyboard.press('Escape');
  await expect(badge(h.page)).toHaveCount(0);

  const c = await start(browser, baseURL!, 'app'); // (re-seeds the store: same data the hosp page already shows)
  await login(c.page, 'cg');
  await c.page.goto('/cg/record/PT001');
  await expect(c.page.locator('#bsend')).toBeVisible();
  for (const inp of await c.page.locator('.body fieldset input:not([type=checkbox]):not([type=file]):not([type=radio])').all()) await inp.fill('36');
  await c.page.getByRole('button', { name: 'บันทึก (ยังไม่ส่ง)', exact: true }).click();
  await c.page.locator('#bsend').click();
  await c.page.locator('.dlg').getByRole('button', { name: 'ยืนยันส่ง', exact: true }).click();
  await toast(c.page, 'ส่งผลการเยี่ยมเรียบร้อย');
  await c.ctx.close();

  await h.page.reload(); // memory backend has no Realtime; on Supabase the reload happens by itself
  await expect(badge(h.page)).toHaveText('1');
  await bell(h.page).click();
  await expect(h.page.locator('.bpn .bit.un')).toHaveCount(1);
  await expect(h.page.locator('.bpn .bit').first()).toContainText('นางสมพร ใจดี');
  await expect(h.page.locator('.bpn .bit').first()).toContainText('โดย CG: นางสาวสายใจ ใจดี');
  await h.ctx.close();
});

test('cg: bell present, own records are not notified; admin has no bell', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app');
  await page.evaluate(() => localStorage.setItem('hvcg-bell-seen:cg:CG6911001', JSON.stringify({ b: 1, ids: [] })));
  await login(page, 'cg');
  await expect(bell(page)).toBeVisible();
  await bell(page).click();
  const panel = page.locator('.bpn');
  await expect(panel).toBeVisible();
  for (const t of await panel.locator('.bit').allInnerTexts()) expect(t).not.toContain('นางสาวสายใจ ใจดี');
  if ((await panel.locator('.bit').count()) === 0) await expect(panel.locator('.bpe')).toHaveText('ยังไม่มีการแจ้งเตือน');
  await page.keyboard.press('Escape');
  await page.locator('a.out').click();
  await page.locator('.lg').waitFor();
  await login(page, 'admin');
  await expect(bell(page)).toHaveCount(0);
  await ctx.close();
});
