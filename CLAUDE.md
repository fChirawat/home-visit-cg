# CLAUDE.md — ระบบเยี่ยมบ้าน CG อ.เชียงของ (Home-Visit Management System)

> **วิธีใช้ (ภาษาไทย):** วางไฟล์นี้คู่กับ `home-visit-cg.html` ในโฟลเดอร์เปล่า แล้วรันคำสั่งเดียว:
>
> ```bash
> claude -p "ทำตาม CLAUDE.md ทั้งหมดตั้งแต่ Phase 0 ถึง Phase 9 ให้เสร็จในครั้งเดียว ห้ามถามกลับ แล้วรายงานผลเป็นภาษาไทย" --dangerously-skip-permissions --max-turns 1000
> ```
>
> (ควรรันในโฟลเดอร์/คอนเทนเนอร์เฉพาะ เพราะใช้ `--dangerously-skip-permissions`) — ไฟล์นี้เขียนให้ Claude Code อ่านเป็นภาษาอังกฤษ ส่วนข้อความหน้าจอทั้งหมดเป็นภาษาไทยและต้อง **เหมือนต้นแบบทุกตัวอักษร**

---

## 0. Mission and non-negotiables

Rebuild the single-file HTML prototype **`home-visit-cg.html` (the "Reference")** as a production web app with **Next.js + Supabase** (Postgres now; the data layer must be portable to a self-hosted PostgreSQL later).

**The result must be an exact functional and visual copy of the Reference. Nothing may be dropped, renamed, reworded, restyled, reordered or "improved".** The Reference is the single source of truth. Where this document and the Reference disagree, **the Reference wins**, except for the explicit list in §14 (Intentional deviations) — and only those.

Hard rules:
1. **No scope creep.** Do not add features, pages, libraries for UI, animations, dark mode, i18n, analytics, or "nice to have" items. Do not remove or simplify anything.
2. **No questions.** This is a one-shot unattended run. Every decision you might need is made in this file. If something is genuinely undefined, choose the option that is closest to the Reference, write the decision into `DECISIONS.md`, and continue.
3. **Never claim something works unless you ran it.** Every claim in the final report must be backed by a command you ran and its output (§12).
4. **Never modify `home-visit-cg.html`.** Copy it to `reference/prototype.html` and treat both as read-only.
5. **All UI text is Thai and must be byte-identical to the Reference** (labels, placeholders, toasts, dialog titles, empty states, chips, button captions, punctuation, spacing, ellipsis, `*` markers, middle dots `·`, arrows `‹ ›`, `→`, `—`).
6. The Reference's quirks that are not listed in §14 are **features**. Keep them.
7. Work in small verified phases, commit after each phase (`git init` in Phase 0). Never leave the repo in a non-building state.

---

## 1. Folder layout (create exactly this)

```
/                          (repo root = the folder containing this CLAUDE.md)
├─ CLAUDE.md               (this file, untouched)
├─ home-visit-cg.html      (Reference, untouched)
├─ reference/prototype.html            (copy of the Reference; read-only)
├─ reference/extract/                  (generated JSON dumps, §11)
├─ DECISIONS.md            (every judgement call, one line each)
├─ PARITY.md               (checklist generated in Phase 1, ticked off in later phases)
├─ package.json  pnpm-lock.yaml  tsconfig.json  next.config.mjs  .eslintrc.json  .gitignore  .env.example
├─ src/
│  ├─ app/                 (Next.js App Router; routes in §6)
│  ├─ components/          (React ports of the Reference's render helpers and pages)
│  ├─ lib/
│  │  ├─ domain/           (pure TS: dates, schedule, status, rules — no I/O)
│  │  ├─ data/             (repository interfaces + adapters: supabase, memory, postgres-stub)
│  │  ├─ auth/             (AuthProvider interface + supabase adapter + memory adapter)
│  │  └─ format/           (Thai/Buddhist-era formatting, strings)
│  └─ styles/globals.css   (the Reference's CSS, verbatim — §3)
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/0001_init.sql  0002_rls.sql  0003_storage.sql
│  └─ seed.sql             (generated from reference/extract, §11)
├─ tests/
│  ├─ unit/                (vitest)
│  ├─ e2e/                 (playwright: flows)
│  └─ parity/              (playwright: Reference vs App comparison)
└─ scripts/
   ├─ extract-reference.mjs  (dumps data from the Reference, §11)
   ├─ gen-seed.mjs           (writes supabase/seed.sql + src/lib/data/seed.ts)
   └─ verify.sh              (runs everything, §12)
```

---

## 2. Tech stack (fixed — do not substitute)

- **Node 20+, pnpm**, **Next.js 15 (App Router) + React 19 + TypeScript (strict)**.
- **No CSS framework, no component library.** Port the Reference's CSS **verbatim** (§3). Use plain React + the same class names.
- **Supabase**: Auth (email+password), Postgres, Storage (private bucket `visit-files`), RLS enabled on every table. Use `@supabase/supabase-js` + `@supabase/ssr`.
- **Portability to plain PostgreSQL (later)**: *all* data access goes through repository interfaces in `src/lib/data/` (`PatientRepo`, `TopicRepo`, `VisitRepo`, `ProfileRepo`, `FacilityRepo`, `FileStore`). Components and server actions never import `@supabase/supabase-js` directly. Provide adapters: `supabase` (default in production), `memory` (seeded in-process; used by tests/parity and when `DATA_BACKEND=memory`), and `postgres` (a documented stub that throws `NotImplemented` with TODOs — no work needed now). SQL migrations must be **plain PostgreSQL** (no Supabase-only objects except `auth.users` references and RLS helper functions isolated in `0002_rls.sql`).
- **Testing**: `vitest` (unit), `@playwright/test` (e2e + parity), `pixelmatch` + `pngjs` for screenshots.
- **Fonts**: Noto Sans Thai weights 400/500/700 via `next/font/google` (`Noto_Sans_Thai`, `subsets:['thai','latin']`), applied so that `font-family` resolves exactly like the Reference (`'Noto Sans Thai',system-ui,sans-serif`). If fonts cannot be downloaded in the sandbox, fall back to the CSS stack silently (do not fail the build — use `display:'swap'` and `fallback`).
- **Env vars** (`.env.example`, all documented):
  `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server only), `DATA_BACKEND=supabase|memory` (default `supabase`; tests force `memory`), `NEXT_PUBLIC_DEMO_MODE=true|false` (§14), `APP_FIXED_TODAY=YYYY-MM-DD` (optional; freezes "today" for demos/tests), `APP_TZ=Asia/Bangkok`, `CG_CODE_PREFIX` (optional override, e.g. `6911`).

---

## 3. Visual system — port the Reference CSS verbatim

1. Extract the entire `<style>…</style>` content of the Reference into `src/styles/globals.css` **without editing selectors, values, media queries or order** (including all later "override" blocks appended near the end — order matters). Import it once in `src/app/layout.tsx`.
2. Keep `<html lang="th">`, `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`, `<title>ระบบเยี่ยมบ้าน CG อ.เชียงของ</title>`, and `color-scheme: light` (forced light theme; **no dark mode, ever**).
3. Design tokens (must exist exactly in `:root`): `--bg:#f7f7f7; --cd:#F6F4EF; --bd:#d9d5cb; --tx:#000000; --mu:#38524c; --tl:#087e8b; --tn:#e5f2ee; --th:#EDEAE2;` plus `padding-top/bottom: env(safe-area-inset-*)`. Body font-size is `var(--fs,17px)`, line-height `1.6`.
4. Layout skeleton must match: `.app` (grid `232px 1fr`, collapses to 1 column at `max-width:800px`), `aside.sb` (logo, `.role`, `nav`, `.out`), `main` → `.top` (page label, font-size buttons `ก / ก+ / ก++`, role/user name) + `.body` + footer note `<p class="ex">ข้อมูลตัวอย่างสำหรับการออกแบบ</p>` (§14).
5. Login screen: `.lg` spans both grid columns (`grid-column:1/-1;width:100%`), `max-width:420px`, centred. (This is the Reference's final behaviour.)
6. Font-size buttons call `document.body.style.setProperty('--fs', n+'px')` with `17 / 20 / 23`.
7. Keep every class name used by the Reference (`.card .hd .ac .btn .s .chip .w .o .g .wh .pp .rch .rl2 .rr .st .g2 .cgh .lb .rcw .rch .fm .fb .fbh .qf .ql .sg .opt .ckl .stp .tg .on .mod .dlg .nt .ex .dt .tn .li .dd .cal .ccw .hpg .hpc .hpp .hpn .prs .pr .ck .hr .ht .hn .sc .row .sel .sm .pfr .pl2 …`). Use the Reference markup as the template for every component; do not restructure the DOM.
8. Responsive behaviour (≤640px, ≤800px breakpoints, mobile calendar `.hag` agenda vs `.hcal` grid) is part of the CSS — verified in parity tests at widths **390, 768, 1100, 1913**.

---

## 4. Data model (PostgreSQL) — `supabase/migrations/0001_init.sql`

Use these tables (snake_case; add `created_at timestamptz default now()` and `updated_at` where noted). Enumerations are `text` with `check` constraints (portable).

```sql
create table facilities (            -- admin-managed "รพ.สต." accounts (Reference: AC[])
  id uuid primary key default gen_random_uuid(),
  code text unique not null,         -- 'HC001'
  name text not null,                -- 'รพ.สต. บ้านเวียง'
  email text unique not null,
  status text not null default 'เปิดใช้งาน' check (status in ('เปิดใช้งาน','ระงับใช้งาน')),
  created_at timestamptz not null default now()
);

create table profiles (              -- one per auth user
  id uuid primary key,               -- = auth.users.id (FK added in 0002 for Supabase)
  role text not null check (role in ('admin','hosp','cg')),
  facility_id uuid references facilities(id),      -- null for admin
  code text unique,                  -- CG code 'CG6911001' (cg) / facility code (hosp)
  display_name text not null,        -- 'นางสาวสายใจ ใจดี' / 'รพ.สต. บ้านเวียง' / 'ผู้ดูแลระบบ'
  email text unique not null,
  status text not null default 'active',
  created_at timestamptz not null default now()
);

create table patients (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,         -- 'PT001' = 'PT' + lpad(count+1,3,'0')
  facility_id uuid not null references facilities(id),
  name text not null,                -- full name incl. prefix, e.g. 'นางสมพร ใจดี'  (Reference: n)
  phone text not null default '',    -- ph
  address text not null default '',  -- ad
  age text not null default '',      -- age
  sex text not null default '',      -- sex
  citizen_id text not null default '',  -- cid
  level_group text not null default '', -- grp ('1','2','3')
  disease text not null default '',  -- dz  (โรคประจำตัว)
  relative_name text not null default '',   -- rn
  relative_relation text not null default '', -- rr
  relative_phone text not null default '',  -- rp
  symptom text not null default '',  -- d   (อาการ)
  assignee_type text check (assignee_type in ('cg','hosp')),   -- null = ยังไม่มี CG
  assigned_cg_id uuid references profiles(id),                  -- set iff assignee_type='cg'
  created_at timestamptz not null default now(),
  check ((assignee_type='cg') = (assigned_cg_id is not null))
);

create table topics (                -- "หัวข้อในการตรวจ" (Reference: p.tk[])
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references patients(id) on delete cascade,
  position int not null default 0,   -- keeps Reference array order
  name text not null,
  rounds text not null check (rounds ~ '^[ชกย]{1,3}$'),  -- subset of ช(เช้า) ก(กลางวัน) ย(เย็น), kept in ช,ก,ย order
  fields jsonb not null default '[]',-- [{l,k,rq,u?,o?}] k ∈ text|num|check|photo|one|many|gps|sign
  created_at timestamptz not null default now()
);

create table topic_days (            -- real calendar dates (Reference used month-offset arrays 0/1)
  topic_id uuid not null references topics(id) on delete cascade,
  day date not null,
  primary key (topic_id, day)
);

create table visits (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references patients(id) on delete cascade,
  recorded_by_type text not null check (recorded_by_type in ('cg','hosp')),
  recorded_by uuid references profiles(id),      -- the CG, or the hosp staff profile
  visited_at timestamptz not null,               -- shown as 'D MMM YYYY(BE) · HH:mm'
  round text check (round in ('ช','ก','ย')),     -- informational; matching stays ORDER-BASED (§5.4)
  status text not null default 'ตรวจแล้ว',
  answers jsonb,                                  -- [{t,l,k,v}] new topic-driven form
  legacy jsonb,                                   -- {bp,hr,tp,sy,ac,nt,ev} for seed visits that predate answers
  comment text not null default '',               -- cm : รพ.สต. comment on a visit
  created_at timestamptz not null default now()
);
create index on visits (patient_id, visited_at);
create index on topics (patient_id, position);
```

`0002_rls.sql` (Supabase-specific, isolated): enable RLS on every table; helper `auth_role()`/`auth_facility()` as `security definer` functions reading `profiles`; policies:
- `admin`: full access to `facilities`, `profiles` (create/read/update), read-only elsewhere.
- `hosp`: full access to rows of **its own facility** (`patients`, `topics`, `topic_days`, `visits`, CG `profiles`); may insert `visits` only for patients whose `assignee_type='hosp'`; may update `visits.comment`.
- `cg`: `select` only patients where `assigned_cg_id = auth.uid()`, their topics/days/visits; `insert` into `visits` only for such patients with `recorded_by = auth.uid()`; no update/delete anywhere.
`0003_storage.sql`: private bucket `visit-files`; policies mirroring `visits` access (path prefix `{patient_id}/…`).

**Derived, never stored:** a patient's status chips ("รอตรวจ/ตรวจแล้ว", per-round chips, the `sdl` text) are computed (§5.5) exactly like `sinfo/sdl/chipL/chipD`.

---

## 5. Business rules (exhaustive; port the Reference functions of the same names)

Dates: "today" = `APP_FIXED_TODAY` if set else current date in `Asia/Bangkok`. The Reference's sample "today" is **1 ธ.ค. 2569 (2026-12-01)**. Display years are Buddhist Era (`+543`). Month abbreviations `AB = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.']`, full names `MN`, weekday short `DN = ['อา','จ','อ','พ','พฤ','ศ','ส']` (Sunday first), long `DAYF = ['อาทิตย์','จันทร์','อังคาร','พุธ','พฤหัสบดี','ศุกร์','เสาร์']`. Round names `PRN = RN = {ช:'เช้า', ก:'กลางวัน', ย:'เย็น'}`, order always `ช,ก,ย`. `TL(rounds)` = names joined by `', '`. Visit date string = `"D MMM YYYY(BE) · HH:mm"`; list time shown as `"HH:mm น."`.

5.1 **Schedulable days** (`ok(monthOffset, day)`): month offset 0 (current month) allows only days **after today**; offset 1 (next month) allows all days; no other offsets are schedulable. `mon(i)` → `{y,m,n(days),l:"<MN> <BE year>"}`. Calendar months can be browsed (`‹ ก่อนหน้า / ถัดไป ›`, `‹ เดือนก่อน / เดือนถัดไป ›`, `วันนี้`).

5.2 **Topics**: name, rounds (≥1), days set, fields. `sch(p, monthOffset)` → map `day → rounds-string` = union of the rounds of every topic scheduled on that day, in `ช,ก,ย` order. A topic's "N ครั้งต่อวัน (TL)" = `rounds.length`. `tsum(t) = "<name> · <n> ครั้งต่อวัน (<TL>) · <days> วัน"`.

5.3 **Fields (the form builder)** — kinds & labels: `text 'พิมพ์ข้อความ'`, `num 'ตัวเลข'`, `check 'ติ๊กถูก'`, `photo 'ถ่ายรูป'`, `one 'เลือกหนึ่งข้อ'`, `many 'เลือกหลายข้อ'`, `gps 'พิกัดตำแหน่ง'`, `sign 'ลายเซ็นผู้ป่วย'`. Each field `{l:label, k:kind, rq:0|1, u?:unit (num), o?:options[] (one/many)}`. Rules: labels required; `one/many` need ≥2 non-empty options (default `['ตัวเลือก 1','ตัวเลือก 2']` when kind changes to them); `num` validated with `/^-?\d+(\.\d+)?$/` when non-empty; required `check` means *must be ticked*; `many` values joined with `', '`; `photo` stores the chosen file name (production: upload to Storage and store path+name; UI identical), `gps` stores `"lat.toFixed(5), lng.toFixed(5)"` from `navigator.geolocation` (error toast: `ขอตำแหน่งไม่สำเร็จ ตรวจสอบว่าอนุญาตให้เข้าถึงตำแหน่งแล้ว`; unsupported: `อุปกรณ์นี้ไม่รองรับพิกัดตำแหน่ง`), `sign` is a 600×240 canvas (CSS width 100%, height 160px) drawn with pointer events, stored as PNG (Reference: data URL; production: Storage object) with a `ล้างลายเซ็น` button.
`defF(name, sample)` defaults: contains `ความดัน` → two required num fields `ความดันตัวบน`/`ความดันตัวล่าง` (unit `mmHg`); `ชีพจร` → `ชีพจร` (`ครั้ง/นาที`); `อุณหภูมิ` → `อุณหภูมิ` (`°C`); for **seed/sample topics only**, a name containing `ยา` with no fields → one non-required `check` field whose label equals the topic name. Section presets `SECP = ['อื่นๆ','ดูแลการรับประทานยา','ฝึกการทรงตัวและกายภาพ']` start with one empty-or-name-prefilled `text` field (prefilled with the preset name; `อื่นๆ` starts empty). `PRESET = ['วัดความดันโลหิต','วัดชีพจร','วัดอุณหภูมิ','ดูแลการรับประทานยา','ฝึกการทรงตัวและกายภาพ','อื่นๆ']` (button caption for `อื่นๆ` is `เพิ่มหัวข้อใหม่`).

5.4 **Visits ↔ rounds are matched by ORDER.** For a patient and a day, visits (sorted by time string) are mapped to that day's rounds in order: the *i*-th visit completes the *i*-th round. Visits on a day with no schedule appear as an extra row labelled with their time (`HH:mm น.`) and count as done. Do not change this to a round-id join; store `round` only as informational.

5.5 **Status derivation** — port `sinfo(p)`, `sdl(p)`, `chipL(p,si)`, `chipD(p,si)` exactly:
- `sinfo`: if today has *n* rounds and *r* visits with `0<r<n` → `{c:'รอตรวจ', t:'วันนี้ตรวจแล้ว r/n รอบ', part:[r,n]}`; else if any visit today → `{c:'ตรวจแล้ว', t:'วันนี้ตรวจแล้ว'}`; else if today is scheduled → `{c:'รอตรวจ', t:'รอตรวจวันนี้ตอน'+TL(rounds) with ', ' → ' และ '}`; else search up to 24 months ahead for the first schedulable day → `{c:'รอตรวจ', t:'รอตรวจวัน<DAYF>ที่ <d> <MN>'}`; else last visit → `{c:'ตรวจแล้ว', t:'ตรวจล่าสุด <date part>'}`; else `{c:'รอตรวจ', t:'ยังไม่มีนัดตรวจ'}`.
- `sdl(p)`: `'วันนี้'` if visit today or scheduled today; else `"<DAYF>ที่ <d> <AB>"` of next scheduled day; else last visit date part; else `'ยังไม่มีนัด'`.
- `chipL`: if the patient has rounds today → a `.rch` block with a bold line (`ตรวจแล้ววันนี้` when visits ≥ rounds else `รอตรวจวันนี้`) and one chip per round (`ตรวจเช้า/ตรวจกลางวัน/ตรวจเย็น`; class `o` if done else `w`; **yellow when not yet done**). Otherwise falls back to `chipD`.
- `chipD`: partial-day chip `วันนี้: <b class=g>เช้าตรวจแล้ว</b> · <b class=a>เย็นยังไม่ได้ตรวจ</b>`; otherwise chip `"<c> · <sdl>"` with class `wh` for waiting-but-not-today, else `CL[c]`.
- `CL = {'รอตรวจ':'w','ตรวจแล้ว':'o','รอเยี่ยม':'','เปิดใช้งาน':'o','ระงับใช้งาน':'g'}`.

5.6 **Counting is per visit-round ("ครั้ง"), never per person.** Dashboards for รพ.สต. and CG: `รอตรวจวันนี้ (ครั้ง)` = Σ over patients of `max(rounds_today, visits_today) − min(rounds_today? rounds_today : visits_today, visits_today)`; `ตรวจแล้ววันนี้ (ครั้ง)` = Σ `min(rounds_today? rounds_today : visits_today, visits_today)` (`hCnt`). CG sees only own patients; รพ.สต. sees all of its facility. The other tiles keep their person counts (`ผู้ป่วยในความดูแล`, `CG ในหน่วยบริการ`, `ผู้ป่วยที่ได้รับมอบหมาย`).

5.7 **Caretaker model.** Caretaker is either a CG or the รพ.สต. itself (`assignee_type='hosp'`, pseudo-code `HOSP`). Display name for `HOSP` is the facility name (Reference: `รพ.สต. บ้านเวียง`) **without** the `CG: ` prefix; for a CG the prefix `CG: ` is kept (`cl(code)`). Group headings read `CG: <name>`, `รพ.สต. บ้านเวียง`, or `CG: ยังไม่มี`.

5.8 **Permissions.**
- **admin**: only account management of facilities.
- **hosp**: full CRUD on its patients, CG accounts, topics, assignment, comments on visits; may **record visits only for patients whose caretaker is รพ.สต. (`HOSP`)**; for CG-assigned patients it is view-only. When recording it uses the same form as CG; after submit it returns to `หน้าหลัก` (`h`); the nav highlights `หน้าหลัก` while on the record page.
- **cg**: sees **only own patients**; can view patient details/calendar/visit details and **record visit results**; no edit/delete/add-topic/change-caretaker buttons, **no `ตัวอย่างแบบฟอร์ม` button** (the Reference strips them with a regex on the hosp page — implement as explicit permission flags instead, same visible result). CG patient-detail header shows `กลับ` + `บันทึกการเยี่ยม · รอบ<เช้า|กลางวัน|เย็น>` (next un-recorded round of today; hidden when none).

5.9 **Recording rules.**
- **Sequential**: a record button for round *k* of today appears only if all earlier rounds that day are done (`recBtn`: hidden when `a.done`, when month offset ≠ 0, when `a.d !== today`, or when an earlier round is still pending). Past/future days never show it.
- **Form** (`PG['cg.rec']`, shared by hosp): title `บันทึกผลการเยี่ยม`, subtitle `<patient> · รอบ<round> · ช่องที่มี * ต้องกรอก`, back button `กลับ` (CG → `tk`, hosp → `h`; actual behaviour is history-pop with that fallback). Content = for each topic scheduled **today** whose `rounds` contains the current round (if there is no current round: all of today's topics), one bordered fieldset **without legend** containing only that topic's fields (field labels are the only titles). Empty topic → `หัวข้อ “<name>” ยังไม่มีช่องให้กรอก`; no topics at all → `ไม่มีหัวข้อในการตรวจที่ตรงกับรอบนี้`. No "อาการ/หมายเหตุ/กิจกรรมที่ดูแล" fixed fields exist any more.
- **Draft-then-send**: buttons `ส่งผลการเยี่ยม` (disabled until a draft equal to the current values exists) and `บันทึก (ยังไม่ส่ง)`. Saving shows toast `บันทึกร่างแล้ว (ยังไม่ได้ส่ง)` and a note `มีร่างที่บันทึกไว้ (ยังไม่ได้ส่ง)`; any later edit disables send again; hint under buttons: `กด “บันทึก (ยังไม่ส่ง)” ก่อน จึงจะส่งได้ (ถ้าแก้ข้อมูลหลังบันทึก ต้องบันทึกใหม่)` (hidden while send is enabled). Drafts are per-patient, kept in client memory (§14).
- **Send**: validate (required marked with red `*` via `RQ`; invalid wrappers get `aria-invalid=true` with a red outline; toast `กรอกช่องที่มี * ให้ครบ และช่องตัวเลขต้องเป็นตัวเลข`) → confirm dialog `ยืนยันส่งผลการเยี่ยมไหม?` (patient · round, `หัวข้อที่บันทึก N หัวข้อ`, `สถานะจะเปลี่ยนเป็น ตรวจแล้ว`; buttons `ยืนยันส่ง`/`ยกเลิก`) → insert visit (`answers=[{t:topicName,l:label,k:kind,v:value}]`; values: check → `ทำแล้ว`/`ไม่ได้ทำ`, num → `value + ' ' + unit`, empty → `-`), delete draft, toast `ส่งผลการเยี่ยมเรียบร้อย`, navigate (CG → `tk`, hosp → `h`).
- **Visit detail** (`visitView`): header `<patient> <chip>`, `บันทึกโดย <name>` + date; new visits list answers grouped by topic name (`<small>topic</small>` + `<b>label</b>: value`, signature rendered as image); legacy visits render the old block (`สัญญาณชีพ`, `อาการ`, `กิจกรรมที่ดูแล`, `หมายเหตุ`, `หลักฐาน N รายการ` with `รูปที่ i` tiles). รพ.สต. can add/edit a comment (`cm`, toast `บันทึกความคิดเห็นแล้ว`).

5.10 **Assignment wizard** (`hosp.as`, 3 steps, stepper `1 เลือกผู้ป่วย  2 เลือกผู้ดูแล  3 สรุปการเยี่ยมและยืนยัน`):
1. choose ≥1 patients (checkbox rows; right side shows `CG: <name>` / `รพ.สต. บ้านเวียง` / `ยังไม่มี CG`); toast `เลือกผู้ป่วยอย่างน้อย 1 คน`.
2. choose **one** caretaker: first row `รพ.สต. (ดูแลเอง)` (sub-caption `เจ้าหน้าที่ รพ.สต. บันทึกผลเอง`, count `ดูแลอยู่ N คน`) then each CG (`name`, code, `ดูแลอยู่ N คน`); toast `เลือกผู้ดูแล 1 คน`. Summary bar shows `ผู้ป่วย: …` and from step 3 `ผู้ดูแล: …`.
3. per-selected-patient cards: topic list with `แก้ไข`, `เพิ่มหัวข้อ`, month tabs + calendar (`ccal`); button `ยืนยันการมอบหมาย` requires every selected patient to have ≥1 topic with ≥1 day (toast `ผู้ป่วยทุกคนต้องมีหัวข้อการตรวจและวันตรวจอย่างน้อย 1 หัวข้อ`) → dialog `ยืนยันการมอบหมายงานไหม?` (`ผู้ดูแล: <b>…</b>`, per patient `เปลี่ยนผู้ดูแลจาก X เป็น Y` or `มอบหมายให้ Y`, `N หัวข้อการตรวจ`) → apply, toast `มอบหมายงานเรียบร้อยแล้ว`, go to calendar.
Also the patient page card `CG ผู้ดูแล` (label becomes `ผู้ดูแล` for HOSP, shows `รหัส CG: <code>` only for CG) with button `เปลี่ยนผู้ดูแล` / `เลือกผู้ดูแล` opening dialog `เลือกผู้ดูแล` (same list incl. `รพ.สต. (ดูแลเอง)`; live hint `จะเปลี่ยนผู้ดูแลของ … จาก … เป็น …` / `จะมอบหมาย … ให้ …` / `ไม่มีการเปลี่ยนแปลง (ผู้ดูแลคนเดิม)`; confirm button text adapts; toast `บันทึกผู้ดูแลแล้ว`).

5.11 **Add/Edit-topic wizard** (popup `pm*`, 3 steps, progress bar `.stp` + `ขั้นที่ N จาก 3 · <title>`, titles `เลือกหัวข้อ`, `ตั้งวันและเวลา`, `ตรวจสอบแล้วบันทึก`; dialog heading `เพิ่มหัวข้อการตรวจ` / `แก้ไขหัวข้อการตรวจ`):
- **Step 1**: preset buttons (`PRESET`, last = `เพิ่มหัวข้อใหม่`). For measurement presets (วัดความดันโลหิต/วัดชีพจร/วัดอุณหภูมิ) the fields are pre-set and hidden inside a collapsible `ตั้งค่าขั้นสูง · ช่องที่ต้องกรอก (N ช่อง ระบบตั้งให้แล้ว)`. For `SECP` presets the section `ข้อมูลที่ CG ต้องกรอก` + hint `CG จะเห็นช่องเหล่านี้ตอนบันทึกผลการเยี่ยม` (+ ` · ชื่อช่องแรกจะใช้เป็นชื่อหัวข้อ` for `เพิ่มหัวข้อใหม่` unless editing an existing named topic) is shown **open**, with field cards (name input, kind select, `หน่วย` for num, options textarea for one/many, `บังคับกรอก` checkbox, `ลบช่อง`) and button `+ เพิ่มช่องข้อมูล`. **There is no "ชื่อหัวข้อ" text input anywhere**; for `เพิ่มหัวข้อใหม่` the topic name = trimmed label of the first field (when editing an existing custom topic its stored name is kept). `ถัดไป` is disabled until a name exists and (for SECP) ≥1 field. Switching preset on a *new* topic re-seeds fields unless the user already edited them within the same category; editing never wipes fields.
- **Step 2**: round toggles `เช้า / กลางวัน / เย็น`; day mode buttons `ทุกวัน` / `เลือกวันประจำ` (then weekday buttons `อาทิตย์…เสาร์`); a collapsed `ตัวเลือกเพิ่มเติม` with `เลือกวันที่เองในปฏิทิน` which switches to calendar mode (month tabs, weekday header cells are clickable to toggle the whole column, disabled non-schedulable days). Mode is auto-detected when editing (`all` / `wk` / `cus`). Summary line `รวม N วัน` / `ยังไม่ได้เลือกวัน`. Validation toasts: `เลือกช่วงเวลาที่ตรวจอย่างน้อย 1 ช่วง`, `เลือกวันประจำอย่างน้อย 1 วัน`, `เลือกวันที่ต้องตรวจอย่างน้อย 1 วัน`, `ตั้งชื่อช่องให้ครบทุกช่อง (ในตั้งค่าขั้นสูง)`, `ช่องแบบเลือกต้องมีอย่างน้อย 2 ตัวเลือก (ในตั้งค่าขั้นสูง)`, `เพิ่มช่องข้อมูลอย่างน้อย 1 ช่อง`, `ตั้งชื่อช่องก่อน`.
- **Step 3**: card with `ผู้ป่วย`, `สรุป` = `<name> — <ทุกวัน | ทุกวันจันทร์ พุธ | เลือกเอง N วัน> — <เช้าและเย็น | เช้า กลางวัน และเย็น>`, `จำนวนวันที่ตรวจ`, `ช่องที่ CG ต้องกรอก` (labels, ` *` for required). Buttons `ย้อนกลับ` / `บันทึก` (saves immediately; toast `บันทึกหัวข้อแล้ว`; **no extra confirm dialog**).
- Popup scroll position and the page scroll position must be preserved across re-renders (the Reference wraps `render()` for this); clicking inside must never jump to top; the dialog is `max-width:780px; max-height:92vh; overflow:auto`.
- Delete topic: dialog `ยืนยันลบหัวข้อไหม?` (`หัวข้อที่จะลบ` + `tsum`) → toast `ลบหัวข้อแล้ว`.
- `ตัวอย่างแบบฟอร์ม` (hosp patient page, beside `เพิ่มหัวข้อ`): popup `ตัวอย่างแบบฟอร์มบันทึกผล`, subtitle `<patient> · ลองกรอกดูได้ ตัวอย่างนี้ไม่บันทึกข้อมูล`, round toggles (default = first round that has any topic), shows every topic whose `rounds` includes the chosen round (ignores dates), fields fully interactive but never saved; empty round → `ไม่มีหัวข้อที่ตรวจในช่วง<เช้า|กลางวัน|เย็น>`; closes on `ปิด` or page change.

5.12 **Patient CRUD.** Add (`hosp.pta`): `ชื่อ-สกุล *` with a prefix select (`คำนำหน้า`: นาย, นาง, นางสาว, เด็กชาย, เด็กหญิง — the select is injected beside the name input, `enhance()`), `เบอร์โทร *`, `ที่อยู่ *`; toast `กรอกชื่อ-สกุล เบอร์โทร และที่อยู่ให้ครบก่อน`; confirm `ยืนยันเพิ่มผู้ป่วยไหม?`; create with code `PT###`, empty optional fields, no topics, no caretaker, toast `บันทึกผู้ป่วยแล้ว`, go to list. Edit (`hosp.ptd` blocks `1. ข้อมูลผู้ป่วย` with `แก้ไข`): fields from `FL` (`ชื่อ-สกุล, เบอร์โทร, ที่อยู่, อายุ, เพศ, เลขบัตรประชาชน, กลุ่มระดับภาวะ, โรคประจำตัว, ชื่อญาติ, ความสัมพันธ์, เบอร์โทรญาติ`); if nothing changed toast `ไม่มีการเปลี่ยนแปลง`; else dialog `ยืนยันบันทึกการแก้ไขไหม?` listing `label: old → **new**`; toast `บันทึกข้อมูลแล้ว`. Symptom block `2. อาการ`: dialog `ยืนยันบันทึกอาการไหม?` (`อาการเดิม` / `อาการใหม่`), toast `บันทึกอาการแล้ว`. Name splitting uses the prefix list (`sp()`): longest-prefix-first `เด็กหญิง, เด็กชาย, นางสาว, นาง, นาย`.

5.13 **Accounts.** CG add (`hosp.cga`): fields `ชื่อ-นามสกุล` (+ prefix select), `อีเมล`; toasts `กรอกชื่อและอีเมลก่อน`, `เลือกคำนำหน้าก่อน`; code = `CG` + `yy(BE)` + `mm` + `nnn` where `nnn = existing CG count + 1` (Reference hard-codes `CG6911`; use `CG_CODE_PREFIX` env if set, else derive from today); hint `รหัสถัดไป: CG6911004 (CG + ปี พ.ศ. 2 หลัก + เดือน + ลำดับ 3 หลัก) ระบบจะส่งอีเมลให้ CG ตั้งรหัสผ่านเอง`; confirm `ยืนยันสร้างบัญชี CG ไหม?`; production: create the Supabase Auth user via invite email (password-set link); toast `สร้างบัญชี <code> และส่งอีเมลให้ตั้งรหัสผ่าน`. Admin add facility (`admin.aa`): `ชื่อหน่วยบริการ`, `รหัสหน่วยบริการ`, `อีเมล (ใช้เป็นชื่อผู้ใช้งาน)`, `รหัสผ่านเริ่มต้น`, note `บัญชี รพ.สต. เป็นข้อมูลตายตัว สร้างแล้วแก้ไขไม่ได้ ตรวจสอบก่อนบันทึก`; toasts `กรอกชื่อหน่วยและอีเมลก่อน`, `สร้างบัญชีแล้ว`; confirm `ยืนยันสร้างบัญชี รพ.สต. ไหม?` (`หน่วยบริการ`, `อีเมล`, `ข้อมูลบัญชีแก้ไขไม่ได้หลังสร้าง`). Admin home: tiles `บัญชีทั้งหมด`, `เปิดใช้งาน`, filter chips `ทั้งหมด / เปิดใช้งาน / ระงับใช้งาน`, list of facilities with code + status chip.

5.14 **Lists & search.** `ข้อมูลผู้ป่วย` / `งานที่ได้รับมอบหมาย` / `บัญชี CG` use a search box + status filter (`ST = ทั้งหมด / รอตรวจ / ตรวจแล้ว`; `ST2` for pages without `รอเยี่ยม`) implemented by `hit(text,status)` + live re-render of the list (`upd()`), empty state `<p>ไม่พบรายการ</p>`. Filtering status uses the derived `sinfo(p).c`. Patient rows show `ดูแลโดย <name>`/`CG: …` and `chipL`. Clicking a name opens the patient detail page (names carry `role=link tabindex=0` + Enter key support, class `pl2`).

5.15 **Calendar pages** (`hosp.sc`, `cg.sc`, `hosp.rv`): header `ปฏิทิน` / `แตะวันที่เพื่อดูรายการนัดของวันนั้น` (+ `มอบหมายงาน` button for hosp only); month tabs; grid cell shows day number and `x/y งาน` (done/total) or `N งาน`, today highlighted, non-schedule days blank; `ตัวกรอง ›` collapsible panel with `CG` select and `ผู้ป่วย` select (hosp only for CG select; CG sees own patients only); tapping a day opens the day popup (`hPop`: title `วันที่ <d> <MN>`, group `CG: …`, per patient round pills with check marks, `ดูบันทึก` and — for today & next round — `บันทึกผล`); mobile (≤640px) shows an agenda list instead of the grid. Below the grid for hosp: `บันทึกการเยี่ยม <month>` list of visits with `ดูบันทึก`. Per-patient calendar (`pcal`, `ccal`, `ppop`) on the patient page shows rounds ticks (`✓`), `ตรวจแล้ว 1/2 รอบ`, topics per day, and in the popup `ตรวจแล้ว HH:mm น.` / `ยังไม่ได้ตรวจ` rows with `ดูบันทึก` / `บันทึกผล`.

5.16 **Navigation/history.** Reference `go(page,arg)` pushes a history entry; `bk(fallback)` pops it (restoring page, selected item, month offsets `MI/HM`, `HD/HSD` selected days, filters, scroll topic state) and falls back to `fallback`. Implement with Next routes + `router.back()` where history exists, otherwise `router.replace(fallback)`. Nav sidebar items: `admin`: หน้าหลัก · `hosp`: หน้าหลัก, บัญชี CG, ข้อมูลผู้ป่วย, มอบหมายงาน, ปฏิทิน · `cg`: หน้าหลัก, งานที่ได้รับมอบหมาย, ปฏิทิน. Sub-pages highlight a parent via `SUB`: `aa→h ('เพิ่มบัญชี รพ.สต.')`, `cga→cg ('เพิ่มบัญชี CG')`, `pta→pt ('เพิ่มผู้ป่วย')`, `rvd→sc ('รายละเอียดบันทึก')`, `rec→tk ('บันทึกผลการเยี่ยม'; for hosp highlight หน้าหลัก)`, `hd→sc ('รายละเอียดการเยี่ยม')`, `ptd→pt ('รายละเอียดผู้ป่วย'; for cg highlight งานที่ได้รับมอบหมาย)`, `hs→sc`, `rv→sc`. Role card on the sidebar: admin `ผู้ดูแลระบบ`, hosp `หน่วยบริการ / รพ.สต.`, cg `ผู้ดูแลคนไข้ / CG`; top-right name: `ผู้ดูแลระบบ`, `รพ.สต. บ้านเวียง`, `นางสาวสายใจ ใจดี · CG`.

5.17 **Overlays/toasts.** `ovShow/cx` overlay (`#ov`), confirm dialog `cf(title, bodyHtml, confirmLabel, action)` (max-width 480px, buttons `confirm` + `ยกเลิก`), toast `msg(text)` (black pill bottom-centre, auto-hide). Port as one `<Overlay>` + `<Toast>` provider. Modal `role="dialog" aria-modal="true"`.

5.18 **Full list of toast texts used by the Reference** (all must exist verbatim where applicable): `กรอกชื่อ-สกุล เบอร์โทร และที่อยู่ให้ครบก่อน`, `กรอกชื่อหน่วยและอีเมลก่อน`, `กรอกชื่อและอีเมลก่อน`, `กรอกชื่อและเลือกอาการ/โรคก่อน`, `กรอกช่องที่มี * ให้ครบ และช่องตัวเลขต้องเป็นตัวเลข`, `ขอตำแหน่งไม่สำเร็จ ตรวจสอบว่าอนุญาตให้เข้าถึงตำแหน่งแล้ว`, `ช่องแบบเลือกต้องมีอย่างน้อย 2 ตัวเลือก`, `ตั้งชื่อช่องให้ครบทุกช่อง`, `บันทึกข้อมูลแล้ว`, `บันทึกความคิดเห็นแล้ว`, `บันทึกผลการเยี่ยมเรียบร้อยแล้ว`, `บันทึกผู้ดูแลแล้ว`, `บันทึกผู้ป่วยแล้ว`, `บันทึกร่างแล้ว (ยังไม่ได้ส่ง)`, `บันทึกหัวข้อแล้ว`, `บันทึกอาการแล้ว`, `ผู้ป่วยทุกคนต้องมีหัวข้อการตรวจและวันตรวจอย่างน้อย 1 หัวข้อ`, `พิมพ์ชื่อหัวข้อก่อน`, `มอบหมายงานเรียบร้อยแล้ว`, `ลบหัวข้อแล้ว`, `สร้างบัญชีแล้ว`, `ส่งผลการเยี่ยมเรียบร้อย`, `อุปกรณ์นี้ไม่รองรับพิกัดตำแหน่ง`, `เลือกคำนำหน้าก่อน`, `เลือกคำนำหน้าและกรอกชื่อก่อน`, `เลือกช่วงเวลาที่ตรวจอย่างน้อย 1 ช่วง`, `เลือกผู้ดูแล 1 คน`, `เลือกผู้ดูแลก่อน`, `เลือกผู้ป่วยอย่างน้อย 1 คน`, `เลือกวันที่ต้องตรวจอย่างน้อย 1 วัน`, `ไม่มีการเปลี่ยนแปลง`. **Confirm-dialog titles**: `ยืนยันการมอบหมายงานไหม?`, `ยืนยันบันทึกการแก้ไขไหม?`, `ยืนยันบันทึกอาการไหม?`, `ยืนยันลบหัวข้อไหม?`, `ยืนยันสร้างบัญชี CG ไหม?`, `ยืนยันสร้างบัญชี รพ.สต. ไหม?`, `ยืนยันส่งผลการเยี่ยมไหม?`, `ยืนยันเพิ่มผู้ป่วยไหม?`. (The Reference source has a few legacy strings from superseded code paths; **extract the live strings by exercising the UI, not by grepping the file blindly**. `ต้นแบบ: …` strings are prototype-only → §14.)

---

## 6. Routes and pages (App Router) — one route per Reference page key `PG['<role>.<page>']`

All routes live under a role segment; middleware redirects by role. Every page below must render the **same DOM/text as the Reference page of the same key** (use the Reference's template literals as the markup source).

| Route | Reference key | Role | Notes |
|---|---|---|---|
| `/login` | (login screen, `R=null`) | public | §14 |
| `/admin` | `admin.h` | admin | `ภาพรวมบัญชี รพ.สต.` |
| `/admin/accounts/new` | `admin.aa` | admin | `เพิ่มบัญชี รพ.สต.` |
| `/hosp` | `hosp.h` | hosp | `ภาพรวมการเยี่ยมบ้าน` (tiles per §5.6, `นัดเยี่ยมวันนี้` table = `todayH` with columns `ผู้ป่วย รอบ เวลา สถานะ` + action column: `ดูบันทึก` when done; `บันทึกการเยี่ยม` only for next round of HOSP-assigned patients; layout class `g2 cgh`; right card `บันทึกล่าสุด`) |
| `/hosp/cg` | `hosp.cg` | hosp | `บัญชี CG` list + `เพิ่มบัญชี CG` |
| `/hosp/cg/new` | `hosp.cga` | hosp | |
| `/hosp/patients` | `hosp.pt` | hosp | list + search + status filter + `เพิ่มผู้ป่วย` |
| `/hosp/patients/new` | `hosp.pta` | hosp | |
| `/hosp/patients/[code]` | `hosp.ptd` | hosp | blocks: header chips, caretaker card, `1. ข้อมูลผู้ป่วย`, `2. อาการ`, `3. หัวข้อในการตรวจ` (+`ตัวอย่างแบบฟอร์ม`, `เพิ่มหัวข้อ`, topic rows with `แก้ไข`/`ลบ`), patient calendar |
| `/hosp/assign` | `hosp.as` | hosp | §5.10 |
| `/hosp/calendar` | `hosp.sc` (+`hosp.rv`) | hosp | §5.15 |
| `/hosp/visits/[id]` | `hosp.rvd` | hosp | `บันทึกการเยี่ยม` + comment |
| `/hosp/record/[patientCode]` | `hosp.rec` | hosp | only if caretaker = HOSP |
| `/cg` | `cg.h` | cg | `ภาพรวมงานของฉัน`, sub-line `<name> · <today's date>`; tiles `ผู้ป่วยที่ได้รับมอบหมาย`, `รอตรวจวันนี้ (ครั้ง)`, `ตรวจแล้ววันนี้ (ครั้ง)`; cards `นัดเยี่ยมวันนี้` + `บันทึกล่าสุด` |
| `/cg/tasks` | `cg.tk` | cg | `งานที่ได้รับมอบหมาย` / `แตะชื่อผู้ป่วยเพื่อดูรายละเอียด`; rows are buttons `go('ptd')` with `chipL` |
| `/cg/patients/[code]` | `cg.ptd` | cg | hosp page minus edit controls + record button §5.8 |
| `/cg/calendar` | `cg.sc` | cg | |
| `/cg/history` | `cg.hs` | cg | table of own visits (clickable rows → `cg.hd`) |
| `/cg/visits/[id]` | `cg.hd` | cg | `รายละเอียดการเยี่ยม` |
| `/cg/record/[patientCode]` | `cg.rec` | cg | §5.9 |

Header subtitles that contain a literal date in the Reference (`20 พ.ย. 2569`) show **today's date** in the app (§14).

---

## 7. Server layer

- Use Next.js **Server Actions** (or route handlers) for every mutation; each action: (1) resolves the session profile, (2) checks the permission matrix in §5.8 **in code** (RLS is defense in depth, not the only guard), (3) validates input with `zod`, (4) calls a repository, (5) `revalidatePath`.
- Required actions: `createFacility`, `createCg`, `createPatient`, `updatePatient`, `updateSymptom`, `assignCaretaker(patientIds, caretaker)`, `changeCaretaker(patientId, caretaker)`, `upsertTopic(patientId, topic)`, `deleteTopic`, `submitVisit(patientId, answers)` (server recomputes the current round and the sequential rule; rejects out-of-order submissions), `saveVisitComment`, `uploadVisitFile` (photo/signature → Storage, returns path).
- Pure domain logic (`src/lib/domain/*`: `mon, ok, sch, sinfo, sdl, TL, vd, hAppts, hCnt, recSpec, defF, pmName, tsum, nextCgCode, splitPrefix`) is shared by client and server and is **unit-tested against Reference outputs** (§11).

---

## 8. Auth

- Supabase Auth email+password. Login form is the Reference's: `อีเมลหรือรหัส CG` + `รหัสผ่าน` (+ the three role cards in demo mode). A CG may type their **CG code** (e.g. `CG6911001`) instead of email: resolve code → email server-side, then sign in. Wrong credentials: inline error toast `อีเมล/รหัสผ่านไม่ถูกต้อง` (§14 deviation).
- Roles stored in `profiles.role` (never trust client). Middleware protects every route by role prefix; unauthenticated → `/login`; wrong role → own home.
- `AuthProvider` interface (`signIn`, `signOut`, `getSession`, `inviteUser`) with `supabase` and `memory` adapters so the app can move off Supabase Auth later.
- Seed demo users (DEMO_MODE only): admin, `wiang@example.com` (hosp, facility HC001), the 3 CGs (`saijai@example.com`, `aree@example.com`, `mali@example.com`), password `Demo#12345`. Role cards on the login screen sign in as these users with no password typing.

---

## 9. Seed data (exact)

Generate by **extraction**, not by retyping (§11): run the Reference headlessly and dump `AC, CGS, PT, V` to JSON, then convert. The converter must:
- map `PT[].tk[].d` (month-offset arrays, today-relative) to real dates (`offset 0` → current month of the frozen today, `offset 1` → next month);
- map each `V` entry to a `visits` row (parse its `d` string; `bp,hr,tp,sy,ac,nt,ev,cm` → `legacy`+`comment`; visits created by the new form (none in seed) use `answers`);
- map `p.g` → `assignee_type/assigned_cg_id`, `p.s`/`p.t` are **not stored** (derived);
- keep codes `PT001…PT006`, `CG6911001…003`, `HC001/HC002/HC004` (HC003 intentionally absent), facility statuses as in the Reference, sample topics `วัดความดัน ชีพจร อุณหภูมิ` (rounds `ชย`) and `ดูแลการรับประทานยา` (rounds `ช`) with fields from `defF(name,true)`, and the "today also scheduled" rule for PT001–PT004 (day = today is present in offset-0 days).
Seed is applied via `supabase/seed.sql` (Supabase) and `src/lib/data/seed.ts` (memory adapter). Both must be generated from the same JSON by `scripts/gen-seed.mjs`.

---

## 10. Implementation phases (execute in order; commit after each)

**Phase 0 — Bootstrap.** `git init`; copy Reference → `reference/prototype.html`; scaffold Next.js (App Router, TS strict, pnpm), ESLint, Prettier, vitest, playwright (`pnpm exec playwright install chromium`); `.gitignore`, `.env.example`, `DECISIONS.md`. Add scripts: `dev`, `build`, `start`, `lint`, `typecheck`, `test`, `test:e2e`, `test:parity`, `db:seed`, `verify`.

**Phase 1 — Inventory.** Write `scripts/extract-reference.mjs` (Playwright headless against `file://…/reference/prototype.html`) that dumps to `reference/extract/`: `data.json` (`AC, CGS, PT (with tk[].f), V`), `consts.json` (`NAV, ROLE, SUB, PRESET, AB, MN, DN, DAYF, PRN, CL, TD, TM, TY`), `pages/<role>.<page>.txt` (normalized innerText of `.body` for every page with a representative argument), `html/<role>.<page>.html` (outerHTML of `#app`), `functions.txt` (names of all top-level functions/consts in the Reference script). Generate **`PARITY.md`**: one checklist line for **every** `PG[...]` key, every top-level function, every dialog/toast string (§5.18), every CSS class used. Nothing is "done" until ticked with evidence (test name).

**Phase 2 — Foundations.** `globals.css` (verbatim), layout shell (`aside/main/.top/.body`), `Overlay`/`Toast`/`Confirm` providers, `head/btn/chip/chipL/chipD/st/li/tbl/RQ/fl` React components mirroring the Reference helpers, font-size buttons, role/nav config from `consts.json`.

**Phase 3 — Domain + data layer.** `src/lib/domain/*` pure functions with unit tests whose expected values come from running the **Reference functions in the headless browser** (property: for many patient/visit fixtures, TS output === Reference output). Repositories + `memory` adapter + `supabase` adapter + SQL migrations + RLS + seed generation.

**Phase 4 — Auth & shell routing.** Login, middleware, role redirects, demo mode, logout.

**Phase 5 — Admin + Hosp pages** (home, accounts, patients list/add/detail/edit, symptom, topics list, calendar, visit detail/comment, CG accounts).

**Phase 6 — Wizards & forms:** topic wizard (§5.11), field builder, `ตัวอย่างแบบฟอร์ม`, assignment wizard, change-caretaker dialog.

**Phase 7 — CG pages & recording:** home, tasks, patient detail (+ record button), calendar, history, visit detail, record form with all 8 field kinds, draft-then-send, sequential rule, HOSP recording.

**Phase 8 — Parity & e2e.** Implement §11 tests; fix every diff in the **app** (never in the Reference, never by loosening tolerances beyond the stated ones).

**Phase 9 — Hardening & docs.** `README.md` (setup: Supabase project, env, migrations, seed, run; migration guide to self-hosted PostgreSQL: swap adapter, replace Auth, export policies as app-layer checks), `pnpm verify` green, final report (§12).

---

## 11. Verification (this is what makes "exact" provable)

Run with `DATA_BACKEND=memory`, `APP_FIXED_TODAY=2026-12-01`, `NEXT_PUBLIC_DEMO_MODE=true`, `CG_CODE_PREFIX=6911`.

1. **Text parity** (`tests/parity/text.spec.ts`): for every role × page × representative argument, load the Reference page (call `login(role)`, `go(page,arg)` in the `file://` page) and the app route; compare **normalized `innerText`** of the main region (collapse whitespace). Must be identical except documented §14 fields (strip those lines in both before comparing).
2. **DOM-class parity**: compare the set and order of class names of `.body` descendants per page (tolerate React wrapper-free output; no extra wrapper divs inside `.body`).
3. **Visual parity** (`tests/parity/visual.spec.ts`): full-page screenshots at widths **390, 768, 1100, 1913**, `deviceScaleFactor:1`, animations disabled, fonts identical; `pixelmatch` threshold `0.1`, allowed differing pixels **≤ 0.5 %** per image. Save diffs to `tests/parity/__diffs__/`.
4. **Behaviour parity flows** (`tests/e2e/*.spec.ts`), each executed on the Reference *and* the app with identical inputs and identical assertions:
   - login (3 roles) / logout; font-size buttons;
   - add patient (validation toasts, confirm text, resulting row), edit patient (diff dialog), edit symptom;
   - add CG, add facility;
   - topic wizard: measurement preset, `ดูแลการรับประทานยา`, `ฝึกการทรงตัวและกายภาพ`, `เพิ่มหัวข้อใหม่` (first-field → name), `ทุกวัน`, `เลือกวันประจำ`(จันทร์+พุธ ⇒ 17 days for 2026-12 window), calendar mode, summary string, edit existing (mode detection), delete;
   - `ตัวอย่างแบบฟอร์ม` round switching & interactivity;
   - assignment wizard incl. `รพ.สต. (ดูแลเอง)` and the change-caretaker dialog;
   - CG recording: sequential rule, required/numeric validation, draft-then-send gating, all 8 field kinds (use Playwright file chooser, mocked geolocation, canvas drag), resulting visit detail, dashboard counters change (3/5 etc.), redirect targets;
   - HOSP recording for HOSP-assigned patient only, CG patients show no record button for hosp;
   - permissions: CG cannot open another CG's patient; CG pages hide edit/preview buttons; server actions reject forbidden calls (unit tests).
5. **Domain equivalence tests** (`tests/unit`): fixtures → TS vs Reference outputs for `sinfo, sdl, sch, hAppts, hCnt, recSpec, defF, tsum, pmDayTxt, nextCode, vd`.
6. **DB tests**: `pnpm db:test` applies migrations+seed to a local Supabase (`supabase start`) **if Docker is available**; otherwise it prints `SKIPPED (no docker)` and the report must say so. RLS tests: cg/hosp/admin matrices via SQL.
7. **Static checks**: `tsc --noEmit`, `eslint`, `next build` must pass with zero errors.

`scripts/verify.sh` runs 7→1 and exits non-zero on any failure. **Do not weaken, skip or delete tests to get green.** If a parity diff cannot be fixed, list it precisely in the report.

---

## 12. Final report (Thai, printed at the very end of the run)

Print, in Thai: (1) สิ่งที่สร้างเสร็จ (by phase), (2) ผลการรัน `pnpm verify` (paste the real summary lines: counts of passed/failed/skipped for each suite), (3) ตาราง PARITY.md สรุปกี่รายการที่ติ๊กแล้ว/ไม่ผ่าน, (4) ความแตกต่างจากต้นแบบที่ตั้งใจ (§14) และข้อจำกัดที่เจอ, (5) วิธีรัน/ตั้งค่า Supabase (3–6 บรรทัด), (6) สิ่งที่ยังไม่ได้ทดสอบจริง (เช่น DB/Docker, อีเมลเชิญ, ฟอนต์ออนไลน์) — พูดตรงๆ ห้ามอ้างว่าผ่านถ้าไม่ได้รัน.

---

## 13. Migration path to self-hosted PostgreSQL (document in README; no code needed now)

1. Keep SQL in `supabase/migrations` as plain PostgreSQL; extract `0002_rls.sql`/`0003_storage.sql` (Supabase-only).
2. Implement `PostgresAdapter` (`pg` or `drizzle`) for each repository interface; select via `DATA_BACKEND=postgres`.
3. Replace `AuthProvider` (e.g., Auth.js/Lucia with the same `profiles` table + password hash column) and `FileStore` (S3/MinIO/local disk).
4. Move RLS rules into the server-action guards that already exist (§7).
5. Data export: `pg_dump` the `public` schema; `auth.users` → `profiles` mapping notes in README.

---

## 14. Intentional deviations from the Reference (the ONLY allowed ones)

1. **Real authentication & persistence** instead of the in-memory sample (login really validates; data lives in the DB). Wrong-credentials message `อีเมล/รหัสผ่านไม่ถูกต้อง` is new.
2. **`NEXT_PUBLIC_DEMO_MODE=true`**: the login screen renders **exactly** like the Reference (including the paragraph `ต้นแบบนี้ยังไม่ตรวจรหัสผ่านจริง เลือก role ด้านล่างเพื่อทดลองใช้ ข้อมูลทั้งหมดเป็นตัวอย่าง` and the 3 role cards `ผู้ดูแลระบบ / เจ้าหน้าที่ รพ.สต. / ผู้ดูแลคนไข้ (CG)` with their sub-captions) and the footer `ข้อมูลตัวอย่างสำหรับการออกแบบ` stays. With `false`, the paragraph, role cards and footer are removed. Parity tests use `true`.
3. **Today's date** is dynamic (or `APP_FIXED_TODAY`); header sub-lines that hard-code `20 พ.ย. 2569` in the Reference show today's date in the same format (`D MMM YYYY(BE)`).
4. **Evidence files**: photo and signature are really uploaded to Storage (the Reference stores a file name / data URL). The prototype-only toasts `ต้นแบบ: ยังไม่รองรับการอัปโหลด` / `ต้นแบบ: ยังไม่รองรับพิกัด` are dropped.
5. **Drafts** in the record form persist in `sessionStorage` (Reference: memory only).
6. **Email invitation** for new CG/facility accounts is real (Supabase invite) — toast text unchanged.
7. CG code prefix: derived from today unless `CG_CODE_PREFIX` is set (Reference hard-codes `6911`).

Anything else that differs from the Reference is a bug.

---

## 15. Definition of Done

- `pnpm install && pnpm verify` passes from a clean clone (DB suite may be `SKIPPED (no docker)` only).
- Every line in `PARITY.md` is ticked with a test reference, or explicitly listed as a known gap in the final report.
- `pnpm dev` with `DATA_BACKEND=memory NEXT_PUBLIC_DEMO_MODE=true APP_FIXED_TODAY=2026-12-01` shows the same screens as `home-visit-cg.html` for all three roles.
- `README.md`, `.env.example`, `DECISIONS.md` exist and are accurate.
- The final report (§12) is printed in Thai and contains only facts you verified by running commands.
