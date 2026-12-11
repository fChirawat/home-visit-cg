'use client';
import { TL } from '@/lib/format/thai';
import { PRN, RN, splitPrefix } from '@/lib/format/thai';
import { tdays, tsum } from '@/lib/domain/engine';
import type { Patient } from '@/lib/domain/types';
import { deleteTopic, updatePatient, updateSymptom } from '@/app/actions';
import { useApp } from './App';
import { $v, Btn, ChipL, Dv, Fv, Head, Sl, fn, msg } from './ui';
import { pmOpen } from './wizard';
import { HomeMap } from './homemap';

/** mtabs(): month navigation bound to the global MI */
export function Mtabs() {
  const { E, G, render } = useApp();
  const setMI = (i: number) => {
    G.MI = i;
    render();
  };
  return (
    <div className="ac" style={{ alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
      <Btn l="‹ ก่อนหน้า" on={() => setMI(G.MI - 1)} s />
      <b style={{ minWidth: 150, textAlign: 'center' }}>{E.mon(G.MI).l}</b>
      <Btn l="ถัดไป ›" on={() => setMI(G.MI + 1)} s />
      {G.MI ? <Btn l="เดือนนี้" on={() => setMI(0)} s /> : null}
    </div>
  );
}

export const Spans = ({ n }: { n: number }) => (
  <>
    {Array.from({ length: n }, (_, i) => (
      <span key={'s' + i}></span>
    ))}
  </>
);
export const DnHead = () => (
  <>
    {['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'].map((n) => (
      <b key={n}>{n}</b>
    ))}
  </>
);

/** pcal(p): patient calendar on the detail page */
function Pcal({ p }: { p: Patient }) {
  const { E, G, R, render, go, W } = useApp();
  const MI = G.MI,
    M = E.mon(MI),
    s = E.sch(p, MI),
    first = E.first(MI);
  const dn: Record<number, { v: (typeof W.V)[number] }[]> = {};
  W.V.forEach((v) => {
    const k = E.vd(v);
    if (v.p === p.id && k.y === M.y && k.m === M.m) (dn[k.d] = dn[k.d] || []).push({ v });
  });
  const day = G.HD,
    ds = dn[day] || [],
    ts = p.tk.filter((t) => tdays(t, MI).includes(day));
  const hdayP = (d: number) => {
    G.HD = d;
    G.PK = 'p';
    G.ov = { k: 'ppop' };
    render();
  };
  return (
    <>
      <Mtabs />
      <div className="ccw">
        <div className="cal">
          <DnHead />
          <Spans n={first} />
          {Array.from({ length: M.n }, (_, i) => {
            const d = i + 1,
              on = d in s,
              rc = (dn[d] || []).length,
              rq = (s[d] || '').length,
              done = rc > 0 && (!rq || rc >= rq),
              part = rc > 0 && !done;
            return (
              <button
                key={d}
                disabled={!(on || rc)}
                className={done ? 'dn' : part ? 'pt2' : on ? 'on' : ''}
                style={G.HD === d ? { outline: '2px solid var(--tl)' } : undefined}
                onClick={() => hdayP(d)}
              >
                {d}
                {done ? (
                  <span className="tn2 ok">ตรวจแล้ว</span>
                ) : part ? (
                  <span className="tn2 part">{`ตรวจแล้ว ${rc}/${rq} รอบ`}</span>
                ) : null}
                {p.tk
                  .filter((t) => tdays(t, MI).includes(d))
                  .map((t, j) => (
                    <span key={j} className="tn2">
                      {t.n}
                    </span>
                  ))}
              </button>
            );
          })}
        </div>
        {day && R !== 'hosp' ? (
          <div className="nt" style={{ marginTop: 12 }}>
            <b>{`วันที่ ${day} ${M.l}`}</b>
            {ts.length ? (
              ts.map((t, i) => <div key={i}>{`${t.n} · ${t.s.length} ครั้ง (${TL(t.s)})`}</div>)
            ) : (
              <div>ไม่มีหัวข้อที่ต้องตรวจ</div>
            )}
            {ds.map((o) => (
              <div key={o.v.id}>
                {`ตรวจแล้ว ${o.v.d} `}
                <Btn l="ดูบันทึก" on={() => go(R === 'cg' ? 'hd' : 'rvd', o.v.id)} s />
              </div>
            ))}
          </div>
        ) : (
          <p className="ex">
            ช่องขาว = วันที่ต้องไปตรวจ · สีเหลือง = ตรวจแล้วบางรอบ · สีเขียว = ตรวจครบทุกรอบ · แตะวันที่เพื่อดูรายละเอียด
          </p>
        )}
      </div>
    </>
  );
}

/** ppop(): day popup body of the patient calendar */
export function PpopDialog() {
  const { E, G, R, render, go, W, x } = useApp();
  const p = W.PT.find((z) => z.id === x);
  if (!p || !G.HD || !G.PK) return null;
  const MI = G.MI,
    M = E.mon(MI),
    rows = W.V.filter((v) => {
      const k = E.vd(v);
      return v.p === p.id && k.y === M.y && k.m === M.m && k.d === G.HD;
    });
  const ts = p.tk.filter((t) => tdays(t, MI).includes(G.HD));
  const tm = (v: (typeof rows)[number]) => v.d.split(' · ')[1] || '';
  const rs = rows.slice().sort((a, b) => tm(a).localeCompare(tm(b))),
    sq = [...(E.sch(p, MI)[G.HD] || '')],
    rd = sq.length ? sq.map((c, i) => ({ lab: PRN[c], o: rs[i] })) : rs.map((o) => ({ lab: tm(o) + ' น.', o })),
    fp = rd.findIndex((z) => !z.o);
  const close = () => {
    G.ov = null;
    G.HD = 0;
    G.PK = '';
    render();
  };
  const cxGo = (pg: string, a: string) => {
    G.ov = null;
    go(pg, a);
  };
  return (
    <div className="mod" role="dialog" aria-modal="true">
      <div className="dlg" style={{ width: '100%', maxWidth: 640, maxHeight: '90vh', overflow: 'auto' }}>
        <div className="ac" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>{`วันที่ ${G.HD} ${M.l}`}</h3>
          <Btn l="ปิด" on={close} s />
        </div>
        <div className="nt">
          {ts.length ? (
            ts.map((t, i) => <div key={i}>{`${t.n} · ${t.s.length} ครั้ง (${TL(t.s)})`}</div>)
          ) : (
            <div>ไม่มีหัวข้อที่ต้องตรวจ</div>
          )}
        </div>
        <div style={{ marginTop: 12 }}>
          {rd.length ? (
            rd.map((r, ix) => (
              <div className="hpp" key={ix}>
                <span className="hpn" style={{ color: 'var(--tx)', fontWeight: 700 }}>
                  {r.lab}
                </span>
                <i className={'ck ' + (r.o ? 'on' : '')}>{r.o ? '✓' : ''}</i>
                <span className="hpn" style={{ flex: 'none' }}>
                  {r.o ? 'ตรวจแล้ว ' + tm(r.o) + ' น.' : 'ยังไม่ได้ตรวจ'}
                </span>
                {r.o ? (
                  <Btn l="ดูบันทึก" on={() => cxGo(R === 'cg' ? 'hd' : 'rvd', r.o!.id)} s />
                ) : R === 'cg' && MI === 0 && G.HD === E.TD && ix === fp ? (
                  <Btn l="บันทึกผล" on={() => cxGo('rec', p.id)} s />
                ) : null}
              </div>
            ))
          ) : (
            <p className="ex">ไม่มีรอบตรวจ</p>
          )}
        </div>
      </div>
    </div>
  );
}

const FL: [keyof Patient, string][] = [
  ['n', 'ชื่อ-สกุล'],
  ['ph', 'เบอร์โทร'],
  ['ad', 'ที่อยู่'],
  ['age', 'อายุ'],
  ['sex', 'เพศ'],
  ['cid', 'เลขบัตรประชาชน'],
  ['grp', 'กลุ่มระดับภาวะ'],
  ['dz', 'โรคประจำตัว'],
  ['rn', 'ชื่อญาติ'],
  ['rr', 'ความสัมพันธ์'],
  ['rp', 'เบอร์โทรญาติ'],
  // owner-requested (PDF header; migration 0012)
  ['hn', 'บ้านเลขที่'],
  ['mo', 'หมู่'],
  ['vl', 'บ้าน'],
  ['ra', 'อายุผู้ดูแล'],
  // owner request: house position picked on the map (migration 0013)
  ['lc', 'ตำแหน่งบ้าน'],
];

/** owner-requested fields (not in the prototype: data-extra) */
const XF = ({ l, id, v, t = 'text' }: { l: string; id: string; v?: string; t?: string }) => (
  <label className="f" data-extra>
    {l}
    <input id={id} type={t} defaultValue={v || ''} />
  </label>
);
const XD = ({ l, v }: { l: string; v?: string }) => (
  <div className="dt" data-extra>
    <small>{l}</small>
    {v || '-'}
  </div>
);

/** hosp.ptd / cg.ptd */
export function PatientDetail() {
  const A = useApp();
  const { E, G, R, render, go, bk, cf, W, x } = A;
  const p = W.PT.find((z) => z.id === x);
  if (!p) return null;
  const si = E.sinfo(p);
  const ed = R === 'hosp'; // CG: edit / delete / add-topic / caretaker / preview controls are not rendered
  const eh = (t: string, k: 'i' | 's') => (
    <div className="hd">
      <h2 style={{ margin: 0 }}>{t}</h2>
      {G.ED[k] || !ed ? null : (
        <Btn
          l="แก้ไข"
          on={() => {
            G.ED[k] = 1;
            render();
          }}
          s
        />
      )}
    </div>
  );
  const savePt = () => {
    if (!$v('f1').trim() || !$v('f1p')) return msg('เลือกคำนำหน้าและกรอกชื่อก่อน');
    const nv: Record<string, string> = {
      n: fn('f1'),
      ph: $v('f2'),
      ad: $v('f3'),
      age: $v('f4'),
      sex: $v('f5'),
      cid: $v('f6'),
      grp: $v('f7'),
      dz: $v('f8'),
      rn: $v('f9').trim() ? fn('f9') : '',
      rr: $v('f10'),
      rp: $v('f11'),
      hn: $v('f12').trim(),
      mo: $v('f13').trim(),
      vl: $v('f14').trim(),
      ra: $v('f15').trim(),
      lc: $v('f16').trim(),
    };
    const ch = FL.filter(([k]) => ((p[k] as string) || '') !== nv[k]);
    if (!ch.length) return msg('ไม่มีการเปลี่ยนแปลง');
    cf(
      'ยืนยันบันทึกการแก้ไขไหม?',
      <>
        {ch.map(([k, l]) => (
          <div className="dt" key={k}>
            <small>{l}</small>
            {`${(p[k] as string) || '-'} → `}
            <b>{nv[k] || '-'}</b>
          </div>
        ))}
      </>,
      'ยืนยันบันทึก',
      async () => {
        const r = await updatePatient(p.id, nv);
        if (!r.ok) return msg(r.error);
        G.ED.i = 0;
        msg('บันทึกข้อมูลแล้ว');
        render();
      },
    );
  };
  const saveSym = () => {
    const v = $v('sy');
    if (v === (p.d || '')) return msg('ไม่มีการเปลี่ยนแปลง');
    cf(
      'ยืนยันบันทึกอาการไหม?',
      <>
        <div className="dt">
          <small>อาการเดิม</small>
          {p.d || '-'}
        </div>
        <div className="dt">
          <small>อาการใหม่</small>
          <b>{v || '-'}</b>
        </div>
      </>,
      'ยืนยันบันทึกอาการ',
      async () => {
        const r = await updateSymptom(p.id, v);
        if (!r.ok) return msg(r.error);
        G.ED.s = 0;
        msg('บันทึกอาการแล้ว');
        render();
      },
    );
  };
  const rmTopic = (i: number) => {
    const t = p.tk[i];
    cf(
      'ยืนยันลบหัวข้อไหม?',
      <div className="dt">
        <small>หัวข้อที่จะลบ</small>
        <b>{tsum(t)}</b>
      </div>,
      'ยืนยันลบหัวข้อ',
      async () => {
        const r = await deleteTopic(t.id!);
        if (!r.ok) return msg(r.error);
        msg('ลบหัวข้อแล้ว');
        render();
      },
    );
  };
  const info = G.ED.i ? (
    <>
      <div className="g2">
        <Fv l="ชื่อ-สกุล" id="f1" v={p.n} pf />
        <Fv l="เบอร์โทร" id="f2" v={p.ph} t="tel" />
        <Fv l="อายุ" id="f4" v={p.age} t="number" />
        <Sl
          l="เพศ"
          id="f5"
          o={[
            ['', 'เลือก'],
            ['ชาย', 'ชาย'],
            ['หญิง', 'หญิง'],
          ]}
          v={p.sex}
        />
        <Fv l="เลขบัตรประชาชน" id="f6" v={p.cid} />
        <Sl
          l="กลุ่มระดับภาวะ"
          id="f7"
          o={[
            ['', 'เลือก'],
            ['1', 'กลุ่ม 1'],
            ['2', 'กลุ่ม 2'],
            ['3', 'กลุ่ม 3'],
            ['4', 'กลุ่ม 4'],
          ]}
          v={p.grp}
        />
        <Fv l="โรคประจำตัว" id="f8" v={p.dz} />
        <Fv l="ที่อยู่" id="f3" v={p.ad} />
        <XF l="บ้านเลขที่" id="f12" v={p.hn} />
        <XF l="หมู่" id="f13" v={p.mo} />
        <XF l="บ้าน" id="f14" v={p.vl} />
      </div>
      {/* owner request: the house position is picked on a map */}
      <div className="dt" data-extra style={{ marginTop: 12 }}>
        <small>ตำแหน่งบ้าน</small>
        <HomeMap id="f16" v={p.lc} />
      </div>
      <h3 style={{ margin: '18px 0 8px' }}>ญาติ/ผู้ดูแล</h3>
      <div className="g3">
        <Fv l="ชื่อญาติ" id="f9" v={p.rn} pf />
        <Fv l="ความสัมพันธ์" id="f10" v={p.rr} />
        <Fv l="เบอร์โทรญาติ" id="f11" v={p.rp} t="tel" />
        <XF l="อายุผู้ดูแล" id="f15" v={p.ra} t="number" />
      </div>
      <div className="ac" style={{ marginTop: 16 }}>
        <Btn l="บันทึกข้อมูล" on={savePt} />
        <Btn
          l="ยกเลิก"
          on={() => {
            G.ED.i = 0;
            render();
          }}
          s
        />
      </div>
    </>
  ) : (
    <>
      <div className="g2">
        <Dv l="ชื่อ-สกุล" v={p.n} />
        <Dv l="เบอร์โทร" v={p.ph} />
        <Dv l="อายุ" v={p.age} />
        <Dv l="เพศ" v={p.sex} />
        <Dv l="เลขบัตรประชาชน" v={p.cid} />
        <Dv l="กลุ่มระดับภาวะ" v={p.grp ? 'กลุ่ม ' + p.grp : ''} />
        <Dv l="โรคประจำตัว" v={p.dz} />
        <Dv l="ที่อยู่" v={p.ad} />
        <XD l="บ้านเลขที่" v={p.hn} />
        <XD l="หมู่" v={p.mo} />
        <XD l="บ้าน" v={p.vl} />
      </div>
      {p.lc ? (
        <div className="dt" data-extra style={{ marginTop: 12 }}>
          <small>ตำแหน่งบ้าน</small>
          <HomeMap key={p.lc} v={p.lc} />
        </div>
      ) : (
        <XD l="ตำแหน่งบ้าน" v="" />
      )}
      <h3 style={{ margin: '18px 0 0' }}>ญาติ/ผู้ดูแล</h3>
      <div className="g3">
        <Dv l="ชื่อญาติ" v={p.rn} />
        <Dv l="ความสัมพันธ์" v={p.rr} />
        <Dv l="เบอร์โทรญาติ" v={p.rp} />
        <XD l="อายุผู้ดูแล" v={p.ra} />
      </div>
    </>
  );
  const sym = G.ED.s ? (
    <>
      <label className="f">
        อาการ
        <textarea id="sy" rows={3} defaultValue={p.d} />
      </label>
      <div className="ac" style={{ marginTop: 12 }}>
        <Btn l="บันทึกอาการ" on={saveSym} />
        <Btn
          l="ยกเลิก"
          on={() => {
            G.ED.s = 0;
            render();
          }}
          s
        />
      </div>
    </>
  ) : (
    <Dv l="อาการ" v={p.d} />
  );
  // owner request: รพ.สต. also gets the record button here, but only for patients it looks after itself (HOSP)
  const sp = R === 'cg' || (R === 'hosp' && p.g === 'HOSP') ? E.recSpec(p) : null;
  const cmOpen = () => {
    G.ov = { k: 'cm', id: p.id, sel: p.g || null };
    render();
  };
  const pvOpen = () => {
    G.PV = { id: p.id, pg: A.pg, c: [...'ชกย'].find((k) => p.tk.some((t) => (t.s || '').includes(k))) || 'ช' };
    render();
  };
  return (
    <>
      <Head
        t={p.n}
        s={
          <>
            {p.id + ' '}
            <ChipL E={E} p={p} si={si} />
          </>
        }
        b={
          <>
            <Btn l="กลับ" on={() => bk(R === 'cg' ? 'tk' : 'pt')} s />
            {sp && sp.c ? <Btn l={'บันทึกการเยี่ยม · รอบ' + RN[sp.c]} on={() => go('rec', p.id)} s /> : null}
          </>
        }
      />
      <div className="card">
        <div className="hd">
          <div>
            <small>{p.g === 'HOSP' ? 'ผู้ดูแล' : 'CG ผู้ดูแล'}</small>
            <br />
            <b className="tn">{p.g ? E.cn(p.g) : 'ยังไม่มี CG'}</b>
            {p.g && p.g !== 'HOSP' ? (
              <>
                <br />
                <small>{'รหัส CG: ' + p.g}</small>
              </>
            ) : null}
          </div>
          {ed ? <Btn l={p.g ? 'เปลี่ยนผู้ดูแล' : 'เลือกผู้ดูแล'} on={cmOpen} /> : null}
        </div>
      </div>
      <div className="card">
        {eh('1. ข้อมูลผู้ป่วย', 'i')}
        {info}
      </div>
      <div className="card">
        {eh('2. อาการ', 's')}
        {sym}
      </div>
      <div className="card">
        <div className="hd">
          <h2 style={{ margin: 0 }}>3. หัวข้อในการตรวจ</h2>
          <span className="ac" style={{ margin: 0 }}>
            {ed ? (
              <>
                <Btn l="ตัวอย่างแบบฟอร์ม" on={pvOpen} s />
                <Btn l="เพิ่มหัวข้อ" on={() => pmOpen(A, p.id, -1)} />
              </>
            ) : null}
          </span>
        </div>
        {p.tk.length ? (
          p.tk.map((t, i) => (
            <div className="dt" key={t.id || i}>
              <div className="ac" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <span>
                  <b className="tn">{t.n}</b>
                  <br />
                  <small>{t.s ? `${t.s.length} ครั้งต่อวัน (${TL(t.s)})` : 'ยังไม่ระบุเวลา'}</small>
                </span>
                <span className="ac">
                  {ed ? (
                    <>
                      <Btn l="แก้ไข" on={() => pmOpen(A, p.id, i)} s />
                      <Btn l="ลบ" on={() => rmTopic(i)} s />
                    </>
                  ) : null}
                </span>
              </div>
            </div>
          ))
        ) : (
          <p className="ex">ยังไม่มีหัวข้อ</p>
        )}
        <Pcal p={p} />
      </div>
    </>
  );
}

export { splitPrefix };
