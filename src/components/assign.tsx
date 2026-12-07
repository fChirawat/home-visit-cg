'use client';
// hosp.as — 3-step assignment wizard (final Reference version).
import { Fragment } from 'react';
import { TL } from '@/lib/format/thai';
import { nd, tdays } from '@/lib/domain/engine';
import type { Patient, Topic } from '@/lib/domain/types';
import { assignCaretaker } from '@/app/actions';
import { useApp } from './App';
import { Btn, Head, msg, NameQ, nameHit } from './ui';
import { DnHead, Mtabs, Spans } from './patient';
import { pmOpen } from './wizard';

/** ccal(p) */
function Ccal({ p }: { p: Patient }) {
  const { E, G, render } = useApp();
  const MI = G.MI,
    M = E.mon(MI),
    first = E.first(MI),
    [sid, sd] = G.SD.split(':'),
    day = sid === p.id ? +sd : 0;
  const sday = (d: number) => {
    G.SD = G.SD === p.id + ':' + d ? '' : p.id + ':' + d;
    render();
  };
  return (
    <div className="ccw">
      <div className="cal">
        <DnHead />
        <Spans n={first} />
        {Array.from({ length: M.n }, (_, i) => {
          const d = i + 1,
            ts = p.tk.filter((t) => tdays(t, MI).includes(d));
          return (
            <button
              key={d}
              disabled={!ts.length}
              className={ts.length ? 'on' : ''}
              style={day === d ? { outline: '2px solid var(--tl)' } : undefined}
              onClick={() => sday(d)}
            >
              {d}
              {ts.map((t, j) => (
                <span key={j} className="tn2">
                  {t.n}
                </span>
              ))}
            </button>
          );
        })}
      </div>
      {day ? (
        <div className="nt" style={{ marginTop: 12 }}>
          <b>{`วันที่ ${day} ต้องตรวจ`}</b>
          <br />
          {p.tk
            .filter((t) => tdays(t, MI).includes(day))
            .map((t, i) => (
              <Fragment key={i}>
                {i ? <br /> : null}
                {`${t.n} · ${t.s.length} ครั้ง (${TL(t.s)})`}
              </Fragment>
            ))}
        </div>
      ) : (
        <p className="ex">แตะวันที่เพื่อดูรายละเอียดเวลาที่ต้องตรวจ</p>
      )}
    </div>
  );
}

export function AssignPage() {
  const A = useApp();
  const { E, G, W, render, cf, go } = A;
  const S = ['เลือกผู้ป่วย', 'เลือกผู้ดูแล', 'สรุปการเยี่ยมและยืนยัน'];
  const STEP = G.STEP;
  const pt = (id: string) => W.PT.find((p) => p.id === id)!;
  const tl = (t: Topic) => `${t.s.length} ครั้งต่อวัน (${TL(t.s)})`;
  const tp = (id: string) => {
    G.selP = G.selP.includes(id) ? G.selP.filter((i) => i !== id) : [...G.selP, id];
    render();
  };
  const go1 = () => {
    if (!G.selP.length) return msg('เลือกผู้ป่วยอย่างน้อย 1 คน');
    G.STEP = 2;
    G.AQ = '';
    render();
  };
  // owner: the caretaker list narrows by the typed name / code; the chosen one always stays visible
  const cgOpts = [{ c: 'HOSP', n: 'รพ.สต. (ดูแลเอง)' }, ...W.CGS].filter(
    (g) => g.c === G.selC || nameHit(G.AQ, g.n, g.c === 'HOSP' ? '' : g.c),
  );
  const go2 = () => {
    if (!G.selC) return msg('เลือกผู้ดูแล 1 คน');
    G.MI = 0;
    G.SD = '';
    G.STEP = 3;
    render();
  };
  const go3 = () => {
    if (!G.selP.every((id) => pt(id).tk.some((t) => nd(t)))) return msg('ผู้ป่วยทุกคนต้องมีหัวข้อการตรวจและวันตรวจอย่างน้อย 1 หัวข้อ');
    const selC = G.selC!,
      selP = [...G.selP];
    cf(
      'ยืนยันการมอบหมายงานไหม?',
      <>
        <p>
          {'ผู้ดูแล: '}
          <b>{E.cn(selC)}</b>
        </p>
        {selP.map((id) => {
          const p = pt(id);
          return (
            <div className="dt" key={id}>
              <b>{p.n}</b>
              {p.g && p.g !== selC ? (
                <>
                  {`เปลี่ยนผู้ดูแลจาก ${E.cn(p.g)} เป็น `}
                  <b>{E.cn(selC)}</b>
                </>
              ) : (
                <>
                  {'มอบหมายให้ '}
                  <b>{E.cn(selC)}</b>
                </>
              )}
              <small>{`${p.tk.length} หัวข้อการตรวจ`}</small>
            </div>
          );
        })}
      </>,
      'ยืนยันการมอบหมาย',
      async () => {
        const r = await assignCaretaker(selP, selC);
        if (!r.ok) return msg(r.error);
        G.selP = [];
        G.selC = null;
        G.STEP = 1;
        G.SD = '';
        msg('มอบหมายงานเรียบร้อยแล้ว');
        go('sc');
      },
    );
  };
  const nav = (f: () => void, l: string) => (
    <div className="ac">
      <Btn l={l} on={f} />
      {STEP > 1 ? (
        <Btn
          l="ย้อนกลับ"
          on={() => {
            G.STEP--;
            render();
          }}
          s
        />
      ) : null}
    </div>
  );
  let b: React.ReactNode;
  if (STEP === 1)
    b = (
      <>
        <div className="card">
          <h2>เลือกผู้ป่วย (เลือกได้หลายคน)</h2>
          {/* owner: type a name / patient code to narrow the list; ticks hidden by the search stay ticked (the bar above lists them) */}
          <NameQ
            v={G.APQ}
            ph="พิมพ์ชื่อหรือรหัสผู้ป่วย"
            on={(v) => {
              G.APQ = v;
              render();
            }}
          />
          {G.selP.length ? (
            <p className="ex aps" data-extra>
              {`เลือกแล้ว ${G.selP.length} คน: ${G.selP.map((id) => W.PT.find((p) => p.id === id)?.n || id).join(', ')}`}
            </p>
          ) : null}
          {W.PT.some((p) => nameHit(G.APQ, p.n, p.id)) ? null : (
            <p className="ex" data-extra>
              ไม่พบรายชื่อ
            </p>
          )}
          {W.PT.filter((p) => nameHit(G.APQ, p.n, p.id)).map((p) => (
            <label key={p.id} className={'row ' + (G.selP.includes(p.id) ? 'sel' : '')}>
              <input type="checkbox" checked={G.selP.includes(p.id)} onChange={() => tp(p.id)} />
              <span>
                {p.n}
                <small>{p.id}</small>
              </span>
              <em>{p.g ? E.cl(p.g) : 'ยังไม่มี CG'}</em>
            </label>
          ))}
        </div>
        {nav(go1, 'ถัดไป')}
      </>
    );
  else if (STEP === 2)
    b = (
      <>
        <div className="card">
          <h2>เลือกผู้ดูแล (1 คน)</h2>
          <NameQ
            v={G.AQ}
            ph="พิมพ์ชื่อหรือรหัส CG"
            on={(v) => {
              G.AQ = v;
              render();
            }}
          />
          {cgOpts.length ? null : (
            <p className="ex" data-extra>
              ไม่พบรายชื่อ
            </p>
          )}
          {cgOpts.map((g) => (
            <label key={g.c} className={'row ' + (G.selC === g.c ? 'sel' : '')}>
              <input
                type="radio"
                name="cg"
                checked={G.selC === g.c}
                onChange={() => {
                  G.selC = g.c;
                  render();
                }}
              />
              <span>
                {g.n}
                <small>{g.c === 'HOSP' ? 'เจ้าหน้าที่ รพ.สต. บันทึกผลเอง' : g.c}</small>
              </span>
              <em>{`ดูแลอยู่ ${W.PT.filter((p) => p.g === g.c).length} คน`}</em>
            </label>
          ))}
        </div>
        {nav(go2, 'ถัดไป')}
      </>
    );
  else
    b = (
      <>
        <Mtabs />
        <div className="cals">
          {G.selP.map((id) => {
            const p = pt(id);
            if (!p) return null;
            return (
              <div className="card" key={id}>
                <h2>{p.n}</h2>
                <div className="hd" style={{ marginTop: 6 }}>
                  <h3 style={{ margin: 0 }}>หัวข้อในการตรวจ</h3>
                  <Btn l="เพิ่มหัวข้อ" on={() => pmOpen(A, p.id, -1)} s />
                </div>
                {p.tk.length ? (
                  p.tk.map((t, i) => (
                    <div className="dt" key={t.id || i}>
                      <div className="ac" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>
                          <b className="tn">{t.n}</b>
                          <br />
                          <small>{tl(t)}</small>
                        </span>
                        <Btn l="แก้ไข" on={() => pmOpen(A, p.id, i)} s />
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="ex">ยังไม่มีหัวข้อ กด เพิ่มหัวข้อ</p>
                )}
                <Ccal p={p} />
              </div>
            );
          })}
        </div>
        {nav(go3, 'ยืนยันการมอบหมาย')}
      </>
    );
  return (
    <>
      <Head t="มอบหมายงานเยี่ยม" s="ทำทีละขั้น ใช้เวลาไม่นาน" />
      <div className="stp">
        {S.map((t, i) => (
          <span key={i} className={STEP === i + 1 ? 'on' : ''}>
            {`${i + 1} ${t}`}
          </span>
        ))}
      </div>
      {STEP > 1 ? (
        <div className="sm">
          <b>ผู้ป่วย:</b>
          {' ' + G.selP.map((id) => E.pn(id)).join(', ')}
          {STEP > 2 ? (
            <>
              <br />
              <b>ผู้ดูแล:</b>
              {' ' + E.cn(G.selC!)}
            </>
          ) : null}
        </div>
      ) : null}
      {b}
    </>
  );
}
