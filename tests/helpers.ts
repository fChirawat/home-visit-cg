// Shared helpers: drive the Reference (file://, frozen clock) and the App (memory backend) identically.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import { SEED } from '../src/lib/data/seed';
import { covStart } from './coverage';

export const REF_URL = pathToFileURL(path.resolve('reference/prototype.html')).href;
export const FIXED = '2026-12-01T10:00:00+07:00';

/** Reference visit index -> App visit uuid (seed order = Reference V order). */
export const visitId = (i: number) => SEED.visits[i].id;

export const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

/** §14.3: the header sub-lines that hard-code '20 พ.ย. 2569' show today's date in the app. */
export const stripDates = (s: string) => s.replace(/(· )20 พ\.ย\. 2569(?! ·)/g, '$1<TODAY>').replace(/(· )1 ธ\.ค\. 2569(?! ·)/g, '$1<TODAY>');

/**
 * Owner-requested additions that the prototype does not have (bell, CG phone…) carry data-extra.
 * The prototype-comparison tests hide them (and show [data-ref], the prototype's wording where the app's text was
 * changed on purpose) so the rest of each screen is still compared 1:1;
 * tests/extras covers the additions themselves.
 */
export async function hideExtras(ctx: BrowserContext) {
  await ctx.addInitScript(() => {
    const add = () => {
      // owner-requested phone layout (src/styles/mobile.css) is off for the prototype comparison
      document.documentElement?.setAttribute('data-noextra', '');
      if (document.getElementById('__hide_extras')) return;
      const s = document.createElement('style');
      s.id = '__hide_extras';
      s.textContent = '[data-extra]{display:none!important}[data-ref]{display:inline!important}';
      (document.head || document.documentElement).appendChild(s);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add);
    else add();
  });
}

export async function blockFonts(p: Page | BrowserContext) {
  await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
}

export async function newRef(browser: Browser, viewport = { width: 1100, height: 900 }, coverage = false) {
  const ctx = await browser.newContext({ timezoneId: 'Asia/Bangkok', locale: 'th-TH', viewport, deviceScaleFactor: 1 });
  await blockFonts(ctx);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(FIXED));
  if (coverage) await covStart(page);
  await page.goto(REF_URL);
  return { ctx, page };
}

export async function refGo(page: Page, role: string, pg: string, arg?: string) {
  await page.evaluate(`(()=>{ if(typeof R!=='undefined'&&R!=='${role}'){logout()} if(!R)login('${role}'); go('${pg}'${arg ? ',' + arg : ''}) })()`);
}

export async function resetApp(page: Page) {
  const r = await page.request.post('/api/test/reset');
  if (!r.ok()) throw new Error('reset failed');
}

export async function newApp(browser: Browser, baseURL: string, viewport = { width: 1100, height: 900 }) {
  const ctx = await browser.newContext({ baseURL, timezoneId: 'Asia/Bangkok', locale: 'th-TH', viewport, deviceScaleFactor: 1 });
  await blockFonts(ctx);
  await hideExtras(ctx);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(FIXED));
  return { ctx, page };
}

const CARD: Record<string, string> = { admin: 'ผู้ดูแลระบบ', hosp: 'เจ้าหน้าที่ รพ.สต.', cg: 'ผู้ดูแลคนไข้ (CG)' };
const HOME: Record<string, string> = { admin: '/admin', hosp: '/hosp', cg: '/cg' };

export async function appLogin(page: Page, role: string) {
  await page.goto('/login');
  if (!page.url().endsWith('/login')) {
    // already signed in as someone: sign out first
    await page.goto('/api/logout');
  }
  await page.locator('.rb', { hasText: CARD[role] }).click();
  await page.waitForURL((u) => u.pathname === HOME[role]);
  await page.locator('.body').waitFor();
}

/** Reference page key + arg -> App URL */
export function appUrl(role: string, pg: string, arg?: string): string {
  const a = arg ? arg.replace(/'/g, '') : '';
  const vi = /^\d+$/.test(a) ? visitId(Number(a)) : '';
  const T: Record<string, string> = {
    'admin.h': '/admin',
    'admin.aa': '/admin/accounts/new',
    'hosp.h': '/hosp',
    'hosp.cg': '/hosp/cg',
    'hosp.cga': '/hosp/cg/new',
    'hosp.pt': '/hosp/patients',
    'hosp.pta': '/hosp/patients/new',
    'hosp.ptd': `/hosp/patients/${a}`,
    'hosp.as': '/hosp/assign',
    'hosp.sc': '/hosp/calendar',
    'hosp.rv': '/hosp/calendar',
    'hosp.rvd': `/hosp/visits/${vi}`,
    'hosp.rec': `/hosp/record/${a}`,
    'cg.h': '/cg',
    'cg.tk': '/cg/tasks',
    'cg.ptd': `/cg/patients/${a}`,
    'cg.sc': '/cg/calendar',
    'cg.hs': '/cg/history',
    'cg.hd': `/cg/visits/${vi}`,
    'cg.rec': `/cg/record/${a}`,
  };
  return T[`${role}.${pg}`];
}

/** Text of the main region (.body) — waits for client hydration to settle. */
export async function bodyText(page: Page) {
  await page.locator('.body').waitFor();
  await page.waitForLoadState('networkidle');
  return norm(await page.locator('.body').innerText());
}

/** Sequence of class lists of all `.body` descendants (DOM-class parity). */
export async function bodyClasses(page: Page) {
  return page.locator('.body').evaluate((b) =>
    [...b.querySelectorAll('*')]
      .filter((e) => !e.closest('[data-extra]'))
      .map((e) => (e.getAttribute('class') || '').split(/\s+/).filter(Boolean).join('.'))
      .filter(Boolean),
  );
}

/** Every role x page x representative argument (Reference keys). */
export const PAGE_MATRIX: [string, string, string?][] = [
  ['admin', 'h'],
  ['admin', 'aa'],
  ['hosp', 'h'],
  ['hosp', 'cg'],
  ['hosp', 'cga'],
  ['hosp', 'pt'],
  ['hosp', 'pta'],
  ['hosp', 'ptd', "'PT001'"],
  ['hosp', 'ptd', "'PT005'"],
  ['hosp', 'as'],
  ['hosp', 'sc'],
  ['hosp', 'rv'],
  ['hosp', 'rvd', '0'],
  ['hosp', 'rvd', '3'],
  ['hosp', 'rec', "'PT001'"],
  ['cg', 'h'],
  ['cg', 'tk'],
  ['cg', 'ptd', "'PT001'"],
  ['cg', 'ptd', "'PT003'"],
  ['cg', 'sc'],
  ['cg', 'hs'],
  ['cg', 'hd', '0'],
  ['cg', 'rec', "'PT001'"],
  ['cg', 'rec', "'PT003'"],
];
