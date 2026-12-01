// Records which Reference functions a test executed (V8 precise coverage) -> reference/extract/coverage/*.json.
// scripts/gen-parity.mjs turns this into evidence lines in PARITY.md.
import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';

const DIR = path.resolve('reference/extract/coverage');

export async function covStart(page: Page) {
  await page.coverage.startJSCoverage({ resetOnNavigation: false, reportAnonymousScripts: true });
}

export async function covStop(page: Page, tag: string) {
  const entries = await page.coverage.stopJSCoverage();
  const fns = new Set<string>();
  for (const e of entries) {
    if (!e.url.startsWith('file:')) continue;
    for (const f of e.functions) if (f.functionName && f.ranges[0] && f.ranges[0].count > 0) fns.add(f.functionName);
  }
  fs.mkdirSync(DIR, { recursive: true });
  const file = path.join(DIR, tag.replace(/[^\w.-]+/g, '_').slice(0, 120) + '.json');
  fs.writeFileSync(file, JSON.stringify({ tag, fns: [...fns].sort() }, null, 1));
}
