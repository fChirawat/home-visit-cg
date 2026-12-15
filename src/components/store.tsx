'use client';
// The Reference's mutable UI globals + render(), kept in one store that lives in the role layout so it
// survives client-side route changes exactly like the prototype's globals survive go().
import { createContext, useContext, useRef, useSyncExternalStore } from 'react';
import type { Field } from '@/lib/domain/types';
import type { DecideOv, MissOv } from './missed';

export type PMState = {
  id: string; // patient code
  ti: number;
  topicId?: string;
  name: string;
  other: string;
  s: string;
  d: Record<number, number[]>;
  f: Field[];
  fx: 0 | 1;
  step: number;
  dm: 'all' | 'wk' | 'cus';
  wd: number[];
  adv: 0 | 1;
};

export type Ov =
  | null
  | { k: 'cf'; title: string; body: React.ReactNode; label: string; run: () => void | Promise<void>; one?: boolean /* no ยกเลิก (info dialog) */ }
  | { k: 'cm'; id: string; sel: string | null; q?: string }
  | { k: 'hpop' }
  | { k: 'ppop' }
  | MissOv // owner request: แจ้งไม่ได้ตรวจ
  | DecideOv; // owner request: the รพ.สต. answers an unlock request

export type Snap = {
  R: string;
  pg: string;
  x: string | null;
  MI: number;
  HM: number;
  HD: number;
  SDD: number;
  HSD: number;
  HFC: string;
  HFP: string;
  HFCs?: string[];
  HFPs?: string[];
  TS: number;
  PK: string;
  url: string;
};

export type G = {
  MI: number;
  HM: number;
  HD: number;
  SDD: number;
  HSD: number;
  HFC: string;
  HFP: string;
  HFCs: string[]; // owner-requested multi-select calendar filters (CG / patients)
  HFPs: string[];
  HFM: '' | 'c' | 'p'; // owner: the filter panel first asks "CG or ผู้ป่วย", then lists only that kind
  HFQ: string;
  AQ: string;
  APQ: string; // owner: name typed on มอบหมายงาน step 1 (เลือกผู้ป่วย) // owner: name typed on มอบหมายงาน step 2 (เลือกผู้ดูแล) // owner: name typed in the calendar filter list
  HFO: boolean;
  MF: string; // owner request: calendar summary filter of past days ('' | 'ok' | 'mp' | 'mx' | 'mr')
  PK: string;
  TS: number;
  STEP: number;
  SD: string;
  selP: string[];
  selC: string | null;
  F: { q: string; s: string; c?: string }; // c: owner-requested caretaker filter on ข้อมูลผู้ป่วย ('' | 'y' | 'n')
  ED: { i?: number; s?: number };
  PM: PMState | null;
  PV: { id: string; pg: string; c: string } | null;
  ov: Ov;
  NH: Snap[];
  restoring: boolean;
};

export const initialG = (): G => ({
  MI: 0,
  HM: 0,
  HD: 0,
  SDD: 0,
  HSD: 0,
  HFC: '',
  HFP: '',
  HFCs: [],
  HFPs: [],
  HFM: '',
  HFQ: '',
  AQ: '',
  APQ: '',
  HFO: false,
  MF: '',
  PK: '',
  TS: 0,
  STEP: 1,
  SD: '',
  selP: [],
  selC: null,
  F: { q: '', s: '' },
  ED: {},
  PM: null,
  PV: null,
  ov: null,
  NH: [],
  restoring: false,
});

class Store {
  g: G = initialG();
  v = 0;
  ls = new Set<() => void>();
  render = () => {
    this.v++;
    this.ls.forEach((l) => l());
  };
  sub = (l: () => void) => {
    this.ls.add(l);
    return () => this.ls.delete(l);
  };
}

/**
 * A React context whose identity is shared through globalThis. In `next dev`, compiling several routes at
 * once can load a second instance of a client module during SSR; a plain module-level createContext() would
 * then give the layout's Provider and the page's consumer two different contexts (value null → crash).
 */
export function sharedContext<T>(key: string): React.Context<T | null> {
  const g = globalThis as unknown as Record<string, React.Context<T | null> | undefined>;
  return (g[key] ??= createContext<T | null>(null));
}

const Ctx = sharedContext<Store>('__hvcg_store_ctx');

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const ref = useRef<Store | null>(null);
  if (!ref.current) ref.current = new Store();
  return <Ctx.Provider value={ref.current}>{children}</Ctx.Provider>;
}

/** Returns the mutable globals and render(); re-renders the caller whenever render() is called. */
export function useG(): [G, () => void] {
  const s = useContext(Ctx)!;
  useSyncExternalStore(
    s.sub,
    () => s.v,
    () => s.v,
  );
  return [s.g, s.render];
}
