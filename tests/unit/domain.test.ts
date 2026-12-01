// §11.5 Domain equivalence: for many patient/visit fixtures, TS output === Reference output
// (the Reference functions are executed in headless Chromium with the frozen "today" 2026-12-01).
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from '@playwright/test';
import { Engine, defF, nd, nextCgCode, pmDayTxt, tsum } from '@/lib/domain/engine';
import type { Patient, Topic, Visit, World } from '@/lib/domain/types';
import { AB } from '@/lib/format/thai';
import data from '../../reference/extract/data.json';

const REF = pathToFileURL(path.resolve('reference/prototype.html')).href;
const TODAY = { TY: 2026, TM: 11, TD: 1 };

// ---------- seeded random fixtures ----------
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
type Fix = { PT: Patient[]; V: Visit[] };
const base = (): Fix => JSON.parse(JSON.stringify({ PT: data.PT, V: data.V.map((v, i) => ({ ...v, id: 'v' + i, hr: String(v.hr), tp: String(v.tp) })) }));

function randomFixture(seed: number): Fix {
  const r = rng(seed),
    pick = <T>(a: T[]) => a[Math.floor(r() * a.length)];
  const F = base();
  const G = ['CG6911001', 'CG6911002', 'CG6911003', 'HOSP', ''];
  const rounds = ['ช', 'ก', 'ย', 'ชก', 'ชย', 'กย', 'ชกย'];
  F.PT.forEach((p) => {
    p.g = pick(G);
    const nt = Math.floor(r() * 4);
    p.tk = Array.from({ length: nt }, (_, k): Topic => {
      const d: Record<number, number[]> = {};
      for (const off of [-1, 0, 1, 2]) {
        if (r() < 0.35) continue;
        const n = off === 0 ? 31 : off === 1 ? 31 : off === -1 ? 30 : 28;
        d[off] = [...new Set(Array.from({ length: Math.floor(r() * 8) }, () => 1 + Math.floor(r() * n)))];
        if (off === 0 && r() < 0.5 && !d[0].includes(1)) d[0].push(1);
      }
      const name = pick(['วัดความดันโลหิต', 'วัดชีพจร', 'ดูแลการรับประทานยา', 'หัวข้อ ' + k]);
      return { n: name, s: pick(rounds), f: defF(name, 1), d };
    });
  });
  const nv = Math.floor(r() * 12);
  for (let i = 0; i < nv; i++) {
    const p = pick(F.PT),
      day = r() < 0.6 ? 1 : 1 + Math.floor(r() * 28),
      mon = r() < 0.8 ? 11 : 10,
      hh = String(6 + Math.floor(r() * 14)).padStart(2, '0'),
      mm = String(Math.floor(r() * 60)).padStart(2, '0');
    F.V.unshift({
      id: 'n' + i,
      p: p.id,
      g: p.g || 'CG6911001',
      d: `${day} ${AB[mon]} 2569 · ${hh}:${mm}`,
      s: 'ตรวจแล้ว',
      bp: '-',
      hr: '-',
      tp: '-',
      sy: '-',
      ac: '-',
      nt: '-',
      ev: 0,
      cm: '',
    });
  }
  return F;
}

const world = (F: Fix, role: 'hosp' | 'cg'): World => ({
  today: TODAY,
  role,
  me: role === 'cg' ? 'CG6911001' : 'HC001',
  meName: '',
  hospName: 'รพ.สต. บ้านเวียง',
  PT: F.PT,
  V: F.V,
  CGS: data.CGS,
  AC: [],
  nextCgCode: '',
  demo: true,
});

// ---------- Reference side ----------
let browser: Browser, page: Page;
beforeAll(async () => {
  browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
  const ctx = await browser.newContext({ timezoneId: 'Asia/Bangkok', locale: 'th-TH' });
  page = await ctx.newPage();
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.clock.setFixedTime(new Date('2026-12-01T10:00:00+07:00'));
  await page.goto(REF);
});
afterAll(async () => browser?.close());

/** Loads a fixture into the Reference globals and evaluates every domain function there. */
async function refOutputs(F: Fix, role: 'hosp' | 'cg') {
  return page.evaluate(
    ({ F, role }) => {
      /* eslint-disable */
      const W: any = window as any;
      const g = (n: string) => (0, eval)(n);
      const PT = g('PT'),
        V = g('V');
      PT.splice(0, PT.length, ...F.PT.map((p: any) => ({ ...p, tk: p.tk.map((t: any) => ({ ...t, d: g('mkd')({ ...t.d }) })) })));
      V.splice(0, V.length, ...F.V);
      g(`R='${role}';MI=0;HFC='';HFP=''`);
      const out: any = { pts: {}, hAppts: {}, hCnt: g('hCnt')(PT) };
      for (const p of PT) {
        const si = g('sinfo')(p);
        out.pts[p.id] = {
          sinfo: { c: si.c, t: si.t, part: si.part || null },
          sdl: g('sdl')(p),
          sch: [-1, 0, 1, 2, 3].map((i) => g('sch')(p, i)),
          rec: (() => {
            const s = g('recSpec')(p);
            return { c: s.c, T: s.T.map((o: any) => o.ti) };
          })(),
          chip: g('chipL')(p, si).replace(/<[^>]+>/g, '|'),
          tsum: p.tk.map((t: any) => g('tsum')(t)),
        };
      }
      for (const mi of [-1, 0, 1]) {
        g(`MI=${mi}`);
        out.hAppts[mi] = g('hAppts')().map((a: any) => ({ d: a.d, p: a.p.id, c: a.c, t: a.t || '', done: a.done, vi: a.vi }));
      }
      out.vd = V.map((v: any) => g('vd')(v));
      return out;
      /* eslint-enable */
    },
    { F, role },
  );
}

function tsOutputs(F: Fix, role: 'hosp' | 'cg') {
  const E = new Engine(world(F, role));
  const out: Record<string, unknown> & { pts: Record<string, unknown>; hAppts: Record<number, unknown> } = { pts: {}, hAppts: {}, hCnt: E.hCnt(F.PT) };
  const chipStr = (p: Patient, si: ReturnType<Engine['sinfo']>) => {
    // same flattening as the Reference string (tags -> '|')
    const L = E.chipLData(p);
    if (L) return `|${'|'}${L.rl2}||${L.chips.map((c) => `|${c.t}|`).join('')}||`;
    const D = E.chipDData(p, si) as { part?: { cls: string; t: string }[]; t?: string };
    if (D.part) return `|วันนี้: ${D.part.map((x) => `|${x.t}|`).join(' · ')}|`;
    return `|${D.t}|`;
  };
  for (const p of F.PT) {
    const si = E.sinfo(p),
      rs = E.recSpec(p);
    out.pts[p.id] = {
      sinfo: { c: si.c, t: si.t, part: si.part || null },
      sdl: E.sdl(p),
      sch: [-1, 0, 1, 2, 3].map((i) => E.sch(p, i)),
      rec: { c: rs.c, T: rs.T.map((o) => o.ti) },
      chip: chipStr(p, si),
      tsum: p.tk.map((t) => tsum(t)),
    };
  }
  for (const mi of [-1, 0, 1])
    out.hAppts[mi] = E.hAppts(mi, '', '').map((a) => ({ d: a.d, p: a.p.id, c: a.c, t: a.t || '', done: a.done, vi: a.v ? F.V.indexOf(a.v) : -1 }));
  out.vd = F.V.map((v) => E.vd(v));
  return out;
}

describe('domain equivalence (TS engine === Reference functions)', () => {
  it('seed fixture, hosp + cg', async () => {
    for (const role of ['hosp', 'cg'] as const) {
      const ref = await refOutputs(base(), role);
      expect((ref.hAppts[0] as unknown[]).length).toBeGreaterThan(20); // non-vacuous
      expect(tsOutputs(base(), role)).toEqual(ref);
    }
  });
  for (let seed = 1; seed <= 40; seed++)
    it(`random fixture #${seed}`, async () => {
      const F = randomFixture(seed);
      const role = seed % 2 ? 'hosp' : 'cg';
      expect(tsOutputs(F, role)).toEqual(await refOutputs(F, role));
    });

  it('defF (sample and non-sample) for every preset and custom names', async () => {
    const names = ['วัดความดันโลหิต', 'วัดชีพจร', 'วัดอุณหภูมิ', 'ดูแลการรับประทานยา', 'ฝึกการทรงตัวและกายภาพ', 'อื่นๆ', 'วัดความดัน ชีพจร อุณหภูมิ', 'ให้ยา'];
    for (const n of names)
      for (const smp of [0, 1]) expect(defF(n, smp)).toEqual(await page.evaluate(([n, s]) => (0, eval)('defF')(n, s), [n, smp] as const));
  });

  it('pmDayTxt / nd / nextCode', async () => {
    const cases: [string, number[], Record<number, number[]>][] = [
      ['all', [], { 0: [2, 3], 1: [1] }],
      ['wk', [1, 3], { 0: [7, 9], 1: [4] }],
      ['wk', [0, 6], {}],
      ['cus', [], { 0: [5], 1: [1, 2, 3] }],
    ];
    for (const [dm, wd, d] of cases) {
      const ref = await page.evaluate(
        ([dm, wd, d]) => {
          (0, eval)('PM={dm:' + JSON.stringify(dm) + ',wd:' + JSON.stringify(wd) + ',d:mkd(' + JSON.stringify(d) + ')}');
          return [(0, eval)('pmDayTxt')(), (0, eval)('nd')((0, eval)('PM'))];
        },
        [dm, wd, d] as const,
      );
      expect([pmDayTxt(dm, wd, nd({ d })), nd({ d })]).toEqual(ref);
    }
    const refCode = await page.evaluate(() => (0, eval)('nextCode')());
    expect(nextCgCode(data.CGS.length, TODAY, '6911')).toBe(refCode);
    // §14.7 intentional deviation: without CG_CODE_PREFIX the prefix is derived from today (ธ.ค. 2569 -> 6912)
    expect(nextCgCode(data.CGS.length, TODAY)).toBe('CG6912004');
  });
});
