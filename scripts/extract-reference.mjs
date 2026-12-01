// Phase 1 inventory: dumps the Reference's live data, constants, pages, functions, CSS classes and strings.
// Usage: node scripts/extract-reference.mjs
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { launchOpts, openRef } from './ref-harness.mjs';

const OUT = 'reference/extract';
fs.mkdirSync(path.join(OUT, 'pages'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'html'), { recursive: true });

// role -> [page, arg-expression] (arg evaluated inside the Reference)
export const PAGES = {
  admin: [['h'], ['aa']],
  hosp: [['h'], ['cg'], ['cga'], ['pt'], ['pta'], ['ptd', "'PT001'"], ['as'], ['sc'], ['rv'], ['rvd', '0'], ['rec', "'PT001'"]],
  cg: [['h'], ['tk'], ['ptd', "'PT001'"], ['sc'], ['hs'], ['hd', "V.findIndex(v=>v.g===ME)"], ['rec', "'PT001'"]],
};

const norm = (s) => s.replace(/\s+/g, ' ').trim();

const browser = await chromium.launch(launchOpts());
const { page } = await openRef(browser);

const data = await page.evaluate(() => {
  const plainTk = (t) => ({ n: t.n, s: t.s, f: t.f, d: Object.fromEntries(Object.entries(t.d).filter(([, v]) => v.length).map(([k, v]) => [k, [...v]])) });
  // eslint-disable-next-line no-undef
  return { AC, CGS, PT: PT.map((p) => ({ ...p, tk: p.tk.map(plainTk) })), V };
});
fs.writeFileSync(path.join(OUT, 'data.json'), JSON.stringify(data, null, 2));

const consts = await page.evaluate(() => ({
  // eslint-disable-next-line no-undef
  NAV, ROLE, SUB, PRESET, AB, MN, DN, DAYF, PRN, CL, TD, TM, TY, SECP, KN, ST,
}));
fs.writeFileSync(path.join(OUT, 'consts.json'), JSON.stringify(consts, null, 2));

const index = [];
for (const [role, list] of Object.entries(PAGES)) {
  for (const [pg, arg] of list) {
    await page.evaluate(`login('${role}');go('${pg}'${arg ? ',' + arg : ''})`);
    const key = `${role}.${pg}`;
    const txt = norm(await page.locator('.body').innerText());
    const html = await page.locator('#app').evaluate((e) => e.outerHTML);
    fs.writeFileSync(path.join(OUT, 'pages', key + '.txt'), txt + '\n');
    fs.writeFileSync(path.join(OUT, 'html', key + '.html'), html + '\n');
    index.push(key);
    await page.evaluate('logout()');
  }
}
// login screen
fs.writeFileSync(path.join(OUT, 'pages', 'login.txt'), norm(await page.locator('#app').innerText()) + '\n');
fs.writeFileSync(path.join(OUT, 'html', 'login.html'), (await page.locator('#app').evaluate((e) => e.outerHTML)) + '\n');

// top-level functions / consts of the Reference script
const src = fs.readFileSync('reference/prototype.html', 'utf8');
const script = src.slice(src.indexOf('<script>') + 8, src.lastIndexOf('</script>'));
const names = new Set();
for (const m of script.matchAll(/^(?:function\s+([A-Za-z_$][\w$]*)|(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=)/gm)) names.add(m[1] || m[2]);
for (const m of script.matchAll(/^(?:const|let)\s+[^\n]*/gm)) {
  // also catch "const a=..,b=.." declared on one line
  for (const z of m[0].matchAll(/[,;\s]([A-Za-z_$][\w$]*)\s*=(?!=|>)/g)) if (z[1].length <= 8) names.add(z[1]);
}
for (const m of script.matchAll(/^\{?function\s+([A-Za-z_$][\w$]*)/gm)) names.add(m[1]);
for (const m of script.matchAll(/;function\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1]);
// keep only names that really are top-level globals of the Reference script, tagged with their kind
const kinds = await page.evaluate((list) => {
  const o = {};
  for (const n of list) {
    try {
      const t = (0, eval)('typeof ' + n);
      if (t !== 'undefined') o[n] = t;
    } catch {
      /* not a global */
    }
  }
  return o;
}, [...names]);
fs.writeFileSync(
  path.join(OUT, 'functions.txt'),
  Object.keys(kinds)
    .sort()
    .map((n) => `${n}\t${kinds[n]}`)
    .join('\n') + '\n',
);

// PG keys (final)
const pgKeys = await page.evaluate(() => Object.keys(PG)); // eslint-disable-line no-undef
fs.writeFileSync(path.join(OUT, 'pg-keys.json'), JSON.stringify(pgKeys, null, 2));

// CSS classes used in the stylesheet
const css = src.slice(src.indexOf('<style>') + 7, src.indexOf('</style>'));
const classes = [...new Set([...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]))].sort();
fs.writeFileSync(path.join(OUT, 'css-classes.json'), JSON.stringify(classes, null, 2));

fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index, null, 2));
await browser.close();
console.log(`extracted ${index.length} pages, ${pgKeys.length} PG keys, ${names.size} names, ${classes.length} classes`);
