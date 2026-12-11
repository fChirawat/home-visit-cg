// Owner-requested (บัญชี CG): "จัดการผู้ป่วยที่ดูแล" — see who a CG cares for, move a patient to another caretaker,
// take a patient off the CG, add a patient to the CG. Memory backend (seed: saijai CG6911001 has PT001 + PT003).
import { expect, test } from '@playwright/test';
import { login, start, toast } from '../e2e/driver';

const X = { extras: true };

test('CG accounts: manage the patients a CG cares for (move / take off / add / open)', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
  await login(page, 'hosp');
  await page.goto('/hosp/cg');
  const row = page.locator('details.li', { hasText: 'CG6911001' });
  await row.locator('summary').click(); // rows are collapsed: tap the CG to see details + actions
  await row.getByRole('button', { name: 'จัดการผู้ป่วยที่ดูแล', exact: true }).click();
  const d = page.locator('.dlg:has(.cgpm)');
  await expect(d.locator('h3').first()).toHaveText('ผู้ป่วยที่ CG ดูแล');
  await expect(d).toContainText('นางสาวสายใจ ใจดี · CG6911001');
  await expect(d).toContainText('ดูแลอยู่ 2 คน');
  const pr = (name: string) => d.locator('.cgpr', { hasText: name });

  const cf = page.locator('.cgcf .dlg'); // the confirmation popup on top of the dialog
  const yes = (l: string) => cf.getByRole('button', { name: l, exact: true });

  // move PT001 to aree: "เปลี่ยนผู้ดูแล" opens a step popup (like เพิ่มหัวข้อการตรวจ): choose -> check -> บันทึก
  const mw = page.locator('.cgmv .dlg');
  await pr('นางสมพร ใจดี').getByRole('button', { name: 'เปลี่ยนผู้ดูแล', exact: true }).click();
  await expect(mw.locator('h3')).toHaveText('เปลี่ยนผู้ดูแล');
  await expect(mw).toContainText('ขั้นที่ 1 จาก 2 · เลือกผู้ดูแลใหม่');
  await expect(mw).toContainText('เลือกผู้ดูแลใหม่ของ นางสมพร ใจดี (1 คน)');
  await expect(mw).toContainText('ผู้ดูแลตอนนี้: CG: นางสาวสายใจ ใจดี');
  await expect(mw.locator('label.row')).toHaveCount(3); // รพ.สต. (ดูแลเอง) + the 2 other CGs, not saijai
  await expect(mw.getByRole('button', { name: 'ถัดไป', exact: true })).toBeDisabled();
  await mw.locator('label.row', { hasText: 'นางอารีย์ สุขใจ' }).click();
  await mw.getByRole('button', { name: 'ถัดไป', exact: true }).click();
  await expect(mw).toContainText('ขั้นที่ 2 จาก 2 · ตรวจสอบแล้วบันทึก');
  await expect(mw).toContainText('ผู้ป่วยนางสมพร ใจดี');
  await expect(mw).toContainText('ผู้ดูแลเดิมCG: นางสาวสายใจ ใจดี');
  await expect(mw).toContainText('ผู้ดูแลใหม่CG: นางอารีย์ สุขใจ');
  await expect(mw).toContainText('CG: นางสาวสายใจ ใจดี จะได้รับแจ้งเตือนว่าไม่ต้องดูแลผู้ป่วยนี้แล้ว');
  await mw.getByRole('button', { name: 'ย้อนกลับ', exact: true }).click();
  await mw.getByRole('button', { name: 'ยกเลิก', exact: true }).click(); // cancel: nothing changed
  await expect(mw).toHaveCount(0);
  await expect(d).toContainText('ดูแลอยู่ 2 คน');
  await pr('นางสมพร ใจดี').getByRole('button', { name: 'เปลี่ยนผู้ดูแล', exact: true }).click();
  await mw.locator('label.row', { hasText: 'นางอารีย์ สุขใจ' }).click();
  await mw.getByRole('button', { name: 'ถัดไป', exact: true }).click();
  await mw.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await toast(page, 'บันทึกผู้ดูแลแล้ว');
  await expect(mw).toHaveCount(0);
  await expect(d).toContainText('ดูแลอยู่ 1 คน');
  await expect(pr('นางสมพร ใจดี')).toHaveCount(0);

  // take PT003 off: "นำออก" -> confirmation popup -> confirm
  await pr('นางบัวคำ แสงดี').getByRole('button', { name: 'นำออก', exact: true }).click();
  await expect(cf.locator('h3')).toHaveText('ยืนยันนำผู้ป่วยออกไหม?');
  await expect(cf).toContainText('หลังนำออกยังไม่มีผู้ดูแล (CG: ยังไม่มี) จนกว่าจะมอบหมายใหม่');
  await expect(d).toContainText('ดูแลอยู่ 1 คน'); // not yet
  await yes('ยืนยันนำออก').click();
  await toast(page, 'นำ นางบัวคำ แสงดี ออกจาก CG แล้ว');
  await expect(d).toContainText('ดูแลอยู่ 0 คน');
  await expect(d).toContainText('ยังไม่มีผู้ป่วยในความดูแล');

  // add: "+ เพิ่มผู้ป่วย" opens a step-by-step popup (like เพิ่มหัวข้อการตรวจ)
  const wz = page.locator('.cgad .dlg');
  await expect(wz).toHaveCount(0);
  await d.getByRole('button', { name: '+ เพิ่มผู้ป่วย', exact: true }).click();
  await expect(wz.locator('h3')).toHaveText('เพิ่มผู้ป่วยให้ CG');
  await expect(wz).toContainText('ขั้นที่ 1 จาก 2 · เลือกผู้ป่วย');
  await expect(wz.locator('.stp i.on')).toHaveCount(1);
  const next = wz.getByRole('button', { name: 'ถัดไป', exact: true });
  await expect(next).toBeDisabled(); // nobody picked yet
  const pk = wz.locator('.cgpk');
  await expect(pk.locator('label.row', { hasText: 'นางบัวคำ แสงดี' })).toContainText('ยังไม่มีผู้ดูแล');
  await wz.getByLabel('ค้นหาผู้ป่วย').fill('สมพร');
  await expect(pk.locator('label.row')).toHaveCount(1);
  await pk.locator('label.row', { hasText: 'นางสมพร ใจดี' }).click();
  await wz.getByLabel('ค้นหาผู้ป่วย').fill('');
  await pk.locator('label.row', { hasText: 'นางบัวคำ แสงดี' }).click(); // several at once
  await expect(wz).toContainText('เลือกแล้ว 2 คน');
  await next.click();
  await expect(wz).toContainText('ขั้นที่ 2 จาก 2 · ตรวจสอบแล้วบันทึก');
  await expect(wz.locator('.stp i.on')).toHaveCount(2);
  await expect(wz).toContainText('เปลี่ยนผู้ดูแลจาก CG: นางอารีย์ สุขใจ เป็น CG: นางสาวสายใจ ใจดี');
  await expect(wz).toContainText('ยังไม่มีผู้ดูแล → มอบหมายให้ CG: นางสาวสายใจ ใจดี');
  await expect(wz).toContainText('CG: นางอารีย์ สุขใจ จะได้รับแจ้งเตือนว่าไม่ต้องดูแลผู้ป่วยนี้แล้ว');
  await expect(d).toContainText('ดูแลอยู่ 0 คน'); // nothing saved yet
  await wz.getByRole('button', { name: 'ย้อนกลับ', exact: true }).click();
  await expect(wz).toContainText('เลือกแล้ว 2 คน'); // choices kept
  await wz.getByRole('button', { name: 'ยกเลิก', exact: true }).click(); // cancel: nothing changed
  await expect(wz).toHaveCount(0);
  await expect(d).toContainText('ดูแลอยู่ 0 คน');
  // again, one patient, and save
  await d.getByRole('button', { name: '+ เพิ่มผู้ป่วย', exact: true }).click();
  await pk.locator('label.row', { hasText: 'นางสมพร ใจดี' }).click();
  await next.click();
  await wz.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await toast(page, 'เพิ่ม นางสมพร ใจดี ให้ CG: นางสาวสายใจ ใจดี แล้ว');
  await expect(wz).toHaveCount(0);
  await expect(d).toContainText('ดูแลอยู่ 1 คน');
  // a patient without a caretaker goes through the same 2 steps
  await d.getByRole('button', { name: '+ เพิ่มผู้ป่วย', exact: true }).click();
  await pk.locator('label.row', { hasText: 'นางบัวคำ แสงดี' }).click();
  await next.click();
  await wz.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await toast(page, 'เพิ่ม นางบัวคำ แสงดี ให้ CG: นางสาวสายใจ ใจดี แล้ว');
  await expect(d).toContainText('ดูแลอยู่ 2 คน');
  // take it off again for the checks below
  await pr('นางบัวคำ แสงดี').getByRole('button', { name: 'นำออก', exact: true }).click();
  await yes('ยืนยันนำออก').click();
  await toast(page, 'นำ นางบัวคำ แสงดี ออกจาก CG แล้ว');
  await expect(d).toContainText('ดูแลอยู่ 1 คน');
  // close -> the list row shows it; PT003 now has no caretaker
  await d.getByRole('button', { name: 'ปิด', exact: true }).click();
  await expect(page.locator('.dlg')).toHaveCount(0);
  await expect(row).toContainText('ผู้ป่วย: นางสมพร ใจดี');
  await expect(row.locator('.chip')).toHaveText('1 คน');
  await page.goto('/hosp/patients');
  await expect(page.locator('button.li', { hasText: 'นางบัวคำ แสงดี' })).toContainText('ยังไม่มี CG ดูแล');

  // the patient name in the dialog opens the patient page
  await page.goto('/hosp/cg');
  await row.locator('summary').click();
  await row.getByRole('button', { name: 'จัดการผู้ป่วยที่ดูแล', exact: true }).click();
  await pr('นางสมพร ใจดี').locator('b.pl2').click();
  await expect(page).toHaveURL(/\/hosp\/patients\/PT001$/);
  await expect(page.locator('.dlg')).toHaveCount(0);
  await ctx.close();
});

test('ข้อมูลผู้ป่วย: filter by caretaker (มีผู้ดูแลแล้ว / ยังไม่มีผู้ดูแล), combined with search and status', async ({
  browser,
  baseURL,
}) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
  await login(page, 'hosp');
  await page.goto('/hosp/patients');
  const f = page.locator('.cgf');
  const rows = page.locator('#lst button.li');
  const all = await rows.count();
  await expect(f.getByRole('button', { name: `ทั้งหมด (${all})`, exact: true })).toHaveClass(/on/);
  // take PT003 off its CG so one patient has no caretaker
  await page.goto('/hosp/cg');
  const row = page.locator('details.li', { hasText: 'CG6911001' });
  await row.locator('summary').click();
  await row.getByRole('button', { name: 'จัดการผู้ป่วยที่ดูแล', exact: true }).click();
  await page.locator('.cgpr', { hasText: 'นางบัวคำ แสงดี' }).getByRole('button', { name: 'นำออก', exact: true }).click();
  await page.locator('.cgcf .dlg').getByRole('button', { name: 'ยืนยันนำออก', exact: true }).click();
  await toast(page, 'นำ นางบัวคำ แสงดี ออกจาก CG แล้ว');
  await page.goto('/hosp/patients');
  await f.getByRole('button', { name: 'ยังไม่มีผู้ดูแล (1)', exact: true }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('นางบัวคำ แสงดี');
  await expect(rows.first()).toContainText('ยังไม่มี CG ดูแล');
  await f.getByRole('button', { name: `มีผู้ดูแลแล้ว (${all - 1})`, exact: true }).click();
  await expect(rows).toHaveCount(all - 1);
  await expect(page.locator('#lst')).not.toContainText('นางบัวคำ แสงดี');
  await page.getByLabel('ค้นหาชื่อหรือเบอร์โทร').fill('สมพร'); // works together with search
  await expect(rows).toHaveCount(1);
  await page.getByLabel('ค้นหาชื่อหรือเบอร์โทร').fill('บัวคำ');
  await expect(page.locator('#lst')).toContainText('ไม่พบรายการ');
  await f.getByRole('button', { name: `ทั้งหมด (${all})`, exact: true }).click();
  await expect(rows).toHaveCount(1);
  await ctx.close();
});

test('the CG a patient is taken from is notified "ไม่ต้องดูแลผู้ป่วยนี้แล้ว"; wide dialog on a computer', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
  await login(page, 'hosp');
  await page.goto('/hosp/cg');
  const row = page.locator('details.li', { hasText: 'CG6911002' }); // aree: PT002, PT006
  await row.locator('summary').click();
  await row.getByRole('button', { name: 'จัดการผู้ป่วยที่ดูแล', exact: true }).click();
  const d = page.locator('.dlg:has(.cgpm)');
  expect((await d.boundingBox())!.width).toBeGreaterThan(700);
  // aree takes PT001 from saijai
  await d.getByRole('button', { name: '+ เพิ่มผู้ป่วย', exact: true }).click();
  const wz = page.locator('.cgad .dlg');
  await wz.locator('.cgpk label.row', { hasText: 'นางสมพร ใจดี' }).click();
  await wz.getByRole('button', { name: 'ถัดไป', exact: true }).click();
  await wz.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await toast(page, 'เพิ่ม นางสมพร ใจดี ให้ CG: นางอารีย์ สุขใจ แล้ว');
  // PT006 taken off aree
  const r6 = d.locator('.cgpr', { hasText: 'นายแก้ว สุขใจ' });
  await r6.getByRole('button', { name: 'นำออก', exact: true }).click();
  await page.locator('.cgcf .dlg').getByRole('button', { name: 'ยืนยันนำออก', exact: true }).click();
  await toast(page, 'นำ นายแก้ว สุขใจ ออกจาก CG แล้ว');
  await d.getByRole('button', { name: 'ปิด', exact: true }).click();
  await page.locator('a.out').click();
  await page.locator('.lg').waitFor();

  await login(page, 'cg'); // saijai
  const it = page.locator('.bpn .bit', { hasText: 'ไม่ต้องดูแลผู้ป่วยนี้แล้ว' });
  await page.locator('.top .bell').click();
  await expect(it).toHaveCount(1);
  await expect(it.locator('b')).toHaveText('นางสมพร ใจดี');
  await expect(it.locator('span')).toHaveText('ไม่ต้องดูแลผู้ป่วยนี้แล้ว · เปลี่ยนผู้ดูแลเป็น CG: นางอารีย์ สุขใจ · โดย รพ.สต. บ้านเวียง');
  await expect(it).toHaveClass(/un/);
  const before = await page.locator('.top .bell .bdg').innerText();
  await it.click(); // nothing to open: just read
  await expect(page).toHaveURL(/\/cg$/);
  await expect(it).not.toHaveClass(/un/);
  await expect(page.locator('.top .bell .bdg')).toHaveText(String(Number(before) - 1));
  await ctx.close();
});
