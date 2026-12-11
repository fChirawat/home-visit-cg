'use client';
// Owner request: the "ยืนยันส่งผลการเยี่ยมไหม?" dialog is easier to read — a summary box on top, then one block per
// item (the header, each numbered item of IN HOME SSS without the word "ข้อ", each other topic), every block open,
// a two-column table inside. Pairs are joined (blood pressure 158/96, แผล "มี · ส้นเท้าขวา", บ้านเลขที่ / หมู่ / บ้าน),
// several ticks / per-person rows are shown as tags. App only: the prototype comparison keeps the old list.
import type { ReactNode } from 'react';
import { leafOn, leaves, rowCount, rowIds, scoreBand, type Leaf } from '@/lib/domain/engine';
import type { Field } from '@/lib/domain/types';
import { HEAD_G, HEAD_PRE } from '@/lib/domain/visithead';

type Part = { t: string; pre: string; f: Field[]; num?: boolean };
type Row = { id: string; f: Field; lab: string; v: string; sub?: string; note?: string; tags?: string[]; img?: boolean };
type Block = { t: string; rows: Row[] };

/** "ภาวะโภชนาการ (Nutrition)" → "ภาวะโภชนาการ" */
const thaiOnly = (l: string) => l.replace(/\s*\([A-Za-z][A-Za-z\s/-]*\)\s*$/, '').trim();
const EMPTY = new Set(['-', 'ไม่มี']);
/** header fields shown on one line */
const JOIN = ['บ้านเลขที่', 'หมู่', 'บ้าน'];

export function buildBlocks(parts: Part[], get: (id: string) => unknown, shown: (lf: Leaf) => string, headOn: boolean): Block[] {
  const out: Block[] = [];
  const row = (lf: Leaf, lab: string): Row => {
    const r: Row = { id: lf.id, f: lf.f, lab, v: shown(lf) };
    const f = lf.f;
    if (f.k === 'sign' && r.v !== '-') r.img = true;
    else if (f.k === 'many' && r.v !== '-') r.tags = r.v.split(', ');
    else if (f.k === 'num' && f.sc) {
      const raw = String(get(lf.id) ?? '').trim();
      const band = scoreBand(f, raw);
      if (raw) [r.v, r.note] = [raw + (f.u ? ' ' + f.u : ''), band || undefined];
    } else if (f.k === 'num' && f.rw) {
      const raw = String(get(lf.id) ?? '').trim();
      const n = rowCount(raw);
      if (raw) r.v = raw + (f.u ? ' ' + f.u : '');
      if (n)
        r.tags = Array.from({ length: n }, (_, i) => {
          const [d, p] = rowIds(lf.id, i);
          return `${String(get(p) ?? '').trim() || '-'} · ${String(get(d) ?? '').trim() || '-'}`;
        });
    }
    return r;
  };
  const tidy = (rows: Row[], lfs: Leaf[]): Row[] => {
    const byId = new Map(rows.map((r) => [r.id, r]));
    // a box asked only after a choice ("ตำแหน่งแผล" after แผล มี) joins that choice: "มี · ส้นเท้าขวา"
    const keep = rows.filter((r) => {
      const lf = lfs.find((z) => z.id === r.id);
      const w = lf?.when;
      if (!w || w.length !== 1 || r.f.k !== 'text') return true;
      const p = byId.get(w[0][0]);
      if (!p || p.f.k !== 'one') return true;
      if (r.v !== '-') p.v += ' · ' + r.v;
      return false;
    });
    // "… ตัวบน" + "… ตัวล่าง" (blood pressure) → "158/96 mmHg"
    const res: Row[] = [];
    for (let i = 0; i < keep.length; i++) {
      const a = keep[i],
        b = keep[i + 1];
      const m = /^(.+?)\s*ตัวบน$/.exec(a.lab);
      if (m && b && a.f.k === 'num' && b.f.k === 'num' && /^(.+?)\s*ตัวล่าง$/.exec(b.lab)?.[1] === m[1]) {
        const x = String(get(a.id) ?? '').trim(),
          y = String(get(b.id) ?? '').trim();
        res.push({ ...a, lab: m[1], v: x || y ? `${x || '-'}/${y || '-'}${a.f.u ? ' ' + a.f.u : ''}` : '-' });
        i++;
        continue;
      }
      // บ้านเลขที่ / หมู่ / บ้าน on one line
      if (a.lab === JOIN[0] && JOIN.every((l, k) => keep[i + k]?.lab === l)) {
        const vs = JOIN.map((_, k) => keep[i + k].v);
        res.push({ ...a, lab: JOIN.join(' / '), v: vs.every((v) => v === '-') ? '-' : vs.join(' / ') });
        i += JOIN.length - 1;
        continue;
      }
      res.push(a);
    }
    // "ภายในบ้าน · ความสะอาด" → sub-heading "ภายในบ้าน", row "ความสะอาด"
    return res.map((r) => {
      const k = r.lab.indexOf(' · ');
      return k > 0 ? { ...r, sub: r.lab.slice(0, k), lab: r.lab.slice(k + 3) } : r;
    });
  };
  parts.forEach((o) => {
    if (!o.f.length) return;
    if (o.pre === HEAD_PRE) {
      if (!headOn) return;
      const lfs = leaves(o.f, o.pre).filter((lf) => leafOn(lf, get));
      out.push({
        t: HEAD_G,
        rows: tidy(
          lfs.map((lf) => row(lf, lf.f.l)),
          lfs,
        ),
      });
      return;
    }
    const lfs = leaves(o.f, o.pre).filter((lf) => leafOn(lf, get));
    if (o.num) {
      // IN HOME SSS: one block per numbered item — "2. ภาวะโภชนาการ"
      o.f.forEach((f, fi) => {
        const mine = lfs.filter((lf) => lf.id === `${o.pre}_${fi}` || lf.id.startsWith(`${o.pre}_${fi}_`));
        if (!mine.length) return;
        const rows = mine.map((lf) => row(lf, lf.id === `${o.pre}_${fi}` ? (f.sc ? 'คะแนน' : thaiOnly(f.l)) : lf.f.l));
        out.push({ t: `${fi + 1}. ${thaiOnly(f.l)}`, rows: tidy(rows, mine) });
      });
      return;
    }
    out.push({
      t: o.t,
      rows: tidy(
        lfs.map((lf) => row(lf, lf.lab)),
        lfs,
      ),
    });
  });
  return out.filter((b) => b.rows.length);
}

const Val = ({ r }: { r: Row }) => {
  if (r.img)
    return (
      <img
        alt="ลายเซ็น"
        src={r.v}
        style={{ display: 'block', maxWidth: 180, background: '#fff', border: '1px solid var(--bd)', borderRadius: 8 }}
      />
    );
  return (
    <>
      {r.tags && r.f.k === 'num' ? r.v : null}
      {r.tags ? (
        r.tags.map((t, i) => (
          <span className="cft" key={i}>
            {t}
          </span>
        ))
      ) : (
        <span className={EMPTY.has(r.v) ? 'cfe' : undefined}>{r.v}</span>
      )}
      {r.note ? <small className="cfn">{r.note}</small> : null}
    </>
  );
};

/** the new dialog body (between the title and the buttons) */
export function ConfirmSummary({ top, blocks }: { top: [string, ReactNode][]; blocks: Block[] }) {
  return (
    <div className="cfx" data-extra>
      <div className="cfs">
        {top.map(([l, v]) => (
          <div key={l}>
            <span>{l}</span>
            <b>{v}</b>
          </div>
        ))}
      </div>
      {blocks.map((b) => (
        <details className="cfb" open key={b.t}>
          <summary>
            <span>{b.t}</span>
            <small>{`${b.rows.length} ช่อง`}</small>
          </summary>
          <table>
            <tbody>
              {b.rows.map((r, i) => (
                <ConfirmRow key={r.id} r={r} head={r.sub && r.sub !== b.rows[i - 1]?.sub ? r.sub : ''} />
              ))}
            </tbody>
          </table>
        </details>
      ))}
      <p className="ex cfh">แตะหัวข้อเพื่อเปิด/ปิดรายละเอียด</p>
    </div>
  );
}
const ConfirmRow = ({ r, head }: { r: Row; head: string }) => (
  <>
    {head ? (
      <tr className="cfg">
        <td colSpan={2}>{head}</td>
      </tr>
    ) : null}
    <tr className={r.sub ? 'cfi' : undefined}>
      <td>{r.lab}</td>
      <td>
        <Val r={r} />
      </td>
    </tr>
  </>
);
