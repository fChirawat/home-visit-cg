// Owner request: "ตำแหน่งบ้าน" in 1. ข้อมูลผู้ป่วย — picked on a map, saved as "lat, lng", shown with a Google Maps link.
import { expect, test } from '@playwright/test';
import { click, dlg, login, nav, start, toast } from '../e2e/driver';

test('house position: tap the map, save, shown with a Google Maps link; can be cleared', async ({ browser, baseURL }) => {
  const { ctx, page } = await start(browser, baseURL!, 'app', 1100, { extras: true });
  // map tiles come from the internet — not needed for the test
  await page.route('**/tile.openstreetmap.org/**', (r) => r.abort());
  await login(page, 'hosp');
  await nav(page, 'ข้อมูลผู้ป่วย');
  await page.locator('button.li').first().click();
  const info = page.locator('.card', { has: page.locator('h2', { hasText: '1. ข้อมูลผู้ป่วย' }) });
  // not set yet: no map, just a dash
  await expect(info.locator('.leaflet-container')).toHaveCount(0);
  await expect(info.locator('[data-extra]', { hasText: 'ตำแหน่งบ้าน' })).toContainText('-');

  await click(info, 'แก้ไข');
  const map = info.locator('.leaflet-container');
  await expect(map).toBeVisible();
  await expect(info).toContainText('ยังไม่ได้ปักหมุด');
  await map.click({ position: { x: 200, y: 120 } });
  await expect(page.locator('#f16')).toHaveValue(/^\d+\.\d{5}, \d+\.\d{5}$/);
  const loc = await page.locator('#f16').inputValue();
  await expect(info.locator('.hml')).toHaveText(`พิกัด ${loc}`);
  await click(info, 'บันทึกข้อมูล');
  await expect(dlg(page)).toContainText('ตำแหน่งบ้าน');
  await expect(dlg(page)).toContainText(loc);
  await click(dlg(page), 'ยืนยันบันทึก');
  await toast(page, 'บันทึกข้อมูลแล้ว');

  // view: a small map with the pin and a link to Google Maps
  await expect(info.locator('.leaflet-container')).toBeVisible();
  await expect(info.locator('.leaflet-marker-icon')).toHaveCount(1);
  const a = info.getByRole('link', { name: 'เปิดใน Google Maps' });
  await expect(a).toHaveAttribute('href', 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(loc.replace(/\s+/g, '')));

  // clear it again
  await click(info, 'แก้ไข');
  await click(info, 'ล้างตำแหน่ง');
  await expect(page.locator('#f16')).toHaveValue('');
  await click(info, 'บันทึกข้อมูล');
  await click(dlg(page), 'ยืนยันบันทึก');
  await toast(page, 'บันทึกข้อมูลแล้ว');
  await expect(info.locator('.leaflet-container')).toHaveCount(0);
  await ctx.close();
});
