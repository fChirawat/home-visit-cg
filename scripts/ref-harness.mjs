// Shared helpers to drive the Reference prototype headlessly with a frozen clock.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const REF_URL = pathToFileURL(path.resolve('reference/prototype.html')).href;
export const FIXED = '2026-12-01T10:00:00+07:00';
/** Optional override of the Chromium binary (PW_CHROMIUM=path) */
export const launchOpts = () => (process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});

/** Open the Reference in a page with the frozen "today" and Bangkok TZ. */
export async function openRef(browser, opts = {}) {
  const ctx = await browser.newContext({ timezoneId: 'Asia/Bangkok', locale: 'th-TH', viewport: opts.viewport || { width: 1100, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(opts.time || FIXED));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.goto(REF_URL);
  return { ctx, page };
}
