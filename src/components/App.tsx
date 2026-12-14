'use client';
import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { Engine } from '@/lib/domain/engine';
import type { World } from '@/lib/domain/types';
import { signOutAction } from '@/app/actions';
import { sharedContext, useG, type G, type Snap } from './store';
import { useWorld } from './world';
import { Bell } from './Bell';
import { Btn } from './ui';
import { PAGES } from './pages';
import { PmDialog } from './wizard';
import { PvDialog } from './preview';
import { OvLayer } from './overlays';

export const NAV: Record<string, [string, string][]> = {
  admin: [['h', 'หน้าหลัก']],
  hosp: [
    ['h', 'หน้าหลัก'],
    ['cg', 'บัญชี CG'],
    ['pt', 'ข้อมูลผู้ป่วย'],
    ['as', 'มอบหมายงาน'],
    ['sc', 'ปฏิทิน'],
  ],
  cg: [
    ['h', 'หน้าหลัก'],
    ['tk', 'งานที่ได้รับมอบหมาย'],
    ['sc', 'ปฏิทิน'],
  ],
};
export const SUB: Record<string, [string, string]> = {
  aa: ['h', 'เพิ่มบัญชี รพ.สต.'],
  cga: ['cg', 'เพิ่มบัญชี CG'],
  pta: ['pt', 'เพิ่มผู้ป่วย'],
  rvd: ['sc', 'รายละเอียดบันทึก'],
  rec: ['tk', 'บันทึกผลการเยี่ยม'],
  hd: ['sc', 'รายละเอียดการเยี่ยม'],
  ptd: ['pt', 'รายละเอียดผู้ป่วย'],
  hs: ['sc', 'ปฏิทิน'],
  rv: ['sc', 'ปฏิทิน'],
};

const ROUTES: Record<string, Record<string, (x?: string) => string>> = {
  admin: { h: () => '/admin', aa: () => '/admin/accounts/new' },
  hosp: {
    h: () => '/hosp',
    cg: () => '/hosp/cg',
    cga: () => '/hosp/cg/new',
    pt: () => '/hosp/patients',
    pta: () => '/hosp/patients/new',
    ptd: (x) => `/hosp/patients/${x}`,
    as: () => '/hosp/assign',
    sc: () => '/hosp/calendar',
    rv: () => '/hosp/calendar',
    rvd: (x) => `/hosp/visits/${x}`,
    rec: (x) => `/hosp/record/${x}`,
  },
  cg: {
    h: () => '/cg',
    tk: () => '/cg/tasks',
    ptd: (x) => `/cg/patients/${x}`,
    sc: () => '/cg/calendar',
    hs: () => '/cg/history',
    hd: (x) => `/cg/visits/${x}`,
    rec: (x) => `/cg/record/${x}`,
  },
};
export const routeOf = (R: string, p: string, x?: string | null) => ROUTES[R][p](x ?? undefined);

type AppApi = {
  W: World;
  E: Engine;
  R: World['role'];
  pg: string;
  x: string | null;
  G: G;
  render: () => void;
  go: (p: string, c?: string) => void;
  bk: (f: string) => void;
  refresh: () => void;
  cf: (title: string, body: ReactNode, label: string, run: () => void | Promise<void>, one?: boolean) => void;
  cx: () => void;
};
const Ctx = sharedContext<AppApi>('__hvcg_app_ctx');
export const useApp = () => useContext(Ctx)!;

export function App({ pg, x }: { pg: string; x?: string | null }) {
  const world = useWorld();
  const [G, render] = useG();
  const router = useRouter();
  const E = useMemo(() => new Engine(world), [world]);
  const R = world.role;
  const X = x ?? null;
  const cur = useRef({ pg, x: X });
  cur.current = { pg, x: X };

  const api: AppApi = {
    W: world,
    E,
    R,
    pg,
    x: X,
    G,
    render,
    refresh: () => router.refresh(),
    cx: () => {
      G.ov = null;
      render();
    },
    cf: (title, body, label, run, one) => {
      G.ov = { k: 'cf', title, body, label, run, ...(one ? { one } : {}) };
      render();
    },
    go: (p, c) => {
      const { pg: pg0, x: x0 } = cur.current;
      if (R && pg0) G.NH.push({ R, pg: pg0, x: x0, MI: G.MI, HM: G.HM, HD: G.HD, SDD: G.SDD, HSD: G.HSD, HFC: G.HFC, HFP: G.HFP, HFCs: G.HFCs, HFPs: G.HFPs, TS: G.TS, PK: G.PK, url: location.pathname });
      if (G.NH.length > 30) G.NH.shift();
      G.HSD = 0;
      G.F = { q: '', s: '' };
      G.ED = {};
      G.PM = null;
      G.SDD = 0;
      if (p === 'ptd') {
        G.HM = 0;
        G.HD = 0;
        G.MI = 0;
      }
      const url = routeOf(R, p, c);
      router.push(url);
      render();
    },
    bk: (f) => {
      const s = G.NH[G.NH.length - 1];
      if (s && s.R === R) {
        G.NH.pop();
        restore(G, s);
        G.restoring = true;
        render();
        router.back();
      } else {
        G.F = { q: '', s: '' };
        G.ED = {};
        G.PM = null;
        G.SDD = 0;
        if (f === 'ptd') {
          G.HM = 0;
          G.HD = 0;
          G.MI = 0;
        }
        router.replace(routeOf(R, f));
        render();
      }
    },
  };

  // browser back button behaves like bk(): restore the matching snapshot
  useEffect(() => {
    const on = () => {
      if (G.restoring) {
        G.restoring = false;
        return;
      }
      const s = G.NH[G.NH.length - 1];
      if (s && s.url === location.pathname) {
        G.NH.pop();
        restore(G, s);
        render();
      }
    };
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);

  // The page's server check found the item but the cached world predates it (created elsewhere a moment
  // ago): reload the world once instead of rendering a page whose subject is missing.
  const missing =
    X !== null && (pg === 'ptd' || pg === 'rec' ? !world.PT.some((p) => p.id === X) : pg === 'rvd' || pg === 'hd' ? !world.V.some((v) => v.id === X) : false);
  useEffect(() => {
    if (missing) router.refresh();
  }, [missing, router]);

  // PV closes when the page changes (Reference: render() -> if(PV&&PV.pg!==pg)pvClose())
  if (G.PV && G.PV.pg !== pg) G.PV = null;

  const s = SUB[pg],
    act = s ? (R === 'cg' && s[0] === 'pt' ? 'tk' : R === 'hosp' && pg === 'rec' ? 'h' : s[0]) : pg,
    lab = s ? s[1] : (NAV[R].find((n) => n[0] === pg) || ['', ''])[1];
  const ROLE: Record<string, [string, string]> = {
    admin: ['ผู้ดูแลระบบ', 'ผู้ดูแลระบบ'],
    hosp: ['หน่วยบริการ / รพ.สต.', world.hospName],
    cg: ['ผู้ดูแลคนไข้ / CG', world.meName + ' · CG'],
  };
  const Page = PAGES[R + '.' + pg];
  const setFS = (n: number) => document.body.style.setProperty('--fs', n + 'px');
  const logout = async () => {
    await signOutAction();
    G.NH = [];
    router.replace('/login');
    router.refresh();
  };

  return (
    <Ctx.Provider value={api}>
      <div className="app" id="app">
        <aside className="sb">
          <b className="logo">
            {/* owner request: อบจ.เชียงราย emblem beside the system name */}
            <img data-extra="" src="/logo.png" alt="" width={32} height={32} style={{ verticalAlign: 'middle', marginRight: 8 }} />
            ระบบเยี่ยมบ้าน
          </b>
          <small>อ.เชียงของ จ.เชียงราย</small>
          <div className="role">{ROLE[R][0]}</div>
          <nav>
            {NAV[R].map(([k, l]) => (
              <a
                key={k}
                tabIndex={0}
                className={act === k ? 'on' : ''}
                onClick={() => api.go(k)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') api.go(k);
                }}
              >
                {l}
              </a>
            ))}
          </nav>
          <a className="out" tabIndex={0} onClick={logout}>
            ออกจากระบบ
          </a>
        </aside>
        <main>
          <div className="top">
            <span>{lab}</span>
            <span className="fs" title="ขนาดตัวอักษร">
              <button aria-label="ตัวอักษรปกติ" onClick={() => setFS(17)}>
                ก
              </button>
              <button aria-label="ตัวอักษรใหญ่" onClick={() => setFS(20)}>
                ก+
              </button>
              <button aria-label="ตัวอักษรใหญ่มาก" onClick={() => setFS(23)}>
                ก++
              </button>
            </span>
            <span className="tpr">
              {R !== 'admin' ? <Bell /> : null}
              <b>{ROLE[R][1]}</b>
            </span>
          </div>
          <div className="body">
            {Page && !missing ? <Page /> : null}
            {world.demo ? <p className="ex">ข้อมูลตัวอย่างสำหรับการออกแบบ</p> : null}
          </div>
        </main>
        {G.PM ? <PmDialog /> : null}
      </div>
      <Portal id="ov">
        <OvLayer />
      </Portal>
      {G.PV ? (
        <Portal id="pv">
          <PvDialog />
        </Portal>
      ) : null}
    </Ctx.Provider>
  );
}

function restore(G: G, s: Snap) {
  G.MI = s.MI;
  G.HM = s.HM;
  G.HD = s.HD;
  G.SDD = s.SDD;
  G.HSD = s.HSD;
  G.HFC = s.HFC;
  G.HFP = s.HFP;
  G.HFCs = s.HFCs || [];
  G.HFPs = s.HFPs || [];
  G.HFM = ''; // re-derived from the ticks
  G.TS = s.TS;
  G.PK = s.PK;
  G.ED = {};
  G.PM = null;
  G.F = { q: '', s: '' };
  G.ov = null;
  if (s.HSD && s.pg === 'sc') G.ov = { k: 'hpop' };
  if (s.HD && s.PK && s.pg === 'ptd') G.ov = { k: 'ppop' };
}

/** Renders children into <div id={id}> appended to <body> (Reference: ovShow / pvShow). */
function Portal({ id, children }: { id: string; children: ReactNode }) {
  const el = useRef<HTMLElement | null>(null);
  const [, force] = useState(0);
  useEffect(() => {
    el.current = document.getElementById(id) || Object.assign(document.createElement('div'), { id });
    if (!el.current.parentNode) document.body.append(el.current);
    force(1);
    return () => {
      if (id === 'pv') el.current?.remove();
      el.current = null;
    };
  }, []);
  if (!el.current) return null;
  return createPortal(children, el.current);
}

export { Btn };
