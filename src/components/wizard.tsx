'use client';
// Add/Edit-topic wizard (Reference pmOpen / pmHtml / pmFields / pmCheck / pmSave — final versions).
import { DAYF, ROUND_BTNS, esc } from '@/lib/format/thai';
import { KN, PRESET, defF, nd, pmSec, pmTmTxt } from '@/lib/domain/engine';
import type { Field, FieldKind } from '@/lib/domain/types';
import { upsertTopic } from '@/app/actions';
import { useApp } from './App';
import type { PMState } from './store';
import { Btn, msg } from './ui';
import { DnHead, Mtabs, Spans } from './patient';

type A = ReturnType<typeof useApp>;

const cpd = (d: Record<number, number[]>) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, [...v]])) as Record<number, number[]>;
const dget = (PM: PMState, i: number) => (PM.d[i] = PM.d[i] || []);

function pmApply(A: A, PM: PMState) {
  [0, 1].forEach((mi) => {
    PM.d[mi] = PM.dm === 'all' ? A.E.pmAll(mi) : ([] as number[]).concat(...PM.wd.map((w) => A.E.pmWd(mi, w))).sort((a, b) => a - b);
  });
}

export function pmOpen(A: A, id: string, ti: number) {
  const { E, G, W } = A;
  const t = W.PT.find((p) => p.id === id)!.tk[ti],
    k = t && PRESET.includes(t.n);
  G.MI = 0;
  if (!t) {
    G.PM = { id, ti: -1, name: PRESET[0], other: '', s: '', d: {}, f: defF(PRESET[0]), fx: 0, step: 1, dm: 'all', wd: [], adv: 0 };
    pmApply(A, G.PM);
  } else {
    const d = cpd(t.d),
      same = (a: number[], b: number[]) => a.length === b.length && a.every((v) => b.includes(v)),
      cur = [0, 1].map((mi) => d[mi] || []);
    let dm: PMState['dm'] = 'cus',
      wd: number[] = [];
    if ([0, 1].every((mi) => same(cur[mi], E.pmAll(mi)))) dm = 'all';
    else {
      wd = [0, 1, 2, 3, 4, 5, 6].filter(
        (w) => [0, 1].every((mi) => E.pmWd(mi, w).every((v) => cur[mi].includes(v))) && [0, 1].some((mi) => E.pmWd(mi, w).length),
      );
      if (wd.length && [0, 1].every((mi) => same(cur[mi], ([] as number[]).concat(...wd.map((w) => E.pmWd(mi, w)))))) dm = 'wk';
      else wd = [];
    }
    G.PM = {
      id,
      ti,
      topicId: t.id,
      name: k ? t.n : 'อื่นๆ',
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
  PM.name !== 'อื่นๆ' ? PM.name : PM.ti >= 0 && PM.other.trim() ? PM.other.trim() : String((PM.f[0] && PM.f[0].l) || '').trim();
const pmNx = (PM: PMState) => !!pmName(PM) && (!pmSec(PM.name) || PM.f.length > 0);

function pmCheck(PM: PMState, n: number) {
  const f = PM.f;
  if (pmSec(PM.name) && !f.length) return 'เพิ่มช่องข้อมูลอย่างน้อย 1 ช่อง';
  if (!pmName(PM)) return 'ตั้งชื่อช่องก่อน';
  if (f.some((z) => !String(z.l || '').trim())) return 'ตั้งชื่อช่องให้ครบทุกช่อง (ในตั้งค่าขั้นสูง)';
  if (f.some((z) => (z.k === 'one' || z.k === 'many') && (z.o || []).map((s) => s.trim()).filter(Boolean).length < 2))
    return 'ช่องแบบเลือกต้องมีอย่างน้อย 2 ตัวเลือก (ในตั้งค่าขั้นสูง)';
  if (n >= 2) {
    if (!PM.s) return 'เลือกช่วงเวลาที่ตรวจอย่างน้อย 1 ช่วง';
    if (PM.dm === 'wk' && !PM.wd.length) return 'เลือกวันประจำอย่างน้อย 1 วัน';
    if (!nd(PM)) return 'เลือกวันที่ต้องตรวจอย่างน้อย 1 วัน';
  }
  return '';
}

function PmFields({ c }: { c?: boolean }) {
  const { G, render } = useApp();
  const PM = G.PM!;
  const up = (fn: () => void) => {
    fn();
    PM.fx = 1;
    render();
  };
  return (
    <>
      {c ? null : (
        <p className="ex" style={{ margin: '14px 0 6px' }}>
          ช่องที่ต้องกรอกตอนบันทึก (CG จะเห็นเฉพาะช่องเหล่านี้)
        </p>
      )}
      {PM.f.length ? null : <p className="ex">{`ยังไม่มีช่อง กด “${c ? '+ เพิ่มช่องข้อมูล' : '+ เพิ่มช่อง'}”`}</p>}
      {PM.f.map((f: Field, i: number) => (
        <div className="fb" key={i}>
          <div className="fbh">
            <input value={f.l} onChange={(e) => up(() => (PM.f[i].l = e.target.value))} placeholder="ชื่อช่อง เช่น ความดันตัวบน" />
            <select
              value={f.k}
              onChange={(e) =>
                up(() => {
                  const k = e.target.value as FieldKind;
                  f.k = k;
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
          {f.k === 'num' ? (
            <label className="f">
              หน่วย (ไม่บังคับ)
              <input value={f.u ?? ''} onChange={(e) => up(() => (PM.f[i].u = e.target.value))} placeholder="เช่น mmHg" />
            </label>
          ) : null}
          {f.k === 'one' || f.k === 'many' ? (
            <label className="f">
              ตัวเลือก (บรรทัดละ 1 ตัวเลือก)
              <textarea rows={3} value={(f.o || []).join('\n')} onChange={(e) => up(() => (PM.f[i].o = e.target.value.split('\n')))} />
            </label>
          ) : null}
          <div className="ac">
            <label className="ckl" style={{ margin: 0 }}>
              <input type="checkbox" checked={!!f.rq} onChange={(e) => up(() => (PM.f[i].rq = e.target.checked ? 1 : 0))} /> บังคับกรอก
            </label>
            <Btn l="ลบช่อง" on={() => up(() => PM.f.splice(i, 1))} s />
          </div>
        </div>
      ))}
      <div className="ac">
        <Btn l={c ? '+ เพิ่มช่องข้อมูล' : '+ เพิ่มช่อง'} on={() => up(() => PM.f.push({ l: '', k: 'text', rq: 0 }))} s />
      </div>
    </>
  );
}

export function PmDialog() {
  const A = useApp();
  const { E, G, W, render } = A;
  const PM = G.PM!;
  const st = PM.step,
    T = ['เลือกหัวข้อ', 'ตั้งวันและเวลา', 'ตรวจสอบแล้วบันทึก'],
    nm = pmName(PM),
    MI = G.MI,
    M = E.mon(MI),
    a = dget(PM, MI),
    first = E.first(MI),
    p = W.PT.find((x) => x.id === PM.id)!;
  const R_ = () => render();
  const pmNm = (v: string) => {
    const ws = pmSec(PM.name),
      ns = pmSec(v);
    PM.name = v;
    if (PM.ti < 0 && (ws !== ns || !PM.fx)) {
      PM.f = ns ? [{ l: v === 'อื่นๆ' ? '' : v, k: 'text', rq: 0 }] : defF(v);
      PM.fx = 0;
    }
    R_();
  };
  const pmTm = (k: string) => {
    PM.s = [...'ชกย'].filter((c) => (c === k ? !PM.s.includes(c) : PM.s.includes(c))).join('');
    R_();
  };
  const pmDm = (m: PMState['dm']) => {
    PM.dm = m;
    if (m !== 'cus') pmApply(A, PM);
    R_();
  };
  const pmWdT = (w: number) => {
    PM.wd = PM.wd.includes(w) ? PM.wd.filter((i) => i !== w) : [...PM.wd, w].sort();
    pmApply(A, PM);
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
    const e = pmCheck(PM, PM.step);
    if (e) return msg(e);
    PM.step++;
    R_();
  };
  const pmPrev = () => {
    PM.step--;
    R_();
  };
  const pmSave = async () => {
    const e = pmCheck(PM, 2);
    if (e) return msg(e);
    const n = pmName(PM),
      f = PM.f.map((z) => ({ ...z, l: String(z.l).trim(), o: (z.o || []).map((s) => s.trim()).filter(Boolean) }));
    const r = await upsertTopic(PM.id, { id: PM.topicId, n, s: PM.s, f, d: PM.d });
    if (!r.ok) return msg(r.error);
    G.PM = null;
    msg('บันทึกหัวข้อแล้ว');
    render();
  };
  const pmDayTxt = () => (PM.dm === 'all' ? 'ทุกวัน' : PM.dm === 'wk' ? 'ทุกวัน' + PM.wd.map((w) => DAYF[w].replace('วัน', '')).join(' ') : 'เลือกเอง ' + nd(PM) + ' วัน');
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
          {PRESET.map((n) => (
            <button key={n} className={'tg ' + (n === PM.name ? 'on' : '')} onClick={() => pmNm(n)}>
              {n === 'อื่นๆ' ? 'เพิ่มหัวข้อใหม่' : n}
            </button>
          ))}
        </div>
        {pmSec(PM.name) ? (
          <div style={{ marginTop: 16 }}>
            <b>ข้อมูลที่ CG ต้องกรอก</b>
            <p className="ex" style={{ margin: '4px 0 8px' }}>
              {'CG จะเห็นช่องเหล่านี้ตอนบันทึกผลการเยี่ยม' + (PM.name === 'อื่นๆ' && !(PM.ti >= 0 && PM.other.trim()) ? ' · ชื่อช่องแรกจะใช้เป็นชื่อหัวข้อ' : '')}
            </p>
            <PmFields c />
          </div>
        ) : (
          <details
            style={{ marginTop: 16 }}
            open={!!PM.adv}
            onToggle={(e) => {
              PM.adv = (e.target as HTMLDetailsElement).open ? 1 : 0;
            }}
          >
            <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{`ตั้งค่าขั้นสูง · ช่องที่ต้องกรอก (${PM.f.length} ช่อง ระบบตั้งให้แล้ว)`}</summary>
            <PmFields />
          </details>
        )}
      </>
    );
  else if (st === 2)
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
          ตรวจวันไหนบ้าง (นับตั้งแต่พรุ่งนี้ ถึงสิ้นเดือนถัดไป)
        </p>
        <div className="ac">
          <button className={'tg ' + (PM.dm === 'all' ? 'on' : '')} onClick={() => pmDm('all')}>
            ทุกวัน
          </button>
          <button className={'tg ' + (PM.dm === 'wk' ? 'on' : '')} onClick={() => pmDm('wk')}>
            เลือกวันประจำ
          </button>
        </div>
        {PM.dm === 'wk' ? (
          <div className="ac" style={{ marginTop: 12 }}>
            {DAYF.map((n, w) => (
              <button key={w} className={'tg ' + (PM.wd.includes(w) ? 'on' : '')} onClick={() => pmWdT(w)}>
                {n}
              </button>
            ))}
          </div>
        ) : null}
        {PM.dm === 'cus' ? (
          <>
            <p className="ex" style={{ margin: '14px 0 6px' }}>
              เลือกวันที่เองในปฏิทิน (แตะวันที่ หรือแตะหัวคอลัมน์เพื่อเลือกทั้งวัน)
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
          </>
        ) : (
          <details style={{ marginTop: 14 }}>
            <summary style={{ cursor: 'pointer' }}>ตัวเลือกเพิ่มเติม</summary>
            <div className="ac" style={{ marginTop: 8 }}>
              <Btn l="เลือกวันที่เองในปฏิทิน" on={() => pmDm('cus')} s />
            </div>
          </details>
        )}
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
        <button className="btn " id="pmnext" disabled={!pmNx(PM)} onClick={pmNext}>
          ถัดไป
        </button>
      </>
    ) : st === 2 ? (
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
          <b>{`ขั้นที่ ${st} จาก 3 · ${T[st - 1]}`}</b>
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
