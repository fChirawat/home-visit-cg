'use client';
// Owner request (2026-12-15): the calendar shows what happened on past days (hosp.sc / cg.sc). data-extra.
//  green  = every round recorded            (class ok, as before)
//  orange = some rounds missed, not reported (mp: "ไม่ครบ x/y")
//  red    = nothing recorded, not reported   (mx: "ไม่ได้ตรวจ N")
//  grey   = every missed round was reported  (mr: "แจ้งเหตุ N")
import type { Appt } from '@/lib/domain/engine';
import { useApp } from './App';
import { askUnlock, doUnlock, fmtAt, openLate, openReport } from './missed';
import { Btn } from './ui';

type E = ReturnType<typeof useApp>['E'];
export type DayK = 'ok' | 'mp' | 'mx' | 'mr';

/** state of a past day from its (filtered) appointments; null for today / future / no appointments */
export function dayState(E: E, MI: number, d: number, A: Appt[]): { k: DayK; t: string } | null {
  if (!A.length || E.ago(MI, d) <= 0) return null;
  const n = A.length,
    k = A.filter((a) => a.done).length,
    r = A.filter((a) => a.rep && !a.done).length,
    m = n - k - r;
  if (!m && !r) return { k: 'ok', t: '' };
  if (!m) return { k: 'mr', t: `แจ้งเหตุ ${r}` };
  if (!k && !r) return { k: 'mx', t: `ไม่ได้ตรวจ ${m}` };
  return { k: 'mp', t: `ไม่ครบ ${k}/${n}` };
}

const LAB: [DayK, string][] = [
  ['ok', 'ตรวจครบ'],
  ['mp', 'ไม่ครบ'],
  ['mx', 'ไม่ได้ตรวจ'],
  ['mr', 'แจ้งเหตุแล้ว'],
];

/** month summary of past days (tap a chip to show only those days) + colour legend */
export function MissSummary({ by, MI }: { by: Record<number, Appt[]>; MI: number }) {
  const { E, G, render } = useApp();
  const cnt: Record<DayK, number> = { ok: 0, mp: 0, mx: 0, mr: 0 };
  let any = 0;
  for (const k of Object.keys(by)) {
    const s = dayState(E, MI, +k, by[+k]);
    if (s) {
      cnt[s.k]++;
      any++;
    }
  }
  if (!any) return null;
  return (
    <div className="msum" data-extra>
      <span className="ex">วันที่ผ่านมาในเดือนนี้:</span>
      {LAB.map(([k, l]) => (
        <button
          type="button"
          key={k}
          className={'mch ' + k + (G.MF === k ? ' on' : '')}
          aria-pressed={G.MF === k}
          onClick={() => {
            G.MF = G.MF === k ? '' : k;
            render();
          }}
        >
          <i aria-hidden="true" />
          {`${l} ${cnt[k]} วัน`}
        </button>
      ))}
      {G.MF ? (
        <button
          type="button"
          className="mch clr"
          onClick={() => {
            G.MF = '';
            render();
          }}
        >
          แสดงทุกวัน
        </button>
      ) : null}
    </div>
  );
}

/** what happened to one round (day popup / agenda row): late tag, report, not visited + the actions allowed */
export function RoundState({ a, MI, L, pop }: { a: Appt; MI: number; L: Appt[]; pop?: boolean }) {
  const { E, W, G, R, render, go } = useApp();
  if (!a.c) return null;
  const ago = E.ago(MI, a.d),
    day = E.iso(MI, a.d);
  const close = () => {
    if (pop) {
      G.ov = null;
      G.HSD = 0;
    }
  };
  const now = Date.now();
  const may = E.mayAct(a.p);
  const out: React.ReactNode[] = [];
  if (a.done && a.v?.lt && ago > 0)
    out.push(
      <small className="mlt" key="lt">
        {`บันทึกย้อนหลัง · ส่งเมื่อ ${a.v.sa ? fmtAt(a.v.sa) + ' น.' : '-'}`}
      </small>,
    );
  if (a.rep) {
    const w = E.win(a.p, MI, a.d, a.c, now);
    out.push(
      <span className="mrp" key="rp">
        <b>{`แจ้งเหตุ: ${a.rep.why}`}</b>
        {a.rep.nt ? <small>{a.rep.nt}</small> : null}
        <small>{`โดย ${a.rep.by || '-'} · ${fmtAt(a.rep.at)} น.${a.rep.gps ? ' · 📍 ' + a.rep.gps : ''}`}</small>
      </span>,
    );
    if (!a.done && may && (w === 'open' || w === 'unlocked'))
      out.push(
        <Btn
          key="late"
          l="บันทึกย้อนหลัง"
          on={() => {
            close();
            openLate(go, a.p.id, day, a.c);
          }}
          s
        />,
      );
    else if (!a.done && may && w === 'today')
      // owner request: reported today, but visited after all — record it the same day
      out.push(
        <Btn
          key="rt"
          l="บันทึกผล"
          on={() => {
            close();
            openLate(go, a.p.id, day, a.c);
          }}
          s
        />,
      );
  } else if (!a.done && ago > 0) {
    const w = E.win(a.p, MI, a.d, a.c, now);
    const u = E.unlockOf(a.p, MI, a.d, a.c);
    out.push(
      <b className="mno" key="no">
        ✗ ไม่ได้ตรวจ
      </b>,
    );
    if (R === 'hosp' && a.p.g && a.p.g !== 'HOSP')
      out.push(
        <small className="mnr" key="nr">
          CG ยังไม่ได้แจ้งเหตุ
        </small>,
      );
    if (w === 'open' || w === 'unlocked') {
      if (may)
        out.push(
          <Btn
            key="rep"
            l="แจ้งไม่ได้ตรวจ"
            on={() => {
              close();
              openReport(G, render, a.p.id, day, a.c);
            }}
            s
          />,
        );
    } else if (w === 'locked') {
      out.push(
        <small className="mnr" key="lk">
          {'🔒 เลยกำหนด' + (u?.st === 'pending' ? ' · รอ รพ.สต. ตอบ' : u?.st === 'denied' ? ' · รพ.สต. ไม่อนุญาต' : '')}
        </small>,
      );
      if (R === 'hosp') out.push(<Btn key="ul" l="ปลดล็อก" on={() => doUnlock(a.p.id, day, a.c)} s />);
      else if (may && u?.st !== 'pending')
        out.push(<Btn key="rq" l={u?.st === 'denied' ? 'ขอปลดล็อกอีกครั้ง' : 'ขอ รพ.สต. ปลดล็อก'} on={() => askUnlock(a.p.id, day, a.c)} s />);
    }
  } else if (ago === 0 && E.recBtnOn(L, a, MI) && W)
    out.push(
      <button
        key="rt"
        className="btn s mrb"
        onClick={() => {
          close();
          openReport(G, render, a.p.id, day, a.c);
        }}
      >
        แจ้งไม่ได้ตรวจ
      </button>,
    );
  if (!out.length) return null;
  return (
    <span className="mrs2" data-extra>
      {out}
    </span>
  );
}
