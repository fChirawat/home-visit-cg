// Owner request (2026-12-15): rounds that were not visited — report (typed confirm), late record (24-hour wheels),
// the 3-day window, unlock requests, calendar colours, bell. Memory backend, today = 1 ธ.ค. 2569;
// PT003 นางบัวคำ แสงดี (CG saijai) gets appointments 1, 2 and 5 days ago through /api/test/past.
import { expect, test, type Page } from '@playwright/test';
import { body, click, dlg, login, logout, start, toast, top } from '../e2e/driver';

const past = (page: Page, code: string, back: number[]) => page.request.post('/api/test/past', { data: { code, back } });

async function report(page: Page, why: string) {
  const D = dlg(page);
  await expect(D.locator('h3')).toHaveText('แจ้งไม่ได้ตรวจ');
  await D.getByLabel(why, { exact: true }).check();
  await click(D, 'ถัดไป');
  await expect(D.locator('h3')).toHaveText('ยืนยันแจ้งไม่ได้ตรวจไหม?');
  const ok = D.getByRole('button', { name: 'ยืนยันแจ้ง', exact: true });
  await expect(ok).toBeDisabled();
  await D.locator('input[type=text]').fill('ยืนยัน');
  await expect(ok).toBeDisabled();
  await D.locator('input[type=text]').fill('ยืนยันแจ้ง');
  await expect(ok).toBeEnabled();
  await ok.click();
  await toast(page, 'แจ้งไม่ได้ตรวจแล้ว');
}

test('missed rounds: report, late record, unlock, calendar, bell', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, { extras: true });
  expect((await past(page, 'PT003', [1, 2, 5])).ok()).toBeTruthy();
  // hosp: daily summary of yesterday's rounds nobody visited nor reported
  await login(page, 'hosp');
  await page.reload();
  await page.locator('.bell').click();
  await expect(page.locator('.bpn')).toContainText('เมื่อวาน (30 พ.ย. 2569) มีรอบที่ไม่ได้ตรวจ 2 รอบ');
  await page.locator('.bell').click();
  await logout(page);
  await login(page, 'cg');
  const card = page.locator('.mpc', { hasText: 'ค้างบันทึก' });
  // 30 and 29 พ.ย. (เช้า + เย็น each) still open, 26 พ.ย. locked
  await expect(card.locator('h2')).toHaveText('ค้างบันทึก (6)');
  const rows = card.locator('.mpr');
  await expect(rows.nth(0)).toContainText('รอบเช้า · 30 พ.ย. 2569');
  await expect(rows.nth(0)).toContainText('อีก 2 วัน (ถึง 3 ธ.ค.)');
  // report first: no late-record button yet
  await expect(rows.nth(0).getByRole('button', { name: 'บันทึกย้อนหลัง' })).toHaveCount(0);
  await expect(card.locator('.mpr.locked')).toHaveCount(2);
  await expect(card.locator('.mpr.locked').first()).toContainText('🔒 เลยกำหนด');

  // ย้อนกลับ keeps the inputs
  await rows.nth(0).getByRole('button', { name: 'แจ้งไม่ได้ตรวจ' }).click();
  await dlg(page).getByLabel('ไปตรวจแล้ว แต่ยังไม่ได้บันทึก', { exact: true }).check();
  await click(dlg(page), 'ถัดไป');
  await click(dlg(page), 'ย้อนกลับ');
  await expect(dlg(page).getByLabel('ไปตรวจแล้ว แต่ยังไม่ได้บันทึก', { exact: true })).toBeChecked();
  await click(dlg(page), 'ยกเลิก');
  await rows.nth(0).getByRole('button', { name: 'แจ้งไม่ได้ตรวจ' }).click();
  await report(page, 'ไปตรวจแล้ว แต่ยังไม่ได้บันทึก');
  await expect(card.locator('h2')).toHaveText('ค้างบันทึก (6)');
  await expect(rows.nth(0)).toContainText('แจ้งแล้ว: ไปตรวจแล้ว แต่ยังไม่ได้บันทึก · บันทึกผลได้ถึง 3 ธ.ค.');

  // late record: banner, required real time (wheels), GPS not asked
  await rows.nth(0).getByRole('button', { name: 'บันทึกย้อนหลัง' }).click();
  await expect(top(page)).toHaveText('บันทึกผลการเยี่ยม');
  await expect(page).toHaveURL(/\/cg\/record\/PT003\?late=2026-11-30&r=/);
  await expect(body(page).locator('.mlb')).toContainText('⏪ บันทึกย้อนหลัง · วันที่ 30 พ.ย. 2569 · รอบเช้า');
  await click(body(page), 'ถัดไป');
  await expect(page.locator('.toast', { hasText: 'เลื่อนเลือกเวลาที่ไปตรวจจริงก่อน' }).first()).toBeVisible();
  await page.getByRole('listbox', { name: 'ชั่วโมง' }).getByRole('option', { name: '18', exact: true }).click();
  await page.getByRole('listbox', { name: 'นาที' }).getByRole('option', { name: '10', exact: true }).click();
  await expect(page.locator('.twv')).toHaveText('เลือกแล้ว 18:10 น.');
  await click(body(page), 'ถัดไป');
  await page.fill('#f_0_0', '120');
  await page.fill('#f_0_1', '80');
  await page.fill('#f_0_2', '72');
  await page.fill('#f_0_3', '36.5');
  await click(body(page), 'ถัดไป');
  await page.locator('#f_1_0').check();
  await page.locator('#bsend').click();
  const D = dlg(page);
  await expect(D.locator('.cfs')).toContainText(/ตรวจเมื่อ\s*30 พ.ย. 2569 · 18:10 น./);
  await expect(D.locator('.cfs')).toContainText('ส่งเมื่อ');
  await click(D, 'ยืนยันส่ง');
  await toast(page, 'บันทึกย้อนหลังเรียบร้อย');
  await expect(top(page)).toHaveText('หน้าหลัก');
  await expect(card.locator('h2')).toHaveText('ค้างบันทึก (5)');

  // another round: a real reason → grey on the calendar once both rounds of that day are handled
  await rows.nth(0).getByRole('button', { name: 'แจ้งไม่ได้ตรวจ' }).click();
  await report(page, 'ผู้ป่วยไม่อยู่บ้าน');

  // locked round → ask the รพ.สต.
  await card.locator('.mpr.locked').first().getByRole('button', { name: 'ขอ รพ.สต. ปลดล็อก' }).click();
  await toast(page, 'ส่งคำขอปลดล็อกแล้ว');
  await expect(card.locator('.mpr.locked').first()).toContainText('รอ รพ.สต. ตอบ');

  // calendar (พ.ย.): 30 = grey (all handled), 29 = red, 26 = red
  await page.goto('/cg/calendar');
  await click(body(page), '‹ เดือนก่อน');
  const day = (d: number) => body(page).locator('.hcal button.hdy', { has: page.locator('i', { hasText: new RegExp('^' + d + '$') }) });
  await expect(day(30)).toHaveClass(/\bmr\b/);
  await expect(day(30).locator('em')).toHaveText('แจ้งเหตุ 1');
  await expect(day(29)).toHaveClass(/\bmx\b/);
  await expect(day(29).locator('em')).toHaveText('ไม่ได้ตรวจ 2');
  await expect(body(page).locator('.msum')).toContainText('ไม่ได้ตรวจ 2 วัน');
  await day(30).click();
  await expect(dlg(page)).toContainText('บันทึกย้อนหลัง · ส่งเมื่อ');
  await expect(dlg(page)).toContainText('แจ้งเหตุ: ผู้ป่วยไม่อยู่บ้าน');
  await click(dlg(page), 'ปิด');

  // hosp: bell items + the request card → allow
  await logout(page);
  await login(page, 'hosp');
  await page.locator('.bell').click();
  await expect(page.locator('.bpn')).toContainText('แจ้งไม่ได้ตรวจ รอบเย็น วันที่ 30 พ.ย. 2569 · ผู้ป่วยไม่อยู่บ้าน');
  await expect(page.locator('.bpn')).toContainText('บันทึกย้อนหลัง (ตรวจเมื่อ 30 พ.ย. 2569 · 18:10 น.)');
  await expect(page.locator('.bpn')).toContainText('ขอปลดล็อก รอบเช้า วันที่ 26 พ.ย. 2569');
  // yesterday is fully handled now → no daily summary any more
  await expect(page.locator('.bpn')).not.toContainText('เมื่อวาน');
  await page.locator('.bell').click();
  const uc = page.locator('.mpc', { hasText: 'คำขอปลดล็อก' });
  await expect(uc.locator('h2')).toHaveText('คำขอปลดล็อก (1)');
  await uc.getByRole('button', { name: 'ดูคำขอ' }).click();
  await expect(dlg(page)).toContainText('เลยกำหนดมา');
  await click(dlg(page), 'อนุญาต (ให้แจ้งได้ภายใน 1 วัน)');
  await toast(page, 'อนุญาตแล้ว CG แจ้งได้ภายใน 1 วัน');
  await expect(uc).toHaveCount(0);

  // CG: the unlocked round is open again (report first), bell tells the decision
  await logout(page);
  await login(page, 'cg');
  await page.locator('.bell').click();
  await expect(page.locator('.bpn')).toContainText('ปลดล็อกรอบเช้า วันที่ 26 พ.ย. 2569แล้ว');
  await page.locator('.bell').click();
  await expect(card.locator('.mpr.locked')).toHaveCount(1);
  const un = card.locator('.mpr', { hasText: 'รอบเช้า · 26 พ.ย. 2569' });
  await expect(un).toContainText('ปลดล็อกแล้ว ทำได้ถึง');
  await un.getByRole('button', { name: 'แจ้งไม่ได้ตรวจ' }).click();
  await report(page, 'CG ติดธุระ / ไปไม่ได้');
  await expect(un.getByRole('button', { name: 'บันทึกย้อนหลัง' })).toHaveCount(1);
  await ctx.close();
});

test('missed rounds: today — report the next round instead of recording it', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, { extras: true });
  await login(page, 'cg');
  // PT003: report today's first round (เช้า); "visited, not recorded" is not offered for today
  const row = body(page).locator('tr', { hasText: 'นางบัวคำ แสงดี' }).first();
  await row.getByRole('button', { name: 'แจ้งไม่ได้ตรวจ' }).click();
  await expect(dlg(page).getByLabel('ไปตรวจแล้ว แต่ยังไม่ได้บันทึก', { exact: true })).toHaveCount(0);
  await report(page, 'ผู้ป่วยเข้าโรงพยาบาล');
  await expect(row).toContainText('แจ้งไม่ได้ตรวจ');

  // owner request: the patient came back the same day — the reported round can still be recorded today
  await row.getByRole('button', { name: 'บันทึกการเยี่ยม' }).click();
  await expect(top(page)).toHaveText('บันทึกผลการเยี่ยม');
  await expect(page).toHaveURL(/\/cg\/record\/PT003\?late=2026-12-01&r=/);
  await expect(body(page).locator('.mlb')).toHaveCount(0); // not a late record: no banner, no time wheels
  await expect(page.locator('.twv')).toHaveCount(0);
  await click(body(page), 'ถัดไป');
  await page.fill('#f_0_0', '120');
  await page.fill('#f_0_1', '80');
  await page.fill('#f_0_2', '72');
  await page.fill('#f_0_3', '36.5');
  await click(body(page), 'ถัดไป');
  await page.locator('#f_1_0').check();
  await page.locator('#bsend').click();
  await expect(dlg(page).locator('.cfs')).not.toContainText('ตรวจเมื่อ');
  await click(dlg(page), 'ยืนยันส่ง');
  await toast(page, 'ส่งผลการเยี่ยมเรียบร้อย');
  await page.goto('/cg');
  const row2 = body(page).locator('tr', { hasText: 'นางบัวคำ แสงดี' }).first();
  await expect(row2).toContainText('ตรวจแล้ว');
  await expect(row2.getByRole('button', { name: 'ดูบันทึก' })).toHaveCount(1);
  await ctx.close();
});
