// Records which Reference functions a test executed (V8 precise coverage) -> reference/extract/coverage/*.json.
// scripts/gen-parity.mjs turns this into evidence lines in PARITY.md.
import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';

const DIR = path.resolve('reference/extract/coverage');

export async function covStart(page: Page) {
  // collect every class name the Reference ever renders (dialogs/toasts included)
  await page.addInitScript(() => {
    const w = window as unknown as { __cls: Set<string> };
    w.__cls = new Set();
    const add = (e: Element) => e.classList && e.classList.forEach((c) => w.__cls.add(c));
    new MutationObserver((ms) => {
      for (const m of ms) {
        if (m.type === 'attributes') add(m.target as Element);
        m.addedNodes.forEach((n) => {
          if (n.nodeType === 1) {
            add(n as Element);
            (n as Element).querySelectorAll('[class]').forEach(add);
          }
        });
      }
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  });
  await page.coverage.startJSCoverage({ resetOnNavigation: false, reportAnonymousScripts: true });
}

export async function covStop(page: Page, tag: string) {
  const cls = await page.evaluate(() => [...((window as unknown as { __cls?: Set<string> }).__cls || [])]).catch(() => []);
  const entries = await page.coverage.stopJSCoverage();
  const fns = new Set<string>();
  for (const e of entries) {
    if (!e.url.startsWith('file:')) continue;
    for (const f of e.functions) if (f.functionName && f.ranges[0] && f.ranges[0].count > 0) fns.add(f.functionName);
  }
  fs.mkdirSync(DIR, { recursive: true });
  const file = path.join(DIR, tag.replace(/[^\w.-]+/g, '_').slice(0, 120) + '.json');
  fs.writeFileSync(file, JSON.stringify({ tag, fns: [...fns].sort(), cls: cls.sort() }, null, 1));
}
