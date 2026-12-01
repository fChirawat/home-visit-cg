// §11.3 visual parity: full-page screenshots at 390 / 768 / 1100 / 1913, pixelmatch threshold 0.1, <= 0.5 % differing pixels.
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { PAGE_MATRIX, appLogin, appUrl, bodyText, newApp, newRef, refGo, resetApp } from '../helpers';

const WIDTHS = [390, 768, 1100, 1913];
const DIFFS = path.resolve('tests/parity/__diffs__');
fs.mkdirSync(DIFFS, { recursive: true });

// §14.3: header sub-lines with a hard-coded date differ by design -> masked on both sides
const DATED = new Set(['hosp.h', 'cg.h']);

async function shot(page: Page, key: string) {
  const mask = DATED.has(key) ? [page.locator('.body > .hd p, .body > .rcw > .hd p').first()] : [];
  return page.screenshot({ fullPage: true, animations: 'disabled', caret: 'hide', mask, maskColor: '#ff00ff' });
}

function compare(a: Buffer, b: Buffer, name: string) {
  const A = PNG.sync.read(a),
    B = PNG.sync.read(b);
  const w = Math.max(A.width, B.width),
    h = Math.max(A.height, B.height);
  const pad = (P: PNG) => {
    if (P.width === w && P.height === h) return P;
    const o = new PNG({ width: w, height: h });
    o.data.fill(0);
    PNG.bitblt(P, o, 0, 0, P.width, P.height, 0, 0);
    return o;
  };
  const AA = pad(A),
    BB = pad(B),
    diff = new PNG({ width: w, height: h });
  const n = pixelmatch(AA.data, BB.data, diff.data, w, h, { threshold: 0.1 });
  const ratio = n / (w * h);
  if (ratio > 0) fs.writeFileSync(path.join(DIFFS, name + '.png'), PNG.sync.write(diff));
  return { ratio, n, sizeRef: `${A.width}x${A.height}`, sizeApp: `${B.width}x${B.height}` };
}

for (const [role, pg, arg] of PAGE_MATRIX) {
  const key = `${role}.${pg}`;
  const name = `${key}${arg ? '(' + arg.replace(/'/g, '') + ')' : ''}`;
  test(`visual parity ${name}`, async ({ browser, baseURL }) => {
    const { ctx: rc, page: ref } = await newRef(browser);
    const { ctx: ac, page: app } = await newApp(browser, baseURL!);
    await resetApp(app);
    await appLogin(app, role);
    await refGo(ref, role, pg, arg);
    await app.goto(appUrl(role, pg, arg));
    await bodyText(app);
    const bad: string[] = [];
    for (const w of WIDTHS) {
      await ref.setViewportSize({ width: w, height: 900 });
      await app.setViewportSize({ width: w, height: 900 });
      await ref.evaluate(() => window.scrollTo(0, 0));
      await app.evaluate(() => window.scrollTo(0, 0));
      const r = compare(await shot(ref, key), await shot(app, key), `${name}@${w}`);
      if (r.ratio > 0.005) bad.push(`${w}px: ${(r.ratio * 100).toFixed(3)}% (${r.n}px) ref ${r.sizeRef} app ${r.sizeApp}`);
    }
    expect(bad, `visual diffs for ${name}`).toEqual([]);
    await rc.close();
    await ac.close();
  });
}

test('visual parity login screen', async ({ browser, baseURL }) => {
  const { ctx: rc, page: ref } = await newRef(browser);
  const { ctx: ac, page: app } = await newApp(browser, baseURL!);
  await app.goto('/login');
  await app.waitForLoadState('networkidle');
  const bad: string[] = [];
  for (const w of WIDTHS) {
    await ref.setViewportSize({ width: w, height: 900 });
    await app.setViewportSize({ width: w, height: 900 });
    const r = compare(await shot(ref, 'login'), await shot(app, 'login'), `login@${w}`);
    if (r.ratio > 0.005) bad.push(`${w}px: ${(r.ratio * 100).toFixed(3)}%`);
  }
  expect(bad).toEqual([]);
  await rc.close();
  await ac.close();
});
