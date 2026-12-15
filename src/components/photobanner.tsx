'use client';
// Owner request: รพ.สต. home banner — the facility's own photos shown whole (style "C"), sliding automatically.
// The รพ.สต. can add and delete photos here. Photos are loaded by the banner itself (not part of the world).
import { useEffect, useRef, useState } from 'react';
import { addFacilityPhoto, deleteFacilityPhoto, listFacilityPhotos } from '@/app/actions';
import { useApp } from './App';
import { msg } from './ui';
import { shrinkImage } from './shrink';

type Photo = { name: string; url: string };
const MAX = 10;
const EVERY_MS = 5000;

// Owner request: load the photos once. The list is remembered for this tab (shown at once when the home page
// opens again) and only re-checked quietly in the background; the images themselves come from the browser's
// cache (/api/photo/<name> never changes), so only a NEW photo is ever downloaded.
// The list is also kept in localStorage, so after closing / reloading the site the banner shows straight away
// (the images then come from the browser's cache) instead of waiting for the list from the server.
const seen = new Map<string, Photo[]>();
const LS = 'hv-banner:';
function remembered(key: string): Photo[] | null {
  if (seen.has(key)) return seen.get(key)!;
  try {
    const v = localStorage.getItem(LS + key);
    return v ? JSON.parse(v) : null;
  } catch {
    return null;
  }
}
function remember(key: string, l: Photo[]) {
  seen.set(key, l);
  try {
    localStorage.setItem(LS + key, JSON.stringify(l));
  } catch {
    /* ignore */
  }
}
const toPhotos = (names: string[]) => names.map((name) => ({ name, url: '/api/photo/' + encodeURIComponent(name) }));
const same = (a: Photo[] | null, b: Photo[]) => !!a && a.length === b.length && a.every((p, k) => p.name === b[k].name);

const shrink = (f: File) => shrinkImage(f, 1600);

const pill: React.CSSProperties = {
  background: 'rgba(255,255,255,.92)',
  border: '1px solid var(--bd)',
  borderRadius: 999,
  padding: '6px 14px',
  font: 'inherit',
  fontSize: '.85em',
  cursor: 'pointer',
  color: 'var(--tx)',
};
const arrow: React.CSSProperties = {
  ...pill,
  position: 'absolute',
  top: '50%',
  transform: 'translateY(-50%)',
  padding: '4px 12px',
  fontSize: '1.4em',
  lineHeight: 1,
};

/** `view`: read-only (CG home) — no add/delete buttons, nothing shown when there are no photos. */
export function PhotoBanner({ view }: { view?: boolean }) {
  const { W, R, cf } = useApp();
  const key = R + ':' + W.me + ':' + W.hospName;
  // first render must match the server render (no localStorage there): the remembered list is applied right
  // after mounting, before the background check answers
  const [list, setList0] = useState<Photo[] | null>(() => seen.get(key) ?? null);
  const setList = (l: Photo[]) => {
    remember(key, l);
    setList0(l);
  };
  const [i, setI] = useState(0);
  const [busy, setBusy] = useState(false);
  const [hold, setHold] = useState(false);
  const pick = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const old = remembered(key);
    if (old && !list) setList0(old);
    void listFacilityPhotos().then((r) => {
      if (!r.ok) return old || setList([]);
      const fresh = toPhotos(r.data || []);
      if (!same(old, fresh)) setList(fresh); // changed (added/deleted elsewhere) -> update
      else seen.set(key, old!);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const n = list?.length || 0;
  const at = n ? i % n : 0;
  useEffect(() => {
    if (n < 2 || hold) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), EVERY_MS);
    return () => clearInterval(t);
  }, [n, hold]);

  if (!list) return null;

  const add = async (files: FileList | null) => {
    const fs = [...(files || [])];
    if (pick.current) pick.current.value = '';
    if (!fs.length) return;
    if (fs.some((f) => !f.type.startsWith('image/'))) return msg('เลือกไฟล์รูปภาพเท่านั้น');
    if (n + fs.length > MAX) return msg(`เพิ่มรูปได้สูงสุด ${MAX} รูป`);
    setBusy(true);
    let cur = list;
    for (const f of fs) {
      const fd = new FormData();
      try {
        fd.append('file', new File([await shrink(f)], 'photo.jpg', { type: 'image/jpeg' }));
      } catch {
        setBusy(false);
        return msg('เปิดไฟล์รูปนี้ไม่ได้');
      }
      const r = await addFacilityPhoto(fd);
      if (!r.ok) {
        setBusy(false);
        return msg('เพิ่มรูปไม่สำเร็จ');
      }
      cur = toPhotos(r.data || []);
    }
    setList(cur);
    setI(cur.length - 1);
    setBusy(false);
    msg('เพิ่มรูปแล้ว');
  };

  const del = () => {
    const p = list[at];
    cf(
      'ยืนยันลบรูปนี้ไหม?',
      <img src={p.url} alt="" style={{ display: 'block', width: '100%', borderRadius: 12 }} />,
      'ลบรูป',
      async () => {
        const r = await deleteFacilityPhoto(p.name);
        if (!r.ok) return msg('ลบรูปไม่สำเร็จ');
        setList(toPhotos(r.data || []));
        setI(0);
        msg('ลบรูปแล้ว');
      },
    );
  };

  const input = (
    <input ref={pick} type="file" accept="image/*" multiple hidden onChange={(e) => void add(e.target.files)} />
  );

  if (!n) {
    if (view) return null;
    return (
      <div
        data-extra=""
        style={{
          border: '2px dashed var(--bd)',
          borderRadius: 16,
          padding: '22px',
          marginBottom: 22,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <span className="ex" style={{ margin: 0 }}>
          ยังไม่มีรูปหน่วยบริการ เพิ่มรูปเพื่อแสดงบนหน้าหลัก (สูงสุด {MAX} รูป)
        </span>
        <button type="button" className="btn s" disabled={busy} onClick={() => pick.current?.click()}>
          {busy ? 'กำลังเพิ่มรูป…' : 'เพิ่มรูป'}
        </button>
        {input}
      </div>
    );
  }

  return (
    <div
      data-extra=""
      onMouseEnter={() => setHold(true)}
      onMouseLeave={() => setHold(false)}
      style={{
        position: 'relative',
        aspectRatio: '4 / 3',
        borderRadius: 16,
        overflow: 'hidden',
        marginBottom: 22,
        border: '1px solid var(--bd)',
        background: '#000',
      }}
    >
      {list.map((p, k) => (
        <div
          key={p.name}
          aria-hidden={k !== at}
          style={{ position: 'absolute', inset: 0, opacity: k === at ? 1 : 0, transition: 'opacity .6s' }}
        >
          <div
            style={{
              position: 'absolute',
              inset: -20,
              background: `url("${p.url}") center/cover`,
              filter: 'blur(18px) brightness(.85)',
            }}
          />
          <img
            src={p.url}
            alt={`รูปหน่วยบริการ ${k + 1}`}
            style={{ position: 'relative', display: 'block', width: '100%', height: '100%', objectFit: 'contain' }}
          />
        </div>
      ))}

      <div
        style={{
          position: 'absolute',
          inset: 'auto 0 0 0',
          padding: '28px 22px 14px',
          color: '#fff',
          background: 'linear-gradient(transparent,rgba(0,0,0,.6))',
          pointerEvents: 'none',
        }}
      >
        <b style={{ fontSize: '1.25em' }}>{W.hospName}</b>
        <br />
        <small style={{ opacity: 0.9 }}>ยินดีต้อนรับสู่ระบบเยี่ยมบ้าน</small>
      </div>

      {view ? null : (
        <>
          <div style={{ position: 'absolute', top: 12, right: 12, display: 'flex', gap: 8 }}>
            {n < MAX ? (
              <button type="button" style={pill} disabled={busy} onClick={() => pick.current?.click()}>
                {busy ? 'กำลังเพิ่มรูป…' : '+ เพิ่มรูป'}
              </button>
            ) : null}
            <button type="button" style={pill} disabled={busy} onClick={del}>
              ลบรูปนี้
            </button>
          </div>
          {input}
        </>
      )}

      {n > 1 ? (
        <>
          <button type="button" aria-label="รูปก่อนหน้า" style={{ ...arrow, left: 12 }} onClick={() => setI((at - 1 + n) % n)}>
            ‹
          </button>
          <button type="button" aria-label="รูปถัดไป" style={{ ...arrow, right: 12 }} onClick={() => setI((at + 1) % n)}>
            ›
          </button>
          <div style={{ position: 'absolute', bottom: 16, right: 18, display: 'flex', gap: 6 }}>
            {list.map((p, k) => (
              <button
                key={p.name}
                type="button"
                aria-label={`รูปที่ ${k + 1}`}
                onClick={() => setI(k)}
                style={{
                  width: 9,
                  height: 9,
                  padding: 0,
                  borderRadius: 9,
                  border: 0,
                  cursor: 'pointer',
                  background: k === at ? '#fff' : 'rgba(255,255,255,.5)',
                }}
              />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
