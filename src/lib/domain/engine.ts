// Pure domain logic — a line-by-line TypeScript port of the Reference's final function definitions.
// No I/O. Shared by server (validation) and client (rendering).
import { AB, DAYF, MN, PRN, TL } from '@/lib/format/thai';
import type { Field, Patient, Role, Today, Topic, Visit, World } from './types';

export const RND = 'ชกย';
export const PRESET = ['วัดความดันโลหิต', 'วัดชีพจร', 'วัดอุณหภูมิ', 'ดูแลการรับประทานยา', 'ฝึกการทรงตัวและกายภาพ', 'อื่นๆ'];
export const SECP = ['อื่นๆ', 'ดูแลการรับประทานยา', 'ฝึกการทรงตัวและกายภาพ'];
export const pmSec = (n: string) => SECP.includes(n);
export const KN: Record<string, string> = {
  text: 'พิมพ์ข้อความ',
  num: 'ตัวเลข',
  check: 'ติ๊กถูก',
  photo: 'ถ่ายรูป',
  one: 'เลือกหนึ่งข้อ',
  many: 'เลือกหลายข้อ',
  gps: 'พิกัดตำแหน่ง',
  sign: 'ลายเซ็นผู้ป่วย',
};
export const NUM_RE = /^-?\d+(\.\d+)?$/;

// ---- grouped items (owner request: IN HOME SSS) ----
/** x: id of the typed-in part of a choice with a blank ("สูบวันละ … มวน"); calc: ids of [weight, height] for a BMI field */
/** when: every [field id, answer] that must hold for the field to be shown (its own condition + its source's, chained) */
export type Leaf = { id: string; f: Field; lab: string; x?: string; calc?: [string, string]; when?: [string, string][] };
/** a conditional sub-field is in play only while its condition holds (hidden ones are not validated nor saved) */
export const leafOn = (lf: Leaf, val: (id: string) => unknown) => !lf.when || lf.when.every(([k, v]) => condMet(val(k), v));
/** a condition holds when the answer is v, or v is one of the ticks of a เลือกหลายข้อ answer ("a, b") */
export const condMet = (ans: unknown, v: string) => {
  const s = String(ans ?? '');
  return s === v || s.split(', ').includes(v);
};
/** conditions of sub-field si of a group (chained through the sub-fields it depends on) */
export function subConds(sub: Field[], si: number, idOf: (i: number) => string): [string, string][] {
  const r: [string, string][] = [];
  const seen = new Set<number>();
  for (let i = si; sub[i]?.sh && !seen.has(i); ) {
    seen.add(i);
    const { i: src, v } = sub[i].sh!;
    if (src === i || !sub[src]) break;
    r.push([idOf(src), v]);
    i = src;
  }
  return r;
}
/** every fillable field of a topic: plain field → `<pre>_<fi>`, sub-field of a group → `<pre>_<fi>_<si>` (label "item · sub") */
export function leaves(fs: Field[], pre: string, numbered = false): Leaf[] {
  const r: Leaf[] = [];
  // owner (IN HOME SSS): labels carry the item number — "2. ภาวะโภชนาการ · น้ำหนัก" (owner: no word "ข้อ")
  if (numbered) fs = fs.map((f, fi) => ({ ...f, l: `${fi + 1}. ${f.l}` }));
  const extra = (lf: Leaf): Leaf => (lf.f.k === 'one' && (lf.f.o || []).some(hasBlank) ? { ...lf, x: lf.id + '_x' } : lf);
  fs.forEach((f, fi) => {
    if (f.sub && f.sub.length)
      f.sub.forEach((s, si) => {
        const lf: Leaf = { id: `${pre}_${fi}_${si}`, f: s, lab: `${f.l} · ${s.l}` };
        if (s.cb && f.sub![s.cb.w] && f.sub![s.cb.h]) lf.calc = [`${pre}_${fi}_${s.cb.w}`, `${pre}_${fi}_${s.cb.h}`];
        const w = subConds(f.sub!, si, (i) => `${pre}_${fi}_${i}`);
        if (w.length) lf.when = w;
        r.push(extra(lf));
      });
    else r.push(extra({ id: `${pre}_${fi}`, f, lab: f.l }));
  });
  return r;
}

// ---- choices with a blank to type in (owner: "สูบวันละ … มวน", "เลิกมาแล้ว … ปี") ----
const BLANK_RE = /…|\.{3,}/;
export const hasBlank = (o: string) => BLANK_RE.test(o);
/** the text before and after the blank of an option ("สูบวันละ … มวน" → ["สูบวันละ ", " มวน"]) */
export const splitBlank = (o: string): [string, string] => {
  const m = BLANK_RE.exec(o);
  return m ? [o.slice(0, m.index), o.slice(m.index + m[0].length)] : [o, ''];
};
/** saved text of a choice: its blank replaced by what was typed */
export const oneShown = (v: string, x: string) => (v && hasBlank(v) ? v.replace(BLANK_RE, String(x ?? '').trim() || '…') : v);
/** a chosen option with a blank needs the blank filled in */
export const blankBad = (v: string, x: string) => !!v && hasBlank(v) && !String(x ?? '').trim();
export const blankMsg = (f: Field, v: string) => `เลือก “${v}” ใน “${f.l}” แล้ว ต้องพิมพ์ตัวเลขในช่องว่างด้วย`;

// ---- per-person rows (owner, ข้อ 4: one row per family member with a disease) ----
export const ROW_MAX = 20;
/** default hints of the two boxes of a row (owner, ข้อ 4) */
export const ROW_HINTS: [string, string] = ['เป็นโรคอะไร', 'เลือกคนในบ้าน'];
export const rowHints = (f: Field): [string, string] => [f.rh?.[0]?.trim() || ROW_HINTS[0], f.rh?.[1]?.trim() || ROW_HINTS[1]];
export const ROWS_NEED = 'ช่องที่เพิ่มแถวตามจำนวน ต้องมีตัวเลือกในแถวอย่างน้อย 1 ตัวเลือก';
/** how many rows a typed count opens (whole number, 0..ROW_MAX) */
export const rowCount = (v: unknown) => {
  const s = String(v ?? '').trim();
  return /^\d+$/.test(s) ? Math.min(Number(s), ROW_MAX) : 0;
};
/** ids of row n (0-based): the disease (typed) and the person (chosen) */
export const rowIds = (id: string, n: number): [string, string] => [`${id}_r${n}_d`, `${id}_r${n}_p`];
/** every row id of a count field for its current value */
export const allRowIds = (id: string, v: unknown) => Array.from({ length: rowCount(v) }, (_, n) => rowIds(id, n)).flat();
/** each opened row needs both the disease and the person */
export const rowsBad = (id: string, v: unknown, get: (k: string) => unknown) => allRowIds(id, v).some((k) => !String(get(k) ?? '').trim());
/** saved text: "2 คน: เบาหวาน (พ่อ), ความดันสูง (แม่)" */
export function rowsShown(f: Field, id: string, v: string, get: (k: string) => unknown) {
  if (!v) return v;
  const n = rowCount(v);
  const head = v + (f.u ? ' ' + f.u : '');
  if (!n) return head;
  const rows = Array.from({ length: n }, (_, i) => {
    const [d, p] = rowIds(id, i);
    return `${String(get(d) ?? '').trim() || '-'} (${String(get(p) ?? '').trim() || '-'})`;
  });
  return `${head}: ${rows.join(', ')}`;
}
export const rowsMsg = (f: Field) => {
  const [a, b] = rowHints(f);
  return `กรอก “${a}” และ “${b}” ให้ครบทุกแถวของ “${f.l}”`;
};

/** BMI = kg / m², 1 decimal; '' until both are valid positive numbers */
export function bmi(w: string, h: string): string {
  const ws = String(w ?? '').trim(),
    hs = String(h ?? '').trim();
  if (!NUM_RE.test(ws) || !NUM_RE.test(hs)) return '';
  const W = Number(ws),
    H = Number(hs) / 100;
  return W > 0 && H > 0 ? (W / (H * H)).toFixed(1) : '';
}

// ---- score fields (owner request: IN HOME SSS) ----
/** meaning of a score value, '' when empty or outside every band */
export function scoreBand(f: Field, v: string): string {
  if (!f.sc || !/^\d+$/.test(v)) return '';
  const n = Number(v);
  const b = f.sc.bd.find(([a, z]) => n >= a && n <= z);
  return b ? b[2] : '';
}
/** a filled-in score must be a whole number within mn..mx */
export const scoreBad = (f: Field, v: string) => !!f.sc && !!v && !(/^\d+$/.test(v) && +v >= f.sc.mn && +v <= f.sc.mx);
export const scoreMsg = (f: Field) => `คะแนน “${f.l}” ต้องเป็นเลขจำนวนเต็ม ${f.sc!.mn}–${f.sc!.mx}`;
/** saved / shown value of a num field: "12 คะแนน (meaning)" */
export function numShown(f: Field, v: string): string {
  if (!v) return v;
  const band = scoreBand(f, v);
  return v + (f.u ? ' ' + f.u : '') + (band ? ` (${band})` : '');
}

/** Topic days for a month offset (Reference `mkd` proxy: missing offsets read as []). */
export const tdays = (t: Pick<Topic, 'd'>, i: number): number[] => t.d[i] || [];

/** nd(t): number of scheduled days across all offsets */
export const nd = (t: Pick<Topic, 'd'>) => Object.values(t.d).reduce((a, v) => a + v.length, 0);
export const tsum = (t: Topic) => `${t.n} · ${t.s.length} ครั้งต่อวัน (${TL(t.s)}) · ${nd(t)} วัน`;

/** defF(name, sample) */
export function defF(n: string, smp?: boolean | number): Field[] {
  const N = (l: string, u: string): Field => ({ l, k: 'num', u, rq: 1 });
  const f: Field[] = [];
  if (/ความดัน/.test(n)) f.push(N('ความดันตัวบน', 'mmHg'), N('ความดันตัวล่าง', 'mmHg'));
  if (/ชีพจร/.test(n)) f.push(N('ชีพจร', 'ครั้ง/นาที'));
  if (/อุณหภูมิ/.test(n)) f.push(N('อุณหภูมิ', '°C'));
  if (smp && !f.length && /ยา/.test(n)) f.push({ l: n, k: 'check', rq: 0 });
  return f;
}

/** CG code: 'CG' + prefix(yy BE + mm) + nnn */
export function nextCgCode(count: number, today: Today, prefix?: string) {
  const pf = prefix && /^\d{4}$/.test(prefix) ? prefix : String(today.TY + 543).slice(-2) + String(today.TM + 1).padStart(2, '0');
  return 'CG' + pf + String(count + 1).padStart(3, '0');
}

export const nextPatientCode = (count: number) => 'PT' + String(count + 1).padStart(3, '0');

/** pmDayTxt(): 'ทุกวัน' | 'ทุกวันจันทร์ พุธ' | 'เลือกเอง N วัน' */
export function pmDayTxt(dm: string, wd: number[], ndays: number) {
  if (dm === 'all') return 'ทุกวัน';
  if (dm === 'wk') return 'ทุกวัน' + wd.map((w) => DAYF[w].replace('วัน', '')).join(' ');
  return 'เลือกเอง ' + ndays + ' วัน';
}

/** Wizard text helpers */
export function pmTmTxt(s: string) {
  const a = [...s].map((c) => PRN[c]);
  return a.length < 3 ? a.join('และ') : a.slice(0, -1).join(' ') + ' และ' + a[a.length - 1];
}

export class Engine {
  TY: number;
  TM: number;
  TD: number;
  PT: Patient[];
  V: Visit[];
  W: World;
  R: Role;
  ME: string;

  constructor(w: World) {
    this.W = w;
    this.TY = w.today.TY;
    this.TM = w.today.TM;
    this.TD = w.today.TD;
    this.PT = w.PT;
    this.V = w.V;
    this.R = w.role;
    this.ME = w.me;
  }

  mon(i: number) {
    const d = new Date(this.TY, this.TM + i, 1);
    return {
      y: d.getFullYear(),
      m: d.getMonth(),
      n: new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(),
      l: MN[d.getMonth()] + ' ' + (d.getFullYear() + 543),
    };
  }
  ok(i: number, d: number) {
    return i > 0 || (i === 0 && d > this.TD);
  }
  first(i: number) {
    const M = this.mon(i);
    return new Date(M.y, M.m, 1).getDay();
  }
  wday(i: number, d: number) {
    const M = this.mon(i);
    return new Date(M.y, M.m, d).getDay();
  }
  colDays(MI: number, w: number) {
    const M = this.mon(MI),
      r: number[] = [];
    for (let d = 1; d <= M.n; d++) if (this.ok(MI, d) && new Date(M.y, M.m, d).getDay() === w) r.push(d);
    return r;
  }
  pmAll(mi: number) {
    const M = this.mon(mi),
      r: number[] = [];
    for (let d = 1; d <= M.n; d++) if (this.ok(mi, d)) r.push(d);
    return r;
  }
  pmWd(mi: number, w: number) {
    const M = this.mon(mi);
    return this.pmAll(mi).filter((d) => new Date(M.y, M.m, d).getDay() === w);
  }

  pt(id: string) {
    return this.PT.find((p) => p.id === id);
  }
  pn(id: string) {
    const p = this.pt(id);
    return p ? p.n : '';
  }
  cn(c: string) {
    return c === 'HOSP' ? this.W.hospName : (this.W.CGS.find((g) => g.c === c) || { n: 'ยังไม่มี CG' }).n;
  }
  cl(c: string) {
    return c === 'HOSP' ? this.cn(c) : 'CG: ' + this.cn(c);
  }

  sch(p: Patient, i: number) {
    const o: Record<number, string> = {};
    (p.tk || []).forEach((t) =>
      tdays(t, i).forEach((d) => {
        o[d] = [...RND].filter((c) => (o[d] || '').includes(c) || (t.s || '').includes(c)).join('');
      }),
    );
    return o;
  }

  vd(v: Visit) {
    return { y: +(v.d.match(/25\d\d/) || ['2569'])[0] - 543, m: AB.findIndex((a) => v.d.includes(a)), d: parseInt(v.d) };
  }
  isToday(v: Visit) {
    const k = this.vd(v);
    return k.y === this.TY && k.m === this.TM && k.d === this.TD;
  }
  todayVisits(p: Patient) {
    return this.V.filter((v) => v.p === p.id && this.isToday(v));
  }
  vTime(v: Visit) {
    return v.d.split(' · ')[1] || '';
  }

  sinfo(p: Patient): { c: string; t: string; part?: [number, number] } {
    const k0 = (v: Visit) => v.p === p.id && this.isToday(v);
    {
      const n = (this.sch(p, 0)[this.TD] || '').length,
        r = this.V.filter(k0).length;
      if (r && n > r) return { c: 'รอตรวจ', t: 'วันนี้ตรวจแล้ว ' + r + '/' + n + ' รอบ', part: [r, n] };
    }
    if (this.V.some(k0)) return { c: 'ตรวจแล้ว', t: 'วันนี้ตรวจแล้ว' };
    const s0 = this.sch(p, 0);
    if (this.TD in s0) return { c: 'รอตรวจ', t: 'รอตรวจวันนี้ตอน' + TL(s0[this.TD]).replace(/, /g, ' และ ') };
    for (let i = 0; i < 24; i++) {
      const s = this.sch(p, i),
        M = this.mon(i),
        ds = Object.keys(s)
          .map(Number)
          .filter((d) => this.ok(i, d))
          .sort((a, b) => a - b);
      if (ds.length) {
        const d = ds[0];
        return { c: 'รอตรวจ', t: `รอตรวจวัน${DAYF[new Date(M.y, M.m, d).getDay()]}ที่ ${d} ${M.l}` };
      }
    }
    const l = this.V.find((v) => v.p === p.id);
    return l ? { c: 'ตรวจแล้ว', t: 'ตรวจล่าสุด ' + l.d.split(' · ')[0] } : { c: 'รอตรวจ', t: 'ยังไม่มีนัดตรวจ' };
  }

  sdl(p: Patient) {
    const k0 = (v: Visit) => v.p === p.id && this.isToday(v);
    if (this.V.some(k0) || this.TD in this.sch(p, 0)) return 'วันนี้';
    for (let i = 0; i < 24; i++) {
      const s = this.sch(p, i),
        M = this.mon(i),
        ds = Object.keys(s)
          .map(Number)
          .filter((d) => this.ok(i, d))
          .sort((a, b) => a - b);
      if (ds.length) {
        const d = ds[0];
        return `${DAYF[new Date(M.y, M.m, d).getDay()]}ที่ ${d} ${AB[M.m]}`;
      }
    }
    const l = this.V.find((v) => v.p === p.id);
    return l ? l.d.split(' · ')[0] : 'ยังไม่มีนัด';
  }

  /** chipL data: rounds today -> {rl2, chips} else null (falls back to chipD) */
  chipLData(p: Patient) {
    const q = [...(this.sch(p, 0)[this.TD] || '')];
    if (!q.length) return null;
    const r = this.todayVisits(p).length;
    return {
      rl2: r >= q.length ? 'ตรวจแล้ววันนี้' : 'รอตรวจวันนี้',
      chips: q.map((c, i) => ({ cls: i < r ? 'o' : 'w', t: 'ตรวจ' + PRN[c] })),
    };
  }

  /** chipD data */
  chipDData(p: Patient, si: { c: string; part?: [number, number] }) {
    if (si.part) {
      const q = [...(this.sch(p, 0)[this.TD] || '')],
        r = si.part[0];
      return {
        part: q
          .slice(0, r)
          .map((c) => ({ cls: 'g', t: `${PRN[c]}ตรวจแล้ว` }))
          .concat(q.slice(r).map((c) => ({ cls: 'a', t: `${PRN[c]}ยังไม่ได้ตรวจ` }))),
      };
    }
    const s = this.sdl(p);
    return { cls: si.c === 'รอตรวจ' && s !== 'วันนี้' ? 'wh' : { รอตรวจ: 'w', ตรวจแล้ว: 'o' }[si.c] || '', t: si.c + ' · ' + s };
  }

  hCnt(L: Patient[]) {
    return L.reduce(
      (o, p) => {
        const q = (this.sch(p, 0)[this.TD] || '').length,
          r = this.todayVisits(p).length;
        o.t += Math.max(q, r);
        o.d += Math.min(q ? q : r, r);
        return o;
      },
      { t: 0, d: 0 },
    );
  }

  recSpec(p: Patient) {
    const sq = [...(this.sch(p, 0)[this.TD] || '')],
      r = this.todayVisits(p).length,
      c = sq[r] || '';
    return { c, T: p.tk.map((t, ti) => ({ t, ti })).filter((o) => tdays(o.t, 0).includes(this.TD) && (!c || o.t.s.includes(c))) };
  }

  /** owner-requested: the topics a patient is checked on today in round c ('' = every topic of today). */
  todayTopics(p: Patient, c: string) {
    return p.tk.filter((t) => tdays(t, 0).includes(this.TD) && (!c || t.s.includes(c)));
  }

  /** cs(o,d) for month MI */
  cs(p: Patient, d: number, MI: number) {
    const M = this.mon(MI),
      rc = this.V.filter((v) => {
        const k = this.vd(v);
        return v.p === p.id && k.y === M.y && k.m === M.m && k.d === d;
      }).length,
      rq = (this.sch(p, MI)[d] || '').length;
    return {
      rc,
      rq,
      full: rc > 0 && (!rq || rc >= rq),
      txt: rc === 0 ? 'ยังไม่ได้ตรวจ' : rq && rc < rq ? `ตรวจแล้ว ${rc}/${rq} ช่วง` : 'ตรวจแล้ว',
    };
  }

  visitsOn(p: Patient, M: { y: number; m: number }, d: number) {
    return this.V.filter((v) => {
      const z = this.vd(v);
      return v.p === p.id && z.y === M.y && z.m === M.m && z.d === d;
    });
  }

  /** hAppts(): appointments of month MI (round-order matching). */
  hAppts(MI: number, HFC: string, HFP: string) {
    const M = this.mon(MI),
      L: Appt[] = [];
    const tm = (v: Visit) => v.d.split('·')[1] || '';
    this.PT.forEach((p) => {
      const s = this.sch(p, MI);
      Object.keys(s).forEach((k) => {
        const d = +k,
          rc = this.visitsOn(p, M, d).sort((a, b) => tm(a).localeCompare(tm(b)));
        [...s[d]].forEach((c, i) => {
          const done = i < rc.length;
          L.push({ d, p, c, done, v: done ? rc[Math.min(i, rc.length - 1)] : null });
        });
      });
    });
    this.V.forEach((v) => {
      const z = this.vd(v);
      if (z.y !== M.y || z.m !== M.m) return;
      const p = this.PT.find((p) => p.id === v.p);
      if (!p || (this.sch(p, MI)[z.d] || '').length) return;
      L.push({ d: z.d, p, c: '', t: tm(v).trim(), done: true, v });
    });
    return L.filter((a) => (this.R !== 'cg' || a.p.g === this.ME) && (!HFC || a.p.g === HFC) && (!HFP || a.p.id === HFP)).sort(
      (a, b) => a.d - b.d || RND.indexOf(a.c) - RND.indexOf(b.c) || a.p.n.localeCompare(b.p.n, 'th'),
    );
  }

  /** recBtn(L,a): whether a 'บันทึกผล' button shows for appointment a. */
  recBtnOn(L: Appt[], a: Appt, MI: number) {
    if (!(this.R === 'cg' || (this.R === 'hosp' && a.p.g === 'HOSP')) || a.done || MI !== 0 || a.d !== this.TD) return false;
    const f = L.find((z) => !z.done);
    return !f || f.c === a.c;
  }

  /** todayH(): grouped rows of today's appointments. */
  todayH() {
    const M = this.mon(0),
      L: { p: Patient; lab: string; v?: Visit }[] = [];
    const tm = (v: Visit) => v.d.split('·')[1] || '';
    this.PT.filter((p) => this.R !== 'cg' || p.g === this.ME).forEach((p) => {
      const sq = this.sch(p, 0)[this.TD] || '',
        rc = this.visitsOn(p, M, this.TD).sort((a, b) => tm(a).localeCompare(tm(b)));
      if (sq) [...sq].forEach((c, i) => L.push({ p, lab: PRN[c], v: rc[i] }));
      else rc.forEach((v) => L.push({ p, lab: '-', v }));
    });
    const g: Record<string, typeof L> = {};
    L.forEach((a) => {
      const k = a.p.g || '';
      (g[k] = g[k] || []).push(a);
    });
    return Object.keys(g).map((k) => {
      const rows = g[k].sort((a, b) => a.p.n.localeCompare(b.p.n, 'th') || RND.indexOf(a.lab) - RND.indexOf(b.lab));
      let last = '';
      return {
        k,
        rows: rows.map((a) => {
          const first = a.p.id !== last,
            nx = rows.find((z) => z.p.id === a.p.id && !z.v);
          last = a.p.id;
          return { ...a, first, isNext: nx === a };
        }),
      };
    });
  }
}

export type Appt = { d: number; p: Patient; c: string; t?: string; done: boolean; v: Visit | null };

/** owner (IN HOME SSS visit detail): answers labelled "ข้อ N. <item> · <sub-field>" */
export const numbered = (rows: { l: string }[]) => rows.length > 0 && rows.every((a) => /^(?:ข้อ )?\d+\. /.test(a.l)); // visits saved before the owner dropped "ข้อ" keep it
/** group them item by item, in order: the item name once, its sub-fields (" (เลือกได้หลายข้อ)" dropped) beneath */
export function groupNumbered(rows: { l: string; v: string }[]) {
  const items: { h: string; r: { l: string; v: string }[] }[] = [];
  rows.forEach((a) => {
    const m = /^((?:ข้อ )?\d+\. [^·]+?)(?: · (.+))?$/.exec(a.l);
    const h = m ? m[1] : a.l,
      l = m && m[2] ? m[2].replace(/ \(เลือกได้หลายข้อ\)$/, '') : '';
    let it = items[items.length - 1];
    if (!it || it.h !== h) items.push((it = { h, r: [] }));
    it.r.push({ l, v: a.v });
  });
  return items;
}
