'use client';
// ตัวอย่างแบบฟอร์ม — interactive preview of the record form, never saved.
import { useState } from 'react';
import { ROUND_BTNS, RN } from '@/lib/format/thai';
import { useApp } from './App';
import { Btn } from './ui';
import { INHOME } from '@/lib/domain/inhome';
import { RecFld, type Vals } from './recfld';

function PvBody({ c }: { c: string }) {
  const { W, G } = useApp();
  const [vals, setVals] = useState<Vals>({});
  const p = W.PT.find((z) => z.id === G.PV!.id)!;
  const T = p.tk.map((t, ti) => ({ t, ti })).filter((o) => (o.t.s || '').includes(c));
  return (
    <fieldset style={{ border: 0, padding: 0, margin: '14px 0 0', minWidth: 0, display: 'grid', gap: 16 }}>
      {T.length ? (
        T.map((o) => (
          <fieldset key={o.ti}>
            {(o.t.f || []).length ? (
              (o.t.f || []).map((f, fi) => (
                <RecFld
                  key={fi}
                  no={o.t.n === INHOME ? fi + 1 : undefined}
                  id={'pv_' + o.ti + '_' + fi}
                  f={f}
                  vals={vals}
                  set={(id, v) => setVals((x) => ({ ...x, [id]: v }))}
                />
              ))
            ) : (
              <div className="nt">{`หัวข้อ “${o.t.n}” ยังไม่มีช่องให้กรอก`}</div>
            )}
          </fieldset>
        ))
      ) : (
        <div className="nt">{'ไม่มีหัวข้อที่ตรวจในช่วง' + RN[c]}</div>
      )}
    </fieldset>
  );
}

export function PvDialog() {
  const { W, G, render } = useApp();
  if (!G.PV) return null;
  const p = W.PT.find((z) => z.id === G.PV!.id);
  if (!p) return null;
  const c = G.PV.c;
  return (
    <div className="mod" role="dialog" aria-modal="true">
      {/* owner: a bigger pop-up for the form (was 640px) */}
      <div className="dlg pvb" style={{ width: '100%', maxWidth: 1000, maxHeight: '95vh', overflow: 'auto' }}>
        <h3>ตัวอย่างแบบฟอร์มบันทึกผล</h3>
        <p className="ex">{`${p.n} · ลองกรอกดูได้ ตัวอย่างนี้ไม่บันทึกข้อมูล`}</p>
        <div className="ac">
          {ROUND_BTNS.map(([k, l]) => (
            <button
              key={k}
              className={'tg ' + (c === k ? 'on' : '')}
              onClick={() => {
                G.PV!.c = k;
                render();
              }}
            >
              {l}
            </button>
          ))}
        </div>
        <PvBody key={c} c={c} />
        <div className="ac" style={{ marginTop: 16 }}>
          <Btn
            l="ปิด"
            on={() => {
              G.PV = null;
              render();
            }}
            s
          />
        </div>
      </div>
    </div>
  );
}
