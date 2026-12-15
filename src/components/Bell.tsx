'use client';
// User-requested addition (not in the Reference, see DECISIONS.md): notification bell in the top bar.
// Items, newest first:
//  * visits recorded by *someone else* for patients this user can see (hosp: by CGs; cg: by others on theirs)
//  * cg only: "วันนี้มีนัดเยี่ยม N ราย" (today's appointments; pinned on top, only today)
//  * cg only: "ได้รับมอบหมายให้ดูแล" when a patient was assigned to this CG, also again (patients.assigned_at)
//  * cg only: "นัดเยี่ยมมีการเปลี่ยนแปลง" when a topic of the patient was added/edited/deleted after that
//    (patients.schedule_changed_at)
//  * cg only: "ไม่ต้องดูแลผู้ป่วยนี้แล้ว" when a patient was taken away from this CG (table cg_releases)
// The badge = number of unread items. Opening the panel does NOT mark anything read: an item becomes read when
// it is opened (from the bell, or its page is viewed in any other way), or with "อ่านทั้งหมด". Read state is
// stored in the database (notification_reads for visits, notification_keys for the CG items, via the
// markNotificationsRead server action), so it is the same on every device; Realtime reloads the other devices.
// Unread = not read AND (for visits / assignments) within the last UNREAD_DAYS days.
import { useEffect, useMemo, useRef, useState } from 'react';
import { markNotificationsRead } from '@/app/actions';
import { AB, PRN, ROUNDS, visitDateStr, zonedParts } from '@/lib/format/thai';
import { useApp } from './App';

const MAX = 20;
const UNREAD_DAYS = 7;

type Item = { key: string; at: number; pin?: boolean; title: string; line: string; when: string; page?: [string, string?] };

const fmt = (iso: string) => {
  const z = zonedParts(new Date(iso));
  return visitDateStr(z.y, z.m, z.d, z.hh, z.mm);
};

export function Bell() {
  const { W, E, R, pg, x, go } = useApp();
  const [open, setOpen] = useState(false);
  const [local, setLocal] = useState<Set<string>>(new Set()); // marked read here, before the server confirms
  const [now, setNow] = useState<number | null>(null); // client-only (SSR shows no badge → no mismatch)
  const box = useRef<HTMLSpanElement>(null);

  useEffect(() => setNow(Date.now()), [W]);

  const read = useMemo(() => new Set([...(W.readIds || []), ...local]), [W, local]);
  const who = (g: string) => (g === 'HOSP' ? W.hospName : 'CG: ' + (W.CGS.find((c) => c.c === g)?.n || g));

  const items = useMemo<Item[]>(() => {
    // cg: a patient handed over from another CG brings its old visits along — only visits recorded after the
    // assignment are news for this CG
    const since = new Map(W.PT.filter((p) => p.asAt).map((p) => [p.id, Date.parse(p.asAt!)]));
    // hosp (owner request): also visits the รพ.สต. recorded itself — notified per account (same unread/read state
    // on every device of that account, like every other item)
    const out: Item[] = W.V.filter((v) => v.at && (R === 'cg' ? v.g !== W.me && !(Date.parse(v.at) <= (since.get(v.p) ?? -Infinity)) : true)).map((v) => ({
      key: v.id,
      // owner request: a late record is news when it was sent, and says so
      at: Date.parse(v.lt && v.sa ? v.sa : v.at!),
      title: W.PT.find((y) => y.id === v.p)?.n || v.p,
      // a same-day record of a reported round is an ordinary record
      line: (v.lt && v.sa && fmt(v.sa).split(' · ')[0] !== v.d.split(' · ')[0] ? 'บันทึกย้อนหลัง (ตรวจเมื่อ ' + v.d + ' น.)' : 'บันทึกผลการเยี่ยม') + ' · โดย ' + who(v.g),
      when: v.lt && v.sa ? fmt(v.sa) : v.d,
      page: [R === 'cg' ? 'hd' : 'rvd', v.id],
    }));
    // owner request (missed rounds) ---------------------------------------------------------------
    const pn = (code: string) => W.PT.find((y) => y.id === code)?.n || code;
    const rd = (day: string, c: string) => {
      const [y, m, d] = day.split('-').map(Number);
      return `รอบ${PRN[c]} วันที่ ${d} ${AB[m - 1]} ${y + 543}`;
    };
    if (R === 'hosp') {
      // a CG told why a round was not visited
      for (const r of W.MR || [])
        if (r.g !== 'HOSP')
          out.push({ key: 'mr:' + r.id, at: Date.parse(r.at), title: pn(r.p), line: `แจ้งไม่ได้ตรวจ ${rd(r.day, r.c)} · ${r.why} · โดย ${who(r.g)}`, when: fmt(r.at), page: ['ptd', r.p] });
      // a CG asks to unlock a round past the 3 days
      for (const u of W.UL || [])
        if (u.st === 'pending')
          out.push({ key: `ur:${u.id}:${Date.parse(u.at)}`, at: Date.parse(u.at), title: pn(u.p), line: `ขอปลดล็อก ${rd(u.day, u.c)} · โดย ${u.by || '-'}`, when: fmt(u.at), page: ['h'] });
      // yesterday's rounds nobody visited nor reported (one item per day)
      const T = W.today,
        y = new Date(Date.UTC(T.TY, T.TM, T.TD - 1));
      const [MI, d] = E.dayOf(y.toISOString().slice(0, 10));
      const n = E.hAppts(MI, '', '').filter((a) => a.d === d && a.c && !a.done && !a.rep).length;
      if (n)
        out.push({
          key: `ms:${y.toISOString().slice(0, 10)}`,
          at: Date.UTC(T.TY, T.TM, T.TD) - 7 * 3_600_000,
          title: `เมื่อวาน (${y.getUTCDate()} ${AB[y.getUTCMonth()]} ${y.getUTCFullYear() + 543}) มีรอบที่ไม่ได้ตรวจ ${n} รอบ`,
          line: 'ยังไม่ได้แจ้งเหตุ · แตะเพื่อดูปฏิทิน',
          when: 'วันนี้',
          page: ['sc'],
        });
    }
    if (R === 'cg')
      // the รพ.สต. answered an unlock request (or unlocked a round by itself)
      for (const u of W.UL || [])
        if (u.dat && u.st !== 'pending')
          out.push({
            key: `ud:${u.id}:${Date.parse(u.dat)}`,
            at: Date.parse(u.dat),
            title: pn(u.p),
            line:
              u.st === 'approved'
                ? `ปลดล็อก${rd(u.day, u.c)}แล้ว แจ้งได้ถึง ${u.until ? fmt(u.until) + ' น.' : '-'} · โดย ${W.hospName}`
                : `ไม่อนุญาตปลดล็อก${rd(u.day, u.c)}${u.nt ? ' · ' + u.nt : ''} · โดย ${W.hospName}`,
            when: fmt(u.dat),
            page: ['h'],
          });
    if (R === 'cg') {
      // assigned to me
      for (const p of W.PT)
        if (p.asAt && p.uid)
          out.push({
            key: `as:${p.uid}:${Date.parse(p.asAt)}`,
            at: Date.parse(p.asAt),
            title: p.n,
            line: 'ได้รับมอบหมายให้ดูแลผู้ป่วย · โดย ' + W.hospName,
            when: fmt(p.asAt),
            page: ['ptd', p.id],
          });
      // its topics (appointments) were added / edited / deleted after the assignment
      for (const p of W.PT)
        if (p.scAt && p.uid && !(p.asAt && Date.parse(p.asAt) >= Date.parse(p.scAt)))
          out.push({
            key: `sc:${p.uid}:${Date.parse(p.scAt)}`,
            at: Date.parse(p.scAt),
            title: p.n,
            line: 'นัดเยี่ยมมีการเปลี่ยนแปลง (หัวข้อหรือวันตรวจ) · โดย ' + W.hospName,
            when: fmt(p.scAt),
            page: ['ptd', p.id],
          });
      // taken away from me (the patient is no longer visible to me → the item opens nothing)
      for (const r of W.RL || [])
        out.push({
          key: 'rl:' + r.id,
          at: Date.parse(r.at),
          title: r.n,
          line: 'ไม่ต้องดูแลผู้ป่วยนี้แล้ว · ' + (r.to ? 'เปลี่ยนผู้ดูแลเป็น ' + r.to : 'นำออกจากความดูแล') + ' · โดย ' + W.hospName,
          when: fmt(r.at),
        });
      // today's appointments (one item per day)
      const T = W.today;
      const todays = W.PT.map((p) => ({ p, r: E.sch(p, 0)[T.TD] || '' })).filter((a) => a.r);
      if (todays.length)
        out.push({
          key: `td:${T.TY}-${String(T.TM + 1).padStart(2, '0')}-${String(T.TD).padStart(2, '0')}`,
          at: Number.MAX_SAFE_INTEGER,
          pin: true,
          title: `วันนี้มีนัดเยี่ยม ${todays.length} ราย`,
          line: todays.map((a) => `${a.p.n} (${ROUNDS.filter((c) => a.r.includes(c)).map((c) => PRN[c]).join(', ')})`).join(' · '),
          when: 'วันนี้',
              page: ['h'],
        });
    }
    return out.sort((a, b) => b.at - a.at).slice(0, MAX);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [W, R, E]);

  const isNew = (it: Item) => now !== null && !read.has(it.key) && (it.pin || it.at >= now - UNREAD_DAYS * 86_400_000);
  const unread = items.filter(isNew);

  const markRead = (ids: string[]) => {
    if (!ids.length) return;
    setLocal((s) => new Set([...s, ...ids]));
    void markNotificationsRead(ids).then((r) => {
      if (!r.ok) setLocal((s) => new Set([...s].filter((id) => !ids.includes(id)))); // not saved: unread again
    });
  };

  // viewing the item's page from anywhere (calendar, lists, "ดูบันทึก"…) counts as reading it
  // (not today's summary: home is where everyone lands after login)
  const viewing = x ? items.filter((it) => !it.pin && it.page && it.page[0] === pg && it.page[1] === x && isNew(it)).map((it) => it.key) : [];
  useEffect(() => {
    if (viewing.length) markRead(viewing);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewing.join(',')]);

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
              <button className="bpr" onClick={() => markRead(unread.map((it) => it.key))}>
                อ่านทั้งหมด
              </button>
            ) : null}
          </div>
          {items.length ? (
            <div className="bpl">
              {items.map((it) => (
                <button
                  key={it.key}
                  className={'bit' + (isNew(it) ? ' un' : '') + (it.pin ? ' pin' : '')}
                  onClick={() => {
                    if (isNew(it)) markRead([it.key]);
                    if (!it.page) return; // nothing to open (e.g. a patient no longer mine): reading it is all
                    setOpen(false);
                    go(it.page[0], it.page[1]);
                  }}
                >
                  <b>{it.title}</b>
                  <span>{it.line}</span>
                  <small>{it.when}</small>
                </button>
              ))}
            </div>
          ) : (
            <p className="bpe">ยังไม่มีการแจ้งเตือน</p>
          )}
        </div>
      ) : null}
    </span>
  );
}
