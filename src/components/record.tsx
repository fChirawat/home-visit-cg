'use client';
// cg.rec / hosp.rec — topic-driven record form with draft-then-send (drafts persist in sessionStorage, §14.5).
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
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
import type { Field, Visit } from '@/lib/domain/types';
import { submitVisit, uploadVisitFile } from '@/app/actions';
import { useApp } from './App';
import { shrinkVisitPhoto } from './shrink';
import { Btn, Head, msg } from './ui';
import { INHOME } from '@/lib/domain/inhome';
import { LateCtx, RecFld, type Vals } from './recfld';
import { TimeWheel, dueText, fmtAt, fmtDay } from './missed';
import { ConfirmSummary, buildBlocks } from './recconfirm';
import { shortDate } from '@/lib/format/thai';
import { HEAD_G, HEAD_PRE, HEAD_T, headFields, headValues } from '@/lib/domain/visithead';

const HEAD = headFields();

const key = (code: string) => 'hv_drf_' + code;
/** owner-requested behaviour is off in the prototype comparison (data-noextra), which keeps the prototype's flow */
const extrasOn = () => typeof document !== 'undefined' && !document.documentElement.hasAttribute('data-noextra');
/** answers of the patient's last visit that has a saved header */
const lastHead = (V: Visit[], code: string) =>
  V.filter((v) => v.p === code && (v.r || []).some((a) => a.t === HEAD_T)).sort((a, b) => (b.at || '').localeCompare(a.at || ''))[0]?.r;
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
  // owner request: ?late=YYYY-MM-DD&r=<round> — late record of a round reported as not visited
  const sq = useSearchParams();
  const lday = sq.get('late') || '',
    lc = sq.get('r') || '';
  const lt0 = /^\d{4}-\d{2}-\d{2}$/.test(lday) && /^[ชกย]$/.test(lc) ? { day: lday, c: lc } : null;
  // owner request: a round reported today may still be recorded today — a normal record of that round (rt);
  // a past day is a late record (lt)
  const same = !!lt0 && lt0.day === E.iso(0, E.TD);
  const lt = same ? null : lt0;
  const rt = same ? lt0 : null;
  const tk = lt0;
  const dk = (x || '') + (tk ? '_' + tk.day + tk.c : '');
  const [ltime, setLtime] = useState('');
  const [tbad, setTbad] = useState(false);
  const [vals, setVals] = useState<Vals>({});
  const [drf, setDrf] = useState<Vals | null>(null);
  const [inv, setInv] = useState<Record<string, boolean>>({});
  const [ready, setReady] = useState(false);
  const [st, setSt] = useState(0); // owner: one step at a time (header, then each ข้อ / topic)
  const files = useRef<Record<string, File | null>>({});
  useEffect(() => {
    if (!x) return;
    const d = readDraft(dk);
    setDrf(d);
    let v: Vals = d ? { ...d } : {};
    // owner: the header is filled in on opening (last saved header, else "1. ข้อมูลผู้ป่วย") — no button to press
    const pt = W.PT.find((z) => z.id === x);
    if (!d && pt && extrasOn()) v = { ...headValues(pt, lastHead(W.V, x)), ...v };
    setVals(v);
    setSt(0);
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [x, dk]);
  // owner: no "บันทึก (ยังไม่ส่ง)" to press — every change is kept as the draft right away
  useEffect(() => {
    if (!ready || !x || !extrasOn()) return;
    try {
      sessionStorage.setItem(key(dk), JSON.stringify(vals));
    } catch {
      /* storage unavailable: keep in memory */
    }
    setDrf(vals);
  }, [vals, ready, x, dk]);
  if (!p) return null;
  const [lMI, ld] = tk ? E.dayOf(tk.day) : [0, 0];
  const la = tk ? E.apptsOn(p, lMI, ld).find((z) => z.c === tk.c) : undefined;
  if (tk && (!la || !la.rep || la.done))
    return (
      <div className="rcw">
        <Head t="บันทึกผลการเยี่ยม" s={p.n} b={<Btn l="กลับ" on={() => bk('h')} s />} />
        <div className="nt" data-extra>
          {rt ? 'รอบนี้บันทึกไม่ได้ (บันทึกไปแล้ว)' : 'รอบนี้บันทึกย้อนหลังไม่ได้ (ยังไม่ได้แจ้งไม่ได้ตรวจ หรือบันทึกไปแล้ว)'}
        </div>
      </div>
    );
  const sp = tk ? E.recSpecAt(p, lMI, ld, tk.c) : E.recSpec(p);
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
  // owner: the form is filled one step at a time — the header, then each ข้อ of IN HOME SSS, then each other topic
  const steps: { t: string; has: (id: string) => boolean }[] = [];
  if (sp.T.length) steps.push({ t: HEAD_G, has: (id) => id.startsWith(HEAD_PRE + '_') });
  sp.T.forEach((o) => {
    const pre = 'f_' + o.ti;
    if (o.t.n === INHOME && (o.t.f || []).length)
      (o.t.f || []).forEach((f, fi) =>
        steps.push({ t: `${fi + 1}. ${f.l}`, has: (id) => id === `${pre}_${fi}` || id.startsWith(`${pre}_${fi}_`) }),
      );
    else steps.push({ t: o.t.n, has: (id) => id.startsWith(pre + '_') });
  });
  const stepOf = (id: string) =>
    Math.max(
      0,
      steps.findIndex((s) => s.has(id)),
    );
  const isLast = st >= steps.length - 1;
  // data-rs="on": the part shown at this step (app-only CSS hides the others; the prototype comparison shows all)
  const rs = (...ids: string[]) => (ids.some((id) => stepOf(id) === st) ? 'on' : '');

  const saveDraft = () => {
    const d: Vals = {};
    ids.forEach(({ id, k }) => (d[id] = cur(id, k)));
    try {
      sessionStorage.setItem(key(dk), JSON.stringify(d));
    } catch {
      /* storage unavailable: keep in memory */
    }
    setDrf(d);
    msg('บันทึกร่างแล้ว (ยังไม่ได้ส่ง)');
  };

  /** checks the whole form, or only one step (owner: ถัดไป checks the step being left) */
  const check = (only?: number) => {
    let bad = 0;
    let scoreErr = '';
    const iv: Record<string, boolean> = {};
    parts.forEach((o) =>
      leaves(o.f, o.pre).forEach((lf) => {
        const { id, f, x } = lf;
        if (only !== undefined && stepOf(id) !== only) return;
        if (lt && f.k === 'gps') return; // owner request: a late record does not ask for the location
        if (!leafOn(lf, (k) => vals[k])) return; // owner: hidden conditional field
        const raw = cur(id, f.k);
        const v = f.k === 'check' ? raw : String(raw).trim();
        let bd = !!f.rq && !(lt && f.k === 'sign') && !v;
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
    // owner request: the real visit time of a late record is required (step 0)
    if (lt && (only === undefined || only === 0)) {
      setTbad(!ltime);
      if (!ltime) {
        bad++;
        scoreErr = scoreErr || 'เลื่อนเลือกเวลาที่ไปตรวจจริงก่อน';
      }
    }
    setInv(iv);
    if (bad) msg(scoreErr || 'กรอกช่องที่มี * ให้ครบ และช่องตัวเลขต้องเป็นตัวเลข');
    return { bad, iv };
  };
  const go2 = (n: number) => {
    setSt(n);
    window.scrollTo(0, 0);
  };
  const next = () => {
    if (!check(st).bad) go2(st + 1);
  };

  const saveRec = () => {
    const { bad, iv } = check();
    if (bad) {
      // owner: go to the step with the first box to fix
      const k = Object.keys(iv).find((id) => iv[id]);
      if (lt && !ltime) go2(0);
      else if (k) go2(stepOf(k));
      return;
    }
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
    // owner request: an easier summary — box on top, one open block per item (app only; the prototype keeps the list)
    const easy = extrasOn() ? (
      <ConfirmSummary
        top={[
          ['ผู้ป่วย', E.pn(p.id)],
          ...(lt
            ? ([
                ['รอบ', RN[lt.c] + ' · ' + fmtDay(lt.day) + ' (บันทึกย้อนหลัง)'],
                ['ตรวจเมื่อ', `${fmtDay(lt.day)} · ${ltime} น.`],
                ['ส่งเมื่อ', fmtAt(new Date().toISOString()) + ' น. (ระบบบันทึกให้)'],
              ] as [string, string][])
            : ([['รอบ', (sp.c ? RN[sp.c] + ' · ' : '') + shortDate(E.TY, E.TM, E.TD)]] as [string, string][])),
          ['หัวข้อที่บันทึก', `${sp.T.length} หัวข้อ`],
          [
            'สถานะหลังส่ง',
            <span className="cfok" key="s">
              ✓ ตรวจแล้ว
            </span>,
          ],
        ]}
        blocks={buildBlocks(
          parts,
          (k) => vals[k],
          ({ id, f, x }) => shown(f, cur(id, f.k), x, id),
          headOn,
        )}
      />
    ) : null;
    cf(
      'ยืนยันส่งผลการเยี่ยมไหม?',
      easy || (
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
        </>
      ),
      'ยืนยันส่ง',
      async () => {
        const paths: Record<string, string> = {};
        for (const [id, f] of Object.entries(files.current)) {
          if (!f) continue;
          const fd = new FormData();
          fd.append('file', await shrinkVisitPhoto(f)); // owner request: ≤2000 px JPEG before upload
          fd.append('code', p.id);
          const u = await uploadVisitFile(fd);
          if (u.ok && u.data) paths[id] = u.data;
        }
        const values: Record<string, string | boolean> = {};
        ids.forEach(({ id, k }) => (values[id] = cur(id, k)));
        const r = await submitVisit({ code: p.id, round: sp.c, values, paths, ...(lt ? { late: { day: lt.day, time: ltime } } : rt ? { late: { day: rt.day } } : {}) });
        if (!r.ok) return msg(r.error);
        try {
          sessionStorage.removeItem(key(dk));
        } catch {
          /* ignore */
        }
        msg(lt ? 'บันทึกย้อนหลังเรียบร้อย' : 'ส่งผลการเยี่ยมเรียบร้อย');
        go(lt ? 'h' : R === 'cg' ? 'tk' : 'h');
      },
    );
  };

  return (
    <div className="rcw">
      <Head
        t="บันทึกผลการเยี่ยม"
        s={`${p.n}${sp.c ? ' · รอบ' + RN[sp.c] : ''} · ช่องที่มี * ต้องกรอก`}
        b={<Btn l="กลับ" on={() => bk(lt ? 'h' : R === 'cg' ? 'tk' : 'h')} s />}
      />
      <LateCtx.Provider value={!!lt}>
      <div className="fm" data-last={isLast ? '1' : '0'}>
        {lt ? (
          // owner request: late record banner + the real visit time (24-hour wheels)
          <>
            <div className="nt mlb" data-extra>
              <b>{`⏪ บันทึกย้อนหลัง · วันที่ ${fmtDay(lt.day)} · รอบ${RN[lt.c]}`}</b>
              <small>{`ส่งได้ถึง ${dueText(E, p, lMI, ld, lt.c)} · ไม่ต้องบันทึกพิกัด · ลายเซ็นไม่บังคับ`}</small>
            </div>
            <div data-rs={st === 0 ? 'on' : ''} data-extra>
              <TimeWheel v={ltime} on={(t) => (setLtime(t), t && setTbad(false))} bad={tbad} />
            </div>
          </>
        ) : null}
        <div className="nt" id="drf" hidden={!drf}>
          มีร่างที่บันทึกไว้ (ยังไม่ได้ส่ง)
        </div>
        {sp.T.length && ready ? (
          // owner: header of every record form, filled in on opening from the last saved header, else from
          // "1. ข้อมูลผู้ป่วย"; choices side by side (not in the prototype: data-extra)
          <div
            className="vhd"
            data-extra
            data-rs={rs(HEAD_PRE + '_0_0')}
            style={{ border: '1px solid var(--bd)', borderRadius: 12, padding: '12px 14px', marginBottom: 14 }}
          >
            <RecFld inline id={HEAD_PRE + '_0'} f={HEAD[0]} vals={vals} set={set} inv={inv} onFile={() => {}} />
          </div>
        ) : null}
        {sp.T.length ? (
          sp.T.map((o) => (
            <fieldset
              key={o.ti}
              data-rs={rs(...((o.t.f || []).length ? (o.t.f || []).map((_, fi) => `f_${o.ti}_${fi}`) : [`f_${o.ti}_0`]))}
            >
              {(o.t.f || []).length ? (
                (o.t.f || []).map((f, fi) =>
                  ready ? (
                    o.t.n === INHOME ? (
                      // owner: one ข้อ per step
                      <div key={fi} data-rs={rs(`f_${o.ti}_${fi}`)}>
                        <RecFld
                          no={fi + 1}
                          id={'f_' + o.ti + '_' + fi}
                          f={f}
                          vals={vals}
                          set={set}
                          inv={inv}
                          onFile={(id, file) => (files.current[id] = file)}
                        />
                      </div>
                    ) : (
                      <RecFld
                        key={fi}
                        id={'f_' + o.ti + '_' + fi}
                        f={f}
                        vals={vals}
                        set={set}
                        inv={inv}
                        onFile={(id, file) => (files.current[id] = file)}
                      />
                    )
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
        {steps.length > 1 ? (
          // owner: step bar — where you are, back / next (send appears at the last step)
          <div className="rsb" data-extra>
            <div className="rsp">
              <span style={{ width: `${((st + 1) / steps.length) * 100}%` }} />
            </div>
            <small className="ex">{`ขั้นที่ ${st + 1} จาก ${steps.length} · ${steps[st]?.t || ''}`}</small>
            <div className="ac">
              {st > 0 ? <Btn l="ย้อนกลับ" on={() => go2(st - 1)} s /> : null}
              {!isLast ? <Btn l="ถัดไป" on={next} /> : null}
            </div>
          </div>
        ) : null}
        <div className="ac">
          <button className="btn" id="bsend" onClick={saveRec} disabled={!ok}>
            ส่งผลการเยี่ยม
          </button>
          <Btn l="บันทึก (ยังไม่ส่ง)" on={saveDraft} s id="bdraft" />
        </div>
        <small className="ex" id="shint" hidden={ok}>
          กด “บันทึก (ยังไม่ส่ง)” ก่อน จึงจะส่งได้ (ถ้าแก้ข้อมูลหลังบันทึก ต้องบันทึกใหม่)
        </small>
      </div>
      </LateCtx.Provider>
    </div>
  );
}
