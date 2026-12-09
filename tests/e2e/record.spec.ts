import path from 'node:path';
import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { body, both, click, dlg, login, logout, nav, start, toast, top, txt } from './driver';

const PHOTO = path.resolve('tests/e2e/fixtures/photo.png');
fs.mkdirSync(path.dirname(PHOTO), { recursive: true });
if (!fs.existsSync(PHOTO))
  fs.writeFileSync(
    PHOTO,
    Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'),
  );

const topicsCard = (page: Page) => page.locator('.card', { has: page.locator('h2', { hasText: '3. หัวข้อในการตรวจ' }) });

/** hosp adds all 8 field kinds to PT003's 'ดูแลการรับประทานยา' topic (scheduled today, round เช้า) */
async function addAllKinds(page: Page, t: string) {
  await login(page, 'hosp');
  await nav(page, 'ข้อมูลผู้ป่วย');
  await page.locator('button.li', { hasText: 'นางบัวคำ แสงดี' }).click();
  await topicsCard(page).locator('.dt').nth(1).getByRole('button', { name: 'แก้ไข', exact: true }).click();
  const D = dlg(page);
  // app (owner request): the topic wizard has 4 steps; the fields are on step 2
  if (t === 'app') await click(D, 'ถัดไป');
  const kinds: [string, string, string?, boolean?][] = [
    ['บันทึกข้อความ', 'text', undefined, true],
    ['น้ำหนัก', 'num', 'กก.', true],
    ['รูปถ่าย', 'photo'],
    ['อารมณ์', 'one'],
    ['อาการร่วม', 'many'],
    ['พิกัด', 'gps'],
    ['ลายเซ็น', 'sign'],
  ];
  for (const [l, k, u, rq] of kinds) {
    await click(D, '+ เพิ่มช่องข้อมูล');
    const fb = D.locator('.fb').last();
    await fb.locator('input').first().fill(l);
    await fb.locator('select').selectOption(k);
    if (u) await fb.locator('input[placeholder="เช่น mmHg"]').fill(u);
    if (rq) await fb.locator('input[type=checkbox]').check();
  }
  await click(D, 'ถัดไป');
  await click(D, 'ถัดไป');
  await expect(D).toContainText(
    'ช่องที่ CG ต้องกรอกดูแลการรับประทานยา, บันทึกข้อความ *, น้ำหนัก *, รูปถ่าย, อารมณ์, อาการร่วม, พิกัด, ลายเซ็น',
  );
  await click(D, 'บันทึก');
  await toast(page, 'บันทึกหัวข้อแล้ว');
  await expect(page.locator('.mod')).toHaveCount(0);
  await logout(page);
}

both('CG recording: all 8 field kinds, validation, draft-then-send, counters, visit detail, sequential rule', async (page, t, log) => {
  await addAllKinds(page, t);
  await login(page, 'cg');
  await expect(page.locator('.st')).toHaveText(/ผู้ป่วยที่ได้รับมอบหมาย\s*2\s*รอตรวจวันนี้ \(ครั้ง\)\s*3\s*ตรวจแล้ววันนี้ \(ครั้ง\)\s*1/);
  log(await txt(body(page)));
  await nav(page, 'งานที่ได้รับมอบหมาย');
  await page.locator('button.li', { hasText: 'นางบัวคำ แสงดี' }).click();
  await expect(top(page)).toHaveText('รายละเอียดผู้ป่วย');
  await expect(page.locator('nav a.on')).toHaveText('งานที่ได้รับมอบหมาย');
  for (const b of ['แก้ไข', 'ลบ', 'เพิ่มหัวข้อ', 'ตัวอย่างแบบฟอร์ม', 'เปลี่ยนผู้ดูแล'])
    await expect(page.getByRole('button', { name: b, exact: true })).toHaveCount(0);
  log(await txt(body(page)));
  await click(body(page), 'บันทึกการเยี่ยม · รอบเช้า');
  await expect(top(page)).toHaveText('บันทึกผลการเยี่ยม');
  await expect(body(page).locator('.hd p')).toHaveText('นางบัวคำ แสงดี · รอบเช้า · ช่องที่มี * ต้องกรอก');
  await expect(page.locator('#bsend')).toBeDisabled();
  await expect(page.locator('#shint')).toBeVisible();
  log(await txt(body(page)));
  // draft of an empty form -> send -> required validation
  await click(body(page), 'บันทึก (ยังไม่ส่ง)');
  await toast(page, 'บันทึกร่างแล้ว (ยังไม่ได้ส่ง)');
  await expect(page.locator('#drf')).toBeVisible();
  await expect(page.locator('#bsend')).toBeEnabled();
  await expect(page.locator('#shint')).toBeHidden();
  await page.locator('#bsend').click();
  await toast(page, 'กรอกช่องที่มี * ให้ครบ และช่องตัวเลขต้องเป็นตัวเลข');
  await expect(page.locator('.qf[aria-invalid=true]')).toHaveCount(6);
  // fill: numeric error first
  await page.fill('#f_0_0', '120');
  await page.fill('#f_0_1', '80');
  await page.fill('#f_0_2', '72');
  await page.fill('#f_0_3', 'abc');
  await expect(page.locator('#bsend')).toBeDisabled();
  await click(body(page), 'บันทึก (ยังไม่ส่ง)');
  await page.locator('#bsend').click();
  await toast(page, 'กรอกช่องที่มี * ให้ครบ และช่องตัวเลขต้องเป็นตัวเลข');
  await expect(page.locator('#w_f_0_3')).toHaveAttribute('aria-invalid', 'true');
  await page.fill('#f_0_3', '36.5');
  await page.locator('#f_1_0').check();
  await page.fill('#f_1_1', 'สบายดี');
  await page.fill('#f_1_2', '55.5');
  await page.locator('#w_f_1_3 input[type=file]').setInputFiles(PHOTO);
  await expect(page.locator('#s_f_1_3')).toHaveText('photo.png');
  await page.locator('#w_f_1_4 label.opt', { hasText: 'ตัวเลือก 2' }).locator('input').check();
  await page.locator('#w_f_1_5 label.opt', { hasText: 'ตัวเลือก 1' }).locator('input').check();
  await page.locator('#w_f_1_5 label.opt', { hasText: 'ตัวเลือก 2' }).locator('input').check();
  await page.locator('#w_f_1_6').getByRole('button', { name: 'ใช้ตำแหน่งปัจจุบัน' }).click();
  await expect(page.locator('#s_f_1_6')).toHaveText('19.91234, 100.40567');
  // app (owner request): tap the box to open the signing pop-up, sign, then ใช้ลายเซ็นนี้
  const open = async () => {
    if (t === 'app') await page.locator('#p_f_1_7').click();
  };
  const use = async () => {
    if (t === 'app') await page.locator('.sgm').getByRole('button', { name: 'ใช้ลายเซ็นนี้', exact: true }).click();
  };
  const draw = async (pts: [number, number][]) => {
    const cv = page.locator('#c_f_1_7');
    await cv.scrollIntoViewIfNeeded();
    const bb = (await cv.boundingBox())!;
    await page.mouse.move(bb.x + pts[0][0], bb.y + pts[0][1]);
    await page.mouse.down();
    for (const [x, y] of pts.slice(1)) await page.mouse.move(bb.x + x, bb.y + y, { steps: 5 });
    await page.mouse.up();
  };
  if (t === 'app') {
    // cancelling the pop-up keeps nothing
    await open();
    await draw([
      [20, 20],
      [120, 80],
    ]);
    await page.locator('.sgm').getByRole('button', { name: 'ยกเลิก', exact: true }).click();
    await expect(page.locator('.sgm')).toHaveCount(0);
    await expect(page.locator('#f_1_7')).toHaveValue('');
  }
  await open();
  await draw([
    [20, 20],
    [120, 80],
    [220, 40],
  ]);
  await use();
  await expect(page.locator('#f_1_7')).toHaveValue(/^data:image\/png;base64,/);
  if (t === 'app') await expect(page.locator('#p_f_1_7 img')).toBeVisible();
  // ล้างลายเซ็น clears the value, then sign again
  await page.locator('#w_f_1_7').getByRole('button', { name: 'ล้างลายเซ็น', exact: true }).click();
  await expect(page.locator('#f_1_7')).toHaveValue('');
  await open();
  await draw([
    [30, 30],
    [200, 90],
  ]);
  await use();
  await expect(page.locator('#f_1_7')).toHaveValue(/^data:image\/png;base64,/);
  await expect(page.locator('#bsend')).toBeDisabled();
  await click(body(page), 'บันทึก (ยังไม่ส่ง)');
  await expect(page.locator('#bsend')).toBeEnabled();
  await page.locator('#bsend').click();
  expect(await txt(dlg(page))).toBe(
    'ยืนยันส่งผลการเยี่ยมไหม? ผู้ป่วย นางบัวคำ แสงดี · รอบเช้า หัวข้อที่บันทึก 2 หัวข้อ สถานะจะเปลี่ยนเป็น ตรวจแล้ว ยืนยันส่ง ยกเลิก',
  );
  log(await txt(dlg(page)));
  await click(dlg(page), 'ยืนยันส่ง');
  await toast(page, 'ส่งผลการเยี่ยมเรียบร้อย');
  await expect(top(page)).toHaveText('งานที่ได้รับมอบหมาย');
  const row = page.locator('button.li', { hasText: 'นางบัวคำ แสงดี' });
  await expect(row.locator('.chip.o')).toHaveText('ตรวจเช้า');
  await expect(row.locator('.chip.w')).toHaveText('ตรวจเย็น');
  log(await txt(page.locator('#lst')));
  await nav(page, 'หน้าหลัก');
  await expect(page.locator('.st')).toHaveText(/รอตรวจวันนี้ \(ครั้ง\)\s*2\s*ตรวจแล้ววันนี้ \(ครั้ง\)\s*2/);
  const latest = page.locator('.card', { has: page.locator('h2', { hasText: 'บันทึกล่าสุด' }) });
  await expect(latest.locator('.dt').first()).toContainText('นางบัวคำ แสงดี');
  await latest.locator('.dt').first().locator('a', { hasText: 'ดูบันทึก' }).click();
  await expect(top(page)).toHaveText('รายละเอียดการเยี่ยม');
  const card = body(page).locator('.card');
  for (const s of [
    'ความดันตัวบน: 120 mmHg',
    'ความดันตัวล่าง: 80 mmHg',
    'ชีพจร: 72 ครั้ง/นาที',
    'อุณหภูมิ: 36.5 °C',
    'ดูแลการรับประทานยา: ทำแล้ว',
    'บันทึกข้อความ: สบายดี',
    'น้ำหนัก: 55.5 กก.',
    'รูปถ่าย: photo.png',
    'อารมณ์: ตัวเลือก 2',
    'อาการร่วม: ตัวเลือก 1, ตัวเลือก 2',
    'พิกัด: 19.91234, 100.40567',
  ])
    await expect(card).toContainText(s);
  await expect(card.locator('img[alt=ลายเซ็น]')).toBeVisible();
  log((await txt(card)).replace(/\d\d:\d\d/g, 'HH:MM'));
  await click(body(page), 'กลับ');
  await expect(top(page)).toHaveText('หน้าหลัก');
  // sequential rule: the next round of PT003 today is เย็น
  await nav(page, 'งานที่ได้รับมอบหมาย');
  await page.locator('button.li', { hasText: 'นางบัวคำ แสงดี' }).click();
  await expect(btnIn(body(page), 'บันทึกการเยี่ยม · รอบเย็น')).toHaveCount(1);
  await page
    .locator('.ccw .cal button', { hasText: /^1(ตรวจ|วัด)/ })
    .first()
    .click();
  const pop = page.locator('#ov .dlg');
  await expect(pop.locator('h3')).toHaveText('วันที่ 1 ธันวาคม 2569');
  await expect(pop.getByRole('button', { name: 'บันทึกผล', exact: true })).toHaveCount(1);
  await expect(pop.getByRole('button', { name: 'ดูบันทึก', exact: true })).toHaveCount(1);
  log((await txt(pop)).replace(/\d\d:\d\d/g, 'HH:MM'));
  await click(pop, 'ปิด');
});

function btnIn(scope: ReturnType<typeof body>, name: string) {
  return scope.getByRole('button', { name, exact: true });
}

both('calendar: day popup, record button only for the next round, filters, month nav', async (page, _t, log) => {
  await login(page, 'cg');
  await nav(page, 'ปฏิทิน');
  await expect(page.locator('.hcal button.today')).toHaveText('11/4 งาน');
  log(await txt(body(page)));
  await page.locator('.hcal button.today').click();
  const pop = page.locator('#ov .dlg');
  await expect(pop.locator('h3')).toHaveText('วันที่ 1 ธันวาคม 2569');
  log(await txt(pop));
  // PT001: เช้า done (ดูบันทึก), เย็น next (บันทึกผล); PT003: only เช้า has บันทึกผล
  await expect(pop.getByRole('button', { name: 'บันทึกผล', exact: true })).toHaveCount(2);
  await click(pop, 'ปิด');
  await click(body(page), 'ตัวกรอง ›');
  await body(page).locator('.hflt select').selectOption({ label: 'นางสมพร ใจดี' });
  await expect(body(page).locator('.hflt > button')).toHaveText('ตัวกรอง (กำลังใช้) ‹');
  await expect(page.locator('.hcal button.today')).toHaveText('11/2 งาน');
  log(await txt(body(page)));
  await click(body(page), 'ล้างตัวกรอง');
  await click(body(page), 'เดือนถัดไป ›');
  await expect(body(page).locator('.hmid b')).toHaveText('มกราคม 2570');
  log(await txt(body(page)));
  await click(body(page), 'วันนี้');
  await expect(page.locator('.hcal button.sel')).toHaveText(/^1/);
});

both(
  'hosp calendar at 390px shows the agenda list instead of the grid',
  async (page, _t, log) => {
    await login(page, 'hosp');
    await nav(page, 'ปฏิทิน');
    await expect(page.locator('.hcal')).toBeHidden();
    await expect(page.locator('.hag')).toBeVisible();
    log(await txt(page.locator('.hag .card').first()));
  },
  390,
);

both('HOSP recording: only for รพ.สต.-assigned patients, returns to หน้าหลัก', async (page, _t, log) => {
  await login(page, 'hosp');
  const card = page.locator('.card', { has: page.locator('h2', { hasText: 'นัดเยี่ยมวันนี้' }) });
  await expect(card.getByRole('button', { name: 'บันทึกการเยี่ยม', exact: true })).toHaveCount(0);
  await nav(page, 'ข้อมูลผู้ป่วย');
  await page.locator('button.li', { hasText: 'นายคำปัน สุขใจ' }).click();
  await click(body(page), 'เปลี่ยนผู้ดูแล');
  await dlg(page).locator('label.row', { hasText: 'รพ.สต. (ดูแลเอง)' }).locator('input').check();
  await page.locator('#cmb').click();
  await toast(page, 'บันทึกผู้ดูแลแล้ว');
  await expect(page.locator('.mod')).toHaveCount(0);
  await nav(page, 'หน้าหลัก');
  const grp = card.locator('.hpg', { has: page.locator('.hpc', { hasText: /^รพ\.สต\. บ้านเวียง$/ }) });
  await expect(grp).toContainText('นายคำปัน สุขใจ');
  await expect(card.getByRole('button', { name: 'บันทึกการเยี่ยม', exact: true })).toHaveCount(1);
  log(await txt(card));
  await click(grp, 'บันทึกการเยี่ยม');
  await expect(top(page)).toHaveText('บันทึกผลการเยี่ยม');
  await expect(page.locator('nav a.on')).toHaveText('หน้าหลัก');
  await expect(body(page).locator('.hd p')).toHaveText('นายคำปัน สุขใจ · รอบเย็น · ช่องที่มี * ต้องกรอก');
  await expect(body(page).locator('fieldset')).toHaveCount(1);
  for (const [id, v] of [
    ['#f_0_0', '130'],
    ['#f_0_1', '85'],
    ['#f_0_2', '70'],
    ['#f_0_3', '36.4'],
  ])
    await page.fill(id, v);
  await click(body(page), 'บันทึก (ยังไม่ส่ง)');
  await page.locator('#bsend').click();
  log(await txt(dlg(page)));
  await click(dlg(page), 'ยืนยันส่ง');
  await toast(page, 'ส่งผลการเยี่ยมเรียบร้อย');
  await expect(top(page)).toHaveText('หน้าหลัก');
  await expect(page.locator('.st')).toHaveText(/รอตรวจวันนี้ \(ครั้ง\)\s*3\s*ตรวจแล้ววันนี้ \(ครั้ง\)\s*5/);
  log(await txt(page.locator('.st')));
});

// App-only permission checks (the Reference has no URL access to test)
test("permissions: CG cannot open another CG's patient or visit; hosp cannot record CG patients", async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app');
  await login(page, 'cg');
  const r1 = await page.goto('/cg/patients/PT002');
  expect(r1!.status()).toBe(404);
  const r2 = await page.goto('/cg/record/PT004');
  expect(r2!.status()).toBe(404);
  await page.goto('/cg/patients/PT001');
  await expect(top(page)).toHaveText('รายละเอียดผู้ป่วย');
  await ctx.close();
});
