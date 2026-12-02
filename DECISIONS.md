# DECISIONS.md — judgement calls (one line each)

- No working `bash` on this Windows host (WSL has no distro), so `pnpm verify` runs `node scripts/verify.mjs`; `scripts/verify.sh` is a thin POSIX wrapper that calls the same script.
- `NEXT_PUBLIC_DEMO_MODE`, `APP_FIXED_TODAY`, `CG_CODE_PREFIX` are read on the server at runtime (dynamic `process.env[...]` access) and passed to client components as props, so one build serves every mode (no build-time inlining).
- Docker daemon is not running on this machine → `pnpm db:test` prints `SKIPPED (no docker)`; Supabase adapter/migrations/RLS are written but not executed against a live database.
- The client keeps the Reference's UI globals (MI, HM, HD, SDD, HSD, HFC, HFP, PK, TS, STEP, selP, selC, NH history) in one React store that lives in the role layout, so they persist across client-side route changes exactly as the Reference's globals persist across `go()`.
- `bk(fallback)`: the app keeps the Reference's `NH` snapshot stack; when a snapshot exists it restores the UI globals and calls `router.back()`, otherwise `router.replace(fallback)`.
- Visit ordering = Reference array order: seed visits get `created_at` descending by array index, new visits are newer → "newest created first" reproduces `V.unshift` order (needed by `V.find`, `V.indexOf`-based behaviour).
- Topic days are stored as real dates; the engine converts them back to month offsets relative to "today" (offset = months between day and today's month), so `sch(p,i)` works for every offset like the Reference's `mkd` proxy.
- Visit route ids are the visit UUIDs (the Reference used array indexes `go('rvd',i)`).
- Patient detail / record routes use the patient code (`PT001`) as in the Reference's `x`.
- Signature values are stored in Storage (`visit-files/{patient_id}/…png`); in the memory backend the FileStore keeps bytes in memory and serves them back as `data:` URLs, so the visit detail renders an `<img>` exactly like the Reference.
- Photo answers keep the chosen file name as the displayed value (Reference behaviour); the uploaded object path is kept alongside in the answer (`path`).
- The final Reference `visitView(v)` (line 458) has no comment card (the comment UI existed only in superseded code), so the visit pages render no comment card either (Reference wins); the `saveVisitComment` server action + RLS still exist for the API (§7).
- `cg.hs` (/cg/history) renders the calendar and `hosp.rv` equals `hosp.sc` — the final Reference reassigns `PG['cg.hs']=()=>PG['cg.sc']()` and `PG['hosp.rv']=()=>PG['hosp.sc']()` (the §6 table's "table of own visits" is superseded; Reference wins).
- The CG-account toast keeps the Reference text `สร้างบัญชี <code> และส่งอีเมลให้ตั้งรหัสผ่าน (ตัวอย่าง)` ("toast text unchanged", §14.6).
- The Reference login has no submit button; the app submits the e-mail/CG-code + password form on Enter (no visible change).
- In the CG patient calendar panel the Reference calls `go('rvd',i)` for CG (page does not exist → error); the app opens the CG visit detail (`hd`) instead.
- Name sorting uses `localeCompare(…, 'th')` (the Reference uses the browser default locale, which is `th-TH` in the parity runs).
- Patient codes (`PT###`) and CG codes count all rows (service-role count) so codes stay unique across facilities; with the seed this equals the Reference's per-array count.
- Visit time = `APP_FIXED_TODAY` (or today) + current wall-clock HH:mm in `APP_TZ` (Reference: `TD/TM/TY` + `new Date().toTimeString()`).
- `supabase/seed.sql` also inserts the demo `auth.users`/`auth.identities` rows (local Supabase convention) so `supabase db reset` yields working demo logins.
- Admin demo user e-mail is `admin@example.com` (not specified in CLAUDE.md).
- Playwright's Chromium 1169 download did not complete in this sandbox; tests ran with the locally cached `chromium_headless_shell-1200` via `PW_CHROMIUM` (both Reference and App use the same binary, so parity is unaffected).
- Without Docker, the SQL (migrations + seed + RLS + storage policies) is additionally executed on PGlite (PostgreSQL WASM) with minimal `auth`/`storage` stubs (`tests/unit/sql.test.ts`); this is not a substitute for `pnpm db:test`.
- JSX text that is a single text node in the Reference is emitted as a single string (Thai glyph shaping differed across split text nodes → visual diffs).
- `next lint` prints a deprecation notice in Next 15.5; kept as `pnpm lint` per §1.
- Font: `next/font/google` cannot be relied on offline; the app links the same Google Fonts stylesheet URL as the Reference in `<head>` (identical font resolution, silent fallback to the CSS stack). Recorded as a deviation from §2's `next/font` wording because it gives byte-identical `font-family` resolution with the Reference.

- **User-requested deviation (2026-12-02):** a loading indicator was added at the owner's request (not in the Reference; CLAUDE.md §0 forbids animations, the owner overrode it). `src/components/LoadingBar.tsx` + `src/styles/loading.css` (separate file; `globals.css` stays verbatim) show a 3px `--tl` bar fixed at the top while Next.js RSC navigations / server actions are in flight (prefetches ignored, 120 ms show delay). Nothing is rendered when idle, so text/DOM/visual parity is unaffected.
