'use client';
// React ports of the Reference render helpers (same markup, same class names).
import { Fragment, useState, type ReactNode } from 'react';
import { CL, PFD, sp } from '@/lib/format/thai';
import type { Engine } from '@/lib/domain/engine';
import type { Patient } from '@/lib/domain/types';

export const cls = (...a: (string | false | null | undefined)[]) => a.filter((x) => x !== false && x != null).join(' ');

export function Head({ t, s, b }: { t: ReactNode; s: ReactNode; b?: ReactNode }) {
  return (
    <div className="hd">
      <div>
        <h1>{t}</h1>
        <p>{s}</p>
      </div>
      <div className="ac">{b}</div>
    </div>
  );
}

export function Btn({ l, on, s, id, disabled }: { l: ReactNode; on?: () => void; s?: boolean | number; id?: string; disabled?: boolean }) {
  return (
    <button className={'btn ' + (s ? 's' : '')} id={id} disabled={disabled} onClick={on}>
      {l}
    </button>
  );
}

/** Owner-requested: type a name (or code) to narrow a list of people. data-extra = not in the prototype. */
export function NameQ({ v, ph, on }: { v: string; ph: string; on: (v: string) => void }) {
  return <input className="nmq" data-extra type="search" placeholder={ph} aria-label={ph} value={v} onChange={(e) => on(e.target.value)} />;
}
/** true when any of the texts contains the typed query (case-insensitive; empty query = everything) */
export const nameHit = (q: string, ...s: string[]) => {
  const k = q.trim().toLowerCase();
  return !k || s.some((x) => x.toLowerCase().includes(k));
};

export const Chip = ({ s }: { s: string }) => <span className={'chip ' + (CL[s] || '')}>{s}</span>;

export const St = ({ l, n }: { l: string; n: ReactNode }) => (
  <div className="card">
    <span>{l}</span>
    <b>{n}</b>
  </div>
);

// NOTE: text that is one text node in the Reference is emitted as ONE string here (Thai shaping differs across nodes).
export const RQ = (l: string) => (
  <>
    {l + ' '}
    <span className="rq">*</span>
  </>
);

/** owner-requested password inputs (+ optional confirm) with a "แสดงรหัสผ่าน" toggle. The shown/hidden state
 *  lives in React: React 19 re-applies `type` on every re-render, so flipping input.type by hand got undone. */
export function PwFields({ ids, l1, l2 }: { ids: [string, string | null, string]; l1: string; l2?: string }) {
  const [show, setShow] = useState(false);
  const t = show ? 'text' : 'password';
  return (
    <>
      <Fl l={l1} id={ids[0]} t={t} />
      {ids[1] && l2 ? <Fl l={l2} id={ids[1]} t={t} /> : null}
      <label className="pwshow">
        <input type="checkbox" id={ids[2]} checked={show} onChange={(e) => setShow(e.target.checked)} /> แสดงรหัสผ่าน
      </label>
    </>
  );
}

/** fl(l,id,t,ph). `pf` = the Reference's enhance(): prefix <select> injected beside the input. */
export function Fl({
  l,
  id,
  t = 'text',
  ph = '',
  pf,
  dv,
}: {
  l: ReactNode;
  id: string;
  t?: string;
  ph?: string;
  pf?: boolean;
  dv?: string;
}) {
  if (pf) {
    const [p, r] = sp(dv || '');
    return (
      <label className="f">
        {l}
        <div className="pfr">
          <select id={id + 'p'} aria-label="คำนำหน้า" defaultValue={p}>
            <option value="">คำนำหน้า</option>
            {PFD.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <input id={id} type={t} placeholder={ph} defaultValue={r} />
        </div>
      </label>
    );
  }
  return (
    <label className="f">
      {l}
      <input id={id} type={t} placeholder={ph} defaultValue={dv} />
    </label>
  );
}

/** fv(l,id,v,t) — input with value */
export const Fv = ({ l, id, v, t = 'text', pf }: { l: string; id: string; v: string; t?: string; pf?: boolean }) => (
  <Fl l={l} id={id} t={t} dv={v || ''} pf={pf} />
);

export const Ta = ({ l, id, rows = 2, dv }: { l: ReactNode; id: string; rows?: number; dv?: string }) => (
  <label className="f">
    {l}
    <textarea id={id} rows={rows} defaultValue={dv} />
  </label>
);

export const Sl = ({ l, id, o, v }: { l: string; id: string; o: [string, string][]; v: string }) => (
  <label className="f">
    {l}
    <select id={id} defaultValue={v}>
      {o.map(([k, t]) => (
        <option key={k} value={k}>
          {t}
        </option>
      ))}
    </select>
  </label>
);

export function Tbl({ h, children }: { h: string[]; children: ReactNode }) {
  return (
    <div className="sc">
      <table>
        <tbody>
          <tr>
            {h.map((t, i) => (
              <th key={i}>{t}</th>
            ))}
          </tr>
          {children}
        </tbody>
      </table>
    </div>
  );
}

export const Li = ({ t, sb, c, d }: { t: ReactNode; sb: ReactNode; c: ReactNode; d: ReactNode }) => (
  <details className="li">
    <summary>
      <span>
        <b>{t}</b>
        <small>{sb}</small>
      </span>
      {c}
    </summary>
    <div className="dd">{d}</div>
  </details>
);

export const Dv = ({ l, v }: { l: string; v: string }) => (
  <div className="dt">
    <small>{l}</small>
    {v || '-'}
  </div>
);

export function ChipD({ E, p, si }: { E: Engine; p: Patient; si: { c: string; part?: [number, number] } }) {
  const d = E.chipDData(p, si);
  if ('part' in d && d.part)
    return (
      <span className="chip pp">
        {'วันนี้: '}
        {d.part.map((x, i) => (
          <Fragment key={i}>
            {i ? ' · ' : ''}
            <b className={x.cls}>{x.t}</b>
          </Fragment>
        ))}
      </span>
    );
  const z = d as { cls: string; t: string };
  return <span className={'chip ' + z.cls}>{z.t}</span>;
}

export function ChipL({ E, p, si }: { E: Engine; p: Patient; si: { c: string; part?: [number, number] } }) {
  const d = E.chipLData(p);
  if (!d) return <ChipD E={E} p={p} si={si} />;
  return (
    <span className="rch">
      <b className="rl2">{d.rl2}</b>
      <span className="rr">
        {d.chips.map((c, i) => (
          <span key={i} className={'chip ' + c.cls}>
            {c.t}
          </span>
        ))}
      </span>
    </span>
  );
}

/** Reference msg(): black toast appended to <body>, removed after 2.5 s. */
export function msg(t: string) {
  const d = document.createElement('div');
  d.className = 'toast';
  d.textContent = t;
  document.body.append(d);
  setTimeout(() => d.remove(), 2500);
}

export const $v = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value ?? '';
/** fn(id): prefix select + trimmed name */
export const fn = (id: string) => {
  const s = document.getElementById(id + 'p') as HTMLSelectElement | null;
  return (s ? s.value : '') + $v(id).trim();
};
