'use client';
// User-requested addition (not in the Reference, see DECISIONS.md): notification bell in the top bar.
// Lists visits recorded by *someone else* for patients this user can see (hosp: by CGs; cg: by others on
// their patients), newest first. The unread badge compares each visit time with a per-browser "seen up to"
// mark (localStorage — a viewer convenience; defaults to the start of today). Opening the panel marks all
// as read. The list stays live because the world reloads on Supabase Realtime changes (LiveSync).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from './App';

const MAX = 20;

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function Bell() {
  const { W, R, go } = useApp();
  const key = `hvcg-bell-seen:${R}:${W.me || W.hospName}`;
  const [seen, setSeen] = useState<number | null>(null); // null until read from storage (SSR shows no badge)
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState<Set<string>>(new Set()); // unread at the moment the panel was opened
  const box = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let v = 0;
    try {
      v = Number(localStorage.getItem(key)) || 0;
    } catch {}
    setSeen(v || startOfToday());
  }, [key]);

  const items = useMemo(
    () =>
      W.V.filter((v) => v.at && (R === 'cg' ? v.g !== W.me : v.g !== 'HOSP'))
        .sort((a, b) => Date.parse(b.at!) - Date.parse(a.at!))
        .slice(0, MAX),
    [W, R],
  );
  const isNew = (at: string) => seen !== null && Date.parse(at) > seen;
  const unread = items.filter((v) => isNew(v.at!)).length;

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  const toggle = () => {
    if (!open) {
      setHi(new Set(items.filter((v) => isNew(v.at!)).map((v) => v.id)));
      // "seen up to" = newest visit time (server clock), so a skewed browser clock cannot hide new items
      const newest = items.length ? Date.parse(items[0].at!) : 0;
      const mark = Math.max(seen || 0, newest);
      setSeen(mark);
      try {
        localStorage.setItem(key, String(mark));
      } catch {}
    }
    setOpen(!open);
  };

  const who = (g: string) => (g === 'HOSP' ? W.hospName : 'CG: ' + (W.CGS.find((c) => c.c === g)?.n || g));
  return (
    <span className="bellw" ref={box}>
      <button
        className={'bell' + (open ? ' on' : '')}
        aria-label={unread ? `การแจ้งเตือน ยังไม่อ่าน ${unread} รายการ` : 'การแจ้งเตือน'}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={toggle}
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
        {unread ? <span className="bdg">{unread > 9 ? '9+' : unread}</span> : null}
      </button>
      {open ? (
        <div className="bpn" role="dialog" aria-label="การแจ้งเตือน">
          <div className="bph">การแจ้งเตือน</div>
          {items.length ? (
            <div className="bpl">
              {items.map((v) => {
                const p = W.PT.find((x) => x.id === v.p);
                return (
                  <button
                    key={v.id}
                    className={'bit' + (hi.has(v.id) ? ' un' : '')}
                    onClick={() => {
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
