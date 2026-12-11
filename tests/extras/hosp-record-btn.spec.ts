// Owner-requested: on รายละเอียดผู้ป่วย, รพ.สต. gets "บันทึกการเยี่ยม · รอบ…" beside กลับ — only for patients it
// looks after itself (caretaker = รพ.สต.), like the CG page. Memory backend (seed: PT001 → CG saijai).
import { expect, test } from '@playwright/test';
import { body, click, dlg, login, nav, start, toast, top } from '../e2e/driver';

test('hosp patient page: record button only for รพ.สต.-cared patients', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, { extras: true });
  await login(page, 'hosp');
  const recBtn = body(page)
    .locator('.hd')
    .first()
    .getByRole('button', { name: /^บันทึกการเยี่ยม · รอบ/ });
  // CG-cared patient: no button
  await page.goto('/hosp/patients/PT001');
  await expect(top(page)).toHaveText('รายละเอียดผู้ป่วย');
  await expect(recBtn).toHaveCount(0);
  // make นายคำปัน สุขใจ รพ.สต.-cared -> the button shows the next round of today
  await nav(page, 'ข้อมูลผู้ป่วย');
  await page.locator('button.li', { hasText: 'นายคำปัน สุขใจ' }).click();
  await expect(recBtn).toHaveCount(0);
  await click(body(page), 'เปลี่ยนผู้ดูแล');
  await dlg(page).locator('label.row', { hasText: 'รพ.สต. (ดูแลเอง)' }).locator('input').check();
  await page.locator('#cmb').click();
  await toast(page, 'บันทึกผู้ดูแลแล้ว');
  await expect(recBtn).toHaveText('บันทึกการเยี่ยม · รอบเย็น');
  await recBtn.click();
  await expect(top(page)).toHaveText('บันทึกผลการเยี่ยม');
  await expect(body(page).locator('.hd p')).toHaveText('นายคำปัน สุขใจ · รอบเย็น · ช่องที่มี * ต้องกรอก');
  // กลับ returns to the patient page
  await click(body(page), 'กลับ');
  await expect(top(page)).toHaveText('รายละเอียดผู้ป่วย');
  await expect(recBtn).toHaveCount(1);
  await ctx.close();
});
