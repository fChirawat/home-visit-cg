// Owner-requested CG account management on บัญชี CG (not in the prototype): phone on create, edit name / e-mail /
// phone, reset password. Memory backend.
import { expect, test, type Page } from '@playwright/test';
import { body, click, dlg, login, nav, start, toast } from '../e2e/driver';

const X = { extras: true }; // keep the owner-requested additions visible (e2e/parity hide them)
const row = (p: Page, name: string) => p.locator('details.li', { hasText: name });
async function openRow(p: Page, name: string) {
  const r = row(p, name);
  if (!(await r.evaluate((e) => (e as HTMLDetailsElement).open))) await r.locator('summary').click();
  return r;
}
async function formLogin(p: Page, id: string, pw: string) {
  await p.fill('#l1', id);
  await p.fill('#l2', pw);
  await p.press('#l2', 'Enter');
}

test('edit CG: validation keeps what was typed, no-change toast, save name / e-mail / phone, new e-mail logs in', async ({
  browser,
  baseURL,
}) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
  await login(page, 'hosp');
  await nav(page, 'บัญชี CG');
  let r = await openRow(page, 'นางสาวสายใจ ใจดี');
  await expect(r.locator('.dd')).toContainText('เบอร์โทร: -');

  await click(r, 'แก้ไขข้อมูล');
  await expect(dlg(page).locator('h3')).toHaveText('แก้ไขข้อมูล CG');
  await expect(page.locator('#ecnp')).toHaveValue('นางสาว');
  await expect(page.locator('#ecn')).toHaveValue('สายใจ ใจดี');
  await expect(page.locator('#ece')).toHaveValue('saijai@example.com');
  await click(dlg(page), 'บันทึกข้อมูล');
  await toast(page, 'ไม่มีการเปลี่ยนแปลง');

  await click(r, 'แก้ไขข้อมูล');
  await page.fill('#ecn', 'สายใจ ใจงาม');
  await page.fill('#ece', 'aree@example.com'); // already used by another CG
  await page.fill('#ecp', '081-234-5678');
  await click(dlg(page), 'บันทึกข้อมูล');
  await toast(page, 'อีเมลนี้ถูกใช้แล้ว');
  await expect(dlg(page).locator('h3')).toHaveText('แก้ไขข้อมูล CG'); // re-opened with the typed values
  await expect(page.locator('#ecn')).toHaveValue('สายใจ ใจงาม');
  await expect(page.locator('#ecp')).toHaveValue('081-234-5678');
  await page.fill('#ece', 'bad-email');
  await click(dlg(page), 'บันทึกข้อมูล');
  await toast(page, 'รูปแบบอีเมลไม่ถูกต้อง');
  await page.fill('#ece', 'saijai.new@example.com');
  await page.fill('#ecp', '12x');
  await click(dlg(page), 'บันทึกข้อมูล');
  await toast(page, 'เบอร์โทรใช้ได้เฉพาะตัวเลข เว้นวรรค - และ +');
  await page.fill('#ecp', '081-234-5678');
  await click(dlg(page), 'บันทึกข้อมูล');
  await toast(page, 'บันทึกข้อมูล CG แล้ว');

  r = await openRow(page, 'นางสาวสายใจ ใจงาม');
  await expect(r.locator('summary')).toContainText('CG6911001');
  await expect(r.locator('.dd')).toContainText('อีเมล: saijai.new@example.com');
  await expect(r.locator('.dd')).toContainText('เบอร์โทร: 081-234-5678');

  // the CG now signs in with the new e-mail (same password)
  await page.locator('a.out').click();
  await page.locator('.lg').waitFor();
  await formLogin(page, 'saijai.new@example.com', 'Demo#12345');
  await expect(page.locator('.top b')).toHaveText('นางสาวสายใจ ใจงาม · CG');
  await ctx.close();
});

test('reset CG password: hosp types a new one (min length, must match, show toggle); old stops working, new signs in', async ({
  browser,
  baseURL,
}) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
  await login(page, 'hosp');
  await nav(page, 'บัญชี CG');
  const r = await openRow(page, 'นางอารีย์ สุขใจ');
  await click(r, 'รีเซ็ตรหัสผ่าน');
  await expect(dlg(page).locator('h3')).toHaveText('ตั้งรหัสผ่านใหม่ให้ CG');
  await expect(dlg(page)).toContainText('นางอารีย์ สุขใจ · CG6911002');
  await click(dlg(page), 'ยกเลิก');
  await expect(page.locator('.mod')).toHaveCount(0);

  await click(r, 'รีเซ็ตรหัสผ่าน');
  await page.fill('#npw1', '123');
  await page.fill('#npw2', '123');
  await click(dlg(page), 'ตั้งรหัสผ่านใหม่');
  await toast(page, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัว');
  await expect(dlg(page).locator('h3')).toHaveText('ตั้งรหัสผ่านใหม่ให้ CG'); // re-opened
  await expect(page.locator('#npw1')).toHaveAttribute('type', 'password');
  await page.locator('#npws').check();
  await expect(page.locator('#npw1')).toHaveAttribute('type', 'text');
  await page.fill('#npw1', 'Aree2026');
  await page.fill('#npw2', 'Aree2025');
  await click(dlg(page), 'ตั้งรหัสผ่านใหม่');
  await toast(page, 'รหัสผ่านทั้งสองช่องไม่ตรงกัน');
  await page.fill('#npw1', 'Aree2026');
  await page.fill('#npw2', 'Aree2026');
  await click(dlg(page), 'ตั้งรหัสผ่านใหม่');
  await toast(page, 'ตั้งรหัสผ่านใหม่แล้ว');
  await expect(page.locator('.mod')).toHaveCount(0);

  await page.locator('a.out').click();
  await page.locator('.lg').waitFor();
  await formLogin(page, 'CG6911002', 'Demo#12345');
  await toast(page, 'อีเมล/รหัสผ่านไม่ถูกต้อง');
  await formLogin(page, 'CG6911002', 'Aree2026');
  await expect(page.locator('.top b')).toHaveText('นางอารีย์ สุขใจ · CG');
  await ctx.close();
});
test('new CG account: phone + initial password typed by hosp; the CG signs in right away', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
  await login(page, 'hosp');
  await nav(page, 'บัญชี CG');
  await click(body(page), 'เพิ่มบัญชี CG');
  // visible text only (the prototype's wording stays in the DOM as a hidden [data-ref] span)
  expect((await page.locator('.nt').innerText()).trim()).toBe(
    'รหัสถัดไป: CG6911004 (CG + ปี พ.ศ. 2 หลัก + เดือน + ลำดับ 3 หลัก) CG เข้าสู่ระบบด้วยอีเมลหรือรหัส CG และรหัสผ่านเริ่มต้นนี้',
  );
  await page.selectOption('#c1p', 'นาย');
  await page.fill('#c1', 'ทดสอบ เบอร์');
  await page.fill('#c2', 'phone@example.com');
  await page.fill('#c3', '12x');
  await click(body(page), 'สร้างบัญชี CG');
  await toast(page, 'เบอร์โทรใช้ได้เฉพาะตัวเลข เว้นวรรค - และ +');
  await page.fill('#c3', '089 111 2222');
  await click(body(page), 'สร้างบัญชี CG');
  await toast(page, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัว');
  await page.fill('#c4', 'Start123');
  await click(body(page), 'สร้างบัญชี CG');
  await expect(dlg(page).locator('h3')).toHaveText('ยืนยันสร้างบัญชี CG ไหม?');
  const dtext = await dlg(page).innerText();
  expect(dtext).toContain('อีเมล (ใช้เข้าสู่ระบบ)');
  expect(dtext).not.toContain('ส่งลิงก์');
  await expect(dlg(page)).toContainText('089 111 2222');
  await expect(dlg(page)).toContainText('ตั้งแล้ว 8 ตัว');
  await expect(dlg(page)).not.toContainText('Start123'); // never displayed
  await click(dlg(page), 'ยืนยันสร้างบัญชี');
  await toast(page, 'สร้างบัญชี CG6911004 แล้ว CG เข้าสู่ระบบได้ทันที');
  await expect(page.locator('.top > span').first()).toHaveText('บัญชี CG');
  const r = await openRow(page, 'นายทดสอบ เบอร์');
  await expect(r.locator('.dd')).toContainText('เบอร์โทร: 089 111 2222');

  await page.locator('a.out').click();
  await page.locator('.lg').waitFor();
  await formLogin(page, 'CG6911004', 'Start123');
  await expect(page.locator('.top b')).toHaveText('นายทดสอบ เบอร์ · CG');
  await ctx.close();
});

// memory backend: "e-mails" are kept in an outbox the tests read (Supabase sends real ones)
async function lastLink(p: Page, baseURL: string, email: string) {
  const r = await (await p.request.get(baseURL + '/api/test/outbox')).json();
  const m = (r.outbox as { email: string; link: string; type: string }[]).filter((x) => x.email === email).pop();
  expect(m, 'link e-mailed to ' + email).toBeTruthy();
  return m!;
}
async function setPw(p: Page, pw: string) {
  await p.fill('#sp1', pw);
  await p.fill('#sp2', pw);
  await click(p.locator('.lg'), 'บันทึกรหัสผ่าน');
}

test('send set-password link by e-mail: CG opens it, sets own password (validated), link is one-time, signs in', async ({
  browser,
  baseURL,
}) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
  await login(page, 'hosp');
  await nav(page, 'บัญชี CG');
  const r = await openRow(page, 'นางมาลี แสงคำ');
  await click(r, 'ส่งลิงก์ตั้งรหัสทางอีเมล');
  await expect(dlg(page).locator('h3')).toHaveText('ส่งลิงก์ตั้งรหัสผ่านทางอีเมลไหม?');
  await expect(dlg(page)).toContainText('mali@example.com');
  await click(dlg(page), 'ส่งลิงก์');
  await toast(page, 'ส่งลิงก์ตั้งรหัสผ่านไปที่ mali@example.com แล้ว');
  const m = await lastLink(page, baseURL!, 'mali@example.com');
  expect(m.type).toBe('recovery');
  expect(m.link).toMatch(/\/set-password#access_token=/);
  await ctx.close();

  // the CG, on another device, opens the link (not signed in)
  const c = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const cp = await c.newPage();
  await cp.goto(m.link);
  await expect(cp.locator('.lg h2')).toHaveText('ตั้งรหัสผ่าน');
  await expect(cp.locator('.lg')).toContainText('ตั้งรหัสผ่านใหม่สำหรับเข้าสู่ระบบ');
  expect(cp.url()).not.toContain('access_token'); // token removed from the address bar
  await setPw(cp, '123');
  await toast(cp, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัว');
  await cp.fill('#sp1', 'Malee2026');
  await cp.fill('#sp2', 'Malee2027');
  await click(cp.locator('.lg'), 'บันทึกรหัสผ่าน');
  await toast(cp, 'รหัสผ่านทั้งสองช่องไม่ตรงกัน');
  await setPw(cp, 'Malee2026');
  await expect(cp.locator('.lg')).toContainText('ตั้งรหัสผ่านเรียบร้อยแล้ว');
  // a refresh after success still says it worked (the token is no longer in the URL)
  await cp.reload();
  await expect(cp.locator('.lg')).toContainText('ตั้งรหัสผ่านเรียบร้อยแล้ว');
  await expect(cp.locator('.lg')).toContainText('ลิงก์ในอีเมลใช้ไปแล้ว ไม่ต้องกดซ้ำ');
  // one-time link (about:blank first: a hash-only change would not reload the page)
  await cp.goto('about:blank');
  await cp.goto(m.link);
  await setPw(cp, 'Other999');
  await expect(cp.locator('.lg')).toContainText('ลิงก์นี้ใช้ไม่ได้หรือหมดอายุแล้ว ขอให้ รพ.สต. ส่งลิงก์ใหม่');
  await click(cp.locator('.lg'), 'ไปหน้าเข้าสู่ระบบ');
  await cp.locator('#l1').waitFor();
  await formLogin(cp, 'CG6911003', 'Malee2026');
  await expect(cp.locator('.top b')).toHaveText('นางมาลี แสงคำ · CG');
  await c.close();
});

test('new CG by invitation e-mail: no password field, prototype toast, CG sets the password from the link', async ({
  browser,
  baseURL,
}) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, X);
  await login(page, 'hosp');
  await nav(page, 'บัญชี CG');
  await click(body(page), 'เพิ่มบัญชี CG');
  await click(body(page), 'ส่งอีเมลให้ CG ตั้งเอง');
  await expect(page.locator('#c4')).toHaveCount(0);
  expect((await page.locator('.nt').innerText()).trim()).toBe(
    'รหัสถัดไป: CG6911004 (CG + ปี พ.ศ. 2 หลัก + เดือน + ลำดับ 3 หลัก) ระบบจะส่งอีเมลให้ CG ตั้งรหัสผ่านเอง',
  );
  await page.selectOption('#c1p', 'นาง');
  await page.fill('#c1', 'เชิญ ทางเมล');
  await page.fill('#c2', 'not-an-email');
  await click(body(page), 'สร้างบัญชี CG');
  await toast(page, 'รูปแบบอีเมลไม่ถูกต้อง');
  await page.fill('#c2', 'invite@example.com');
  await click(body(page), 'สร้างบัญชี CG');
  await expect(dlg(page)).toContainText('อีเมล (ระบบจะส่งลิงก์ตั้งรหัสผ่าน)');
  await expect(dlg(page)).toContainText('CG ตั้งเองจากลิงก์ในอีเมล');
  await click(dlg(page), 'ยืนยันสร้างบัญชี');
  await toast(page, 'สร้างบัญชี CG6911004 และส่งอีเมลให้ตั้งรหัสผ่าน');
  const m = await lastLink(page, baseURL!, 'invite@example.com');
  expect(m.type).toBe('invite');
  await ctx.close();

  const c = await browser.newContext();
  const cp = await c.newPage();
  await cp.goto(m.link);
  await expect(cp.locator('.lg')).toContainText('ยินดีต้อนรับ ตั้งรหัสผ่านสำหรับเข้าสู่ระบบ');
  await setPw(cp, 'Welcome1');
  await expect(cp.locator('.lg')).toContainText('ตั้งรหัสผ่านเรียบร้อยแล้ว');
  await cp.goto(baseURL + '/login');
  await formLogin(cp, 'CG6911004', 'Welcome1');
  await expect(cp.locator('.top b')).toHaveText('นางเชิญ ทางเมล · CG');
  await c.close();
});

test('set-password page: no / expired link shows the error; Site-URL fallback is forwarded', async ({ browser, baseURL }) => {
  const c = await browser.newContext();
  const p = await c.newPage();
  await p.goto(baseURL + '/set-password');
  await expect(p.locator('.lg')).toContainText('ลิงก์นี้ใช้ไม่ได้หรือหมดอายุแล้ว');
  // Supabase lands on the Site URL (/) when the redirect URL is not allow-listed → forwarded with the hash
  await p.goto(baseURL + '/#error=access_denied&error_code=otp_expired&error_description=x');
  await p.waitForURL('**/set-password');
  await expect(p.locator('.lg')).toContainText('ลิงก์นี้ใช้ไม่ได้หรือหมดอายุแล้ว');
  await c.close();
});
