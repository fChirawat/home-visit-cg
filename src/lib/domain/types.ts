// Reference-shaped in-memory "world" (the engine operates on these, exactly like the prototype's globals).

export type FieldKind = 'text' | 'num' | 'check' | 'photo' | 'one' | 'many' | 'gps' | 'sign';
/** Score scale for a num field (owner request, IN HOME SSS): whole numbers mn..mx; bd = [from, to, meaning]. */
export type Score = { mn: number; mx: number; bd: [number, number, string][] };
/** sub: a main item made of several sub-fields (owner request, IN HOME SSS); its own k is then ignored. */
/** cb: a computed sub-field (owner: BMI from the weight / height sub-fields of the same item, by sub index) */
export type Calc = { k: 'bmi'; w: number; h: number };
/** sh: a sub-field shown only when sibling sub-field `i` has the answer `v` (owner: "ถ้ามี จะให้กรอก…") */
export type ShowIf = { i: number; v: string };
/** rw: a count field that opens one row per person — "which disease" (typed) + "who" (chosen from rw) (owner, ข้อ 4) */
export type Field = {
  l: string;
  k: FieldKind;
  rq: 0 | 1;
  u?: string;
  o?: string[];
  sc?: Score;
  sub?: Field[];
  cb?: Calc;
  sh?: ShowIf;
  rw?: string[];
  /** the two boxes of each row: typed-box hint, choice hint (default เป็นโรคอะไร / เลือกคนในบ้าน) */
  rh?: [string, string];
  /** owner (IN HOME SSS): a sub-field shown on the same line as the sub-field before it */
  ln?: 0 | 1;
};
export type Round = 'ช' | 'ก' | 'ย';

/** Topic: `d` maps month offset (relative to today's month) -> day numbers. */
export type Topic = { id?: string; n: string; s: string; f: Field[]; d: Record<number, number[]> };

export type Patient = {
  uid?: string;
  id: string; // code 'PT001'
  n: string;
  ph: string;
  ad: string;
  age: string;
  sex: string;
  cid: string;
  grp: string;
  dz: string;
  rn: string;
  rr: string;
  rp: string;
  d: string; // symptom
  // owner-requested (migration 0012, PDF header): house number, หมู่, village name, caregiver's age — only when set
  hn?: string;
  mo?: string;
  vl?: string;
  ra?: string;
  /** owner request: house position picked on the map, "lat, lng" (migration 0013) */
  lc?: string;
  g: string; // 'CG6911001' | 'HOSP' | ''
  tk: Topic[];
  asAt?: string; // owner-requested CG notification: when the current CG was assigned (ISO), if known
  scAt?: string; // owner-requested CG notification: when its topics (appointments) last changed (ISO), if known
};

export type Answer = { t: string; l: string; k: FieldKind | string; v: string; path?: string; url?: string };

export type Visit = {
  id: string;
  p: string; // patient code
  g: string; // CG code | 'HOSP'
  d: string; // 'D MMM YYYY · HH:mm'
  s: string;
  bp: string;
  hr: string;
  tp: string;
  sy: string;
  ac: string;
  nt: string;
  ev: number;
  cm: string;
  r?: Answer[];
  /** app-only: ISO timestamp of the visit (sorting / unread state of the notification bell) */
  at?: string;
  /** owner request: recorded late (after a missed-round report) — its round and when it was sent (ISO) */
  lt?: 1;
  c?: string;
  sa?: string;
};

/** owner request: why a scheduled round was not visited (day 'YYYY-MM-DD', round c) */
export type Miss = { id: string; p: string; day: string; c: string; why: string; nt: string; gps: string; g: string; by: string; at: string };
/** owner request: a round unlocked by the รพ.สต. past the 3 days (st: pending | approved | denied) */
export type Unlock = {
  id: string;
  p: string;
  day: string;
  c: string;
  st: 'pending' | 'approved' | 'denied';
  by: string; // who asked (name), '' when the รพ.สต. unlocked by itself
  at: string; // asked at (ISO), or decided at when unlocked directly
  nt: string; // note of a refusal
  dat?: string; // decided at (ISO)
  until?: string; // open until (ISO)
};

export type Cg = { uid?: string; c: string; n: string; e: string; ph?: string /* app-only: owner-requested phone */ };
export type Facility = { uid?: string; n: string; c: string; e: string; s: string };

export type Role = 'admin' | 'hosp' | 'cg';

export type Today = { TY: number; TM: number; TD: number };

/** Serializable snapshot sent from the server to the client page. */
export type World = {
  today: Today;
  role: Role;
  me: string; // CG code for cg, facility code for hosp, '' for admin
  meName: string; // display name of the signed-in profile
  hospName: string; // facility name (cn('HOSP'))
  photos?: string[]; // owner request: banner photo names of the facility (shown via /api/photo/<name>)
  PT: Patient[];
  V: Visit[];
  CGS: Cg[];
  AC: Facility[];
  nextCgCode: string;
  demo: boolean;
  /** app-only: visit ids this user already read in the bell (stored server-side, same on every device) */
  readIds?: string[];
  /** cg only (owner-requested): patients recently taken away from this CG — id, patient name, new caretaker, ISO time */
  RL?: { id: string; n: string; to: string; at: string }[];
  /** owner request: missed-round reports and unlocks of the patients in PT */
  MR?: Miss[];
  UL?: Unlock[];
};
