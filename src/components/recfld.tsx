'use client';
// recFld(id, f, d): one field of the record form (also used by the form preview).
import { useEffect, useRef, useState } from 'react';
import type { Field } from '@/lib/domain/types';
import { bmi, condMet, hasBlank, scoreBad, scoreBand, subConds } from '@/lib/domain/engine';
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

export function RecFld({
  id,
  f,
  vals,
  set,
  inv,
  onFile,
}: {
  id: string;
  f: Field;
  vals: Vals;
  set: (id: string, v: string | boolean) => void;
  inv?: Record<string, boolean>;
  onFile?: (id: string, file: File | null) => void;
}) {
  // owner request (IN HOME SSS): a main item with sub-fields — its heading, then each sub-field (`<id>_<si>`)
  if (f.sub && f.sub.length) {
    const sub = f.sub;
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
    };
    return (
      <div className="qf qg" id={'g_' + id} style={{ borderLeft: '3px solid var(--tl)', paddingLeft: 10 }}>
        <div className="ql">
          <b>{f.l}</b>
        </div>
        {sub.map((s, si) =>
          // owner: "ถ้ามี จะให้กรอก…" — a conditional sub-field appears only when its condition holds
          !subConds(sub, si, (i) => `${id}_${i}`).every(([k, v]) => condMet(vals[k], v)) ? null : (
            <RecFld key={si} id={`${id}_${si}`} f={s} vals={vals} set={gset} inv={inv} onFile={onFile} />
          ),
        )}
      </div>
    );
  }
  const v = vals[id] == null ? '' : vals[id];
  const sv = String(v);
  const unit = f.k === 'num' && f.u ? ' (' + f.u + ')' : '';
  const lb = f.rq ? (
    <>
      {RQ(f.l)}
      {unit}
    </>
  ) : (
    f.l + unit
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
        <input
          type="text"
          inputMode="numeric"
          placeholder={`${sc.mn}–${sc.mx}`}
          id={id}
          {...dat}
          value={sv}
          onChange={(e) => set(id, numOnly(e.target.value).replace(/[.-]/g, ''))}
        />
        <small
          className="scb"
          id={'b_' + id}
          style={{ display: 'block', marginTop: 4, fontWeight: 600, color: out ? '#b00020' : undefined }}
        >
          {out ? `ต้องเป็นคะแนน ${sc.mn}–${sc.mx}` : band ? `${sv} คะแนน · ${band}` : `ใส่คะแนน ${sc.mn}–${sc.mx}`}
        </small>
        <details style={{ marginTop: 4 }}>
          <summary className="ex" style={{ cursor: 'pointer' }}>
            ดูเกณฑ์คะแนน
          </summary>
          <ul className="ex" style={{ margin: '4px 0 0', paddingLeft: 20 }}>
            {sc.bd.map(([a, z, t]) => (
              <li key={a}>{`${a === z ? a : a + '–' + z} คะแนน: ${t}`}</li>
            ))}
          </ul>
        </details>
      </>
    );
  }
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
          capture="environment"
          onChange={(e) => {
            const file = e.target.files && e.target.files[0];
            onFile?.(id, file || null);
            set(id, file ? file.name : '');
          }}
        />{' '}
        <small id={'s_' + id}>{sv ? sv : 'ยังไม่ได้แนบรูป'}</small>
      </>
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
        {(f.o || []).map((o) => (
          <label className="opt" key={o}>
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
            {o}
          </label>
        ))}
        {/* owner: a chosen option with a blank ("สูบวันละ … มวน") asks for the number */}
        {hasBlank(sv) ? (
          <label className="f obx">
            {`พิมพ์จำนวน: ${sv}`}
            <input
              type="text"
              inputMode="decimal"
              id={id + '_x'}
              data-f="1"
              value={String(vals[id + '_x'] ?? '')}
              placeholder="ตัวเลข"
              onChange={(e) => set(id + '_x', numOnly(e.target.value))}
            />
          </label>
        ) : null}
      </>
    );
  else if (f.k === 'many') {
    const s = sv.split(', ');
    b = (
      <>
        {hid}
        {(f.o || []).map((o) => (
          <label className="opt" key={o}>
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
        ))}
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
