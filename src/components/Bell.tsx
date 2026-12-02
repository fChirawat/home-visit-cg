'use client';
// User-requested addition (not in the Reference, see DECISIONS.md): notification bell in the top bar.
// Lists visits recorded by *someone else* for patients this user can see (hosp: by CGs; cg: by others on
// their patients), newest first. The badge = number of unread items. Opening the panel does NOT mark
// anything read: an item becomes read when it is opened (from the bell, or its visit page is viewed in any
// other way), or with "อ่านทั้งหมด". Read state is stored in the database (notification_reads, via the
// markNotificationsRead server action), so it is the same on every device; Realtime reloads the other
// devices. Unread = not read AND recorded within the last UNREAD_DAYS days (older visits never count).
import { useEffect, useMemo, useRef, useState } from 'react';
import { markNotificationsRead } from '@/app/actions';
import { useApp } from './App';

const MAX = 20;
const UNREAD_DAYS = 7;

export function Bell() {
  const { W, R, pg, x, go } = useApp();
  const [open, setOpen] = useState(false);
  const [local, setLocal] = useState<Set<string>>(new Set()); // marked read here, before the server confirms
  const [now, setNow] = useState<number | null>(null); // client-only (SSR shows no badge → no mismatch)
  const box = useRef<HTMLSpanElement>(null);

  useEffect(() => setNow(Date.now()), [W]);

  const read = useMemo(() => new Set([...(W.readIds || []), ...local]), [W, local]);
  const items = useMemo(
    () =>
      W.V.filter((v) => v.at && (R === 'cg' ? v.g !== W.me : v.g !== 'HOSP'))
        .sort((a, b) => Date.parse(b.at!) - Date.parse(a.at!))
        .slice(0, MAX),
    [W, R],
  );
  const isNew = (v: { id: string; at?: string }) => now !== null && !read.has(v.id) && Date.parse(v.at!) >= now - UNREAD_DAYS * 86_400_000;
  const unread = items.filter(isNew);

  const markRead = (ids: string[]) => {
    if (!ids.length) return;
    setLocal((s) => new Set([...s, ...ids]));
    void markNotificationsRead(ids).then((r) => {
      if (!r.ok) setLocal((s) => new Set([...s].filter((id) => !ids.includes(id)))); // not saved: unread again
    });
  };

  // viewing a visit page (from anywhere: bell, calendar, lists, "ดูบันทึก") counts as reading it
  const viewing = (pg === 'rvd' || pg === 'hd') && x ? items.find((v) => v.id === x && isNew(v)) : undefined;
  useEffect(() => {
    if (viewing) markRead([viewing.id]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewing?.id]);

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const who = (g: string) => (g === 'HOSP' ? W.hospName : 'CG: ' + (W.CGS.find((c) => c.c === g)?.n || g));
  const n = unread.length;
  return (
    // data-extra: not in the prototype — the prototype-comparison tests hide it (tests/helpers.ts hideExtras)
    <span className="bellw" ref={box} data-extra="">
      <button
        className={'bell' + (open ? ' on' : '')}
        aria-label={n ? `การแจ้งเตือน ยังไม่อ่าน ${n} รายการ` : 'การแจ้งเตือน'}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen(!open)}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path
            d="M12 3a6 6 0 0 0-6 6v3.6L4.3 15.4A1 1 0 0 0 5.2 17h13.6a1 1 0 0 0 .9-1.6L18 12.6V9a6 6 0 0 0-6-6Zm-2.5 15.5a2.5 2.5 0 0 0 5 0"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {n ? <span className="bdg">{n > 9 ? '9+' : n}</span> : null}
      </button>
      {open ? (
        <div className="bpn" role="dialog" aria-label="การแจ้งเตือน">
          <div className="bph">
            <span>{n ? `การแจ้งเตือน (ยังไม่อ่าน ${n})` : 'การแจ้งเตือน'}</span>
            {n ? (
              <button className="bpr" onClick={() => markRead(unread.map((v) => v.id))}>
                อ่านทั้งหมด
              </button>
            ) : null}
          </div>
          {items.length ? (
            <div className="bpl">
              {items.map((v) => {
                const p = W.PT.find((y) => y.id === v.p);
                return (
                  <button
                    key={v.id}
                    className={'bit' + (isNew(v) ? ' un' : '')}
                    onClick={() => {
                      if (isNew(v)) markRead([v.id]);
                      setOpen(false);
                      go(R === 'cg' ? 'hd' : 'rvd', v.id);
                    }}
                  >
                    <b>{p ? p.n : v.p}</b>
                    <span>{'บันทึกผลการเยี่ยม · โดย ' + who(v.g)}</span>
                    <small>{v.d}</small>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="bpe">ยังไม่มีการแจ้งเตือน</p>
          )}
        </div>
      ) : null}
    </span>
  );
}
