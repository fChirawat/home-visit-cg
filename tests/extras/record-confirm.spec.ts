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
    // owner: no draft button — the draft is kept automatically, so send works right away
    await expect(page.getByRole('button', { name: 'บันทึก (ยังไม่ส่ง)', exact: true })).toBeHidden();
    await page.locator('#bsend').click();
    const D = dlg(page);
    await expect(D.locator('h3')).toHaveText('ยืนยันส่งผลการเยี่ยมไหม?');
    // owner: summary box on top
    const s = D.locator('.cfs');
    await expect(s).toContainText(/ผู้ป่วย\s*นางบัวคำ แสงดี/);
    await expect(s).toContainText(/รอบ\s*เช้า · 1 ธ\.ค\. 2569/);
    await expect(s).toContainText(/หัวข้อที่บันทึก\s*2 หัวข้อ/);
    await expect(s).toContainText(/สถานะหลังส่ง\s*✓ ตรวจแล้ว/);
    // then one open block per part, a two-column table inside; the header (filled in on opening) first
    const b = D.locator('details.cfb');
    await expect(b).toHaveCount(3);
    await expect(b.nth(0).locator('summary > span')).toHaveText('ข้อมูลผู้ป่วยและผู้ดูแล');
    for (let i = 0; i < 3; i++) await expect(b.nth(i)).toHaveAttribute('open', '');
    const cell = (i: number, l: string) =>
      b
        .nth(i)
        .locator('tr', { has: page.locator('td', { hasText: new RegExp('^' + l + '$') }) })
        .locator('td')
        .nth(1);
    await expect(cell(0, 'ชื่อ-สกุล ผู้ป่วย')).toHaveText('นางบัวคำ แสงดี');
    await expect(b.nth(1).locator('summary > span')).toHaveText('วัดความดัน ชีพจร อุณหภูมิ');
    // the two blood-pressure values on one line
    await expect(cell(1, 'ความดัน')).toHaveText('120/80 mmHg');
    await expect(cell(1, 'ชีพจร')).toHaveText('72 ครั้ง/นาที');
    await expect(cell(1, 'อุณหภูมิ')).toHaveText('36.5 °C');
    await expect(b.nth(1).locator('summary small')).toHaveText('3 ช่อง');
    await expect(b.nth(2).locator('summary > span')).toHaveText('ดูแลการรับประทานยา');
    await expect(cell(2, 'ดูแลการรับประทานยา')).toHaveText('ทำแล้ว');
    // a block folds when its heading is tapped
    await b.nth(1).locator('summary').click();
    await expect(b.nth(1)).not.toHaveAttribute('open', '');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await click(D, 'ยกเลิก');
    await expect(page.locator('.mod')).toHaveCount(0);
    await ctx.close();
  });
}
