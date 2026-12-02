'use client';
// owner-requested: page reached from the e-mailed link (invite for a new CG, or "set password" sent by the
// รพ.สต.). Supabase redirects here with #access_token=…&type=invite|recovery (or #error_code=… when the link
// is expired/used). The token is sent once to the server, which sets the password of that account only.
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { setPasswordFromLink } from '@/app/actions';
import { $v, Btn, Fl, msg } from './ui';

const PW_MIN = 6; // = ops.PW_MIN
type St = { k: 'load' } | { k: 'bad' } | { k: 'form'; token: string; invite: boolean } | { k: 'done'; again?: boolean };

// After success the token is gone from the URL, and the e-mailed link is one-time: a refresh or a second click
// on the link would land on the "bad link" screen although the password WAS set. Remember the success briefly.
const DONE_KEY = 'hv_setpw_done';
const DONE_MS = 30 * 60 * 1000;
const markDone = () => {
  try {
    localStorage.setItem(DONE_KEY, String(Date.now()));
  } catch {}
};
const recentlyDone = () => {
  try {
    return Date.now() - Number(localStorage.getItem(DONE_KEY) || 0) < DONE_MS;
  } catch {
    return false;
  }
};

export function SetPassword() {
  const router = useRouter();
  const [st, setSt] = useState<St>({ k: 'load' });
  useEffect(() => {
    const h = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const token = h.get('access_token');
    // keep the token out of the address bar / history
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
    if (token && !h.get('error_code')) setSt({ k: 'form', token, invite: h.get('type') === 'invite' });
    else setSt(recentlyDone() ? { k: 'done', again: true } : { k: 'bad' });
  }, []);
  const save = async () => {
    if (st.k !== 'form') return;
    const p1 = $v('sp1'),
      p2 = $v('sp2');
    if (p1.length < PW_MIN) return msg(`รหัสผ่านต้องมีอย่างน้อย ${PW_MIN} ตัว`);
    if (p1 !== p2) return msg('รหัสผ่านทั้งสองช่องไม่ตรงกัน');
    const r = await setPasswordFromLink(st.token, p1);
    if (!r.ok) {
      msg(r.error);
      // only a bad/expired link leaves the form; a refused password (too short, same as before…) can be retried
      if (r.error.startsWith('ลิงก์')) setSt({ k: 'bad' });
      return;
    }
    markDone();
    setSt({ k: 'done' });
  };
  const toLogin = <Btn l="ไปหน้าเข้าสู่ระบบ" on={() => router.replace('/login')} />;
  return (
    <div className="app" id="app">
      <div className="lg">
        <h1>
          ระบบเยี่ยมบ้าน
          <br />
          <small className="ex">อ.เชียงของ จ.เชียงราย</small>
        </h1>
        <div
          className="card fm spw"
          style={{ maxWidth: 'none' }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') void save();
          }}
        >
          <h2>ตั้งรหัสผ่าน</h2>
          {st.k === 'load' ? <p className="ex">กำลังตรวจสอบลิงก์…</p> : null}
          {st.k === 'bad' ? (
            <>
              <p className="spm">ลิงก์นี้ใช้ไม่ได้หรือหมดอายุแล้ว ขอให้ รพ.สต. ส่งลิงก์ใหม่</p>
              <p className="ex">ลิงก์ในอีเมลใช้ได้ครั้งเดียว และหมดอายุภายในเวลาที่กำหนด ถ้าตั้งรหัสผ่านจากลิงก์นี้ไปแล้ว เข้าสู่ระบบด้วยรหัสผ่านใหม่ได้เลย</p>
              <div className="ac">{toLogin}</div>
            </>
          ) : null}
          {st.k === 'form' ? (
            <>
              <p className="ex">
                {st.invite ? 'ยินดีต้อนรับ ตั้งรหัสผ่านสำหรับเข้าสู่ระบบ' : 'ตั้งรหัสผ่านใหม่สำหรับเข้าสู่ระบบ'}
              </p>
              <Fl l={`รหัสผ่านใหม่ (อย่างน้อย ${PW_MIN} ตัว)`} id="sp1" t="password" />
              <Fl l="ยืนยันรหัสผ่านใหม่" id="sp2" t="password" />
              <label className="pwshow">
                <input
                  type="checkbox"
                  id="sps"
                  onChange={(e) => {
                    for (const id of ['sp1', 'sp2']) (document.getElementById(id) as HTMLInputElement).type = e.target.checked ? 'text' : 'password';
                  }}
                />{' '}
                แสดงรหัสผ่าน
              </label>
              <div className="ac">
                <Btn l="บันทึกรหัสผ่าน" on={save} />
              </div>
            </>
          ) : null}
          {st.k === 'done' ? (
            <>
              <p className="spm">ตั้งรหัสผ่านเรียบร้อยแล้ว</p>
              {st.again ? <p className="ex">ลิงก์ในอีเมลใช้ไปแล้ว ไม่ต้องกดซ้ำ</p> : null}
              <p className="ex">เข้าสู่ระบบด้วยอีเมลหรือรหัส CG และรหัสผ่านใหม่</p>
              <div className="ac">{toLogin}</div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** If Supabase falls back to the Site URL (redirect URL not allow-listed), the link lands on / or /login
 *  with the token in the hash — forward it to /set-password. Renders nothing. */
export function LinkForward() {
  useEffect(() => {
    const h = window.location.hash;
    if (window.location.pathname !== '/set-password' && /(access_token=.*type=(invite|recovery))|error_code=/.test(h)) {
      window.location.replace('/set-password' + h);
    }
  }, []);
  return null;
}
