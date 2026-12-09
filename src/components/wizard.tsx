'use client';
// Add/Edit-topic wizard (Reference pmOpen / pmHtml / pmFields / pmCheck / pmSave — final versions).
import { DAYF, ROUND_BTNS, esc } from '@/lib/format/thai';
import { KN, ROWS_NEED, ROW_HINTS, nd, pmDayTxt as pmDayTxtE, pmTmTxt } from '@/lib/domain/engine';
import type { Field, FieldKind } from '@/lib/domain/types';
import { INHOME, inhomeFields } from '@/lib/domain/inhome';
import { upsertTopic } from '@/app/actions';
import { useApp } from './App';
import type { PMState } from './store';
import { Btn, msg } from './ui';
import { DnHead, Mtabs, Spans } from './patient';

type A = ReturnType<typeof useApp>;

const cpd = (d: Record<number, number[]>) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, [...v]])) as Record<number, number[]>;
const dget = (PM: PMState, i: number) => (PM.d[i] = PM.d[i] || []);

// Owner request (4 steps): 1 เลือกหัวข้อ (IN HOME SSS | เพิ่มหัวข้อใหม่) → 2 ข้อมูลที่ต้องกรอก → 3 ตั้งวันและเวลา (calendar
// only; a new topic starts with no days) → 4 ตรวจสอบแล้วบันทึก.
const NEW = 'อื่นๆ'; // internal key of "เพิ่มหัวข้อใหม่"
const CHOICES = [INHOME, NEW];
// IN HOME SSS: the items of the paper form, pre-filled (editable) — see src/lib/domain/inhome.ts
const seedF = (v: string): Field[] => (v === INHOME ? inhomeFields() : [{ l: '', k: 'text', rq: 0 }]);
export function pmOpen(A: A, id: string, ti: number) {
  const { G, W } = A;
  const t = W.PT.find((p) => p.id === id)!.tk[ti],
    k = t && t.n === INHOME;
  G.MI = 0;
  if (!t) {
    G.PM = { id, ti: -1, name: INHOME, other: '', s: '', d: {}, f: seedF(INHOME), fx: 0, step: 1, dm: 'cus', wd: [], adv: 0 };
  } else {
    const d = cpd(t.d),
      dm: PMState['dm'] = 'cus',
      wd: number[] = [];
    G.PM = {
      id,
      ti,
      topicId: t.id,
      name: k ? t.n : NEW,
      other: k ? '' : t.n,
      s: t.s || '',
      d,
      f: JSON.parse(JSON.stringify(t.f || [])),
      fx: 1,
      step: 1,
      dm,
      wd,
      adv: 0,
    };
  }
  A.render();
}

const pmName = (PM: PMState) =>
  PM.name !== NEW ? PM.name : PM.ti >= 0 && PM.other.trim() ? PM.other.trim() : String((PM.f[0] && PM.f[0].l) || '').trim();
const pmNx = (PM: PMState) => !!pmName(PM) && PM.f.length > 0;

/** step 2 (ข้อมูลที่ต้องกรอก) */
function fieldErr(PM: PMState) {
  const f = PM.f;
  if (!f.length) return 'เพิ่มช่องข้อมูลอย่างน้อย 1 ช่อง';
  if (!pmName(PM)) return 'ตั้งชื่อช่องก่อน';
  // items and their sub-fields (IN HOME SSS groups)
  const all = f.flatMap((z) => [z, ...(z.sub || [])]),
    fill = f.flatMap((z) => (z.sub && z.sub.length ? z.sub : [z]));
  if (all.some((z) => !String(z.l || '').trim())) return 'ตั้งชื่อช่องให้ครบทุกช่อง';
  if (fill.some((z) => (z.k === 'one' || z.k === 'many') && (z.o || []).map((s) => s.trim()).filter(Boolean).length < 2))
    return 'ช่องแบบเลือกต้องมีอย่างน้อย 2 ตัวเลือก';
  if (fill.some((z) => z.rw && !z.rw.map((s) => s.trim()).filter(Boolean).length)) return ROWS_NEED;
  return '';
}
/** step 3 (ตั้งวันและเวลา) */
function dayErr(PM: PMState) {
  if (!PM.s) return 'เลือกช่วงเวลาที่ตรวจอย่างน้อย 1 ช่วง';
  if (!nd(PM)) return 'เลือกวันที่ต้องตรวจอย่างน้อย 1 วัน';
  return '';
}

function PmFields({ c, num }: { c?: boolean; num?: boolean }) {
  const { G, render } = useApp();
  const PM = G.PM!;
  const up = (fn: () => void) => {
    fn();
    PM.fx = 1;
    render();
  };
  // owner request (IN HOME SSS): items are numbered 1..N by position; moving one renumbers the rest
  const mv = (i: number, j: number) =>
    up(() => {
      if (j < 0 || j >= PM.f.length || j === i) return;
      const [x] = PM.f.splice(i, 1);
      PM.f.splice(j, 0, x);
    });
  return (
    <>
      {c ? null : (
        <p className="ex" style={{ margin: '14px 0 6px' }}>
          ช่องที่ต้องกรอกตอนบันทึก (CG จะเห็นเฉพาะช่องเหล่านี้)
        </p>
      )}
      {PM.f.length ? null : <p className="ex">{`ยังไม่มีช่อง กด “${c ? '+ เพิ่มช่องข้อมูล' : '+ เพิ่มช่อง'}”`}</p>}
      {PM.f.map((f: Field, i: number) =>
        f.sub && f.sub.length ? (
          <div className="fb fbg" key={i}>
            {num ? <NumBar i={i} n={PM.f.length} mv={mv} /> : null}
            <div className="fbh">
              <input value={f.l} onChange={(e) => up(() => (f.l = e.target.value))} placeholder="ชื่อข้อ" aria-label={`ชื่อข้อ ${i + 1}`} />
            </div>
            <p className="ex" style={{ margin: '6px 0' }}>{`ช่องย่อย ${f.sub.length} ช่อง`}</p>
            {f.sub.map((s, si) => (
              <div className="fb fbs" key={si} style={{ marginLeft: 12 }}>
                <FieldCard
                  f={s}
                  up={up}
                  del={() =>
                    up(() => {
                      f.sub!.splice(si, 1);
                      // keep computed (BMI) links pointing at the right siblings; drop them if a source was removed
                      f.sub!.forEach((z) => {
                        if (z.cb) {
                          if (z.cb.w === si || z.cb.h === si) delete z.cb;
                          else z.cb = { ...z.cb, w: z.cb.w > si ? z.cb.w - 1 : z.cb.w, h: z.cb.h > si ? z.cb.h - 1 : z.cb.h };
                        }
                        if (z.sh) {
                          if (z.sh.i === si) delete z.sh;
                          else if (z.sh.i > si) z.sh = { ...z.sh, i: z.sh.i - 1 };
                        }
                      });
                      if (!f.sub!.length) delete f.sub;
                    })
                  }
                  delLabel="ลบช่องย่อย"
                  lnOk={si > 0}
                  cond={s.sh && f.sub![s.sh.i] ? `แสดงเมื่อเลือก “${s.sh.v}” ใน “${f.sub![s.sh.i].l}”` : ''}
                />
              </div>
            ))}
            <div className="ac">
              <Btn l="+ เพิ่มช่องย่อย" on={() => up(() => f.sub!.push({ l: '', k: 'text', rq: 0 }))} s />
              <Btn l="ลบข้อนี้" on={() => up(() => PM.f.splice(i, 1))} s />
            </div>
          </div>
        ) : (
          <div className="fb" key={i}>
            {num ? <NumBar i={i} n={PM.f.length} mv={mv} /> : null}
            <FieldCard f={f} up={up} del={() => up(() => PM.f.splice(i, 1))} delLabel="ลบช่อง" />
            {num ? (
              <div className="ac">
                <Btn l="+ เพิ่มช่องย่อย" on={() => up(() => (f.sub = [{ l: '', k: 'text', rq: 0 }]))} s />
              </div>
            ) : null}
          </div>
        ),
      )}
      <div className="ac">
        <Btn l={c ? '+ เพิ่มช่องข้อมูล' : '+ เพิ่มช่อง'} on={() => up(() => PM.f.push({ l: '', k: 'text', rq: 0 }))} s />
      </div>
    </>
  );
}

/** owner request (IN HOME SSS): "ข้อ N" + move controls */
function NumBar({ i, n, mv }: { i: number; n: number; mv: (i: number, j: number) => void }) {
  return (
    <div className="ac fbn" style={{ margin: '0 0 8px', alignItems: 'center' }}>
      <b style={{ marginRight: 'auto' }}>{`ข้อ ${i + 1}`}</b>
      <label className="ex" style={{ margin: 0 }}>
        {'ย้ายไปข้อ '}
        <select value={i} aria-label={`ย้ายข้อ ${i + 1}`} onChange={(e) => mv(i, Number(e.target.value))}>
          {Array.from({ length: n }, (_, j) => (
            <option key={j} value={j}>
              {j + 1}
            </option>
          ))}
        </select>
      </label>
      <button className="btn s" disabled={i === 0} aria-label={`เลื่อนข้อ ${i + 1} ขึ้น`} onClick={() => mv(i, i - 1)}>
        ▲
      </button>
      <button className="btn s" disabled={i === n - 1} aria-label={`เลื่อนข้อ ${i + 1} ลง`} onClick={() => mv(i, i + 1)}>
        ▼
      </button>
    </div>
  );
}

/** one field: name, kind, score criteria, unit, options, บังคับกรอก, delete */
function FieldCard({
  f,
  up,
  del,
  delLabel,
  cond,
  lnOk,
}: {
  /** a sub-field after the first: may sit on the same line as the one before it */
  lnOk?: boolean;
  f: Field;
  up: (fn: () => void) => void;
  del: () => void;
  delLabel: string;
  cond?: string;
}) {
  return (
    <>
      <div className="fbh">
        <input value={f.l} onChange={(e) => up(() => (f.l = e.target.value))} placeholder="ชื่อช่อง เช่น ความดันตัวบน" />
        <select
          value={f.k}
          onChange={(e) =>
            up(() => {
              const k = e.target.value as FieldKind;
              f.k = k;
              if (k !== 'num') {
                delete f.sc;
                delete f.cb;
                delete f.rw;
                delete f.rh;
              }
              if ((k === 'one' || k === 'many') && !(f.o && f.o.length)) f.o = ['ตัวเลือก 1', 'ตัวเลือก 2'];
            })
          }
        >
          {Object.entries(KN).map(([k, n]) => (
            <option key={k} value={k}>
              {n}
            </option>
          ))}
        </select>
      </div>
      {f.k === 'num' && f.sc ? (
        <div className="scl" style={{ margin: '8px 0' }}>
          <small className="ex">{`ให้คะแนน ${f.sc.mn}–${f.sc.mx} · ระบบบอกความหมายให้อัตโนมัติ`}</small>
          <ul className="ex" style={{ margin: '4px 0 0', paddingLeft: 20 }}>
            {f.sc.bd.map(([a, z, t]) => (
              <li key={a}>{`${a === z ? a : a + '–' + z} คะแนน: ${t}`}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {cond ? (
        <p className="ex shn" style={{ margin: '6px 0' }}>
          {cond}
        </p>
      ) : null}
      {/* owner: any number field can open one row per unit typed (e.g. 3 คน → 3 rows) */}
      {f.k === 'num' && !f.sc && !f.cb ? (
        <label className="ckl rwk" style={{ margin: '6px 0' }}>
          <input
            type="checkbox"
            checked={!!f.rw}
            onChange={(e) =>
              up(() => {
                if (e.target.checked) {
                  f.rw = ['ตัวเลือก 1', 'ตัวเลือก 2'];
                  f.rh = [...ROW_HINTS];
                } else {
                  delete f.rw;
                  delete f.rh;
                }
              })
            }
          />{' '}
          พิมพ์จำนวนแล้วเพิ่มแถวให้กรอกตามจำนวน
        </label>
      ) : null}
      {f.k === 'num' && f.rw ? (
        <div className="rwb" style={{ margin: '4px 0 8px 28px' }}>
          <small className="ex">แต่ละแถวมี ช่องพิมพ์ 1 ช่อง + ช่องเลือก 1 ช่อง (สูงสุด 20 แถว)</small>
          <div className="ac" style={{ alignItems: 'flex-end' }}>
            <label className="f" style={{ flex: 1, minWidth: 140 }}>
              ข้อความในช่องพิมพ์
              <input
                value={f.rh?.[0] ?? ''}
                placeholder={ROW_HINTS[0]}
                aria-label="ข้อความในช่องพิมพ์ของแถว"
                onChange={(e) => up(() => (f.rh = [e.target.value, f.rh?.[1] ?? '']))}
              />
            </label>
            <label className="f" style={{ flex: 1, minWidth: 140 }}>
              ข้อความในช่องเลือก
              <input
                value={f.rh?.[1] ?? ''}
                placeholder={ROW_HINTS[1]}
                aria-label="ข้อความในช่องเลือกของแถว"
                onChange={(e) => up(() => (f.rh = [f.rh?.[0] ?? '', e.target.value]))}
              />
            </label>
          </div>
          <label className="f rwl">
            ตัวเลือกในช่องเลือก (บรรทัดละ 1)
            <textarea rows={4} value={f.rw.join('\n')} onChange={(e) => up(() => (f.rw = e.target.value.split('\n')))} />
          </label>
        </div>
      ) : null}
      {f.k === 'num' && f.cb ? (
        <p className="ex cbn" style={{ margin: '6px 0' }}>
          คำนวณให้อัตโนมัติจากน้ำหนัก (กก.) และส่วนสูง (ซม.) ของข้อนี้ — CG ไม่ต้องกรอก
        </p>
      ) : null}
      {f.k === 'num' && !f.cb ? (
        <label className="f">
          หน่วย (ไม่บังคับ)
          <input value={f.u ?? ''} onChange={(e) => up(() => (f.u = e.target.value))} placeholder="เช่น mmHg" />
        </label>
      ) : null}
      {f.k === 'one' || f.k === 'many' ? (
        <label className="f">
          ตัวเลือก (บรรทัดละ 1 ตัวเลือก)
          <textarea rows={3} value={(f.o || []).join('\n')} onChange={(e) => up(() => (f.o = e.target.value.split('\n')))} />
          {f.k === 'one' ? <small className="ex">ใส่ … ในตัวเลือก เพื่อให้ CG พิมพ์ตัวเลขเพิ่ม เช่น สูบวันละ … มวน</small> : null}
        </label>
      ) : null}
      <div className="ac">
        <label className="ckl" style={{ margin: 0 }}>
          <input type="checkbox" checked={!!f.rq} onChange={(e) => up(() => (f.rq = e.target.checked ? 1 : 0))} /> บังคับกรอก
        </label>
        {lnOk && !f.sh ? (
          <label className="ckl lnk" style={{ margin: 0 }}>
            <input type="checkbox" checked={!!f.ln} onChange={(e) => up(() => (e.target.checked ? (f.ln = 1) : delete f.ln))} />{' '}
            อยู่แถวเดียวกับช่องก่อนหน้า
          </label>
        ) : null}
        <Btn l={delLabel} on={del} s />
      </div>
    </>
  );
}

export function PmDialog() {
  const A = useApp();
  const { E, G, W, render } = A;
  const PM = G.PM!;
  const st = PM.step,
    T = ['เลือกหัวข้อ', 'ข้อมูลที่ต้องกรอก', 'ตั้งวันและเวลา', 'ตรวจสอบแล้วบันทึก'],
    nm = pmName(PM),
    MI = G.MI,
    M = E.mon(MI),
    a = dget(PM, MI),
    first = E.first(MI),
    p = W.PT.find((x) => x.id === PM.id)!;
  const R_ = () => render();
  // a NEW topic re-seeds its fields when the choice changes (IN HOME SSS → its 9 items, เพิ่มหัวข้อใหม่ → one empty field);
  // editing an existing topic never wipes its fields.
  const pmNm = (v: string) => {
    if (v !== PM.name && PM.ti < 0) {
      PM.f = seedF(v);
      PM.fx = 0;
    }
    PM.name = v;
    R_();
  };
  const pmTm = (k: string) => {
    PM.s = [...'ชกย'].filter((c) => (c === k ? !PM.s.includes(c) : PM.s.includes(c))).join('');
    R_();
  };
  const pmDay = (d: number) => {
    if (!E.ok(MI, d)) return;
    const x = dget(PM, MI);
    PM.d[MI] = x.includes(d) ? x.filter((i) => i !== d) : [...x, d];
    R_();
  };
  const pmCol = (w: number) => {
    const cd = E.colDays(MI, w),
      x = dget(PM, MI),
      on = cd.length && cd.every((d) => x.includes(d));
    PM.d[MI] = on ? x.filter((d) => !cd.includes(d)) : [...new Set([...x, ...cd])];
    R_();
  };
  const pmNext = () => {
    const e = PM.step === 2 ? fieldErr(PM) : PM.step === 3 ? dayErr(PM) : '';
    if (e) return msg(e);
    PM.step++;
    R_();
  };
  const pmPrev = () => {
    PM.step--;
    R_();
  };
  const pmSave = async () => {
    const e = fieldErr(PM) || dayErr(PM);
    if (e) return msg(e);
    const n = pmName(PM),
      clean = (z: Field): Field => ({
        ...z,
        l: String(z.l).trim(),
        o: (z.o || []).map((s) => s.trim()).filter(Boolean),
        ...(z.rw ? { rw: z.rw.map((s) => s.trim()).filter(Boolean) } : {}),
        ...(z.rh ? { rh: z.rh.map((s) => s.trim()) as [string, string] } : {}),
      }),
      f = PM.f.map((z) => (z.sub && z.sub.length ? { ...clean(z), sub: z.sub.map(clean) } : clean(z)));
    const r = await upsertTopic(PM.id, { id: PM.topicId, n, s: PM.s, f, d: PM.d });
    if (!r.ok) return msg(r.error);
    G.PM = null;
    msg('บันทึกหัวข้อแล้ว');
    render();
  };
  const pmDayTxt = () => pmDayTxtE(PM.dm, PM.wd, nd(PM));
  const cancel = () => {
    G.PM = null;
    R_();
  };

  let b: React.ReactNode;
  if (st === 1)
    b = (
      <>
        <p className="ex" style={{ margin: '0 0 8px' }}>
          แตะเพื่อเลือกหัวข้อ
        </p>
        <div className="ac">
          {CHOICES.map((n) => (
            <button key={n} className={'tg ' + (n === PM.name ? 'on' : '')} onClick={() => pmNm(n)}>
              {n === NEW ? 'เพิ่มหัวข้อใหม่' : n}
            </button>
          ))}
        </div>
        <p className="ex" style={{ margin: '10px 0 0' }}>
          {PM.name === INHOME
            ? 'แบบประเมิน IN HOME SSS · ระบบใส่ข้อต่างๆ ตามแบบฟอร์มให้ในขั้นถัดไป'
            : 'สร้างหัวข้อและช่องที่ต้องกรอกเองในขั้นถัดไป'}
        </p>
      </>
    );
  else if (st === 2)
    b = (
      <>
        <b>{PM.name === INHOME ? `IN HOME SSS · ${PM.f.length} ข้อ` : 'ข้อมูลที่ CG ต้องกรอก'}</b>
        <p className="ex" style={{ margin: '4px 0 8px' }}>
          {PM.name === INHOME
            ? 'ระบบใส่ข้อตามแบบฟอร์มให้แล้ว แก้ชื่อ เปลี่ยนชนิดช่อง ลบ เพิ่มข้อ หรือเพิ่มช่องย่อยได้ · CG จะเห็นช่องเหล่านี้ตอนบันทึกผลการเยี่ยม'
            : 'CG จะเห็นช่องเหล่านี้ตอนบันทึกผลการเยี่ยม' + (!(PM.ti >= 0 && PM.other.trim()) ? ' · ชื่อช่องแรกจะใช้เป็นชื่อหัวข้อ' : '')}
        </p>
        <PmFields c num={PM.name === INHOME} />
      </>
    );
  else if (st === 3)
    b = (
      <>
        <p className="ex" style={{ margin: '0 0 8px' }}>
          ตรวจช่วงไหนบ้าง
        </p>
        <div className="ac">
          {ROUND_BTNS.map(([k, l]) => (
            <button key={k} className={'tg ' + (PM.s.includes(k) ? 'on' : '')} onClick={() => pmTm(k)}>
              {l}
            </button>
          ))}
        </div>
        <p className="ex" style={{ margin: '16px 0 8px' }}>
          ตรวจวันไหนบ้าง (นับตั้งแต่พรุ่งนี้ ถึงสิ้นเดือนถัดไป) · แตะวันที่ในปฏิทิน หรือแตะหัวคอลัมน์เพื่อเลือกทั้งวัน
        </p>
        <Mtabs />
        <div className="cal">
          {['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'].map((n, w) => {
            const cd = E.colDays(MI, w);
            return (
              <b
                key={n}
                className={'wk ' + (cd.length && cd.every((d) => a.includes(d)) ? 'on' : '')}
                role="button"
                tabIndex={0}
                title={'เลือกทุกวัน' + DAYF[w]}
                onClick={() => pmCol(w)}
              >
                {n}
              </b>
            );
          })}
          <Spans n={first} />
          {Array.from({ length: M.n }, (_, i) => {
            const d = i + 1;
            return (
              <button key={d} disabled={!E.ok(MI, d)} className={a.includes(d) ? 'on' : ''} onClick={() => pmDay(d)}>
                {d}
              </button>
            );
          })}
        </div>
        <p className="ex">
          <b>{nd(PM) ? `รวม ${nd(PM)} วัน` : 'ยังไม่ได้เลือกวัน'}</b>
        </p>
      </>
    );
  else
    b = (
      <>
        <div className="card" style={{ margin: 0 }}>
          <div className="dt">
            <small>ผู้ป่วย</small>
            <b>{p.n}</b>
          </div>
          <div className="dt">
            <small>สรุป</small>
            <b className="tn">{`${nm} — ${pmDayTxt()} — ${pmTmTxt(PM.s)}`}</b>
          </div>
          <div className="dt">
            <small>จำนวนวันที่ตรวจ</small>
            {`${nd(PM)} วัน`}
          </div>
          <div className="dt">
            <small>ช่องที่ CG ต้องกรอก</small>
            {PM.f.length ? PM.f.map((z) => z.l + (z.rq ? ' *' : '')).join(', ') : 'ยังไม่มีช่อง'}
          </div>
        </div>
        <p className="ex">ตรวจสอบความถูกต้องแล้วกด “บันทึก”</p>
      </>
    );

  const nav =
    st === 1 ? (
      <>
        <Btn l="ยกเลิก" on={cancel} s />
        <Btn l="ถัดไป" on={pmNext} />
      </>
    ) : st === 2 ? (
      <>
        <Btn l="ย้อนกลับ" on={pmPrev} s />
        <button className="btn " id="pmnext" disabled={!pmNx(PM)} onClick={pmNext}>
          ถัดไป
        </button>
      </>
    ) : st === 3 ? (
      <>
        <Btn l="ย้อนกลับ" on={pmPrev} s />
        <Btn l="ถัดไป" on={pmNext} />
      </>
    ) : (
      <>
        <Btn l="ย้อนกลับ" on={pmPrev} s />
        <Btn l="บันทึก" on={pmSave} />
      </>
    );

  return (
    <div className="mod" role="dialog" aria-modal="true">
      <div className="dlg" style={{ width: '100%', maxWidth: 780, maxHeight: '92vh', overflow: 'auto' }}>
        <h3>{PM.ti < 0 ? 'เพิ่มหัวข้อการตรวจ' : 'แก้ไขหัวข้อการตรวจ'}</h3>
        <div className="stp">
          {T.map((_, i) => (
            <i key={i} className={i + 1 <= st ? 'on' : ''}></i>
          ))}
        </div>
        <p className="ex" style={{ margin: '8px 0 14px' }}>
          <b>{`ขั้นที่ ${st} จาก ${T.length} · ${T[st - 1]}`}</b>
        </p>
        {b}
        <div className="ac" style={{ marginTop: 18, justifyContent: 'space-between' }}>
          {nav}
        </div>
      </div>
    </div>
  );
}

export { esc, DnHead };
