// Owner-requested: (1) the patient page's caretaker dialog can take the caretaker off (with a second confirm);
// (2) หน้าหลัก รพ.สต.: today's topics under each round + "ดูสิ่งที่ต้องตรวจ" popup with the real form fields (never saved).
// Memory backend, today = 2026-12-01 (seed: PT001 นางสมพร ใจดี, saijai, topics today in เช้า + เย็น).
import { expect, test } from '@playwright/test';
import { login, start, toast } from '../e2e/driver';

const X = { extras: true };

test('patient page: "เปลี่ยนผู้ดูแล" can take the caretaker off (confirm first)', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
  await login(page, 'hosp');
  await page.goto('/hosp/patients/PT001');
  await page.getByRole('button', { name: 'เปลี่ยนผู้ดูแล', exact: true }).click();
  const d = page.locator('.dlg', { hasText: 'เลือกผู้ดูแล' });
  const no = d.locator('label.row', { hasText: 'ไม่มีผู้ดูแล (นำผู้ดูแลออก)' });
  await no.click();
  await expect(d.locator('#cmt')).toHaveText('จะนำ นางสมพร ใจดี ออกจากความดูแลของ CG: นางสาวสายใจ ใจดี (ยังไม่มีผู้ดูแล)');
  await d.getByRole('button', { name: 'นำผู้ดูแลออก', exact: true }).click();
  // second step
  const cf = page.locator('.dlg', { hasText: 'ยืนยันนำผู้ดูแลออกไหม?' });
  await expect(cf).toContainText('ผู้ดูแลเดิมCG: นางสาวสายใจ ใจดี');
  await expect(cf).toContainText('CG: นางสาวสายใจ ใจดี จะได้รับแจ้งเตือนว่าไม่ต้องดูแลผู้ป่วยนี้แล้ว');
  await cf.getByRole('button', { name: 'ยกเลิก', exact: true }).click(); // nothing changed
  await expect(page.locator('.dlg')).toHaveCount(0);
  await page.getByRole('button', { name: 'เปลี่ยนผู้ดูแล', exact: true }).click();
  await no.click();
  await d.getByRole('button', { name: 'นำผู้ดูแลออก', exact: true }).click();
  await cf.getByRole('button', { name: 'ยืนยันนำออก', exact: true }).click();
  await toast(page, 'นำผู้ดูแลของ นางสมพร ใจดี ออกแล้ว');
  // now without caretaker: button becomes "เลือกผู้ดูแล" and the remove row is not offered
  await page.getByRole('button', { name: 'เลือกผู้ดูแล', exact: true }).click();
  await expect(page.locator('.dlg label.row', { hasText: 'ไม่มีผู้ดูแล' })).toHaveCount(0);
  await ctx.close();
});

test('หน้าหลัก รพ.สต.: today\'s topics per round + "ดูสิ่งที่ต้องตรวจ" shows the form fields (not saved)', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
  await login(page, 'hosp');
  await page.goto('/hosp');
  const rows = page.locator('.cgh tr', { has: page.locator('.tdb') });
  expect(await rows.count()).toBeGreaterThan(0);
  const r0 = rows.first();
  await expect(r0.locator('.tdt')).not.toBeEmpty();
  const topics = (await r0.locator('.tdt').innerText()).trim();
  await r0.locator('.tdb').click();
  const d = page.locator('.tdc .dlg');
  await expect(d.locator('h3')).toHaveText('สิ่งที่ต้องตรวจวันนี้');
  await expect(d).toContainText('หัวข้อที่ต้องตรวจ' + topics);
  await expect(d).toContainText('ช่องที่ต้องกรอก');
  const inp = d.locator('input:not([type=checkbox]):not([type=file])').first();
  await expect(inp).toBeVisible(); // the real field, interactive
  await inp.fill('120');
  await d.getByRole('button', { name: 'ปิด', exact: true }).click();
  await expect(d).toHaveCount(0);
  // PT001 has two rounds today → round tabs; switching shows that round's topics
  await page.locator('.cgh tr', { hasText: 'นางสมพร ใจดี' }).locator('.tdb').first().click();
  await expect(d.locator('.tg')).toHaveCount(2);
  await d.locator('.tg', { hasText: 'รอบเย็น' }).click();
  await expect(d.locator('.dt').first()).toContainText('รอบเย็น');
  await d.getByRole('button', { name: 'ปิด', exact: true }).click();
  // nothing was recorded
  await expect(page.locator('.st')).toContainText('ตรวจแล้ววันนี้ (ครั้ง)');
  await ctx.close();
});

test('cg home has no "ดูสิ่งที่ต้องตรวจ" (hosp only)', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
  await login(page, 'cg');
  await expect(page.locator('.body')).toContainText('นัดเยี่ยมวันนี้');
  await expect(page.locator('.tdb')).toHaveCount(0);
  await ctx.close();
});
