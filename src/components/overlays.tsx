'use client';
import { changeCaretaker } from '@/app/actions';
import { useApp } from './App';
import { Btn, msg, NameQ, nameHit } from './ui';
import { HpopDialog } from './calendar';
import { PpopDialog } from './patient';
import { DecideDialog, ReportDialog } from './missed';

/** #ov layer: cf() confirm, cmOpen() caretaker dialog, hPop(), ppop(). */
export function OvLayer() {
  const A = useApp();
  const { G, render } = A;
  const o = G.ov;
  if (!o) return null;
  if (o.k === 'hpop') return <HpopDialog />;
  if (o.k === 'ppop') return <PpopDialog />;
  if (o.k === 'miss') return <ReportDialog o={o} />;
  if (o.k === 'ul') return <DecideDialog o={o} />;
  if (o.k === 'cf')
    return (
      <div className="mod" role="dialog" aria-modal="true">
        <div className="dlg" style={{ width: '100%', maxWidth: 480, maxHeight: '90vh', overflow: 'auto' }}>
          <h3>{o.title}</h3>
          <div>{o.body}</div>
          <div className="ac" style={{ marginTop: 16 }}>
            <Btn
              l={o.label}
              on={() => {
                G.ov = null;
                render();
                void o.run();
              }}
            />
            {o.one ? null : (
              <Btn
                l="ยกเลิก"
                on={() => {
                  G.ov = null;
                  render();
                }}
                s
              />
            )}
          </div>
        </div>
      </div>
    );
  return <CmDialog id={o.id} sel={o.sel} q={o.q || ''} />;
}

function CmDialog({ id, sel, q }: { id: string; sel: string | null; q: string }) {
  const { E, W, G, render } = useApp();
  const p = W.PT.find((z) => z.id === id)!;
  let t: string, b: string;
  if (!sel) {
    t = 'เลือกผู้ดูแลก่อน';
    b = 'ยืนยัน';
  } else if (sel === 'NONE') {
    // owner-requested: take the caretaker off (patient gets no caretaker); a second confirm follows
    t = `จะนำ ${p.n} ออกจากความดูแลของ ${E.cl(p.g)} (ยังไม่มีผู้ดูแล)`;
    b = 'นำผู้ดูแลออก';
  } else {
    const n = E.cn(sel);
    if (sel === p.g) {
      t = 'ไม่มีการเปลี่ยนแปลง (ผู้ดูแลคนเดิม)';
      b = 'ปิด';
    } else {
      t = p.g ? `จะเปลี่ยนผู้ดูแลของ ${p.n} จาก ${E.cn(p.g)} เป็น ${n}` : `จะมอบหมาย ${p.n} ให้ ${n}`;
      b = p.g ? `ยืนยันเปลี่ยนเป็น ${n}` : `ยืนยันมอบหมายให้ ${n}`;
    }
  }
  const cmSave = async () => {
    if (!sel) return msg('เลือกผู้ดูแลก่อน');
    if (sel === 'NONE') {
      const old = E.cl(p.g);
      G.ov = {
        k: 'cf',
        title: 'ยืนยันนำผู้ดูแลออกไหม?',
        body: (
          <>
            <div className="dt">
              <small>ผู้ป่วย</small>
              <b>{p.n}</b>
            </div>
            <div className="dt">
              <small>ผู้ดูแลเดิม</small>
              <b>{old}</b>
            </div>
            <div className="dt">
              <small>หลังนำออก</small>
              <b>ยังไม่มีผู้ดูแล (CG: ยังไม่มี) จนกว่าจะมอบหมายใหม่</b>
            </div>
            {p.g !== 'HOSP' ? <p className="ex">{`${old} จะได้รับแจ้งเตือนว่าไม่ต้องดูแลผู้ป่วยนี้แล้ว`}</p> : null}
            <p className="ex">บันทึกการเยี่ยมเดิมของผู้ป่วยยังอยู่ครบ</p>
          </>
        ),
        label: 'ยืนยันนำออก',
        run: async () => {
          const r = await changeCaretaker(p.id, 'NONE');
          if (!r.ok) return msg(r.error);
          msg(`นำผู้ดูแลของ ${p.n} ออกแล้ว`);
        },
      };
      return render();
    }
    if (sel !== p.g) {
      const r = await changeCaretaker(p.id, sel);
      if (!r.ok) return msg(r.error);
      msg('บันทึกผู้ดูแลแล้ว');
    }
    G.ov = null;
    render();
  };
  // owner: type a name / CG code to narrow the list; the chosen and the current caretaker always stay visible
  const list = [{ c: 'HOSP', n: 'รพ.สต. (ดูแลเอง)' }, ...W.CGS].filter(
    (g) => g.c === sel || g.c === p.g || nameHit(q, g.n, g.c === 'HOSP' ? '' : g.c),
  );
  return (
    <div className="mod" role="dialog" aria-modal="true">
      <div className="dlg" style={{ width: '100%', maxWidth: 480 }}>
        <h3>เลือกผู้ดูแล</h3>
        <p className="ex">{`ผู้ป่วย: ${p.n} · ปัจจุบัน: ${p.g ? E.cn(p.g) : 'ยังไม่มี CG'}`}</p>
        <NameQ
          v={q}
          ph="พิมพ์ชื่อหรือรหัส CG"
          on={(v) => {
            G.ov = { k: 'cm', id, sel, q: v };
            render();
          }}
        />
        {list.map((g) => (
          <label className="row" key={g.c}>
            <input
              type="radio"
              name="cgsel"
              value={g.c}
              checked={sel === g.c}
              onChange={() => {
                G.ov = { k: 'cm', id, sel: g.c, q };
                render();
              }}
            />
            <span>
              {g.n}
              <small>{g.c === 'HOSP' ? 'เจ้าหน้าที่ รพ.สต. บันทึกผลเอง' : g.c}</small>
            </span>
            <em>{`ดูแลอยู่ ${W.PT.filter((x) => x.g === g.c).length} คน`}</em>
          </label>
        ))}
        {p.g ? (
          <label className="row cmno" data-extra>
            <input
              type="radio"
              name="cgsel"
              value="NONE"
              checked={sel === 'NONE'}
              onChange={() => {
                G.ov = { k: 'cm', id, sel: 'NONE', q };
                render();
              }}
            />
            <span>
              ไม่มีผู้ดูแล (นำผู้ดูแลออก)
              <small>ผู้ป่วยจะยังไม่มีผู้ดูแลจนกว่าจะมอบหมายใหม่</small>
            </span>
            <em></em>
          </label>
        ) : null}
        <p id="cmt" className="sm">
          {t}
        </p>
        <div className="ac" style={{ marginTop: 12 }}>
          <button className="btn" id="cmb" onClick={cmSave}>
            {b}
          </button>
          <Btn
            l="ยกเลิก"
            on={() => {
              G.ov = null;
              render();
            }}
            s
          />
        </div>
      </div>
    </div>
  );
}
