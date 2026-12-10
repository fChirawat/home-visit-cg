'use client';
// Owner request: "พิมพ์ PDF" on the visit record page — an A4-landscape sheet laid out like the owner's paper form
// (header with the patient, then the items in two columns inside a frame; every choice has a tick box, ticked only
// for what was chosen).
// Rendered into <body> (portal) and shown only when printing (src/styles/print.css).
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { groupNumbered, hasBlank, leaves, numbered, splitBlank } from '@/lib/domain/engine';
import { INHOME } from '@/lib/domain/inhome';
import type { Answer, Field, Patient, Visit } from '@/lib/domain/types';
import { useApp } from './App';

/** the chosen value that matches option o, if any (an option with a blank "สูบวันละ … มวน" matches "สูบวันละ 5 มวน") */
function pickOf(o: string, v: string, many: boolean): string | null {
  for (const x of many ? v.split(', ') : [v]) {
    if (x === o) return x;
    if (hasBlank(o)) {
      const [a, z] = splitBlank(o);
      if (x.length > a.length + z.length && x.startsWith(a) && x.endsWith(z)) return x;
    }
  }
  return null;
}

/** a tick box like on the paper form: ticked only for what was chosen */
const Box = ({ on }: { on: boolean }) => <i className={'pck' + (on ? ' on' : '')} aria-label={on ? 'เลือก' : 'ไม่เลือก'} />;

function Opts({ f, v }: { f: Field; v: string }) {
  return (
    <span className="po">
      {(f.o || []).map((o) => {
        const x = pickOf(o, v, f.k === 'many');
        return (
          <span key={o}>
            <Box on={!!x} />
            {x || o}
          </span>
        );
      })}
    </span>
  );
}

/** owner (ข้อ 1): the typed score, then every band with the matching one ticked */
function Score({ f, v }: { f: Field; v: string }) {
  const n = Number((/^\d+/.exec(v) || [''])[0]);
  const has = /^\d+/.test(v);
  return (
    <>
      <span className="pv">{has ? `${n} คะแนน` : v}</span>
      <span className="po pob">
        {f.sc!.bd.map(([a, z, t]) => (
          <span key={a}>
            <Box on={has && n >= a && n <= z} />
            {`${a === z ? a : a + '–' + z} คะแนน: ${t}`}
          </span>
        ))}
      </span>
    </>
  );
}

function Row({ l, v, f }: { l: string; v: string; f?: Field }) {
  return (
    <div className="pr">
      {l ? <span className="pl">{l}</span> : null}
      {f && (f.k === 'one' || f.k === 'many') && (f.o || []).length ? (
        <Opts f={f} v={v} />
      ) : f && f.k === 'num' && f.sc ? (
        <Score f={f} v={v} />
      ) : f && f.k === 'check' ? (
        <span className="po">
          <span>
            <Box on={v === 'ทำแล้ว'} />
            ทำแล้ว
          </span>
        </span>
      ) : (
        <span className="pv">{v}</span>
      )}
    </div>
  );
}
/** owner (IN HOME SSS, PDF only): answers printed on one line like the paper form, as [before, after] label pairs */
const PAPER_PAIRS: [string, string][] = [
  ['ภายในบ้าน · ความสะอาด', 'ภายในบ้าน · สัตว์เลี้ยง'],
  ['ภายนอกบ้าน · ความสะอาด', 'ภายนอกบ้าน · สัตว์เลี้ยง'],
  ['สมาชิกครอบครัวจำนวน', 'สมาชิกในบ้านมีโรคประจำตัว'],
  ['การใช้ยาสมุนไพร', 'อาหารเสริม'],
  ['แผล', 'ตำแหน่งแผล'],
  ['บวม', 'ตำแหน่งที่บวม'],
];
function paperJoin(before: string, l: string, v: string) {
  // บวม joins the แผล line only when there is none (มี → บวม and its ตำแหน่ง get their own line)
  if (l === 'บวม') return v === 'ไม่มี' && (before === 'แผล' || before === 'ตำแหน่งแผล');
  return PAPER_PAIRS.some(([a, z]) => a === before && z === l);
}
const OLD_GATES = ['มีสิ่งที่อาจทำให้เกิดความไม่ปลอดภัยกับผู้ป่วยไหม', 'การรักษาอื่นร่วมด้วย'];
/** a line whose labels all start "X · " prints "X" once, then each one's choices without their own label */
const sharedHead = (ls: string[]) => {
  const h = ls[0].split(' · ')[0];
  return ls.length > 1 && ls.every((l) => l.startsWith(h + ' · ')) ? h : null;
};

/** rows grouped into lines like the record form: a field marked "same line as the one before" (ln) joins it;
 *  topics saved before that setting existed keep a computed field (BMI) on one line with the two before it */
function lines(fs: (Field | undefined)[], rs: { l: string; v: string }[], paper: boolean): number[][] {
  const out: number[][] = [];
  const anyLn = fs.some((f) => f?.ln);
  fs.forEach((f, i) => {
    const prev = out.length ? rs[out[out.length - 1].slice(-1)[0]] : undefined;
    if (paper && prev && paperJoin(prev.l, rs[i].l, rs[i].v)) return out[out.length - 1].push(i);
    const join = anyLn ? !!f?.ln : !!f?.cb && i >= 2;
    if (join && out.length) {
      const last = out[out.length - 1];
      if (!anyLn && last.length === 1 && out.length >= 2 && out[out.length - 2].length === 1) {
        // BMI fallback: pull the two inputs before it onto its line
        const prev = out.pop()!;
        out[out.length - 1].push(...prev, i);
      } else last.push(i);
    } else out.push([i]);
  });
  return out;
}

function Topic({ t, rows, p }: { t: string; rows: Answer[]; p?: Patient }) {
  // a patient may hold several topics of the same name (e.g. an older IN HOME SSS): use the one whose fields
  // match the most saved answers
  const num = t === INHOME || numbered(rows);
  let byLab: Record<string, Field> = {},
    best = 0;
  (p?.tk || [])
    .filter((z) => z.n === t)
    .forEach((def) => {
      const m: Record<string, Field> = {};
      leaves(def.f, 'x', num).forEach((lf) => (m[lf.lab] = lf.f));
      const hit = rows.filter((a) => m[a.l]).length;
      if (hit > best) [best, byLab] = [hit, m];
    });
  // owner: ข้อ 7/8 no longer ask ไม่มี/มี first — visits saved while they did print without that question
  if (t === INHOME) rows = rows.filter((a) => !OLD_GATES.some((g) => a.l.endsWith(' · ' + g)));
  if (numbered(rows))
    return (
      <>
        {groupNumbered(rows).map((it, ii) => {
          // the stored answers of this item, in order: their full label finds the field (for its choices)
          const src = rows.filter((a) => a.l === it.h || a.l.startsWith(it.h + ' · '));
          const fs = it.r.map((_, i) => (src[i] ? byLab[src[i].l] : undefined));
          return (
            <div className="pi" key={ii}>
              <div className="ph">{it.h}</div>
              {lines(fs, it.r, t === INHOME).map((ln, li) => {
                if (ln.length < 2) return <Row key={li} l={it.r[ln[0]].l} v={it.r[ln[0]].v} f={fs[ln[0]]} />;
                const h = sharedHead(ln.map((i) => it.r[i].l));
                // owner: fields that share a line on the form (or on the paper form) share a line here
                return (
                  <div className="pln" key={li}>
                    {h ? <span className="pl">{h}</span> : null}
                    {ln.map((i) => (
                      <Row key={i} l={h ? '' : it.r[i].l} v={it.r[i].v} f={fs[i]} />
                    ))}
                  </div>
                );
              })}
            </div>
          );
        })}
      </>
    );
  return (
    <div className="pi">
      <div className="ph">{t}</div>
      {rows.map((a, i) =>
        a.k === 'sign' && a.v !== '-' ? (
          <div className="pr" key={i}>
            <span className="pl">{a.l}</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt="ลายเซ็น" src={a.url || a.v} style={{ maxHeight: 60 }} />
          </div>
        ) : (
          <Row key={i} l={a.l} v={a.v} f={byLab[a.l]} />
        ),
      )}
    </div>
  );
}

export function PrintVisit({ v }: { v: Visit }) {
  const { W, E } = useApp();
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.body), []);
  if (!host) return null;
  const p = W.PT.find((z) => z.id === v.p);
  const r = v.r || [];
  const g: Record<string, Answer[]> = {};
  r.forEach((a) => (g[a.t] = g[a.t] || []).push(a));
  const inhome = !!g[INHOME];
  const info: [string, string][] = p
    ? [
        ['ชื่อ-สกุล', p.n],
        ['อายุ', p.age ? p.age + ' ปี' : ''],
        ['เพศ', p.sex],
        ['เลขบัตรประชาชน', p.cid],
        ['ที่อยู่', p.ad],
        ['เบอร์โทร', p.ph],
        ['โรคประจำตัว', p.dz],
        ['กลุ่มระดับภาวะ', p.grp],
        ['ญาติ', [p.rn, p.rr ? `(${p.rr})` : '', p.rp].filter(Boolean).join(' ')],
      ]
    : [['ผู้ป่วย', E.pn(v.p)]];
  return createPortal(
    <div className="prt" aria-hidden="true">
      <div className="pt1">
        {inhome ? 'บันทึกการเยี่ยมบ้าน ตามแนวทาง IN HOME SSS สำหรับผู้ดูแลผู้ป่วยประจำตัว (CG)' : 'บันทึกการเยี่ยมบ้าน'}
      </div>
      <div className="pt2">{`วันที่เยี่ยม ${v.d} · บันทึกโดย ${E.cn(v.g)}`}</div>
      <div className="pin">
        {info.map(([k, x]) => (
          <span key={k}>
            <b>{k}</b> <span className="pv">{x || '-'}</span>
          </span>
        ))}
      </div>
      <div className="pbx">
        {Object.keys(g).length ? (
          Object.keys(g).map((t) => <Topic key={t} t={t} rows={g[t]} p={p} />)
        ) : !v.r ? (
          // visits saved before the topic-driven form (same blocks as the visit page)
          <div className="pi">
            <Row l="สัญญาณชีพ" v={`ความดัน ${v.bp} mmHg · ชีพจร ${v.hr} ครั้ง/นาที · อุณหภูมิ ${v.tp} °C`} />
            <Row l="อาการ" v={v.sy || '-'} />
            <Row l="กิจกรรมที่ดูแล" v={v.ac || '-'} />
            <Row l="หมายเหตุ" v={v.nt || '-'} />
          </div>
        ) : (
          <div className="pi">ไม่มีช่องบันทึก</div>
        )}
        {v.cm ? (
          <div className="pi">
            <div className="ph">ความคิดเห็น รพ.สต.</div>
            <div className="pr">
              <span className="pv">{v.cm}</span>
            </div>
          </div>
        ) : null}
      </div>
    </div>,
    host,
  );
}

/** print the sheet; the PDF file name follows the page title */
export function printVisit(v: Visit, name: string) {
  const t0 = document.title;
  document.title = `บันทึกการเยี่ยม ${name} ${v.d.replace(' · ', ' ')}`;
  const back = () => {
    document.title = t0;
    window.removeEventListener('afterprint', back);
  };
  window.addEventListener('afterprint', back);
  window.print();
}
