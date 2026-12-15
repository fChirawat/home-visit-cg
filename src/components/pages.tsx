'use client';
import { Fragment, useState, type ComponentType, type ReactNode } from 'react';
import { shortDate } from '@/lib/format/thai';
import type { Visit } from '@/lib/domain/types';
import { groupNumbered, numbered } from '@/lib/domain/engine';
import { HEAD_T, headAns } from '@/lib/domain/visithead';
import { changeCaretaker, createCg, createFacility, createPatient, sendCgPasswordLink, setCgPassword, updateCg } from '@/app/actions';
import { useApp } from './App';
import { $v, Btn, Chip, ChipL, Fl, Head, Li, PwFields, RQ, St, Ta, Tbl, fn, msg } from './ui';
import { PatientDetail } from './patient';
import { HCalendar } from './calendar';
import { AssignPage } from './assign';
import { RecordPage } from './record';
import { PrintVisit, printVisit } from './printvisit';
import { TodayCheck, roundCode } from './todaycheck';
import { PhotoBanner } from './photobanner';
import { PendingCard, UnlockCard, openLate, openReport } from './missed';

const ST: [string, string][] = [
  ['', 'ทั้งหมด'],
  ['รอตรวจ', 'รอตรวจ'],
  ['ตรวจแล้ว', 'ตรวจแล้ว'],
];
const NONE = <p>ไม่พบรายการ</p>;

/** fb(ph, ss) + #lst (the list is re-rendered live like upd()). */
function Fb({ ph, ss, extra, children }: { ph: string; ss?: [string, string][]; extra?: ReactNode; children: ReactNode }) {
  const { G, render } = useApp();
  return (
    <>
      <div className="fb">
        <input
          aria-label={ph}
          placeholder={ph}
          value={G.F.q}
          onChange={(e) => {
            G.F.q = e.target.value;
            render();
          }}
        />
        {ss ? (
          <div className="ac">
            {ss.map((s) => (
              <button
                key={s[0]}
                className={'tg ' + (G.F.s === s[0] ? 'on' : '')}
                onClick={() => {
                  G.F.s = s[0];
                  render();
                }}
              >
                {s[1]}
              </button>
            ))}
          </div>
        ) : null}
        {extra}
      </div>
      <div id="lst" className="lsx">
        {children}
      </div>
    </>
  );
}

function useHit() {
  const { G } = useApp();
  return (a: string, s: string) => (!G.F.q || a.includes(G.F.q)) && (!G.F.s || s === G.F.s);
}

const orNone = (a: ReactNode[]) => (a.length ? a : NONE);

// ---------------- admin ----------------
function AdminHome() {
  const { W, go } = useApp();
  const hit = useHit();
  const AC = W.AC;
  return (
    <>
      <Head t="ภาพรวมบัญชี รพ.สต." s="อ.เชียงของ จ.เชียงราย" b={<Btn l="เพิ่มบัญชี รพ.สต." on={() => go('aa')} />} />
      <div className="st">
        <St l="บัญชีทั้งหมด" n={AC.length} />
        <St l="เปิดใช้งาน" n={AC.filter((a) => a.s === 'เปิดใช้งาน').length} />
      </div>
      <Fb
        ph="ค้นหาชื่อหน่วยบริการ"
        ss={[
          ['', 'ทั้งหมด'],
          ['เปิดใช้งาน', 'เปิดใช้งาน'],
          ['ระงับใช้งาน', 'ระงับใช้งาน'],
        ]}
      >
        {orNone(AC.filter((a) => hit(a.n, a.s)).map((a) => <Li key={a.c} t={a.n} sb={a.c} c={<Chip s={a.s} />} d={'อีเมล: ' + a.e} />))}
      </Fb>
    </>
  );
}

function AdminAdd() {
  const { go, cf } = useApp();
  const addA = () => {
    const a1 = $v('a1'),
      a2 = $v('a2'),
      a3 = $v('a3'),
      a4 = $v('a4');
    if (!a1 || !a3) return msg('กรอกชื่อหน่วยและอีเมลก่อน');
    cf(
      'ยืนยันสร้างบัญชี รพ.สต. ไหม?',
      <>
        <div className="dt">
          <small>หน่วยบริการ</small>
          <b>{a1}</b>
        </div>
        <div className="dt">
          <small>อีเมล</small>
          {a3}
        </div>
        <p className="ex">ข้อมูลบัญชีแก้ไขไม่ได้หลังสร้าง</p>
      </>,
      'ยืนยันสร้างบัญชี',
      async () => {
        const r = await createFacility({ name: a1, code: a2, email: a3, password: a4 });
        if (!r.ok) return msg(r.error);
        msg('สร้างบัญชีแล้ว');
        go('h');
      },
    );
  };
  return (
    <>
      <Head t="เพิ่มบัญชี รพ.สต." s="สร้างบัญชีให้หน่วยบริการในพื้นที่ อ.เชียงของ" />
      <div className="card fm">
        <Fl l="ชื่อหน่วยบริการ" id="a1" ph="เช่น รพ.สต. บ้านเวียง" />
        <Fl l="รหัสหน่วยบริการ" id="a2" />
        <Fl l="อีเมล (ใช้เป็นชื่อผู้ใช้งาน)" id="a3" t="email" ph="name@example.com" />
        <Fl l="รหัสผ่านเริ่มต้น" id="a4" t="password" />
        <div className="nt">บัญชี รพ.สต. เป็นข้อมูลตายตัว สร้างแล้วแก้ไขไม่ได้ ตรวจสอบก่อนบันทึก</div>
        <div className="ac">
          <Btn l="ยกเลิก" on={() => go('h')} s />
          <Btn l="สร้างบัญชี" on={addA} />
        </div>
      </div>
    </>
  );
}

// ---------------- shared: todayH + latest records ----------------
function TodayH() {
  const { E, R, G, render, go } = useApp();
  const [tc, setTc] = useState<{ pid: string; c: string } | null>(null); // owner-requested "สิ่งที่ต้องตรวจ" popup (hosp)
  const groups = E.todayH();
  if (!groups.length) return <p className="ex">วันนี้ไม่มีนัดเยี่ยม</p>;
  const five = R === 'cg' || R === 'hosp';
  const hp = R === 'hosp';
  return (
    <>
      {tc ? <TodayCheck pid={tc.pid} c0={tc.c} close={() => setTc(null)} /> : null}
      {groups.map(({ k, rows }) => (
        <div className="hpg" key={k}>
          <div className="hpc">{k ? E.cl(k) : 'CG: ยังไม่มี'}</div>
          <Tbl h={['ผู้ป่วย', 'รอบ', 'เวลา', 'สถานะ', ''].slice(0, five ? 5 : 4)}>
            {rows.map((a, i) => (
              <tr key={i}>
                <td>
                  {a.first ? (
                    <b
                      className="pl2"
                      role="link"
                      tabIndex={0}
                      onClick={() => go('ptd', a.p.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') go('ptd', a.p.id);
                      }}
                    >
                      {a.p.n}
                    </b>
                  ) : null}
                </td>
                <td>
                  {a.lab}
                  {hp && roundCode(a.lab) ? (
                    <span className="tdw" data-extra>
                      <small className="tdt">
                        {E.todayTopics(a.p, roundCode(a.lab))
                          .map((t) => t.n)
                          .join(', ') || 'ไม่มีหัวข้อ'}
                      </small>
                      <button className="tdb" onClick={() => setTc({ pid: a.p.id, c: roundCode(a.lab) })}>
                        ดูสิ่งที่ต้องตรวจ ›
                      </button>
                    </span>
                  ) : null}
                </td>
                <td>{a.v ? (a.v.d.split(' · ')[1] || '-') + ' น.' : '-'}</td>
                <td>
                  {a.rep && !a.v ? (
                    // owner request: a round reported as not visited
                    <span className="chip g" data-extra title={a.rep.why}>
                      แจ้งไม่ได้ตรวจ
                    </span>
                  ) : (
                    <Chip s={a.v ? 'ตรวจแล้ว' : 'รอตรวจ'} />
                  )}
                </td>
                {five ? (
                  <td>
                    {a.v ? (
                      <Btn l="ดูบันทึก" on={() => go(R === 'cg' ? 'hd' : 'rvd', a.v!.id)} s />
                    ) : a.rep && (R === 'cg' || a.p.g === 'HOSP') ? (
                      // owner request: reported today, but visited after all — record it the same day
                      <Btn l="บันทึกการเยี่ยม" on={() => openLate(go, a.p.id, E.iso(0, E.TD), roundCode(a.lab))} s />
                    ) : (R === 'cg' || a.p.g === 'HOSP') && a.isNext ? (
                      <>
                        <Btn l="บันทึกการเยี่ยม" on={() => go('rec', a.p.id)} s />
                        {/* owner request: tell why this round cannot be visited */}
                        <button className="btn s mrb" data-extra onClick={() => openReport(G, render, a.p.id, E.iso(0, E.TD), roundCode(a.lab))}>
                          แจ้งไม่ได้ตรวจ
                        </button>
                      </>
                    ) : null}
                  </td>
                ) : null}
              </tr>
            ))}
          </Tbl>
        </div>
      ))}
    </>
  );
}

function Latest({ list, page }: { list: Visit[]; page: string }) {
  const { E, go } = useApp();
  if (!list.length) return <p className="ex">วันนี้ยังไม่มีบันทึก</p>;
  return (
    <>
      {list.map((v) => (
        <div className="dt" key={v.id}>
          <b>{E.pn(v.p)}</b>
          <small>{`${E.cn(v.g)} · ${v.d}`}</small>
          <a style={{ color: 'var(--tl)', cursor: 'pointer' }} onClick={() => go(page, v.id)}>
            ดูบันทึก
          </a>
        </div>
      ))}
    </>
  );
}

// ---------------- hosp ----------------
function HospHome() {
  const { W, E, go } = useApp();
  const c = E.hCnt(W.PT);
  const today = shortDate(E.TY, E.TM, E.TD);
  return (
    <>
      <PhotoBanner />
      <Head
        t="ภาพรวมการเยี่ยมบ้าน"
        s={`${W.hospName} · ${today}`}
        b={
          <>
            <Btn l="เพิ่มผู้ป่วย" on={() => go('pta')} s />
            <Btn l="มอบหมายงานเยี่ยม" on={() => go('as')} />
          </>
        }
      />
      <div className="st">
        <St l="ผู้ป่วยในความดูแล" n={W.PT.length} />
        <St l="CG ในหน่วยบริการ" n={W.CGS.length} />
        <St l="รอตรวจวันนี้ (ครั้ง)" n={c.t - c.d} />
        <St l="ตรวจแล้ววันนี้ (ครั้ง)" n={c.d} />
      </div>
      <UnlockCard />
      <PendingCard />
      <div className="g2 cgh">
        <div className="card">
          <h2>นัดเยี่ยมวันนี้</h2>
          <TodayH />
        </div>
        <div className="card">
          <h2>บันทึกล่าสุด</h2>
          <Latest list={W.V.filter((v) => E.isToday(v))} page="rvd" />
        </div>
      </div>
    </>
  );
}

// owner-requested CG phone (not in the prototype; marked data-extra) — same rule as ops.PHONE_RE
const PHONE_OK = (s: string) => /^[0-9+\-\s]{0,20}$/.test(s.trim());
const PHONE_BAD = 'เบอร์โทรใช้ได้เฉพาะตัวเลข เว้นวรรค - และ +';

const EMAIL_OK = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
const PW_MIN = 6; // = ops.PW_MIN (Supabase Auth minimum)

function HospCg() {
  const { W, go, cf } = useApp();
  const hit = useHit();
  type Cg = (typeof W.CGS)[number];
  // owner-requested: edit name / e-mail / phone. On a validation error the dialog re-opens with what was typed.
  const editCg = (g: Cg, draft?: { name: string; email: string; phone: string }) => {
    const d = draft || { name: g.n, email: g.e, phone: g.ph || '' };
    cf(
      'แก้ไขข้อมูล CG',
      <>
        <div className="dt">
          <small>รหัส CG</small>
          <b>{g.c}</b>
        </div>
        <Fl l="ชื่อ-นามสกุล" id="ecn" pf dv={d.name} />
        <Fl l="อีเมล (ใช้เข้าสู่ระบบ)" id="ece" t="email" dv={d.email} />
        <Fl l="เบอร์โทร" id="ecp" t="tel" ph="เช่น 081-234-5678" dv={d.phone} />
      </>,
      'บันทึกข้อมูล',
      async () => {
        const typed = { name: $v('ecn').trim() ? fn('ecn') : '', email: $v('ece').trim(), phone: $v('ecp').trim() };
        const again = (t: string) => {
          msg(t);
          editCg(g, typed);
        };
        if (!$v('ecn').trim() || !typed.email) return again('กรอกชื่อและอีเมลก่อน');
        if (!$v('ecnp')) return again('เลือกคำนำหน้าก่อน');
        if (!EMAIL_OK(typed.email)) return again('รูปแบบอีเมลไม่ถูกต้อง');
        if (!PHONE_OK(typed.phone)) return again(PHONE_BAD);
        if (typed.name === g.n && typed.email.toLowerCase() === g.e.toLowerCase() && typed.phone === (g.ph || ''))
          return msg('ไม่มีการเปลี่ยนแปลง');
        const r = await updateCg(g.c, typed);
        if (!r.ok) return again(r.error);
        msg('บันทึกข้อมูล CG แล้ว');
      },
    );
  };
  // owner-requested: the hosp user types a new password for the CG (twice); errors re-open the dialog
  const resetPw = (g: Cg) =>
    cf(
      'ตั้งรหัสผ่านใหม่ให้ CG',
      <>
        <div className="dt">
          <small>CG</small>
          <b>{g.n + ' · ' + g.c}</b>
        </div>
        <PwFields ids={['npw1', 'npw2', 'npws']} l1={`รหัสผ่านใหม่ (อย่างน้อย ${PW_MIN} ตัว)`} l2="ยืนยันรหัสผ่านใหม่" />
        <p className="ex">{`รหัสผ่านเดิมจะใช้ไม่ได้ทันที แจ้งรหัสใหม่ให้ CG เข้าสู่ระบบด้วยอีเมลหรือรหัส ${g.c}`}</p>
      </>,
      'ตั้งรหัสผ่านใหม่',
      async () => {
        const p1 = $v('npw1'),
          p2 = $v('npw2');
        const again = (t: string) => {
          msg(t);
          resetPw(g);
        };
        if (p1.length < PW_MIN) return again(`รหัสผ่านต้องมีอย่างน้อย ${PW_MIN} ตัว`);
        if (p1 !== p2) return again('รหัสผ่านทั้งสองช่องไม่ตรงกัน');
        const r = await setCgPassword(g.c, p1);
        if (!r.ok) return msg(r.error);
        msg('ตั้งรหัสผ่านใหม่แล้ว');
      },
    );
  // owner-requested: instead of typing it, e-mail the CG a link to set the password themself
  const sendLink = (g: Cg) =>
    cf(
      'ส่งลิงก์ตั้งรหัสผ่านทางอีเมลไหม?',
      <>
        <div className="dt">
          <small>CG</small>
          <b>{g.n + ' · ' + g.c}</b>
        </div>
        <div className="dt">
          <small>ส่งไปที่อีเมล</small>
          {g.e}
        </div>
        <p className="ex">CG กดลิงก์ในอีเมลเพื่อตั้งรหัสผ่านเอง ลิงก์ใช้ได้ครั้งเดียว รหัสผ่านเดิมยังใช้ได้จนกว่า CG จะตั้งใหม่</p>
      </>,
      'ส่งลิงก์',
      async () => {
        const r = await sendCgPasswordLink(g.c);
        if (!r.ok) return msg(r.error);
        msg('ส่งลิงก์ตั้งรหัสผ่านไปที่ ' + g.e + ' แล้ว');
      },
    );
  return (
    <>
      <Head t="บัญชี CG" s={`CG ${W.CGS.length} คน`} b={<Btn l="เพิ่มบัญชี CG" on={() => go('cga')} />} />
      <Fb ph="ค้นหาชื่อหรือรหัส CG">
        {orNone(
          W.CGS.filter((g) => hit(g.n + g.c, '')).map((g) => {
            const ps = W.PT.filter((p) => p.g === g.c);
            return (
              <Li
                key={g.c}
                t={g.n}
                sb={g.c}
                c={<span className="chip">{ps.length} คน</span>}
                d={
                  <>
                    {'อีเมล: ' + g.e}
                    <br />
                    <span data-extra="">
                      {'เบอร์โทร: ' + (g.ph || '-')}
                      <br />
                    </span>
                    {'ผู้ป่วย: ' + (ps.map((p) => p.n).join(', ') || '-')}
                    <span data-extra="" className="cgac">
                      <Btn l="แก้ไขข้อมูล" on={() => editCg(g)} s />
                      <Btn l="รีเซ็ตรหัสผ่าน" on={() => resetPw(g)} s />
                      <Btn l="ส่งลิงก์ตั้งรหัสทางอีเมล" on={() => sendLink(g)} s />
                      <Btn
                        l="จัดการผู้ป่วยที่ดูแล"
                        on={() => cf('ผู้ป่วยที่ CG ดูแล', <CgPatients code={g.c} />, 'ปิด', () => {}, true)}
                        s
                      />
                    </span>
                  </>
                }
              />
            );
          }),
        )}
      </Fb>
    </>
  );
}

/**
 * Owner-requested (CG accounts page): who this CG cares for, and change it right here —
 * move a patient to another caretaker, take a patient off the CG (no caretaker), or add a patient to the CG.
 * Rendered inside the confirm overlay; reads the live world, so the list updates after every change.
 */
function CgPatients({ code }: { code: string }) {
  const { W, E, go, cx } = useApp();
  const [mv, setMv] = useState(''); // patient whose "เปลี่ยนผู้ดูแล" step-by-step popup is open (CgMoveWizard)
  const [adding, setAdding] = useState(false); // "+ เพิ่มผู้ป่วย" pressed → step-by-step popup (CgAddWizard)
  // second step: a confirmation popup on top of this dialog (nothing is saved before its button is pressed)
  type Ask = { title: string; rows: [string, string][]; notes: string[]; label: string; pid: string; target: string; ok: string };
  const [ask, setAsk] = useState<Ask | null>(null);
  const [busy, setBusy] = useState(false);
  const g = W.CGS.find((c) => c.c === code);
  if (!g) return null;
  type P = (typeof W.PT)[number];
  const mine = W.PT.filter((p) => p.g === code);
  const who = (c: string) => (!c ? 'ยังไม่มีผู้ดูแล' : c === 'HOSP' ? W.hospName : 'CG: ' + E.cn(c));
  const tell = (c: string) => (c && c !== 'HOSP' ? `${who(c)} จะได้รับแจ้งเตือนว่าไม่ต้องดูแลผู้ป่วยนี้แล้ว` : '');
  const KEEP = 'บันทึกการเยี่ยมเดิมของผู้ป่วยยังอยู่ครบ';
  const run = async (a: Ask) => {
    setBusy(true);
    const r = await changeCaretaker(a.pid, a.target);
    setBusy(false);
    setAsk(null);
    if (!r.ok) return msg(r.error);
    msg(a.ok);
  };
  const askRemove = (p: P) =>
    setAsk({
      title: 'ยืนยันนำผู้ป่วยออกไหม?',
      rows: [
        ['ผู้ป่วย', p.n],
        ['นำออกจาก', 'CG: ' + g.n],
        ['หลังนำออก', 'ยังไม่มีผู้ดูแล (CG: ยังไม่มี) จนกว่าจะมอบหมายใหม่'],
      ],
      notes: [tell(code), KEEP],
      label: 'ยืนยันนำออก',
      pid: p.id,
      target: 'NONE',
      ok: `นำ ${p.n} ออกจาก CG แล้ว`,
    });
  return (
    <div className="cgpm">
      <div className="dt">
        <small>CG</small>
        <b>{g.n + ' · ' + g.c}</b>
      </div>
      <b>{`ดูแลอยู่ ${mine.length} คน`}</b>
      {mine.length ? null : <p className="ex">ยังไม่มีผู้ป่วยในความดูแล</p>}
      {mine.map((p) => (
        <div className="dt cgpr" key={p.id}>
          <div className="ac" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <span>
              <b
                className="pl2"
                role="link"
                tabIndex={0}
                onClick={() => {
                  cx();
                  go('ptd', p.id);
                }}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter') {
                    cx();
                    go('ptd', p.id);
                  }
                }}
              >
                {p.n}
              </b>
              <br />
              <small>{p.id + ' · ' + p.tk.length + ' หัวข้อการตรวจ'}</small>
            </span>
            <span className="ac">
              <Btn l="เปลี่ยนผู้ดูแล" on={() => setMv(p.id)} s />
              <Btn l="นำออก" on={() => askRemove(p)} s />
            </span>
          </div>
        </div>
      ))}
      {mv ? <CgMoveWizard code={code} pid={mv} close={() => setMv('')} /> : null}
      <div className="cgpe ac">
        <Btn l="+ เพิ่มผู้ป่วย" on={() => setAdding(true)} s />
      </div>
      {adding ? <CgAddWizard code={code} close={() => setAdding(false)} /> : null}
      {ask ? (
        <div className="mod cgcf" role="dialog" aria-modal="true" aria-label={ask.title}>
          <div className="dlg" style={{ width: '100%', maxWidth: 480 }}>
            <h3>{ask.title}</h3>
            {ask.rows.map(([k, v]) => (
              <div className="dt" key={k}>
                <small>{k}</small>
                <b>{v}</b>
              </div>
            ))}
            {ask.notes.map((n) => (
              <p className="ex" key={n}>
                {n}
              </p>
            ))}
            <div className="ac" style={{ marginTop: 16 }}>
              <Btn l={busy ? 'กำลังบันทึก…' : ask.label} on={() => !busy && run(ask)} />
              <Btn l="ยกเลิก" on={() => !busy && setAsk(null)} s />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Owner-requested: "+ เพิ่มผู้ป่วย" in the CG dialog opens a step-by-step popup like "เพิ่มหัวข้อการตรวจ":
 * 1 เลือกผู้ป่วย (several allowed) → 2 ตรวจสอบแล้วบันทึก (old → new caretaker, who is notified). Nothing is saved before "บันทึก".
 */
function CgAddWizard({ code, close }: { code: string; close: () => void }) {
  const { W, E } = useApp();
  const [st, setSt] = useState(1);
  const [sel, setSel] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const g = W.CGS.find((c) => c.c === code);
  if (!g) return null;
  const T = ['เลือกผู้ป่วย', 'ตรวจสอบแล้วบันทึก'];
  const others = W.PT.filter((p) => p.g !== code);
  const found = others.filter((p) => !q.trim() || (p.n + p.id + p.ph).includes(q.trim()));
  const picked = sel.map((id) => W.PT.find((p) => p.id === id)).filter((p): p is (typeof W.PT)[number] => !!p);
  const who = (c: string) => (!c ? 'ยังไม่มีผู้ดูแล' : c === 'HOSP' ? W.hospName : 'CG: ' + E.cn(c));
  const hasDays = (p: (typeof W.PT)[number]) => p.tk.some((t) => Object.values(t.d).some((ds) => ds.length));
  const tg = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const told = [...new Set(picked.map((p) => p.g).filter((c) => c && c !== 'HOSP'))];
  const noDays = picked.filter((p) => !hasDays(p));
  const save = async () => {
    if (busy) return;
    setBusy(true);
    for (const p of picked) {
      const r = await changeCaretaker(p.id, code);
      if (!r.ok) {
        setBusy(false);
        return msg(r.error);
      }
    }
    setBusy(false);
    msg(picked.length === 1 ? `เพิ่ม ${picked[0]!.n} ให้ CG: ${g.n} แล้ว` : `เพิ่มผู้ป่วย ${picked.length} คน ให้ CG: ${g.n} แล้ว`);
    close();
  };
  const b =
    st === 1 ? (
      <>
        <b>{`เลือกผู้ป่วยที่จะให้ CG: ${g.n} ดูแล (เลือกได้หลายคน)`}</b>
        <input
          className="cgpq"
          value={q}
          onChange={(ev) => setQ(ev.target.value)}
          placeholder="ค้นหาชื่อหรือเบอร์โทร"
          aria-label="ค้นหาผู้ป่วย"
        />
        {found.length ? (
          <div className="cgpk">
            {found.map((p) => (
              <label key={p.id} className={'row ' + (sel.includes(p.id) ? 'sel' : '')}>
                <input type="checkbox" checked={sel.includes(p.id)} onChange={() => tg(p.id)} />
                <span>
                  {p.n}
                  <small>{p.id + (hasDays(p) ? '' : ' · ยังไม่มีหัวข้อการตรวจ')}</small>
                </span>
                <em>{p.g ? who(p.g) : 'ยังไม่มีผู้ดูแล'}</em>
              </label>
            ))}
          </div>
        ) : (
          <p className="ex">{others.length ? 'ไม่พบรายการ' : 'ไม่มีผู้ป่วยคนอื่น'}</p>
        )}
        <p className="ex">{sel.length ? `เลือกแล้ว ${sel.length} คน` : 'ยังไม่ได้เลือกผู้ป่วย'}</p>
      </>
    ) : (
      <>
        <div className="card">
          <div className="dt">
            <small>ผู้ดูแลใหม่</small>
            <b>{'CG: ' + g.n}</b>
          </div>
          <div className="dt">
            <small>{`ผู้ป่วยที่จะเพิ่ม (${picked.length} คน)`}</small>
            {picked.map((p) => (
              <div key={p.id} className="cgaw">
                <b>{p.n}</b>
                <br />
                <small>{p.g ? `เปลี่ยนผู้ดูแลจาก ${who(p.g)} เป็น CG: ${g.n}` : `ยังไม่มีผู้ดูแล → มอบหมายให้ CG: ${g.n}`}</small>
              </div>
            ))}
          </div>
        </div>
        {told.map((c) => (
          <p className="ex" key={c}>{`${who(c)} จะได้รับแจ้งเตือนว่าไม่ต้องดูแลผู้ป่วยนี้แล้ว`}</p>
        ))}
        {noDays.length ? <p className="ex">{`${noDays.map((p) => p.n).join(', ')} ยังไม่มีหัวข้อการตรวจ ตั้งได้ที่หน้าผู้ป่วย`}</p> : null}
        <p className="ex">บันทึกการเยี่ยมเดิมของผู้ป่วยยังอยู่ครบ</p>
        <p className="ex">ตรวจสอบความถูกต้องแล้วกด “บันทึก”</p>
      </>
    );
  return (
    <StepPop cls="cgad" title="เพิ่มผู้ป่วยให้ CG" T={T} st={st} ok={!!sel.length} busy={busy} close={close} setSt={setSt} save={save}>
      {b}
    </StepPop>
  );
}

/** The step-by-step popup shell shared by the CG-dialog wizards (same look as "เพิ่มหัวข้อการตรวจ"). */
function StepPop(o: {
  cls: string;
  title: string;
  T: string[];
  st: number;
  ok: boolean; // step 1 done → "ถัดไป" enabled
  busy: boolean;
  close: () => void;
  setSt: (n: number) => void;
  save: () => void;
  children: ReactNode;
}) {
  const { st, T } = o;
  return (
    <div className={'mod ' + o.cls} role="dialog" aria-modal="true" aria-label={o.title}>
      <div className="dlg" style={{ width: '100%', maxWidth: 780, maxHeight: '92vh', overflow: 'auto' }}>
        <h3>{o.title}</h3>
        <div className="stp">
          {T.map((_, i) => (
            <i key={i} className={i + 1 <= st ? 'on' : ''}></i>
          ))}
        </div>
        <p className="ex" style={{ margin: '8px 0 14px' }}>
          <b>{`ขั้นที่ ${st} จาก ${T.length} · ${T[st - 1]}`}</b>
        </p>
        {o.children}
        <div className="ac" style={{ marginTop: 18, justifyContent: 'space-between' }}>
          {st === 1 ? (
            <>
              <Btn l="ยกเลิก" on={o.close} s />
              <button className="btn " disabled={!o.ok} onClick={() => o.setSt(2)}>
                ถัดไป
              </button>
            </>
          ) : (
            <>
              <Btn l="ย้อนกลับ" on={() => !o.busy && o.setSt(1)} s />
              <Btn l={o.busy ? 'กำลังบันทึก…' : 'บันทึก'} on={o.save} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Owner-requested: "เปลี่ยนผู้ดูแล" in the CG dialog opens the same kind of step popup as "+ เพิ่มผู้ป่วย":
 * 1 เลือกผู้ดูแลใหม่ (another CG or รพ.สต. ดูแลเอง) → 2 ตรวจสอบแล้วบันทึก. Nothing is saved before "บันทึก".
 */
function CgMoveWizard({ code, pid, close }: { code: string; pid: string; close: () => void }) {
  const { W, E } = useApp();
  const [st, setSt] = useState(1);
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const p = W.PT.find((x) => x.id === pid);
  if (!p) return null;
  const T = ['เลือกผู้ดูแลใหม่', 'ตรวจสอบแล้วบันทึก'];
  const who = (c: string) => (!c ? 'ยังไม่มีผู้ดูแล' : c === 'HOSP' ? W.hospName : 'CG: ' + E.cn(c));
  const hasDays = p.tk.some((t) => Object.values(t.d).some((ds) => ds.length));
  const opts = [
    { c: 'HOSP', n: 'รพ.สต. (ดูแลเอง)', s: 'เจ้าหน้าที่ รพ.สต. บันทึกผลเอง' },
    ...W.CGS.filter((g) => g.c !== code).map((g) => ({ c: g.c, n: g.n, s: g.c })),
  ];
  const save = async () => {
    if (busy) return;
    setBusy(true);
    const r = await changeCaretaker(p.id, to);
    setBusy(false);
    if (!r.ok) return msg(r.error);
    msg('บันทึกผู้ดูแลแล้ว');
    close();
  };
  return (
    <StepPop cls="cgmv" title="เปลี่ยนผู้ดูแล" T={T} st={st} ok={!!to} busy={busy} close={close} setSt={setSt} save={save}>
      {st === 1 ? (
        <>
          <b>{`เลือกผู้ดูแลใหม่ของ ${p.n} (1 คน)`}</b>
          <div className="cgpk">
            {opts.map((g) => (
              <label key={g.c} className={'row ' + (to === g.c ? 'sel' : '')}>
                <input type="radio" name="cgmv" checked={to === g.c} onChange={() => setTo(g.c)} />
                <span>
                  {g.n}
                  <small>{g.s}</small>
                </span>
                <em>{`ดูแลอยู่ ${W.PT.filter((x) => x.g === g.c).length} คน`}</em>
              </label>
            ))}
          </div>
          <p className="ex">{`ผู้ดูแลตอนนี้: ${who(p.g)}`}</p>
        </>
      ) : (
        <>
          <div className="card">
            <div className="dt">
              <small>ผู้ป่วย</small>
              <b>{p.n}</b>
            </div>
            <div className="dt">
              <small>ผู้ดูแลเดิม</small>
              <b>{who(p.g)}</b>
            </div>
            <div className="dt">
              <small>ผู้ดูแลใหม่</small>
              <b>{who(to)}</b>
            </div>
          </div>
          {p.g && p.g !== 'HOSP' ? <p className="ex">{`${who(p.g)} จะได้รับแจ้งเตือนว่าไม่ต้องดูแลผู้ป่วยนี้แล้ว`}</p> : null}
          {hasDays ? null : <p className="ex">ผู้ป่วยนี้ยังไม่มีหัวข้อการตรวจ ตั้งได้ที่หน้าผู้ป่วย</p>}
          <p className="ex">บันทึกการเยี่ยมเดิมของผู้ป่วยยังอยู่ครบ</p>
          <p className="ex">ตรวจสอบความถูกต้องแล้วกด “บันทึก”</p>
        </>
      )}
    </StepPop>
  );
}

function HospCga() {
  const { W, go, cf } = useApp();
  // owner-requested: 'pw' = hosp types the initial password (default), 'mail' = invitation e-mail, CG sets it
  const [mode, setMode] = useState<'pw' | 'mail'>('pw');
  const mail = mode === 'mail';
  const addC = () => {
    if (!$v('c1').trim() || !$v('c2')) return msg('กรอกชื่อและอีเมลก่อน');
    if (!$v('c1p')) return msg('เลือกคำนำหน้าก่อน');
    const phone = $v('c3').trim();
    if (!PHONE_OK(phone)) return msg(PHONE_BAD);
    if (mail && !EMAIL_OK($v('c2'))) return msg('รูปแบบอีเมลไม่ถูกต้อง');
    const password = mail ? '' : $v('c4');
    if (!mail && password.length < PW_MIN) return msg(`รหัสผ่านต้องมีอย่างน้อย ${PW_MIN} ตัว`);
    const name = fn('c1'),
      email = $v('c2');
    cf(
      'ยืนยันสร้างบัญชี CG ไหม?',
      <>
        <div className="dt">
          <small>ชื่อ-สกุล</small>
          <b>{name}</b>
        </div>
        <div className="dt">
          <small>รหัส CG ที่จะออกให้</small>
          {W.nextCgCode}
        </div>
        <div className="dt">
          {/* data-ref = the prototype's wording (shown only in prototype-comparison tests) */}
          <small>
            <span data-ref="">อีเมล (ระบบจะส่งลิงก์ตั้งรหัสผ่าน)</span>
            <span data-extra="">{mail ? 'อีเมล (ระบบจะส่งลิงก์ตั้งรหัสผ่าน)' : 'อีเมล (ใช้เข้าสู่ระบบ)'}</span>
          </small>
          {email}
        </div>
        <div className="dt" data-extra="">
          <small>เบอร์โทร</small>
          {phone || '-'}
        </div>
        <div className="dt" data-extra="">
          <small>{mail ? 'รหัสผ่าน' : 'รหัสผ่านเริ่มต้น'}</small>
          {mail ? 'CG ตั้งเองจากลิงก์ในอีเมล' : 'ตั้งแล้ว ' + password.length + ' ตัว (แจ้ง CG ให้ใช้เข้าสู่ระบบ)'}
        </div>
      </>,
      'ยืนยันสร้างบัญชี',
      async () => {
        const r = await createCg(mail ? { name, email, phone } : { name, email, phone, password });
        if (!r.ok) return msg(r.error);
        // mail: the prototype's own toast text
        msg(mail ? 'สร้างบัญชี ' + r.data + ' และส่งอีเมลให้ตั้งรหัสผ่าน' : 'สร้างบัญชี ' + r.data + ' แล้ว CG เข้าสู่ระบบได้ทันที');
        go('cg');
      },
    );
  };
  return (
    <>
      <Head t="เพิ่มบัญชี CG" s="ระบบจะออกรหัส CG ให้อัตโนมัติ" />
      <div className="card fm">
        <Fl l="ชื่อ-นามสกุล" id="c1" ph="เช่น สายใจ ใจดี" pf />
        <Fl l="อีเมล" id="c2" t="email" ph="name@example.com" />
        <div data-extra="">
          <Fl l="เบอร์โทร" id="c3" t="tel" ph="เช่น 081-234-5678" />
        </div>
        <div data-extra="" className="pwm">
          <span>วิธีตั้งรหัสผ่าน</span>
          <button className={'tg ' + (mail ? '' : 'on')} onClick={() => setMode('pw')}>
            ตั้งรหัสผ่านเริ่มต้นเอง
          </button>
          <button className={'tg ' + (mail ? 'on' : '')} onClick={() => setMode('mail')}>
            ส่งอีเมลให้ CG ตั้งเอง
          </button>
        </div>
        {mail ? null : (
          <div data-extra="">
            <PwFields ids={['c4', null, 'c4s']} l1={`รหัสผ่านเริ่มต้น (อย่างน้อย ${PW_MIN} ตัว)`} />
          </div>
        )}
        <div className="nt">
          <span data-ref="">{`รหัสถัดไป: ${W.nextCgCode} (CG + ปี พ.ศ. 2 หลัก + เดือน + ลำดับ 3 หลัก) ระบบจะส่งอีเมลให้ CG ตั้งรหัสผ่านเอง`}</span>
          <span data-extra="">
            {mail
              ? `รหัสถัดไป: ${W.nextCgCode} (CG + ปี พ.ศ. 2 หลัก + เดือน + ลำดับ 3 หลัก) ระบบจะส่งอีเมลให้ CG ตั้งรหัสผ่านเอง`
              : `รหัสถัดไป: ${W.nextCgCode} (CG + ปี พ.ศ. 2 หลัก + เดือน + ลำดับ 3 หลัก) CG เข้าสู่ระบบด้วยอีเมลหรือรหัส CG และรหัสผ่านเริ่มต้นนี้`}
          </span>
        </div>
        <div className="ac">
          <Btn l="ยกเลิก" on={() => go('cg')} s />
          <Btn l="สร้างบัญชี CG" on={addC} />
        </div>
      </div>
    </>
  );
}

// owner-requested: filter ข้อมูลผู้ป่วย by whether the patient has a caretaker (CG or รพ.สต. ดูแลเอง)
const CGF: [string, string][] = [
  ['', 'ทั้งหมด'],
  ['y', 'มีผู้ดูแลแล้ว'],
  ['n', 'ยังไม่มีผู้ดูแล'],
];

function HospPt() {
  const { W, E, G, go, render } = useApp();
  const hit = useHit();
  const cf = G.F.c || '';
  const cOk = (p: (typeof W.PT)[number]) => !cf || (cf === 'y') === !!p.g;
  const cnt = (c: string) => W.PT.filter((p) => !c || (c === 'y') === !!p.g).length;
  const extra = (
    <div className="ac cgf" data-extra>
      <span>ผู้ดูแล:</span>
      {CGF.map(([k, l]) => (
        <button
          key={k}
          className={'tg ' + (cf === k ? 'on' : '')}
          onClick={() => {
            G.F.c = k;
            render();
          }}
        >
          {`${l} (${cnt(k)})`}
        </button>
      ))}
    </div>
  );
  return (
    <>
      <Head t="ข้อมูลผู้ป่วย" s={`${W.PT.length} คนในความดูแล`} b={<Btn l="เพิ่มผู้ป่วย" on={() => go('pta')} />} />
      <Fb ph="ค้นหาชื่อหรือเบอร์โทร" ss={ST} extra={extra}>
        {orNone(
          W.PT.filter((p) => cOk(p) && hit(p.n + p.id + p.ph, E.sinfo(p).c)).map((p) => {
            const si = E.sinfo(p);
            return (
              <button key={p.id} className="li lb" onClick={() => go('ptd', p.id)}>
                <span>
                  <b>{p.n}</b>
                  <small>{p.g ? 'ดูแลโดย ' + E.cn(p.g) : 'ยังไม่มี CG ดูแล'}</small>
                </span>
                <ChipL E={E} p={p} si={si} />
              </button>
            );
          }),
        )}
      </Fb>
    </>
  );
}

function HospPta() {
  const { go, cf } = useApp();
  const addP = () => {
    if (!$v('p1').trim() || !$v('p2').trim() || !$v('p3').trim()) return msg('กรอกชื่อ-สกุล เบอร์โทร และที่อยู่ให้ครบก่อน');
    if (!$v('p1p')) return msg('เลือกคำนำหน้าก่อน');
    const name = fn('p1'),
      phone = $v('p2'),
      address = $v('p3');
    cf(
      'ยืนยันเพิ่มผู้ป่วยไหม?',
      <>
        <div className="dt">
          <small>ชื่อ-สกุล</small>
          <b>{name}</b>
        </div>
        <div className="dt">
          <small>เบอร์โทร</small>
          {phone}
        </div>
        <div className="dt">
          <small>ที่อยู่</small>
          {address}
        </div>
      </>,
      'ยืนยันเพิ่มผู้ป่วย',
      async () => {
        const r = await createPatient({ name, phone, address });
        if (!r.ok) return msg(r.error);
        msg('บันทึกผู้ป่วยแล้ว');
        go('pt');
      },
    );
  };
  return (
    <>
      <Head t="เพิ่มผู้ป่วย" s="กรอกข้อมูลเบื้องต้น ส่วนอาการและสิ่งที่ต้องทำเพิ่มได้ในหน้าผู้ป่วย" />
      <div className="card fm">
        <Fl l={RQ('ชื่อ-สกุล')} id="p1" pf />
        <Fl l={RQ('เบอร์โทร')} id="p2" t="tel" ph="เช่น 081-234-5678" />
        <Ta l={RQ('ที่อยู่')} id="p3" />
        <div className="ac">
          <Btn l="บันทึกผู้ป่วย" on={addP} />
          <Btn l="ยกเลิก" on={() => go('pt')} s />
        </div>
      </div>
    </>
  );
}

// ---------------- visit detail ----------------
type Ans = NonNullable<Visit['r']>[number];

/** owner: an IN HOME SSS visit reads item by item — the item name once, its sub-fields beneath as name | value */
function InhomeAnswers({ t, rows }: { t: string; rows: Ans[] }) {
  const items = groupNumbered(rows);
  return (
    <div className="dt vin">
      <small>{t}</small>
      {items.map((it) => (
        <div className="vit" key={it.h} style={{ marginTop: 12 }}>
          <b className="vih" style={{ display: 'block', color: 'var(--tl)' }}>
            {it.h}
          </b>
          <div
            className="vig"
            style={{ display: 'grid', gridTemplateColumns: 'minmax(8em, 38%) 1fr', columnGap: 14, rowGap: 4, padding: '4px 0 0 14px' }}
          >
            {it.r.map((r, i) =>
              r.l ? (
                <Fragment key={i}>
                  <span className="vil" style={{ color: 'var(--mu)' }}>
                    {r.l}
                  </span>
                  <span className="viv">{r.v}</span>
                </Fragment>
              ) : (
                <span className="viv" key={i} style={{ gridColumn: '1 / -1' }}>
                  {r.v}
                </span>
              ),
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/** owner: the visit header reads as two boxes — ผู้ป่วย and ผู้ดูแล — with the type of visit as tags on top */
function HeadAnswers({ rows }: { rows: Ans[] }) {
  const a = (l: string) => headAns(rows, l);
  const addr = [
    ['บ้านเลขที่', a('บ้านเลขที่')],
    ['หมู่', a('หมู่')],
    ['', a('บ้าน')],
  ]
    .filter(([, s]) => s)
    .map(([l, s]) => (l ? l + ' ' + s : s))
    .join(' ');
  const box = (h: string, rs: [string, string][]) => {
    const on = rs.filter(([, s]) => s);
    return on.length ? (
      <div className="vhc">
        <h4>{h}</h4>
        {on.map(([l, s]) => (
          <div className="vhr" key={l}>
            <span>{l}</span>
            <b>{s}</b>
          </div>
        ))}
      </div>
    ) : null;
  };
  const types = a('ประเภทการเยี่ยม').split(', ').filter(Boolean);
  return (
    <div className="dt vhd" data-extra>
      <small>{HEAD_T}</small>
      {types.length ? (
        <div className="vht">
          <span>ประเภทการเยี่ยม</span>
          {types.map((s) => (
            <i key={s}>{s}</i>
          ))}
        </div>
      ) : null}
      <div className="vhg">
        {box('ผู้ป่วย', [
          ['ชื่อ-สกุล', a('ชื่อ-สกุล ผู้ป่วย')],
          ['อายุ', a('อายุ')],
          ['ที่อยู่', addr],
          ['โรคที่เป็น', a('โรคที่เป็น')],
          ['อาการปัจจุบัน', a('อาการปัจจุบัน')],
        ])}
        {box('ผู้ดูแล', [
          ['ชื่อ-สกุล', a('ชื่อผู้ดูแล')],
          ['อายุ', a('อายุผู้ดูแล')],
          ['ความสัมพันธ์', a('ความสัมพันธ์กับผู้ป่วย')],
          ['โทรศัพท์', a('โทรศัพท์')],
        ])}
      </div>
    </div>
  );
}

export function VisitView({ v }: { v: Visit }) {
  const { E } = useApp();
  if (!v.r)
    return (
      <div className="card">
        <h2>
          {E.pn(v.p) + ' '}
          <Chip s={v.s} />
        </h2>
        <div className="dt">
          <small>{'บันทึกโดย ' + E.cn(v.g)}</small>
          {v.d}
        </div>
        <div className="dt">
          <small>สัญญาณชีพ</small>
          {`ความดัน ${v.bp} mmHg · ชีพจร ${v.hr} ครั้ง/นาที · อุณหภูมิ ${v.tp} °C`}
        </div>
        <div className="dt">
          <small>อาการ</small>
          {v.sy}
        </div>
        <div className="dt">
          <small>กิจกรรมที่ดูแล</small>
          {v.ac}
        </div>
        <div className="dt">
          <small>หมายเหตุ</small>
          {v.nt}
        </div>
        <div className="dt">
          <small>{`หลักฐาน ${v.ev} รายการ`}</small>
          <div className="ev">
            {Array.from({ length: Math.min(v.ev, 6) }, (_, i) => (
              <i key={i}>{`รูปที่ ${i + 1}`}</i>
            ))}
          </div>
        </div>
      </div>
    );
  const g: Record<string, NonNullable<Visit['r']>> = {};
  v.r.forEach((a) => (g[a.t] = g[a.t] || []).push(a));
  const ks = Object.keys(g);
  return (
    <div className="card">
      <h2>
        {E.pn(v.p) + ' '}
        <Chip s={v.s} />
      </h2>
      <div className="dt">
        <small>{'บันทึกโดย ' + E.cn(v.g)}</small>
        {v.d}
      </div>
      {ks.length ? (
        ks.map((t) =>
          t === HEAD_T ? (
            <HeadAnswers key={t} rows={g[t]} />
          ) : numbered(g[t]) ? (
            <InhomeAnswers key={t} t={t} rows={g[t]} />
          ) : (
            <div className="dt" key={t}>
              <small>{t}</small>
              {g[t].map((a, i) => (
                <div key={i}>
                  <b>{a.l}</b>
                  {a.k === 'sign' && a.v !== '-' ? (
                    <>
                      {': '}
                      <img
                        alt="ลายเซ็น"
                        src={a.url || a.v}
                        style={{ display: 'block', maxWidth: 240, background: '#fff', border: '1px solid var(--bd)', borderRadius: 8 }}
                      />
                    </>
                  ) : (
                    ': ' + a.v
                  )}
                </div>
              ))}
            </div>
          ),
        )
      ) : (
        <div className="dt">ไม่มีช่องบันทึก</div>
      )}
    </div>
  );
}

function HospRvd() {
  const { W, E, x, bk, go } = useApp();
  const v = W.V.find((z) => z.id === x);
  if (!v) return null;
  return (
    <>
      <Head
        t="บันทึกการเยี่ยม"
        s={E.pn(v.p)}
        b={
          <>
            <Btn l="กลับ" on={() => bk('rv')} s />
            {/* owner: print / save as PDF, A4 landscape like the paper form */}
            <button className="btn s" data-extra="" onClick={() => printVisit(v, E.pn(v.p))}>
              พิมพ์ PDF
            </button>
            <Btn l="ข้อมูลผู้ป่วย" on={() => go('ptd', v.p)} s />
          </>
        }
      />
      <VisitView v={v} />
      <PrintVisit v={v} />
    </>
  );
}

function CgHd() {
  const { W, E, x, bk } = useApp();
  const v = W.V.find((z) => z.id === x);
  if (!v) return null;
  return (
    <>
      <Head t="รายละเอียดการเยี่ยม" s={E.pn(v.p)} b={<Btn l="กลับ" on={() => bk('hs')} s />} />
      <VisitView v={v} />
    </>
  );
}

// ---------------- cg ----------------
function CgHome() {
  const { W, E } = useApp();
  const M = W.PT.filter((p) => p.g === W.me);
  const cnt = E.hCnt(M);
  return (
    <>
      <PhotoBanner view />
      <Head t="ภาพรวมงานของฉัน" s={`${W.meName} · ${shortDate(E.TY, E.TM, E.TD)}`} />
      <div className="st">
        <St l="ผู้ป่วยที่ได้รับมอบหมาย" n={M.length} />
        <St l="รอตรวจวันนี้ (ครั้ง)" n={cnt.t - cnt.d} />
        <St l="ตรวจแล้ววันนี้ (ครั้ง)" n={cnt.d} />
      </div>
      <PendingCard />
      <div className="g2 cgh">
        <div className="card">
          <h2>นัดเยี่ยมวันนี้</h2>
          <TodayH />
        </div>
        <div className="card">
          <h2>บันทึกล่าสุด</h2>
          <Latest list={W.V.filter((v) => v.g === W.me && E.isToday(v))} page="hd" />
        </div>
      </div>
    </>
  );
}

function CgTk() {
  const { W, E, go } = useApp();
  const hit = useHit();
  return (
    <>
      <Head t="งานที่ได้รับมอบหมาย" s="แตะชื่อผู้ป่วยเพื่อดูรายละเอียด" />
      <Fb ph="ค้นหาชื่อผู้ป่วย" ss={ST}>
        {orNone(
          W.PT.filter((p) => p.g === W.me && hit(p.n + p.id, E.sinfo(p).c)).map((p) => (
            <button key={p.id} className="li lb" onClick={() => go('ptd', p.id)}>
              <span>
                <b>{p.n}</b>
                <small>{p.id}</small>
              </span>
              <ChipL E={E} p={p} si={E.sinfo(p)} />
            </button>
          )),
        )}
      </Fb>
    </>
  );
}

export const PAGES: Record<string, ComponentType> = {
  'admin.h': AdminHome,
  'admin.aa': AdminAdd,
  'hosp.h': HospHome,
  'hosp.cg': HospCg,
  'hosp.cga': HospCga,
  'hosp.pt': HospPt,
  'hosp.pta': HospPta,
  'hosp.ptd': PatientDetail,
  'hosp.as': AssignPage,
  'hosp.sc': HCalendar,
  'hosp.rv': HCalendar,
  'hosp.rvd': HospRvd,
  'hosp.rec': RecordPage,
  'cg.h': CgHome,
  'cg.tk': CgTk,
  'cg.ptd': PatientDetail,
  'cg.sc': HCalendar,
  'cg.hs': HCalendar,
  'cg.hd': CgHd,
  'cg.rec': RecordPage,
};

export { Fragment };
