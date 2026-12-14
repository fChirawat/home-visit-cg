'use client';
import { useRouter } from 'next/navigation';
import { demoLoginAction, signInAction } from '@/app/actions';
import { $v, Fl, msg } from './ui';

export function Login({ demo }: { demo: boolean }) {
  const router = useRouter();
  const done = (home?: string) => {
    // role pages are force-dynamic, so replace() already fetches fresh data (a refresh() here loaded it twice)
    if (home) router.replace(home);
  };
  const submit = async () => {
    const r = await signInAction($v('l1'), $v('l2'));
    if (!r.ok) return msg('อีเมล/รหัสผ่านไม่ถูกต้อง');
    done(r.data);
  };
  const login = async (role: string) => {
    const r = await demoLoginAction(role);
    if (!r.ok) return msg('อีเมล/รหัสผ่านไม่ถูกต้อง');
    done(r.data);
  };
  return (
    <div className="app" id="app">
      <div className="lg">
        {/* owner request: อบจ.เชียงราย emblem above the title */}
        <img data-extra="" src="/logo.png" alt="ตราองค์การบริหารส่วนจังหวัดเชียงราย" width={96} height={96} style={{ justifySelf: 'center', marginBottom: -8 }} />
        <h1>
          ระบบเยี่ยมบ้าน
          <br />
          <small className="ex">อ.เชียงของ จ.เชียงราย</small>
        </h1>
        <div
          className="card fm"
          style={{ maxWidth: 'none' }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') void submit();
          }}
        >
          <h2>เข้าสู่ระบบ</h2>
          <Fl l="อีเมลหรือรหัส CG" id="l1" ph="name@example.com หรือ CG6911033" />
          <Fl l="รหัสผ่าน" id="l2" t="password" />
          {demo ? (
            <>
              <p className="ex">ต้นแบบนี้ยังไม่ตรวจรหัสผ่านจริง เลือก role ด้านล่างเพื่อทดลองใช้ ข้อมูลทั้งหมดเป็นตัวอย่าง</p>
              <div className="rl">
                {[
                  ['admin', 'ผู้ดูแลระบบ', 'จัดการบัญชี รพ.สต.'],
                  ['hosp', 'เจ้าหน้าที่ รพ.สต.', 'จัดการ CG ผู้ป่วย และมอบหมายงาน'],
                  ['cg', 'ผู้ดูแลคนไข้ (CG)', 'ดูงานและบันทึกการเยี่ยม'],
                ].map(([r, t, s]) => (
                  <button key={r} className="rb" onClick={() => login(r)}>
                    <b>{t}</b>
                    <small>{s}</small>
                  </button>
                ))}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
