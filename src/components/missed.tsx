'use client';
// Owner request (2026-12-15): rounds that were not visited. Not in the prototype — everything here is data-extra.
//  * ReportDialog — "แจ้งไม่ได้ตรวจ": reason (+ อื่นๆ typed), optional details, GPS taken silently when allowed,
//    then a confirm where the word "ยืนยันแจ้ง" must be typed (no accidental taps).
//  * DecideDialog — the รพ.สต. allows (1 day) or refuses (optional note) a CG's unlock request.
//  * PendingCard — home card "ค้างบันทึก": past rounds still to report / to record late / locked.
//  * UnlockCard — hosp home card "คำขอปลดล็อก (N)".
//  * TimeWheel — 24-hour scroll wheels (hours 00–23, minutes 00–59) for the late record's real visit time.
import { useEffect, useRef, useState } from 'react';
import { decideUnlock, reportMissed, requestUnlock, unlockDirect } from '@/app/actions';
import { MISS_DAYS, MISS_WHY } from '@/lib/domain/engine';
import type { Patient } from '@/lib/domain/types';
import { AB, PRN, shortDate, visitDateStr, zonedParts } from '@/lib/format/thai';
import { useApp } from './App';
import type { G } from './store';
import { Btn, msg } from './ui';

type A = ReturnType<typeof useApp>;
export type MissOv = { k: 'miss'; code: string; day: string; c: string; why: string; other: string; note: string; gps: string; step: 1 | 2; typed: string };
export type DecideOv = { k: 'ul'; id: string; note: string };

const OTHER = 'อื่นๆ';
export const fmtAt = (iso: string) => {
  const z = zonedParts(new Date(iso));
  return visitDateStr(z.y, z.m, z.d, z.hh, z.mm);
};
/** 'D MMM YYYY' of a 'YYYY-MM-DD' day */
export const fmtDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return shortDate(y, m - 1, d);
};
const dShort = (o: { m: number; d: number }) => `${o.d} ${AB[o.m]}`;

/** day 'YYYY-MM-DD' of day d in month offset MI */
export const isoOf = (E: A['E'], MI: number, d: number) => E.iso(MI, d);

/** "อีก N วัน (ถึง D MMM)" / "วันสุดท้าย" / "แจ้งได้ถึง <time>" for a past round that is still open */
export function Countdown({ p, MI, d, c }: { p: Patient; MI: number; d: number; c: string }) {
  const { E } = useApp();
  const due = E.dueOf(p, MI, d, c);
  if (typeof due === 'string') return <span className="mcd">{`ปลดล็อกแล้ว ทำได้ถึง ${fmtAt(due)} น.`}</span>;
  const left = MISS_DAYS - E.ago(MI, d);
  return left <= 0 ? <span className="mcd last">วันสุดท้าย</span> : <span className="mcd">{`อีก ${left} วัน (ถึง ${dShort(due)})`}</span>;
}
/** the last day text of a past round ("D MMM" or the unlock's end) */
export function dueText(E: A['E'], p: Patient, MI: number, d: number, c: string) {
  const due = E.dueOf(p, MI, d, c);
  return typeof due === 'string' ? fmtAt(due) + ' น.' : dShort(due);
}

/** opens the report dialog; the GPS is asked quietly in the background (not required) */
export function openReport(G: G, render: () => void, code: string, day: string, c: string) {
  const o: MissOv = { k: 'miss', code, day, c, why: '', other: '', note: '', gps: '', step: 1, typed: '' };
  G.ov = o;
  render();
  try {
    if (window.isSecureContext && navigator.geolocation)
      navigator.geolocation.getCurrentPosition(
        (p) => {
          const cur = G.ov as MissOv | null;
          if (cur && cur.k === 'miss' && cur.code === code && cur.day === day && cur.c === c) {
            cur.gps = p.coords.latitude.toFixed(5) + ', ' + p.coords.longitude.toFixed(5);
          }
        },
        () => {},
        { timeout: 15000, maximumAge: 120000 },
      );
  } catch {
    /* no location: fine */
  }
}

/** opens the late record form of a reported round */
export function openLate(go: A['go'], code: string, day: string, c: string) {
  go('rec', `${code}?late=${day}&r=${encodeURIComponent(c)}`);
}

export async function askUnlock(code: string, day: string, c: string) {
  const r = await requestUnlock({ code, day, round: c });
  if (!r.ok) return msg(r.error);
  msg('ส่งคำขอปลดล็อกแล้ว');
}
export async function doUnlock(code: string, day: string, c: string) {
  const r = await unlockDirect({ code, day, round: c });
  if (!r.ok) return msg(r.error);
  msg('ปลดล็อกแล้ว แจ้งได้ภายใน 1 วัน');
}

export function ReportDialog({ o }: { o: MissOv }) {
  const { E, G, render } = useApp();
  const p = E.pt(o.code);
  const [busy, setBusy] = useState(false);
  if (!p) return null;
  const [MI, d] = E.dayOf(o.day);
  const today = E.ago(MI, d) === 0;
  const why = o.why === OTHER ? (o.other.trim() ? `${OTHER}: ${o.other.trim()}` : '') : o.why;
  const set = (x: Partial<MissOv>) => {
    G.ov = { ...o, ...x };
    render();
  };
  const close = () => {
    G.ov = null;
    render();
  };
  const sub = `${p.n} · รอบ${PRN[o.c]} · ${fmtDay(o.day)}`;
  if (o.step === 2)
    return (
      <div className="mod" role="dialog" aria-modal="true" data-extra>
        <div className="dlg mdl" style={{ width: '100%', maxWidth: 480, maxHeight: '90vh', overflow: 'auto' }}>
          <h3>ยืนยันแจ้งไม่ได้ตรวจไหม?</h3>
          <div className="dt">
            <small>ผู้ป่วย</small>
            <b>{sub}</b>
          </div>
          <div className="dt">
            <small>เหตุผล</small>
            <b>{why}</b>
          </div>
          {o.note.trim() ? (
            <div className="dt">
              <small>รายละเอียด</small>
              {o.note.trim()}
            </div>
          ) : null}
          {o.gps ? <p className="ex">📍 บันทึกตำแหน่งที่แจ้งไว้ด้วย</p> : null}
          <label className="mtp">
            <span>
              พิมพ์คำว่า <b>ยืนยันแจ้ง</b> เพื่อยืนยัน
            </span>
            <input type="text" autoComplete="off" value={o.typed} onChange={(e) => set({ typed: e.target.value })} aria-label="พิมพ์คำว่า ยืนยันแจ้ง" />
          </label>
          <div className="ac" style={{ marginTop: 16 }}>
            <button
              className="btn"
              disabled={o.typed.trim() !== 'ยืนยันแจ้ง' || busy}
              onClick={async () => {
                setBusy(true);
                const r = await reportMissed({ code: o.code, day: o.day, round: o.c, reason: why, note: o.note.trim(), gps: o.gps });
                setBusy(false);
                if (!r.ok) return msg(r.error);
                close();
                msg('แจ้งไม่ได้ตรวจแล้ว');
              }}
            >
              ยืนยันแจ้ง
            </button>
            <Btn l="ย้อนกลับ" on={() => set({ step: 1, typed: '' })} s />
          </div>
        </div>
      </div>
    );
  const list = [...MISS_WHY.filter((w, i) => !(today && i === 0)), OTHER];
  return (
    <div className="mod" role="dialog" aria-modal="true" data-extra>
      <div className="dlg mdl" style={{ width: '100%', maxWidth: 480, maxHeight: '90vh', overflow: 'auto' }}>
        <h3>แจ้งไม่ได้ตรวจ</h3>
        <p className="ex">{sub}</p>
        <div className="mwy" role="radiogroup" aria-label="เหตุผลที่ไม่ได้ตรวจ">
          {list.map((w) => (
            <label className="opt" key={w}>
              <input type="radio" name="mwhy" checked={o.why === w} onChange={() => set({ why: w })} /> {w}
            </label>
          ))}
          {o.why === OTHER ? (
            <input type="text" placeholder="พิมพ์เหตุผล" maxLength={150} value={o.other} onChange={(e) => set({ other: e.target.value })} aria-label="เหตุผลอื่นๆ" />
          ) : null}
        </div>
        <label className="mnt">
          <span>รายละเอียดเพิ่มเติม (ไม่บังคับ)</span>
          <textarea rows={2} maxLength={500} value={o.note} onChange={(e) => set({ note: e.target.value })} />
        </label>
        <div className="ac" style={{ marginTop: 16 }}>
          <Btn
            l="ถัดไป"
            on={() => {
              if (!why) return msg(o.why === OTHER ? 'พิมพ์เหตุผลก่อน' : 'เลือกเหตุผลก่อน');
              set({ step: 2, typed: '' });
            }}
          />
          <Btn l="ยกเลิก" on={close} s />
        </div>
      </div>
    </div>
  );
}

export function DecideDialog({ o }: { o: DecideOv }) {
  const { E, W, G, render } = useApp();
  const [busy, setBusy] = useState(false);
  const u = (W.UL || []).find((z) => z.id === o.id);
  const p = u ? E.pt(u.p) : undefined;
  const close = () => {
    G.ov = null;
    render();
  };
  if (!u || !p) return null;
  const [MI, d] = E.dayOf(u.day);
  const over = Math.max(1, E.ago(MI, d) - MISS_DAYS);
  const decide = async (ok: boolean) => {
    setBusy(true);
    const r = await decideUnlock({ id: u.id, ok, note: ok ? '' : o.note.trim() });
    setBusy(false);
    if (!r.ok) return msg(r.error);
    close();
    msg(ok ? 'อนุญาตแล้ว CG แจ้งได้ภายใน 1 วัน' : 'ไม่อนุญาตแล้ว');
  };
  return (
    <div className="mod" role="dialog" aria-modal="true" data-extra>
      <div className="dlg mdl" style={{ width: '100%', maxWidth: 480, maxHeight: '90vh', overflow: 'auto' }}>
        <h3>คำขอปลดล็อก</h3>
        <div className="dt">
          <small>ผู้ป่วย</small>
          <b>{`${p.n} · รอบ${PRN[u.c]} · ${fmtDay(u.day)}`}</b>
        </div>
        <div className="dt">
          <small>เลยกำหนดมา</small>
          {`${over} วัน`}
        </div>
        <div className="dt">
          <small>ขอโดย</small>
          {`${u.by || E.cl(p.g)} · ${fmtAt(u.at)} น.`}
        </div>
        {u.st === 'pending' ? (
          <>
            <label className="mnt">
              <span>เหตุผลที่ไม่อนุญาต (ไม่บังคับ)</span>
              <textarea rows={2} maxLength={500} value={o.note} onChange={(e) => ((G.ov = { ...o, note: e.target.value }), render())} />
            </label>
            <div className="ac" style={{ marginTop: 16 }}>
              <button className="btn" disabled={busy} onClick={() => decide(true)}>
                อนุญาต (ให้แจ้งได้ภายใน 1 วัน)
              </button>
              <button className="btn s" disabled={busy} onClick={() => decide(false)}>
                ไม่อนุญาต
              </button>
              <Btn l="ปิด" on={close} s />
            </div>
          </>
        ) : (
          <>
            <p className="ex">{u.st === 'approved' ? 'อนุญาตแล้ว' : 'ไม่อนุญาตแล้ว'}</p>
            <div className="ac">
              <Btn l="ปิด" on={close} s />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** home card "ค้างบันทึก" (CG, and the รพ.สต. for patients it looks after itself) */
export function PendingCard() {
  const { E, W, G, R, render, go } = useApp();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => setNow(Date.now()), [W]);
  if (now === null) return null;
  const L = E.pending(now);
  if (!L.length) return null;
  return (
    <div className="card mpc" data-extra>
      <h2>{`ค้างบันทึก (${L.length})`}</h2>
      <p className="ex">{`รอบที่ผ่านมาแล้วยังไม่ได้บันทึก · แจ้งเหตุและบันทึกย้อนหลังได้ภายใน ${MISS_DAYS} วัน`}</p>
      {L.map((a) => {
        const day = E.iso(a.MI, a.d);
        const u = E.unlockOf(a.p, a.MI, a.d, a.c);
        return (
          <div className={'mpr ' + a.k} key={a.p.id + day + a.c}>
            <span className="mpn">
              <b>{a.p.n}</b>
              <small>{`รอบ${PRN[a.c]} · ${fmtDay(day)}`}</small>
              {a.k === 'rep' ? (
                <small className="mrs">{`แจ้งแล้ว: ${a.rep!.why} · บันทึกผลได้ถึง ${dueText(E, a.p, a.MI, a.d, a.c)}`}</small>
              ) : null}
              {a.k === 'locked' && u?.st === 'denied' ? (
                <small className="mrs">{'รพ.สต. ไม่อนุญาต' + (u.nt ? ': ' + u.nt : '')}</small>
              ) : null}
            </span>
            <span className="ac">
              {a.k === 'locked' ? (
                <>
                  <span className="mcd lock">🔒 เลยกำหนด</span>
                  {u?.st === 'pending' ? (
                    <span className="mcd">รอ รพ.สต. ตอบ</span>
                  ) : R === 'cg' ? (
                    <Btn l={u?.st === 'denied' ? 'ขอปลดล็อกอีกครั้ง' : 'ขอ รพ.สต. ปลดล็อก'} on={() => askUnlock(a.p.id, day, a.c)} s />
                  ) : (
                    <Btn l="ปลดล็อก" on={() => doUnlock(a.p.id, day, a.c)} s />
                  )}
                </>
              ) : (
                <>
                  <Countdown p={a.p} MI={a.MI} d={a.d} c={a.c} />
                  {a.k === 'miss' ? (
                    <Btn l="แจ้งไม่ได้ตรวจ" on={() => openReport(G, render, a.p.id, day, a.c)} s />
                  ) : (
                    <Btn l="บันทึกย้อนหลัง" on={() => openLate(go, a.p.id, day, a.c)} s />
                  )}
                </>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** hosp home card "คำขอปลดล็อก (N)" */
export function UnlockCard() {
  const { E, W, G, render } = useApp();
  const L = (W.UL || []).filter((u) => u.st === 'pending' && E.pt(u.p));
  if (!L.length) return null;
  return (
    <div className="card mpc" data-extra>
      <h2>{`คำขอปลดล็อก (${L.length})`}</h2>
      {L.map((u) => (
        <div className="mpr" key={u.id}>
          <span className="mpn">
            <b>{E.pn(u.p)}</b>
            <small>{`รอบ${PRN[u.c]} · ${fmtDay(u.day)} · ขอโดย ${u.by || '-'}`}</small>
          </span>
          <span className="ac">
            <Btn
              l="ดูคำขอ"
              on={() => {
                G.ov = { k: 'ul', id: u.id, note: '' };
                render();
              }}
              s
            />
          </span>
        </div>
      ))}
    </div>
  );
}

const H24 = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const M60 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
const ROW = 40;

/** one scroll wheel; the item at the centre line is picked (only after the user has scrolled it) */
function Wheel({ items, v, on, label }: { items: string[]; v: string; on: (x: string) => void; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const t = useRef<number | undefined>(undefined);
  const touched = useRef(false);
  const shown = useRef(false);
  // when the wheel is (again) on screen — e.g. back to the first step — put the picked value at the centre line
  useEffect(() => {
    const el = ref.current;
    const vis = !!el && el.clientHeight > 0;
    if (vis && !shown.current) {
      const i = items.indexOf(v);
      if (i >= 0) el!.scrollTop = i * ROW;
    }
    shown.current = vis;
  });
  return (
    <div
      className="twl"
      ref={ref}
      role="listbox"
      aria-label={label}
      tabIndex={0}
      onPointerDown={() => (touched.current = true)}
      onWheel={() => (touched.current = true)}
      onTouchStart={() => (touched.current = true)}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        touched.current = true;
        const i = Math.max(0, Math.min(items.length - 1, (v ? items.indexOf(v) : -1) + (e.key === 'ArrowDown' ? 1 : -1)));
        if (ref.current) ref.current.scrollTop = i * ROW;
        on(items[i]);
      }}
      onScroll={() => {
        window.clearTimeout(t.current);
        t.current = window.setTimeout(() => {
          // hidden (another step): its scroll position resets, which is not a pick
          if (!ref.current || !touched.current || ref.current.clientHeight === 0) return;
          const i = Math.max(0, Math.min(items.length - 1, Math.round(ref.current.scrollTop / ROW)));
          on(items[i]);
        }, 120);
      }}
    >
      <div style={{ height: ROW * 2 }} />
      {items.map((x) => (
        <div
          key={x}
          role="option"
          aria-selected={x === v}
          className={'twi' + (x === v ? ' on' : '')}
          onClick={() => {
            touched.current = true;
            if (ref.current) ref.current.scrollTo({ top: items.indexOf(x) * ROW, behavior: 'smooth' });
            on(x);
          }}
        >
          {x}
        </div>
      ))}
      <div style={{ height: ROW * 2 }} />
    </div>
  );
}

/** 24-hour time picker: value 'HH:mm' once both wheels were moved, else '' */
export function TimeWheel({ v, on, bad }: { v: string; on: (x: string) => void; bad?: boolean }) {
  const [h, setH] = useState(v ? v.slice(0, 2) : '');
  const [m, setM] = useState(v ? v.slice(3, 5) : '');
  useEffect(() => {
    on(h && m ? `${h}:${m}` : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h, m]);
  return (
    <div className="qf twr" id="w_ltime" aria-invalid={bad ? 'true' : undefined}>
      <label>
        เวลาที่ไปตรวจจริง <b style={{ color: '#b00020' }}>*</b>
      </label>
      <small className="ex">เลื่อนเลือกชั่วโมงและนาที (แบบ 24 ชั่วโมง)</small>
      <div className="tww">
        <Wheel items={H24} v={h} on={setH} label="ชั่วโมง" />
        <b className="twc">:</b>
        <Wheel items={M60} v={m} on={setM} label="นาที" />
        <span className="twm" aria-hidden="true" />
      </div>
      <small className="twv">{h && m ? `เลือกแล้ว ${h}:${m} น.` : 'ยังไม่ได้เลือกเวลา'}</small>
    </div>
  );
}
