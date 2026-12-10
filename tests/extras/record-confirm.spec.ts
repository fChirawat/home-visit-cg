// Owner-requested: the ยืนยันส่งผลการเยี่ยมไหม? dialog lists what was filled in, grouped by topic.
// Memory backend (seed: PT003 นางบัวคำ แสงดี → CG saijai, today's round เช้า).
import { expect, test } from '@playwright/test';
import { body, click, dlg, login, start } from '../e2e/driver';

for (const width of [1100, 390]) {
  test(`send confirm lists the filled-in answers (${width}px)`, async ({ browser, baseURL }) => {
    const { ctx, page } = await start(browser, baseURL!, 'app', width, { extras: true });
    await login(page, 'cg');
    await page.goto('/cg/record/PT003');
    // owner: one step at a time — header, then each topic
    await click(body(page), 'ถัดไป');
    await page.fill('#f_0_0', '120');
    await page.fill('#f_0_1', '80');
    await page.fill('#f_0_2', '72');
    await page.fill('#f_0_3', '36.5');
    await click(body(page), 'ถัดไป');
    await page.locator('#f_1_0').check();
    await click(body(page), 'บันทึก (ยังไม่ส่ง)');
    await page.locator('#bsend').click();
    const D = dlg(page);
    await expect(D.locator('h3')).toHaveText('ยืนยันส่งผลการเยี่ยมไหม?');
    await expect(D).toContainText('ข้อมูลที่กรอก');
    const a = D.locator('.cfa');
    await expect(a).toHaveCount(2);
    await expect(a.nth(0)).toContainText('ความดันตัวบน: 120 mmHg');
    await expect(a.nth(0)).toContainText('ความดันตัวล่าง: 80 mmHg');
    await expect(a.nth(0)).toContainText('ชีพจร: 72 ครั้ง/นาที');
    await expect(a.nth(0)).toContainText('อุณหภูมิ: 36.5 °C');
    await expect(a.nth(1).locator('small')).toHaveText('ดูแลการรับประทานยา');
    await expect(a.nth(1)).toContainText('ดูแลการรับประทานยา: ทำแล้ว');
    // the list sits between the topic count and the status line
    await expect(D).toContainText(/หัวข้อที่บันทึก\s*2 หัวข้อ\s*ข้อมูลที่กรอก[\s\S]*สถานะจะเปลี่ยนเป็น\s*ตรวจแล้ว/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await click(D, 'ยกเลิก');
    await expect(page.locator('.mod')).toHaveCount(0);
    await ctx.close();
  });
}
