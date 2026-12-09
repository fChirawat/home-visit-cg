'use client';
// Owner-requested (หน้าหลัก รพ.สต. · นัดเยี่ยมวันนี้): what has to be checked today for a patient, per round,
// and how the fields of the record form look (fully interactive, never saved). Not part of the prototype.
import { useState } from 'react';
import { PRN } from '@/lib/format/thai';
import { RND, leaves } from '@/lib/domain/engine';
import { useApp } from './App';
import { Btn } from './ui';
import { INHOME } from '@/lib/domain/inhome';
import { RecFld, type Vals } from './recfld';

export function TodayCheck({ pid, c0, close }: { pid: string; c0: string; close: () => void }) {
  const { W, E } = useApp();
  const [c, setC] = useState(c0);
  const [vals, setVals] = useState<Vals>({});
  const p = W.PT.find((z) => z.id === pid);
  if (!p) return null;
  const rows = E.todayH()
    .flatMap((g) => g.rows)
    .filter((a) => a.p.id === pid);
  const tabs = rows.map((a) => ({ k: roundCode(a.lab), v: a.v })).filter((o) => o.k);
  const cur = tabs.find((o) => o.k === c);
  const T = E.todayTopics(p, c);
  const nF = T.reduce((n, t) => n + leaves(t.f || [], '').length, 0);
  const nR = T.reduce((n, t) => n + leaves(t.f || [], '').filter(({ f }) => f.rq).length, 0);
  return (
    <div className="mod tdc" role="dialog" aria-modal="true" aria-label="สิ่งที่ต้องตรวจวันนี้">
      <div className="dlg" style={{ width: '100%', maxWidth: 1000, maxHeight: '95vh', overflow: 'auto' }}>
        <h3>สิ่งที่ต้องตรวจวันนี้</h3>
        <p className="ex">{`${p.n} · ผู้ดูแล: ${p.g ? E.cn(p.g) : 'ยังไม่มี'}`}</p>
        {tabs.length > 1 ? (
          <div className="ac">
            {tabs.map((o) => (
              <button
                key={o.k}
                className={'tg ' + (c === o.k ? 'on' : '')}
                onClick={() => {
                  setC(o.k);
                  setVals({});
                }}
              >
                {'รอบ' + PRN[o.k] + (o.v ? ' ✓' : '')}
              </button>
            ))}
          </div>
        ) : null}
        <div className="dt">
          <small>{'รอบ' + (PRN[c] || '')}</small>
          <b>{cur?.v ? `ตรวจแล้ว ${(cur.v.d.split(' · ')[1] || '-') + ' น.'}` : 'ยังไม่ได้ตรวจ'}</b>
        </div>
        <div className="dt">
          <small>หัวข้อที่ต้องตรวจ</small>
          <b>{T.length ? T.map((t) => t.n).join(', ') : 'ไม่มีหัวข้อในรอบนี้'}</b>
          {T.length ? <small>{`${T.length} หัวข้อ · ${nF} ช่องที่ต้องกรอก${nR ? ` (บังคับกรอก ${nR} ช่อง)` : ''}`}</small> : null}
        </div>
        {T.length ? <p className="ex">หน้าตาช่องที่ผู้ดูแลจะกรอก (ลองกรอกดูได้ ไม่บันทึกข้อมูล)</p> : null}
        <div style={{ display: 'grid', gap: 16 }}>
          {T.map((t, ti) => (
            <fieldset key={t.id || ti}>
              <legend className="tdl">{t.n}</legend>
              {(t.f || []).length ? (
                (t.f || []).map((f, fi) => (
                  <RecFld
                    key={c + fi}
                    no={t.n === INHOME ? fi + 1 : undefined}
                    id={`td_${c}_${ti}_${fi}`}
                    f={f}
                    vals={vals}
                    set={(id, v) => setVals((x) => ({ ...x, [id]: v }))}
                  />
                ))
              ) : (
                <div className="nt">{`หัวข้อ “${t.n}” ยังไม่มีช่องให้กรอก`}</div>
              )}
            </fieldset>
          ))}
        </div>
        <div className="ac" style={{ marginTop: 16 }}>
          <Btn l="ปิด" on={close} s />
        </div>
      </div>
    </div>
  );
}

export const roundCode = (lab: string) => [...RND].find((k) => PRN[k] === lab) || '';
