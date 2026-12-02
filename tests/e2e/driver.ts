// One driver for both targets: the Reference (file://) and the App share the same DOM, so the same
// locators / inputs / assertions run on both. Each flow also records a transcript; the App's transcript
// must equal the Reference's.
import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import { FIXED, REF_URL, blockFonts, hideExtras, norm, resetApp, stripDates } from '../helpers';
import { covStart, covStop } from '../coverage';

export type Target = 'ref' | 'app';
export type Flow = (page: Page, t: Target, log: (s: string) => void) => Promise<void>;

export const GEO = { latitude: 19.91234, longitude: 100.40567 };
const CARD: Record<string, string> = { admin: 'ผู้ดูแลระบบ', hosp: 'เจ้าหน้าที่ รพ.สต.', cg: 'ผู้ดูแลคนไข้ (CG)' };

export type Opts = { width?: number; noGeo?: boolean; init?: string; extras?: boolean /* keep data-extra elements visible */ };

export async function start(browser: Browser, baseURL: string, t: Target, width = 1100, o: Opts = {}) {
  const ctx = await browser.newContext({
    baseURL,
    timezoneId: 'Asia/Bangkok',
    locale: 'th-TH',
    viewport: { width, height: 900 },
    deviceScaleFactor: 1,
    ...(o.noGeo ? {} : { geolocation: GEO, permissions: ['geolocation'] }),
  });
  await blockFonts(ctx);
  if (t === 'app' && !o.extras) await hideExtras(ctx);
  if (o.init) await ctx.addInitScript(o.init);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(FIXED));
  if (t === 'ref') {
    await covStart(page);
    await page.goto(REF_URL);
  }
  else {
    await resetApp(page);
    await page.goto('/login');
  }
  await page.locator('.lg').waitFor();
  return { ctx, page };
}

export async function login(page: Page, role: string) {
  await page.locator('.rb', { hasText: CARD[role] }).click();
  await expect(top(page)).toHaveText('หน้าหลัก');
}
export async function logout(page: Page) {
  await page.locator('a.out').click();
  await expect(page.locator('.lg h2')).toHaveText('เข้าสู่ระบบ');
}

export const top = (p: Page) => p.locator('.top > span').first();
export const body = (p: Page) => p.locator('.body');
export const dlg = (p: Page) => p.locator('.mod .dlg').last();
export const reEx = (s: string) => new RegExp('^' + s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$');

export const btn = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true });
export async function click(scope: Page | Locator, name: string) {
  await btn(scope, name).first().click();
}
export async function nav(page: Page, name: string) {
  await page.locator('nav a', { hasText: reEx(name) }).click();
  await expect(top(page)).toHaveText(name);
}
export async function toast(page: Page, text: string) {
  await expect(page.locator('.toast', { hasText: reEx(text) }).first()).toBeVisible();
}
/** normalized text of a locator (dates per §14.3 neutralized) */
export async function txt(l: Locator) {
  return stripDates(norm(await l.innerText()));
}

/** Runs a flow on the Reference and on the App and compares transcripts. */
export function both(name: string, flow: Flow, width?: number, o: Opts = {}) {
  test(name, async ({ browser, baseURL }) => {
    const logs: Record<Target, string[]> = { ref: [], app: [] };
    for (const t of ['ref', 'app'] as Target[]) {
      const { ctx, page } = await start(browser, baseURL!, t, width, o);
      try {
        await flow(page, t, (s) => logs[t].push(s));
        if (t === 'ref') await covStop(page, 'e2e › ' + name);
      } catch (e) {
        throw new Error(`[${t}] ${(e as Error).message}`);
      } finally {
        await ctx.close();
      }
    }
    expect(logs.app).toEqual(logs.ref);
    expect(logs.ref.length).toBeGreaterThan(0);
  });
}
