// Owner-requested notification bell (not in the prototype). Memory backend, today = 2026-12-01 (fixed clock).
// Badge = unread count. Opening the panel does not mark anything read; opening an item (or its visit page
// from anywhere) does, and so does "อ่านทั้งหมด". Read state lives on the server → same on every device.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { FIXED } from '../helpers';
import { login, start, toast } from '../e2e/driver';

const X = { extras: true }; // keep the owner-requested additions visible (e2e/parity hide them)

const bell = (p: Page) => p.locator('.top .bell');
const badge = (p: Page) => p.locator('.top .bell .bdg');
const count = async (p: Page) => ((await badge(p).count()) ? Number((await badge(p).innerText()).replace('9+', '10')) : 0);

/** A second browser (own cookies + storage) on the same server, WITHOUT re-seeding the data. */
async function device(browser: Browser, baseURL: string) {
  const ctx = await browser.newContext({ baseURL, timezoneId: 'Asia/Bangkok', locale: 'th-TH', viewport: { width: 1100, height: 900 } });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(FIXED));
  await page.goto('/login');
  await page.locator('.lg').waitFor();
  return { ctx, page };
}

test('hosp: opening the bell keeps the count; opening an item reads only that one (on every device)', async ({ browser, baseURL }) => {
  const a = await start(browser, baseURL!, 'app', 1100, X); // re-seeds: nobody has read anything
  await login(a.page, 'hosp');
  await expect(badge(a.page)).toBeVisible();
  const n = await count(a.page);
  expect(n).toBeGreaterThan(1);
  expect(n).toBeLessThanOrEqual(9); // seed: exact numbers below

  const b = await device(browser, baseURL!);
  await login(b.page, 'hosp');
  await expect(badge(b.page)).toHaveText(String(n));

  // open: count unchanged, header shows it, unread items highlighted
  await bell(a.page).click();
  const panel = a.page.locator('.bpn');
  await expect(panel.locator('.bph span')).toHaveText(`การแจ้งเตือน (ยังไม่อ่าน ${n})`);
  await expect(panel.locator('.bit.un')).toHaveCount(n);
  await expect(panel.locator('.bit').first()).toContainText('บันทึกผลการเยี่ยม · โดย CG: ');
  await a.page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(badge(a.page)).toHaveText(String(n)); // still unread after just looking

  // open one item -> visit page, count - 1 here and on device B
  await bell(a.page).click();
  const first = panel.locator('.bit.un').first();
  const name = (await first.locator('b').innerText()).trim();
  await first.click();
  await expect(a.page).toHaveURL(/\/hosp\/visits\//);
  await expect(a.page.locator('.top span').first()).toHaveText('รายละเอียดบันทึก');
  await expect(a.page.locator('.body')).toContainText(name);
  await expect(badge(a.page)).toHaveText(String(n - 1));
  await a.page.waitForTimeout(500); // let the mark-read action finish
  await b.page.reload(); // (on Supabase, Realtime reloads the other device by itself)
  await expect(badge(b.page)).toHaveText(String(n - 1));

  // "อ่านทั้งหมด" clears everything, everywhere
  await bell(a.page).click();
  await panel.locator('.bpr').click();
  await expect(badge(a.page)).toHaveCount(0);
  await expect(panel.locator('.bit.un')).toHaveCount(0);
  await expect(panel.locator('.bph span')).toHaveText('การแจ้งเตือน');
  await expect(panel.locator('.bpr')).toHaveCount(0);
  await a.page.waitForTimeout(500);
  await b.page.reload();
  await expect(bell(b.page)).toBeVisible();
  await expect(badge(b.page)).toHaveCount(0);
  await a.page.locator('.body').click({ position: { x: 5, y: 5 } });
  await expect(panel).toHaveCount(0);
  await a.ctx.close();
  await b.ctx.close();
});

// Owner request: a visit the รพ.สต. records itself also notifies the รพ.สต. account — per account, not per
// device: new on every device of the account, and read everywhere once read on one.
test('hosp: own (รพ.สต.-recorded) visit notifies the account (all its devices)', async ({ browser, baseURL }) => {
  const a = await start(browser, baseURL!, 'app', 1100, X);
  await login(a.page, 'hosp');
  const b = await device(browser, baseURL!);
  await login(b.page, 'hosp');
  const n = await count(a.page);
  await expect(badge(b.page)).toHaveText(String(n));

  // device A: make นายคำปัน สุขใจ รพ.สต.-cared and record today's evening round
  await a.page.locator('nav a', { hasText: 'ข้อมูลผู้ป่วย' }).click();
  await a.page.locator('button.li', { hasText: 'นายคำปัน สุขใจ' }).click();
  await a.page.locator('.body').getByRole('button', { name: 'เปลี่ยนผู้ดูแล', exact: true }).click();
  const dlg = a.page.locator('.mod .dlg').last();
  await dlg.locator('label.row', { hasText: 'รพ.สต. (ดูแลเอง)' }).locator('input').check();
  await a.page.locator('#cmb').click();
  await toast(a.page, 'บันทึกผู้ดูแลแล้ว');
  await a.page.locator('.body .hd').first().getByRole('button', { name: /^บันทึกการเยี่ยม · รอบ/ }).click();
  // the form goes one step at a time: header (type of visit) first, then the topic
  await a.page.locator('.vhd input[type=radio][value="ผู้สูงอายุติดบ้าน"]').check();
  await a.page.locator('.rsb').getByRole('button', { name: 'ถัดไป', exact: true }).click();
  for (const [id, v] of [
    ['#f_0_0', '130'],
    ['#f_0_1', '85'],
    ['#f_0_2', '70'],
    ['#f_0_3', '36.4'],
  ])
    await a.page.fill(id, v);
  await a.page.locator('#bsend').click();
  await a.page.locator('.mod .dlg').last().getByRole('button', { name: 'ยืนยันส่ง', exact: true }).click();
  await toast(a.page, 'ส่งผลการเยี่ยมเรียบร้อย');

  // per account: new on BOTH devices (the sending one too)
  await expect(badge(a.page)).toHaveText(String(n + 1));
  await b.page.reload();
  await expect(badge(b.page)).toHaveText(String(n + 1));
  await bell(b.page).click();
  const there = b.page.locator('.bpn .bit.un', { hasText: 'นายคำปัน สุขใจ' }).first();
  await expect(there).toContainText('บันทึกผลการเยี่ยม · โดย รพ.สต. บ้านเวียง');

  // read on device B -> read for the account, so device A clears too
  await there.click();
  await expect(b.page).toHaveURL(/\/hosp\/visits\//);
  await expect(badge(b.page)).toHaveText(String(n));
  await b.page.waitForTimeout(500);
  await a.page.reload();
  await expect(badge(a.page)).toHaveText(String(n));
  await a.ctx.close();
  await b.ctx.close();
});

test('hosp: viewing a visit via "ดูบันทึก" outside the bell also marks it read', async ({ browser, baseURL }) => {
  const a = await start(browser, baseURL!, 'app', 1100, X);
  await login(a.page, 'hosp');
  const n = await count(a.page);
  // the hosp home "บันทึกล่าสุด" card links to the newest visits
  const link = a.page.locator('.body').getByText('ดูบันทึก', { exact: true }).first();
  await link.click();
  await expect(a.page).toHaveURL(/\/hosp\/visits\//);
  const id = new URL(a.page.url()).pathname.split('/').pop()!;
  await bell(a.page).click();
  const wasListed = await a.page.locator('.bpn .bit').count();
  expect(wasListed).toBeGreaterThan(0);
  // the first 'ดูบันทึก' on the hosp home is a visit recorded by a CG -> a notification -> now read
  const after = await count(a.page);
  expect(after).toBe(n - 1);
  await a.page.keyboard.press('Escape');
  await a.page.goto('/hosp/visits/' + id);
  await expect(a.page.locator('.top span').first()).toHaveText('รายละเอียดบันทึก');
  await expect.poll(() => count(a.page)).toBe(after); // viewing again changes nothing
  await a.ctx.close();
});

// After "อ่านทั้งหมด" a NEW visit must raise the badge again (also with visits dated later than now).
test('hosp: a visit a CG sends after everything was read raises the badge again', async ({ browser, baseURL }) => {
  const h = await start(browser, baseURL!, 'app', 1100, X);
  await login(h.page, 'hosp');
  await bell(h.page).click();
  await h.page.locator('.bpn .bpr').click();
  await h.page.keyboard.press('Escape');
  await expect(badge(h.page)).toHaveCount(0);
  await h.page.waitForTimeout(500);

  const c = await device(browser, baseURL!);
  await login(c.page, 'cg');
  await c.page.goto('/cg/record/PT001');
  // owner: the form goes one step at a time (header first) — fill each step, then ถัดไป, up to the send button
  const nx = c.page.locator('.rsb').getByRole('button', { name: 'ถัดไป', exact: true });
  await expect(nx).toBeVisible();
  while (await nx.isVisible()) {
    await nx.click();
    for (const inp of await c.page
      .locator('.body fieldset[data-rs="on"] input:not([type=checkbox]):not([type=file]):not([type=radio])')
      .all())
      await inp.fill('36');
  }
  await expect(c.page.locator('#bsend')).toBeVisible();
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

test('cg: "วันนี้มีนัดเยี่ยม" on top (rounds per patient), read on click → home; stays read on another device', async ({
  browser,
  baseURL,
}) => {
  const a = await start(browser, baseURL!, 'app', 1100, X);
  await login(a.page, 'cg'); // saijai: PT001 + PT003 (ช,ย) scheduled today in the seed
  await expect(badge(a.page)).toHaveText('1');
  await bell(a.page).click();
  const first = a.page.locator('.bpn .bit').first();
  await expect(first).toHaveClass(/un/);
  await expect(first.locator('b')).toHaveText('วันนี้มีนัดเยี่ยม 2 ราย');
  await expect(first.locator('span')).toHaveText('นางสมพร ใจดี (เช้า, เย็น) · นางบัวคำ แสงดี (เช้า, เย็น)');
  await expect(first.locator('small')).toHaveText('วันนี้');
  await a.page.goto('/cg/tasks');
  await bell(a.page).click();
  await a.page.locator('.bpn .bit').first().click();
  await expect(a.page).toHaveURL(/\/cg$/);
  await expect(badge(a.page)).toHaveCount(0);
  await a.page.waitForTimeout(500);
  const b = await device(browser, baseURL!);
  await login(b.page, 'cg');
  await expect(bell(b.page)).toBeVisible();
  await expect(badge(b.page)).toHaveCount(0);
  await a.ctx.close();
  await b.ctx.close();
});

test('cg: assigned a patient → "ได้รับมอบหมายให้ดูแลผู้ป่วย"; read when its page is opened', async ({ browser, baseURL }) => {
  const h = await start(browser, baseURL!, 'app', 1100, X);
  await login(h.page, 'hosp');
  // PT002 belongs to CG6911002 → give it to CG6911001 (นางสาวสายใจ ใจดี) with the patient-page dialog
  await h.page.goto('/hosp/patients/PT002');
  await h.page.getByRole('button', { name: 'เปลี่ยนผู้ดูแล', exact: true }).click();
  await h.page.locator('.dlg label', { hasText: 'นางสาวสายใจ ใจดี' }).click();
  await h.page.locator('#cmb').click();
  await toast(h.page, 'บันทึกผู้ดูแลแล้ว');
  await h.ctx.close();

  const c = await device(browser, baseURL!);
  await login(c.page, 'cg');
  await expect(badge(c.page)).toHaveText('2'); // today's appointments + the assignment (the previous CG's old visits are not news)
  await bell(c.page).click();
  const it = c.page.locator('.bpn .bit', { hasText: 'ได้รับมอบหมายให้ดูแลผู้ป่วย' });
  await expect(it).toHaveCount(1);
  await expect(it.locator('b')).toHaveText('นายคำปัน สุขใจ');
  await expect(it.locator('span')).toHaveText('ได้รับมอบหมายให้ดูแลผู้ป่วย · โดย รพ.สต. บ้านเวียง');
  await expect(it).toHaveClass(/un/);
  await c.page.keyboard.press('Escape');
  // opening the patient from the task list (not from the bell) reads it too
  await c.page.goto('/cg/patients/PT002');
  await expect(badge(c.page)).toHaveText('1');
  await c.ctx.close();
});

test('cg: a topic of my patient deleted by รพ.สต. → "นัดเยี่ยมมีการเปลี่ยนแปลง"; read when its page is opened', async ({
  browser,
  baseURL,
}) => {
  const h = await start(browser, baseURL!, 'app', 1100, X);
  await login(h.page, 'hosp');
  await h.page.goto('/hosp/patients/PT001'); // saijai's patient, 2 topics
  await h.page.locator('.body').getByRole('button', { name: 'ลบ', exact: true }).last().click();
  await h.page.locator('.dlg').getByRole('button', { name: 'ยืนยันลบหัวข้อ', exact: true }).click();
  await toast(h.page, 'ลบหัวข้อแล้ว');
  await h.ctx.close();

  const c = await device(browser, baseURL!);
  await login(c.page, 'cg');
  await expect(badge(c.page)).toHaveText('2'); // today's appointments + the change
  await bell(c.page).click();
  const it = c.page.locator('.bpn .bit', { hasText: 'นัดเยี่ยมมีการเปลี่ยนแปลง' });
  await expect(it).toHaveCount(1);
  await expect(it.locator('b')).toHaveText('นางสมพร ใจดี');
  await expect(it.locator('span')).toHaveText('นัดเยี่ยมมีการเปลี่ยนแปลง (หัวข้อหรือวันตรวจ) · โดย รพ.สต. บ้านเวียง');
  await it.click();
  await expect(c.page).toHaveURL(/\/cg\/patients\/PT001$/);
  await expect(badge(c.page)).toHaveText('1');
  await c.ctx.close();
});

test('cg: bell present, own records are not notified; admin has no bell', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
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
