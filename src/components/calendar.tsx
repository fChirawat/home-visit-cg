'use client';
import type { Appt } from '@/lib/domain/engine';
import { PRN } from '@/lib/format/thai';
import { useApp } from './App';
import { Btn, Chip, Head } from './ui';
import { DnHead, Spans } from './patient';
import { MissSummary, RoundState, dayState } from './missedcal';

/** hRow(a) */
function HRow({ a, L }: { a: Appt; L: Appt[] }) {
  const { E, R, G, go } = useApp();
  return (
    <div className="hr">
      <span className="ht">{a.c ? PRN[a.c] : a.t}</span>
      <span className="hn">
        <b>{a.p.n}</b>
        <small>{E.cl(a.p.g)}</small>
      </span>
      <span className="ac">
        <Chip s={a.done ? 'ตรวจแล้ว' : 'รอตรวจ'} />
        {a.done && a.v ? <Btn l="ดูบันทึก" on={() => go(R === 'cg' ? 'hd' : 'rvd', a.v!.id)} s /> : null}
        <RoundState a={a} MI={G.MI} L={L.filter((z) => z.d === a.d && z.p.id === a.p.id)} />
        {E.recBtnOn(
          L.filter((z) => z.d === a.d && z.p.id === a.p.id),
          a,
          G.MI,
        ) ? (
          <Btn l="บันทึกผล" on={() => go('rec', a.p.id)} s />
        ) : null}
      </span>
    </div>
  );
}

/** hAppts + the owner-requested multi-select filters (several CGs / patients at once; empty list = all). */
function appts(E: ReturnType<typeof useApp>['E'], G: ReturnType<typeof useApp>['G'], MI: number) {
  return E.hAppts(MI, G.HFC, G.HFP).filter(
    (a) => (!G.HFCs.length || G.HFCs.includes(a.p.g)) && (!G.HFPs.length || G.HFPs.includes(a.p.id)),
  );
}

/** hosp.sc (also hosp.rv) and cg.sc (also cg.hs): the CG variant has no 'มอบหมายงาน' button and no CG filter. */
export function HCalendar() {
  const { E, G, R, W, render, go } = useApp();
  const MI = G.MI,
    M = E.mon(MI),
    L = appts(E, G, MI),
    by: Record<number, Appt[]> = {};
  L.forEach((a) => (by[a.d] = by[a.d] || []).push(a));
  const first = E.first(MI),
    cgs = [...new Set(W.PT.map((p) => p.g).filter(Boolean))],
    on = !!(G.HFC || G.HFP || G.HFCs.length || G.HFPs.length);
  // patients offered by the multi-select: own patients for a CG, every patient for hosp
  const pts = W.PT.filter((p) => R !== 'cg' || p.g === W.me);
  // hosp: the panel first asks "กรองตาม CG / ผู้ป่วย" and lists only that kind (a CG has only patients)
  const mode: '' | 'c' | 'p' = R === 'cg' ? 'p' : G.HFM || (G.HFCs.length ? 'c' : G.HFPs.length ? 'p' : '');
  const setMode = (m: 'c' | 'p') => {
    if (m === mode) return;
    G.HFM = m;
    // one kind at a time: switching drops the other kind's ticks
    if (m === 'c') G.HFPs = [];
    else G.HFCs = [];
    G.HFQ = '';
    render();
  };
  // owner: type a name to narrow the checklist (ticks that are filtered out of view stay ticked)
  const q = G.HFQ.trim().toLowerCase();
  const hit = (s: string) => !q || s.toLowerCase().includes(q);
  const qBox = (ph: string) => (
    <input
      className="hfq"
      type="search"
      placeholder={ph}
      aria-label={ph}
      value={G.HFQ}
      onChange={(e) => {
        G.HFQ = e.target.value;
        render();
      }}
    />
  );
  const tgC = (g: string) => {
    G.HFCs = G.HFCs.includes(g) ? G.HFCs.filter((x) => x !== g) : [...G.HFCs, g];
    render();
  };
  const tgP = (id: string) => {
    G.HFPs = G.HFPs.includes(id) ? G.HFPs.filter((x) => x !== id) : [...G.HFPs, id];
    render();
  };
  // owner: the ticked names sit on top as chips with × (always visible, even while searching) so they are easy to take off
  const chips = (L: { k: string; n: string }[], off: (k: string) => void) =>
    L.length ? (
      <div className="hfs">
        {L.map((o) => (
          <button type="button" className="hfc" key={o.k} aria-label={`เอา ${o.n} ออก`} onClick={() => off(o.k)}>
            {o.n}
            <span aria-hidden="true">×</span>
          </button>
        ))}
      </div>
    ) : null;
  const hMI = (n: number) => {
    G.MI = n;
    G.HSD = 0;
    render();
  };
  const hToday = () => {
    G.MI = 0;
    G.HSD = E.TD;
    render();
  };
  const hSel = (d: number) => {
    G.HSD = d;
    G.ov = { k: 'hpop' };
    render();
  };
  const hF = (k?: string, v?: string) => {
    if (k === 'c') {
      G.HFC = v!;
      if (G.HFP && !W.PT.some((p) => p.id === G.HFP && (!v || p.g === v))) G.HFP = '';
    } else if (k === 'p') G.HFP = v!;
    else {
      G.HFC = '';
      G.HFP = '';
      G.HFCs = [];
      G.HFPs = [];
      G.HFM = '';
      G.HFQ = '';
    }
    render();
  };
  const isCg = R === 'cg';
  return (
    <>
      <Head t="ปฏิทิน" s="แตะวันที่เพื่อดูรายการนัดของวันนั้น" b={isCg ? null : <Btn l="มอบหมายงาน" on={() => go('as')} />} />
      <div className="card">
        <div className="hnav">
          <span></span>
          <div className="hmid">
            <Btn l="‹ เดือนก่อน" on={() => hMI(MI - 1)} s />
            <b>{M.l}</b>
            <Btn l="วันนี้" on={hToday} s />
            <Btn l="เดือนถัดไป ›" on={() => hMI(MI + 1)} s />
          </div>
          <div className="hflt">
            <Btn
              l={'ตัวกรอง' + (on ? ' (กำลังใช้)' : '') + (G.HFO ? ' ‹' : ' ›')}
              on={() => {
                G.HFO = !G.HFO;
                render();
              }}
              s
            />
            <div className="ac" hidden={!G.HFO}>
              {/* owner-requested: tick several CGs / patients (the prototype's single selects below stay for the prototype comparison only) */}
              {isCg ? null : (
                <div className="hfk" data-extra>
                  <span>กรองตาม</span>
                  <button
                    type="button"
                    className={'tg' + (mode === 'c' ? ' on' : '')}
                    aria-pressed={mode === 'c'}
                    onClick={() => setMode('c')}
                  >
                    CG
                  </button>
                  <button
                    type="button"
                    className={'tg' + (mode === 'p' ? ' on' : '')}
                    aria-pressed={mode === 'p'}
                    onClick={() => setMode('p')}
                  >
                    ผู้ป่วย
                  </button>
                </div>
              )}
              {mode !== 'c' ? null : (
                <fieldset className="hfm" data-extra>
                  <legend>{`CG${G.HFCs.length ? ` (เลือก ${G.HFCs.length})` : ' · ทั้งหมด'}`}</legend>
                  {chips(
                    G.HFCs.map((g) => ({ k: g, n: E.cn(g) })),
                    tgC,
                  )}
                  {qBox('พิมพ์ชื่อ CG')}
                  <div className="hfl">
                    {cgs.filter((g) => hit(E.cn(g))).length ? (
                      cgs
                        .filter((g) => hit(E.cn(g)))
                        .map((g) => (
                          <label key={g}>
                            <input type="checkbox" checked={G.HFCs.includes(g)} onChange={() => tgC(g)} />
                            <span>{E.cn(g)}</span>
                          </label>
                        ))
                    ) : (
                      <small>ไม่พบรายชื่อ</small>
                    )}
                  </div>
                </fieldset>
              )}
              {mode !== 'p' ? null : (
                <fieldset className="hfm" data-extra>
                  <legend>{`ผู้ป่วย${G.HFPs.length ? ` (เลือก ${G.HFPs.length})` : ' · ทั้งหมด'}`}</legend>
                  {chips(
                    G.HFPs.map((id) => ({ k: id, n: W.PT.find((p) => p.id === id)?.n || id })),
                    tgP,
                  )}
                  {pts.length ? qBox('พิมพ์ชื่อผู้ป่วย') : null}
                  <div className="hfl">
                    {!pts.length ? (
                      <small>ไม่มีผู้ป่วย</small>
                    ) : pts.some((p) => hit(p.n)) ? (
                      pts
                        .filter((p) => hit(p.n))
                        .map((p) => (
                          <label key={p.id}>
                            <input type="checkbox" checked={G.HFPs.includes(p.id)} onChange={() => tgP(p.id)} />
                            <span>{p.n}</span>
                          </label>
                        ))
                    ) : (
                      <small>ไม่พบรายชื่อ</small>
                    )}
                  </div>
                </fieldset>
              )}
              {isCg ? null : (
                <label data-ref>
                  {'CG '}
                  <select value={G.HFC} onChange={(e) => hF('c', e.target.value)}>
                    <option value="">ทั้งหมด</option>
                    {cgs.map((g) => (
                      <option key={g} value={g}>
                        {E.cn(g)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label data-ref>
                {'ผู้ป่วย '}
                <select value={G.HFP} onChange={(e) => hF('p', e.target.value)}>
                  <option value="">ทั้งหมด</option>
                  {W.PT.filter((p) => (R !== 'cg' || p.g === W.me) && (!G.HFC || p.g === G.HFC)).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.n}
                    </option>
                  ))}
                </select>
              </label>
              {on ? <Btn l="ล้างตัวกรอง" on={() => hF()} s /> : null}
            </div>
          </div>
        </div>
        <MissSummary by={by} MI={MI} />
        <div className="hcal">
          <DnHead />
          <Spans n={first} />
          {Array.from({ length: M.n }, (_, i) => {
            const d = i + 1,
              A = by[d] || [],
              n = A.length,
              all = n && A.every((a) => a.done),
              some = n && A.some((a) => a.done);
            // owner request: past days coloured by what happened (not visited / partly / reported)
            const ms = dayState(E, MI, d, A);
            const c =
              'hdy' +
              (n ? ' has' : '') +
              (ms ? ' ' + ms.k : all ? ' ok' : some ? ' pt' : '') +
              (G.MF && ms && ms.k !== G.MF ? ' mdim' : '') +
              (G.HSD === d ? ' sel' : '') +
              (MI === 0 && d === E.TD ? ' today' : '');
            return (
              <button key={d} className={c} disabled={!n} onClick={() => hSel(d)}>
                <i>{d}</i>
                {n ? <em>{ms && ms.t ? ms.t : `${some && !all ? A.filter((a) => a.done).length + '/' : ''}${n} งาน`}</em> : null}
              </button>
            );
          })}
        </div>
      </div>
      <div className="hag">
        {Object.keys(by).length ? (
          Object.keys(by)
            .map(Number)
            .sort((a, b) => a - b)
            .map((d) => (
              <div className="card" style={{ marginBottom: 10 }} key={d}>
                <h3>{`${d} ${M.l}`}</h3>
                {by[d].map((a, i) => (
                  <HRow key={i} a={a} L={L} />
                ))}
              </div>
            ))
        ) : (
          <p className="ex">ไม่มีนัดในเดือนนี้</p>
        )}
      </div>
    </>
  );
}

/** hPop(): day popup grouped by caretaker */
export function HpopDialog() {
  const { E, G, R, render, go } = useApp();
  if (!G.HSD) return null;
  const MI = G.MI,
    M = E.mon(MI),
    A = appts(E, G, MI).filter((a) => a.d === G.HSD);
  const g: Record<string, Record<string, { p: Appt['p']; r: Appt[] }>> = {};
  A.forEach((a) => {
    const k = a.p.g || '';
    g[k] = g[k] || {};
    g[k][a.p.id] = g[k][a.p.id] || { p: a.p, r: [] };
    g[k][a.p.id].r.push(a);
  });
  const cxGo = (pg: string, a: string) => {
    G.ov = null;
    go(pg, a);
  };
  const ks = Object.keys(g);
  return (
    <div className="mod" role="dialog" aria-modal="true">
      <div className="dlg" style={{ width: '100%', maxWidth: 720, maxHeight: '90vh', overflow: 'auto' }}>
        <div className="ac" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>{`วันที่ ${G.HSD} ${M.l}`}</h3>
          <Btn
            l="ปิด"
            on={() => {
              G.ov = null;
              G.HSD = 0;
              render();
            }}
            s
          />
        </div>
        {ks.length ? (
          ks.map((k) => (
            <div className="hpg" key={k}>
              <div className="hpc">{k ? E.cl(k) : 'CG: ยังไม่มี'}</div>
              {Object.values(g[k]).map((o) => (
                <div className="hpp" key={o.p.id}>
                  <span className="hpn">{'ผู้ป่วย: ' + o.p.n}</span>
                  <b className="prs">
                    {o.r.map((a, i) => (
                      <i className="pr" key={i}>
                        {a.c ? PRN[a.c] : a.t}
                        <i className={'ck ' + (a.done ? 'on' : '')}>{a.done ? '✓' : ''}</i>
                        {a.done && a.v ? <Btn l="ดูบันทึก" on={() => cxGo(R === 'cg' ? 'hd' : 'rvd', a.v!.id)} s /> : null}
                        {E.recBtnOn(o.r, a, MI) ? <Btn l="บันทึกผล" on={() => cxGo('rec', a.p.id)} s /> : null}
                        <RoundState a={a} MI={MI} L={o.r} pop />

                      </i>
                    ))}
                  </b>
                </div>
              ))}
            </div>
          ))
        ) : (
          <p className="ex">ไม่มีนัดในวันนี้</p>
        )}
      </div>
    </div>
  );
}
