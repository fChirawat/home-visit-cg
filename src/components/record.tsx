'use client';
// cg.rec / hosp.rec — topic-driven record form with draft-then-send (drafts persist in sessionStorage, §14.5).
import { useEffect, useRef, useState } from 'react';
import {
  NUM_RE,
  allRowIds,
  blankBad,
  blankMsg,
  leafOn,
  leaves,
  rowsBad,
  rowsMsg,
  rowsShown,
  numShown,
  oneShown,
  scoreBad,
  scoreMsg,
} from '@/lib/domain/engine';
import { RN } from '@/lib/format/thai';
import type { Field } from '@/lib/domain/types';
import { submitVisit, uploadVisitFile } from '@/app/actions';
import { useApp } from './App';
import { Btn, Head, msg } from './ui';
import { INHOME } from '@/lib/domain/inhome';
import { RecFld, type Vals } from './recfld';
import { HEAD_PRE, HEAD_T, headFields, headValues } from '@/lib/domain/visithead';

const HEAD = headFields();

const key = (code: string) => 'hv_drf_' + code;
const readDraft = (code: string): Vals | null => {
  try {
    const s = sessionStorage.getItem(key(code));
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
};

export function RecordPage() {
  const { E, W, R, x, bk, cf, go } = useApp();
  const p = W.PT.find((z) => z.id === x);
  const [vals, setVals] = useState<Vals>({});
  const [drf, setDrf] = useState<Vals | null>(null);
  const [inv, setInv] = useState<Record<string, boolean>>({});
  const [ready, setReady] = useState(false);
  const files = useRef<Record<string, File | null>>({});
  useEffect(() => {
    if (!x) return;
    const d = readDraft(x);
    setDrf(d);
    setVals(d ? { ...d } : {});
    setReady(true);
  }, [x]);
  if (!p) return null;
  const sp = E.recSpec(p);
  const ids: { id: string; k: string }[] = [];
  // owner: the header (type of visit, patient, caregiver) comes first in every record form
  const parts: { t: string; pre: string; f: Field[]; num?: boolean }[] = [
    ...(sp.T.length ? [{ t: HEAD_T, pre: HEAD_PRE, f: HEAD }] : []),
    ...sp.T.map((o) => ({ t: o.t.n, pre: 'f_' + o.ti, f: o.t.f || [], num: o.t.n === INHOME })),
  ];
  parts.forEach((o) =>
    leaves(o.f, o.pre).forEach(({ id, f, x }) => {
      ids.push({ id, k: f.k });
      if (x) ids.push({ id: x, k: 'text' }); // typed-in blank of a choice (owner)
      if (f.rw) allRowIds(id, vals[id]).forEach((r) => ids.push({ id: r, k: 'text' })); // per-person rows (owner)
    }),
  );
  const cur = (id: string, k: string) => (vals[id] == null ? (k === 'check' ? false : '') : vals[id]);
  const ok = !!drf && ids.every(({ id, k }) => (drf[id] == null ? (k === 'check' ? false : '') : drf[id]) === cur(id, k));
  const set = (id: string, v: string | boolean) => setVals((o) => ({ ...o, [id]: v }));

  const saveDraft = () => {
    const d: Vals = {};
    ids.forEach(({ id, k }) => (d[id] = cur(id, k)));
    try {
      sessionStorage.setItem(key(p.id), JSON.stringify(d));
    } catch {
      /* storage unavailable: keep in memory */
    }
    setDrf(d);
    msg('บันทึกร่างแล้ว (ยังไม่ได้ส่ง)');
  };

  const saveRec = () => {
    let bad = 0;
    let scoreErr = '';
    const iv: Record<string, boolean> = {};
    parts.forEach((o) =>
      leaves(o.f, o.pre).forEach((lf) => {
        const { id, f, x } = lf;
        if (!leafOn(lf, (k) => vals[k])) return; // owner: hidden conditional field
        const raw = cur(id, f.k);
        const v = f.k === 'check' ? raw : String(raw).trim();
        let bd = !!f.rq && !v;
        if (!bd && f.k === 'num' && v && !NUM_RE.test(String(v))) bd = true;
        // owner request: a score field (IN HOME SSS) must be a whole number in its range
        if (!bd && f.k === 'num' && scoreBad(f, String(v))) {
          bd = true;
          scoreErr = scoreErr || scoreMsg(f);
        }
        // owner: a chosen option with a blank (สูบวันละ … มวน) needs the number typed in
        if (!bd && x && blankBad(String(v), String(cur(x, 'text')))) {
          bd = true;
          scoreErr = scoreErr || blankMsg(f, String(v));
        }
        // owner (ข้อ 4): every per-person row needs the disease and the person
        if (!bd && f.rw && v && rowsBad(id, v, (k) => vals[k])) {
          bd = true;
          scoreErr = scoreErr || rowsMsg(f);
        }
        iv[id] = bd;
        if (bd) bad++;
      }),
    );
    setInv(iv);
    if (bad) return msg(scoreErr || 'กรอกช่องที่มี * ให้ครบ และช่องตัวเลขต้องเป็นตัวเลข');
    // owner: the confirm dialog lists what was filled in, grouped by topic (same wording as the saved visit)
    const shown = (f: Field, raw: string | boolean, x?: string, id = '') => {
      let v = f.k === 'check' ? (raw ? 'ทำแล้ว' : 'ไม่ได้ทำ') : String(raw ?? '').trim();
      if (f.k === 'num') v = f.rw ? rowsShown(f, id, v, (k) => vals[k]) : numShown(f, v);
      if (x) v = oneShown(v, String(cur(x, 'text')));
      return v || '-';
    };
    const headOn = leaves(HEAD, HEAD_PRE).some(({ id, f }) => String(cur(id, f.k)).trim());
    const filled = parts
      .filter((o) => o.f.length && (o.pre !== HEAD_PRE || headOn))
      .map((o) => (
        <div className="dt cfa" data-extra key={'a' + o.pre}>
          <small>{o.t}</small>
          {leaves(o.f, o.pre, o.num)
            .filter((lf) => leafOn(lf, (k) => vals[k]))
            .map(({ id, f, lab, x }) => {
              const v = shown(f, cur(id, f.k), x, id);
              return (
                <div key={id}>
                  <b>{lab}</b>
                  {f.k === 'sign' && v !== '-' ? (
                    <>
                      {': '}
                      <img
                        alt="ลายเซ็น"
                        src={v}
                        style={{ display: 'block', maxWidth: 200, background: '#fff', border: '1px solid var(--bd)', borderRadius: 8 }}
                      />
                    </>
                  ) : (
                    ': ' + v
                  )}
                </div>
              );
            })}
        </div>
      ));
    cf(
      'ยืนยันส่งผลการเยี่ยมไหม?',
      <>
        <div className="dt">
          <small>ผู้ป่วย</small>
          {E.pn(p.id) + (sp.c ? ' · รอบ' + RN[sp.c] : '')}
        </div>
        <div className="dt">
          <small>หัวข้อที่บันทึก</small>
          {`${sp.T.length} หัวข้อ`}
        </div>
        {filled.length ? (
          <p className="ex" data-extra style={{ margin: '8px 0 0' }}>
            ข้อมูลที่กรอก
          </p>
        ) : null}
        {filled}
        <div className="dt">
          <small>สถานะจะเปลี่ยนเป็น</small>
          <b>ตรวจแล้ว</b>
        </div>
      </>,
      'ยืนยันส่ง',
      async () => {
        const paths: Record<string, string> = {};
        for (const [id, f] of Object.entries(files.current)) {
          if (!f) continue;
          const fd = new FormData();
          fd.append('file', f);
          fd.append('code', p.id);
          const u = await uploadVisitFile(fd);
          if (u.ok && u.data) paths[id] = u.data;
        }
        const values: Record<string, string | boolean> = {};
        ids.forEach(({ id, k }) => (values[id] = cur(id, k)));
        const r = await submitVisit({ code: p.id, round: sp.c, values, paths });
        if (!r.ok) return msg(r.error);
        try {
          sessionStorage.removeItem(key(p.id));
        } catch {
          /* ignore */
        }
        msg('ส่งผลการเยี่ยมเรียบร้อย');
        go(R === 'cg' ? 'tk' : 'h');
      },
    );
  };

  return (
    <div className="rcw">
      <Head
        t="บันทึกผลการเยี่ยม"
        s={`${p.n}${sp.c ? ' · รอบ' + RN[sp.c] : ''} · ช่องที่มี * ต้องกรอก`}
        b={<Btn l="กลับ" on={() => bk(R === 'cg' ? 'tk' : 'h')} s />}
      />
      <div className="fm">
        <div className="nt" id="drf" hidden={!drf}>
          มีร่างที่บันทึกไว้ (ยังไม่ได้ส่ง)
        </div>
        {sp.T.length && ready ? (
          // owner: header of every record form; "ดึงข้อมูลเดิม" fills it from the last saved header, else from
          // "1. ข้อมูลผู้ป่วย" (not in the prototype: data-extra)
          <div
            className="vhd"
            data-extra
            style={{ border: '1px solid var(--bd)', borderRadius: 12, padding: '12px 14px', marginBottom: 14 }}
          >
            <div className="ac" style={{ justifyContent: 'flex-end', marginBottom: 4 }}>
              <Btn
                l="ดึงข้อมูลเดิม"
                on={() => {
                  const last = W.V.filter((v) => v.p === p.id && (v.r || []).some((a) => a.t === HEAD_T)).sort((a, b) =>
                    (b.at || '').localeCompare(a.at || ''),
                  )[0];
                  const hv = headValues(p, last?.r);
                  setVals((o) => {
                    const n: Vals = {};
                    Object.keys(o).forEach((k) => !k.startsWith(HEAD_PRE + '_') && (n[k] = o[k]));
                    return { ...n, ...hv };
                  });
                  msg(last ? 'ดึงข้อมูลจากการเยี่ยมครั้งก่อนแล้ว' : 'ดึงข้อมูลจากข้อมูลผู้ป่วยแล้ว');
                }}
                s
              />
            </div>
            <RecFld id={HEAD_PRE + '_0'} f={HEAD[0]} vals={vals} set={set} inv={inv} onFile={() => {}} />
          </div>
        ) : null}
        {sp.T.length ? (
          sp.T.map((o) => (
            <fieldset key={o.ti}>
              {(o.t.f || []).length ? (
                (o.t.f || []).map((f, fi) =>
                  ready ? (
                    <RecFld
                      key={fi}
                      no={o.t.n === INHOME ? fi + 1 : undefined}
                      id={'f_' + o.ti + '_' + fi}
                      f={f}
                      vals={vals}
                      set={set}
                      inv={inv}
                      onFile={(id, file) => (files.current[id] = file)}
                    />
                  ) : null,
                )
              ) : (
                <div className="nt">{`หัวข้อ “${o.t.n}” ยังไม่มีช่องให้กรอก`}</div>
              )}
            </fieldset>
          ))
        ) : (
          <div className="nt">ไม่มีหัวข้อในการตรวจที่ตรงกับรอบนี้</div>
        )}
        <div className="ac">
          <button className="btn" id="bsend" onClick={saveRec} disabled={!ok}>
            ส่งผลการเยี่ยม
          </button>
          <Btn l="บันทึก (ยังไม่ส่ง)" on={saveDraft} s />
        </div>
        <small className="ex" id="shint" hidden={ok}>
          กด “บันทึก (ยังไม่ส่ง)” ก่อน จึงจะส่งได้ (ถ้าแก้ข้อมูลหลังบันทึก ต้องบันทึกใหม่)
        </small>
      </div>
    </div>
  );
}
