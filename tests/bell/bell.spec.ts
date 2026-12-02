// Owner-requested notification bell (not in the Reference, so it runs on its own server with NOTIFY_BELL=true;
// e2e/parity keep comparing the Reference-identical mode). Memory backend, today = 2026-12-01 (fixed clock).
// Read state lives on the server (notification_reads), so it must carry over to another browser ("device").
import { expect, test, type Browser, type Page } from '@playwright/test';
import { FIXED } from '../helpers';
import { login, start, toast } from '../e2e/driver';

const bell = (p: Page) => p.locator('.top .bell');
const badge = (p: Page) => p.locator('.top .bell .bdg');

/** A second browser (own cookies + storage) on the same server, WITHOUT re-seeding the data. */
async function device(browser: Browser, baseURL: string) {
  const ctx = await browser.newContext({ baseURL, timezoneId: 'Asia/Bangkok', locale: 'th-TH', viewport: { width: 1100, height: 900 } });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(FIXED));
  await page.goto('/login');
  await page.locator('.lg').waitFor();
  return { ctx, page };
}

test('hosp: badge counts CG visits, panel lists them, opening marks read on every device, item opens the visit', async ({ browser, baseURL }) => {
  const a = await start(browser, baseURL!, 'app'); // re-seeds: nobody has read anything
  await login(a.page, 'hosp');
  await expect(badge(a.page)).toBeVisible();
  const n = Number((await badge(a.page).innerText()).replace('9+', '10'));
  expect(n).toBeGreaterThan(0);

  // a second device shows the same unread count before anything is read
  const b = await device(browser, baseURL!);
  await login(b.page, 'hosp');
  await expect(badge(b.page)).toHaveText(await badge(a.page).innerText());

  await bell(a.page).click();
  const panel = a.page.locator('.bpn');
  await expect(panel.locator('.bph')).toHaveText('การแจ้งเตือน');
  const items = panel.locator('.bit');
  if (n <= 9) await expect(panel.locator('.bit.un')).toHaveCount(n);
  await expect(items.first()).toContainText('บันทึกผลการเยี่ยม · โดย CG: ');
  for (const t of await items.allInnerTexts()) expect(t).not.toContain('โดย รพ.สต.'); // own (HOSP) records excluded
  await expect(badge(a.page)).toHaveCount(0); // opening marks everything read

  // stored on the server: a reload here AND the other device show no badge
  await a.page.keyboard.press('Escape');
  await a.page.waitForTimeout(500); // let the mark-read action finish
  await a.page.reload();
  await expect(bell(a.page)).toBeVisible();
  await expect(badge(a.page)).toHaveCount(0);
  await b.page.reload(); // (on Supabase, Realtime reloads the other device by itself)
  await expect(bell(b.page)).toBeVisible();
  await expect(badge(b.page)).toHaveCount(0);
  await b.ctx.close();

  // item opens the visit; Escape / outside click close the panel; empty state text is not shown with items
  await bell(a.page).click();
  const first = (await items.first().locator('b').innerText()).trim();
  await items.first().click();
  await expect(a.page).toHaveURL(/\/hosp\/visits\//);
  await expect(a.page.locator('.top span').first()).toHaveText('รายละเอียดบันทึก');
  await expect(a.page.locator('.body')).toContainText(first);
  await expect(panel).toHaveCount(0);
  await bell(a.page).click();
  await a.page.locator('.body').click({ position: { x: 5, y: 5 } });
  await expect(panel).toHaveCount(0);
  await a.ctx.close();
});

// After "mark all read" a NEW visit must raise the badge again (also with visits dated later than now).
test('hosp: a visit a CG sends after the bell was read raises the badge again', async ({ browser, baseURL }) => {
  const h = await start(browser, baseURL!, 'app');
  await login(h.page, 'hosp');
  await bell(h.page).click();
  await h.page.keyboard.press('Escape');
  await expect(badge(h.page)).toHaveCount(0);
  await h.page.waitForTimeout(500);

  const c = await device(browser, baseURL!);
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
