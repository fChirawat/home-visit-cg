'use client';
// recFld(id, f, d): one field of the record form (also used by the form preview).
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { Field } from '@/lib/domain/types';
import {
  ROW_MAX,
  rowHints,
  bmi,
  condMet,
  hasBlank,
  rowCount,
  rowIds,
  scoreBad,
  scoreBand,
  splitBlank,
  subConds,
} from '@/lib/domain/engine';
import { Btn, RQ, msg } from './ui';

export type Vals = Record<string, string | boolean>;

/** Keep only what a number can contain: Thai digits → 0-9, one '.', a leading '-'. */
export function numOnly(s: string): string {
  let t = s.replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50));
  const neg = /^\s*-/.test(t);
  t = t.replace(/[^0-9.]/g, '');
  const i = t.indexOf('.');
  if (i >= 0) t = t.slice(0, i + 1) + t.slice(i + 1).replace(/\./g, '');
  return (neg ? '-' : '') + t;
}

// owner: "สูบวันละ … มวน" — once chosen, the number is typed right where the "…" is
function Blank({ o, on, v, set, id }: { o: string; on: boolean; v: string; set: (v: string) => void; id: string }) {
  const [a, z] = splitBlank(o);
  return (
    <>
      {a}
      {on ? (
        <input
          type="text"
          inputMode="decimal"
          className="obx"
          id={id}
          data-f="1"
          aria-label={o}
          value={v}
          placeholder="…"
          size={4}
          style={{ width: '5em', display: 'inline-block', margin: '0 4px', padding: '2px 6px' }}
          onChange={(e) => set(numOnly(e.target.value))}
        />
      ) : (
        '…'
      )}
      {z}
    </>
  );
}

/** owner (ข้อ 4): one row per person — which disease (typed) + who (chosen) */
function PersonRows({
  id,
  n,
  people,
  hint,
  vals,
  set,
}: {
  id: string;
  n: number;
  people: string[];
  hint: [string, string];
  vals: Vals;
  set: (id: string, v: string) => void;
}) {
  return (
    <div className="prw">
      {Array.from({ length: n }, (_, i) => {
        const [d, p] = rowIds(id, i);
        return (
          <div className="ac prr" key={i} style={{ alignItems: 'center', margin: '6px 0', flexWrap: 'nowrap' }}>
            <b style={{ minWidth: '2.2em' }}>{`${i + 1}.`}</b>
            <input
              type="text"
              id={d}
              data-f="1"
              aria-label={`${hint[0]} แถวที่ ${i + 1}`}
              placeholder={hint[0]}
              value={String(vals[d] ?? '')}
              onChange={(e) => set(d, e.target.value)}
              style={{ flex: 1, minWidth: 0 }}
            />
            <select
              id={p}
              data-f="1"
              aria-label={`${hint[1]} แถวที่ ${i + 1}`}
              value={String(vals[p] ?? '')}
              onChange={(e) => set(p, e.target.value)}
              style={{ flex: '0 0 9em' }}
            >
              <option value="">{hint[1]}</option>
              {people.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </div>
        );
      })}
    </div>
  );
}

// owner request: signing happens in a pop-up — tap the box first, sign, then ใช้ลายเซ็นนี้ (no stray strokes while scrolling)
function Sign({ id, v, set }: { id: string; v: string; set: (id: string, v: string) => void }) {
  const [open, setOpen] = useState(false);
  const clr = () => set(id, '');
  return (
    <>
      <input type="hidden" id={id} data-f="1" data-k="sign" value={v} readOnly />
      <button type="button" className="sgp" id={'p_' + id} aria-label="แตะเพื่อเซ็นชื่อ" onClick={() => setOpen(true)}>
        {v ? <img alt="ลายเซ็น" src={v} /> : null}
      </button>
      <div className="ac">
        <Btn l="ล้างลายเซ็น" on={clr} s />
      </div>
      {open ? (
        <SignPad
          id={id}
          v={v}
          done={(x) => {
            if (x !== null) set(id, x);
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}

function SignPad({ id, v, done }: { id: string; v: string; done: (v: string | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cur = useRef(v);
  useEffect(() => {
    const c = ref.current!,
      g = c.getContext('2d');
    if (!g) return;
    const ob = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    g.lineWidth = 3;
    g.lineCap = 'round';
    g.strokeStyle = '#000';
    if (v && v.startsWith('data:')) {
      const im = new Image();
      im.onload = () => g.drawImage(im, 0, 0, c.width, c.height);
      im.src = v;
    }
    let dn = 0;
    const pt = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      return [((e.clientX - r.left) * c.width) / r.width, ((e.clientY - r.top) * c.height) / r.height];
    };
    c.onpointerdown = (e) => {
      dn = 1;
      try {
        c.setPointerCapture(e.pointerId);
      } catch {
        /* synthetic events */
      }
      const [a, b] = pt(e);
      g.beginPath();
      g.moveTo(a, b);
      g.lineTo(a + 0.1, b + 0.1);
      g.stroke();
    };
    c.onpointermove = (e) => {
      if (!dn) return;
      const [a, b] = pt(e);
      g.lineTo(a, b);
      g.stroke();
    };
    c.onpointerup = () => {
      if (!dn) return;
      dn = 0;
      cur.current = c.toDataURL();
    };
    return () => {
      document.body.style.overflow = ob;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const clr = () => {
    const c = ref.current!;
    c.getContext('2d')?.clearRect(0, 0, c.width, c.height);
    cur.current = '';
  };
  return (
    <div className="sgm" role="dialog" aria-modal="true" aria-label="เซ็นชื่อ">
      <div className="sgd">
        <b>เซ็นชื่อในกรอบ</b>
        <canvas className="sg" id={'c_' + id} width={600} height={240} ref={ref}></canvas>
        <div className="ac">
          <Btn l="ใช้ลายเซ็นนี้" on={() => done(cur.current)} />
          <Btn l="ล้าง" on={clr} s />
          <Btn l="ยกเลิก" on={() => done(null)} s />
        </div>
      </div>
    </div>
  );
}

/** owner request: the form is a late record (บันทึกย้อนหลัง) — GPS not asked, signature optional, photo from the gallery */
export const LateCtx = createContext(false);

export function RecFld({
  id,
  f: f0,
  vals,
  set,
  inv,
  onFile,
  after,
  no,
  inline,
  cap,
}: {
  /** owner (ข้อ 4): the highest number allowed (the family size) */
  cap?: number;
  /** owner (IN HOME SSS): the answers of a choice field sit on one line */
  inline?: boolean;
  /** owner (IN HOME SSS): item number shown before the heading — "ข้อ 1. …" */
  no?: number;
  id: string;
  f: Field;
  vals: Vals;
  set: (id: string, v: string | boolean) => void;
  inv?: Record<string, boolean>;
  onFile?: (id: string, file: File | null) => void;
  /** what to show right under a given option of a choice field (its conditional sub-fields) */
  after?: Record<string, React.ReactNode>;
}) {
  const late = useContext(LateCtx);
  const f = late && f0.k === 'sign' && f0.rq ? { ...f0, rq: 0 as const } : f0;
  // owner (IN HOME SSS): answers of a choice field side by side, wrapping only when the line is full
  const il = !!inline || no !== undefined;
  const opts = (xs: React.ReactNode[]) =>
    il ? (
      <div className="orow" style={{ display: 'flex', flexWrap: 'wrap', columnGap: 16, alignItems: 'center' }}>
        {xs}
      </div>
    ) : (
      xs
    );
  // owner request (IN HOME SSS): a main item with sub-fields — its heading, then each sub-field (`<id>_<si>`)
  if (f.sub && f.sub.length) {
    const sub = f.sub;
    // owner (ข้อ 4): the number of people with a disease can never exceed the family size typed before it —
    // the nearest earlier number field counted in the same unit (คน)
    const capIdx = (si: number) => {
      const s = sub[si];
      if (!(s.k === 'num' && s.rw)) return -1;
      for (let j = si - 1; j >= 0; j--) if (sub[j].k === 'num' && !sub[j].rw && !sub[j].sc && sub[j].u === s.u) return j;
      return -1;
    };
    const capOf = (si: number) => {
      const j = capIdx(si);
      const n = j < 0 ? NaN : parseInt(String(vals[`${id}_${j}`] ?? ''), 10);
      return n > 0 ? n : undefined;
    };
    // owner: a computed sub-field (BMI) follows its weight / height siblings as they are typed
    const gset = (cid: string, v: string | boolean) => {
      set(cid, v);
      sub.forEach((s, si) => {
        if (!s.cb) return;
        const val = (k: number) => {
          const sid = `${id}_${k}`;
          return String((sid === cid ? v : vals[sid]) ?? '');
        };
        set(`${id}_${si}`, bmi(val(s.cb.w), val(s.cb.h)));
      });
      // owner (ข้อ 4): lowering the family size lowers the people-count with it
      sub.forEach((_, si) => {
        const j = capIdx(si);
        if (j < 0 || cid !== `${id}_${j}`) return;
        const mx = parseInt(String(v), 10),
          cur = parseInt(String(vals[`${id}_${si}`] ?? ''), 10);
        if (mx > 0 && cur > mx) set(`${id}_${si}`, String(mx));
      });
    };
    // owner: "ถ้ามี จะให้กรอก…" — a conditional sub-field appears only when its condition holds,
    // right under the option it depends on (when that option belongs to a choice field), otherwise in its own place
    const shownSub = (si: number) => subConds(sub, si, (i) => `${id}_${i}`).every(([k, v]) => condMet(vals[k], v));
    const parentOf = (si: number) => {
      const c = sub[si].sh;
      const p = c && c.i !== si ? sub[c.i] : undefined;
      return p && (p.k === 'one' || p.k === 'many') && !p.sub && (p.o || []).includes(c!.v) ? c! : null;
    };
    const node = (si: number): React.ReactNode => {
      if (!shownSub(si)) return null;
      const kids: Record<string, React.ReactNode[]> = {};
      sub.forEach((_, j) => {
        const c = parentOf(j);
        if (c && c.i === si) (kids[c.v] = kids[c.v] || []).push(<React.Fragment key={j}>{node(j)}</React.Fragment>);
      });
      return (
        <RecFld
          key={si}
          id={`${id}_${si}`}
          f={sub[si]}
          vals={vals}
          set={gset}
          inv={inv}
          onFile={onFile}
          after={kids}
          inline={il}
          cap={capOf(si)}
        />
      );
    };
    // a computed field (BMI) and its inputs (weight, height) share one line, in that order
    const free = (j: number) => !!sub[j] && !sub[j].sh && !parentOf(j);
    const rowOf = (si: number): number[] | null => {
      // owner: sub-fields marked "same line as the one before" join it (ข้อ 2 weight/height/BMI, ข้อ 6 vitals, blood pressure)
      if (sub.some((z) => z.ln)) {
        if (!free(si)) return null;
        let a = si;
        while (a > 0 && sub[a].ln && free(a - 1)) a--;
        let z = si;
        while (z + 1 < sub.length && sub[z + 1].ln && free(z + 1)) z++;
        return z > a ? Array.from({ length: z - a + 1 }, (_, k) => a + k) : null;
      }
      // topics saved before "same line" existed: a computed field (BMI) with its two inputs
      for (let c = 0; c < sub.length; c++) {
        const cb = sub[c].cb;
        if (!cb) continue;
        const r = [cb.w, cb.h, c];
        if (r.includes(si) && r.every((j) => sub[j] && !sub[j].sh && !parentOf(j))) return r;
      }
      return null;
    };
    return (
      <div className="qf qg" id={'g_' + id} style={{ borderLeft: '3px solid var(--tl)', paddingLeft: 10 }}>
        <div className="ql">
          <b>{(no ? `${no}. ` : '') + f.l}</b>
        </div>
        {sub.map((_, si) => {
          if (parentOf(si)) return null;
          const r = rowOf(si);
          if (!r) return node(si);
          // owner (ข้อ 2): weight, height and BMI side by side on one line
          return r[0] !== si ? null : (
            <div className="qrow" key={'r' + si} style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
              {r.map((j) => (
                <div key={j} style={{ flex: '1 1 0', minWidth: 0 }}>
                  {node(j)}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    );
  }
  const v = vals[id] == null ? '' : vals[id];
  const sv = String(v);
  // a score item reads its range on the next line instead of a unit (owner: ข้อ 1)
  const unit = f.k === 'num' && f.u && !f.sc ? ' (' + f.u + ')' : '';
  const fl = (no ? `${no}. ` : '') + f.l;
  const lb = f.rq ? (
    <>
      {RQ(fl)}
      {unit}
    </>
  ) : (
    fl + unit
  );
  const ai = inv && id in inv ? String(inv[id]) : undefined;
  const dat = { 'data-f': '1', 'data-k': f.k, ...(f.rq ? { 'data-rq': '1' } : {}) };
  const hid = <input type="hidden" id={id} {...dat} value={sv} readOnly />;
  if (f.k === 'check')
    return (
      <div className="qf" id={'w_' + id} aria-invalid={ai as 'true' | 'false' | undefined}>
        <label className="ckl">
          <input type="checkbox" id={id} {...dat} checked={!!v} onChange={(e) => set(id, e.target.checked)} /> {lb}
        </label>
      </div>
    );
  let b: React.ReactNode;
  if (f.k === 'text') b = <input type="text" id={id} {...dat} value={sv} onChange={(e) => set(id, e.target.value)} />;
  // owner request (IN HOME SSS): a score field — whole number in range, its meaning shown live, all bands listed
  else if (f.k === 'num' && f.sc) {
    const sc = f.sc,
      band = scoreBand(f, sv),
      out = scoreBad(f, sv);
    b = (
      <>
        {/* owner order: heading → ใส่คะแนน 0–20 → เกณฑ์คะแนน → the score box */}
        <div className="sch" style={{ fontWeight: 600 }}>{`ใส่คะแนน ${sc.mn}–${sc.mx}`}</div>
        {/* owner: the criteria are always shown; the band of the typed score is highlighted */}
        <div className="scr" style={{ margin: '4px 0 8px' }}>
          <small className="ex">เกณฑ์คะแนน</small>
          <ul className="ex" style={{ margin: '2px 0 0', paddingLeft: 20 }}>
            {sc.bd.map(([a, z, t]) => {
              const hit = !!sv && !out && Number(sv) >= a && Number(sv) <= z;
              return (
                <li key={a} className={hit ? 'on' : ''} style={hit ? { fontWeight: 700, color: 'var(--tl)' } : undefined}>
                  {`${a === z ? a : a + '–' + z} คะแนน: ${t}`}
                </li>
              );
            })}
          </ul>
        </div>
        <input
          type="text"
          inputMode="numeric"
          placeholder={`${sc.mn}–${sc.mx}`}
          id={id}
          {...dat}
          value={sv}
          // owner: the score can never go past the top — typing 21 becomes 20
          onChange={(e) => {
            const d = numOnly(e.target.value).replace(/[.-]/g, '');
            set(id, d && Number(d) > sc.mx ? String(sc.mx) : d);
          }}
        />
        <small
          className="scb"
          id={'b_' + id}
          style={{ display: 'block', marginTop: 4, fontWeight: 600, color: out ? '#b00020' : undefined }}
        >
          {out ? `ต้องเป็นคะแนน ${sc.mn}–${sc.mx}` : band ? `${sv} คะแนน · ${band}` : ''}
        </small>
      </>
    );
  }
  // owner (ข้อ 4): how many people — one row per person appears as the number is typed
  else if (f.k === 'num' && f.rw)
    b = (
      <>
        <input
          type="text"
          inputMode="numeric"
          placeholder="จำนวน"
          id={id}
          {...dat}
          value={sv}
          // owner (ข้อ 4): never more than the family size — typing more stops at it
          onChange={(e) => {
            const d = numOnly(e.target.value).replace(/[.-]/g, '');
            set(id, cap && d && Number(d) > cap ? String(cap) : d);
          }}
        />
        {rowCount(sv) ? <PersonRows id={id} n={rowCount(sv)} people={f.rw} hint={rowHints(f)} vals={vals} set={set} /> : null}
        {Number(sv) > ROW_MAX ? <small className="ex">{`แสดงได้สูงสุด ${ROW_MAX} แถว`}</small> : null}
      </>
    );
  // owner: computed (BMI) — read-only, filled from the weight / height of the same item
  else if (f.k === 'num' && f.cb)
    b = (
      <input
        type="text"
        id={id}
        {...dat}
        data-calc="bmi"
        value={sv}
        readOnly
        placeholder="คำนวณให้อัตโนมัติจากน้ำหนักและส่วนสูง"
        style={{ background: 'var(--th)' }}
      />
    );
  // owner request: a number field accepts numbers only (letters are dropped as they are typed/pasted)
  else if (f.k === 'num')
    b = (
      <input
        type="text"
        inputMode="decimal"
        placeholder="ตัวเลข"
        id={id}
        {...dat}
        value={sv}
        onChange={(e) => set(id, numOnly(e.target.value))}
      />
    );
  else if (f.k === 'photo')
    b = (
      <>
        {hid}
        <input
          type="file"
          accept="image/*"
          // owner request: a late record attaches a photo taken earlier (gallery), so no camera-only
          {...(late ? {} : { capture: 'environment' as const })}
          onChange={(e) => {
            const file = e.target.files && e.target.files[0];
            onFile?.(id, file || null);
            set(id, file ? file.name : '');
          }}
        />{' '}
        <small id={'s_' + id}>{sv ? sv : 'ยังไม่ได้แนบรูป'}</small>
      </>
    );
  else if (f.k === 'gps' && late)
    b = (
      <small className="ex lgps" data-extra>
        ไม่ต้องกรอก · บันทึกย้อนหลัง
      </small>
    );
  else if (f.k === 'gps')
    b = (
      <>
        {hid}
        <div className="ac">
          <Btn
            l="ใช้ตำแหน่งปัจจุบัน"
            on={() => {
              // owner: browsers only give the location on https (or localhost) — say so instead of a generic failure
              if (!window.isSecureContext) return msg('ขอตำแหน่งไม่ได้ เพราะเปิดเว็บแบบ http ต้องเปิดผ่าน https');
              if (!navigator.geolocation) return msg('อุปกรณ์นี้ไม่รองรับพิกัดตำแหน่ง');
              navigator.geolocation.getCurrentPosition(
                (p) => set(id, p.coords.latitude.toFixed(5) + ', ' + p.coords.longitude.toFixed(5)),
                () => msg('ขอตำแหน่งไม่สำเร็จ ตรวจสอบว่าอนุญาตให้เข้าถึงตำแหน่งแล้ว'),
              );
            }}
            s
          />
          <small id={'s_' + id}>{sv ? sv : 'ยังไม่ได้บันทึกพิกัด'}</small>
        </div>
      </>
    );
  else if (f.k === 'one')
    b = (
      <>
        {hid}
        {opts(
          (f.o || [])
            .map((o) => (
              <label className="opt" key={o} style={il ? { gap: 6, margin: '4px 0' } : undefined}>
                <input
                  className="hp"
                  type="radio"
                  name={'o_' + id}
                  value={o}
                  checked={sv === o}
                  onChange={(e) => {
                    set(id, e.target.value);
                    // a different choice starts its blank empty (owner: สูบวันละ … มวน / เลิกมาแล้ว … ปี)
                    if (vals[id + '_x']) set(id + '_x', '');
                  }}
                />{' '}
                {hasBlank(o) ? (
                  <Blank o={o} on={sv === o} v={String(vals[id + '_x'] ?? '')} set={(x) => set(id + '_x', x)} id={id + '_x'} />
                ) : (
                  o
                )}
              </label>
            ))
            .flatMap((lab, n) => {
              const o = (f.o || [])[n];
              return after?.[o]
                ? [
                    lab,
                    <div className="oaf" key={'a' + o} style={{ marginLeft: 28, flexBasis: '100%' }}>
                      {after[o]}
                    </div>,
                  ]
                : [lab];
            }),
        )}
      </>
    );
  else if (f.k === 'many') {
    const s = sv.split(', ');
    b = (
      <>
        {hid}
        {opts(
          (f.o || []).flatMap((o) => {
            const lab = (
              <label className="opt" key={o} style={il ? { gap: 6, margin: '4px 0' } : undefined}>
                <input
                  className="hp"
                  type="checkbox"
                  name={'o_' + id}
                  value={o}
                  checked={s.includes(o)}
                  onChange={(e) => {
                    const cur = (f.o || []).filter((x) => (x === o ? e.target.checked : s.includes(x)));
                    set(id, cur.join(', '));
                  }}
                />{' '}
                {o}
              </label>
            );
            // owner (ข้อ 9): the box that belongs to this tick appears right under it
            return after?.[o]
              ? [
                  lab,
                  <div className="oaf" key={'a' + o} style={{ marginLeft: 28, flexBasis: '100%' }}>
                    {after[o]}
                  </div>,
                ]
              : [lab];
          }),
        )}
      </>
    );
  } else b = <Sign id={id} v={sv} set={(i, x) => set(i, x)} />;
  return (
    <div className="qf" id={'w_' + id} aria-invalid={ai as 'true' | 'false' | undefined}>
      <div className="ql">{lb}</div>
      {b}
    </div>
  );
}
