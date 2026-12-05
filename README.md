# ระบบเยี่ยมบ้าน CG อ.เชียงของ — Home-Visit Management System

Production rebuild of the single-file prototype `home-visit-cg.html` (the **Reference**) with **Next.js 15 (App Router) +
React 19 + TypeScript (strict) + Supabase**. The UI is a 1:1 port of the Reference: same CSS (verbatim), same DOM/class
structure, same Thai texts — proven by automated text / DOM-class / visual parity tests against the Reference itself.

- `CLAUDE.md` — the build specification. `DECISIONS.md` — every judgement call. `PARITY.md` — generated checklist with evidence.
- `home-visit-cg.html`, `reference/prototype.html` — the Reference (read-only).

## Quick start (no database, demo data)

```bash
pnpm install
pnpm build
DATA_BACKEND=memory NEXT_PUBLIC_DEMO_MODE=true APP_FIXED_TODAY=2026-12-01 CG_CODE_PREFIX=6911 pnpm start
# open http://localhost:3000/login and pick a role card
```

On Windows PowerShell set the variables with `$env:DATA_BACKEND='memory'` etc. `pnpm dev` works the same way.
Demo users (memory backend and Supabase seed): `admin@example.com`, `wiang@example.com` (รพ.สต. HC001),
`saijai@example.com` / `aree@example.com` / `mali@example.com` (CG6911001-003), password `Demo#12345`.
A CG may also sign in with the CG code (e.g. `CG6911001`) instead of the e-mail.

## Supabase setup (production backend, `DATA_BACKEND=supabase`)

1. Create a Supabase project (or run locally: `npx supabase start` — needs Docker).
2. Copy `.env.example` to `.env.local` and fill `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY` (server only), `SESSION_SECRET`; keep `DATA_BACKEND=supabase`.
3. Apply migrations in order: `supabase/migrations/0001_init.sql` (plain PostgreSQL schema), `0002_rls.sql`
   (Supabase-only: auth FK + RLS), `0003_storage.sql` (private bucket `visit-files` + policies),
   `0004_realtime.sql` (Supabase-only: publishes table changes so open browsers reload data only when it changes),
   `0005_notification_reads.sql` (plain SQL: notification-bell read state) and `0006_notification_reads_rls.sql` (Supabase-only: its RLS + Realtime), `0007_profile_phone.sql` (plain SQL: CG phone), `0008_cg_notifications.sql` (plain SQL: `patients.assigned_at`, `patients.schedule_changed_at` + `notification_keys`), `0009_cg_notifications_rls.sql` (Supabase-only: its RLS + Realtime), `0010_cg_releases.sql` (plain SQL: "no longer your patient" notices) and `0011_cg_releases_rls.sql` (Supabase-only: its RLS + Realtime).
   Locally: `npx supabase db reset` (also loads the seed). Hosted: `npx supabase db push` or run the files in the SQL editor.
4. Seed demo data: `pnpm db:seed` (local: `supabase db reset`; hosted: set `SUPABASE_DB_URL` to the direct
   connection string → `psql -f supabase/seed.sql`). The seed also creates the demo auth users.
5. Auth → URL configuration: set **Site URL** to your public address and add `<your site>/set-password` to
   **Redirect URLs** — CG invitation / "ส่งลิงก์ตั้งรหัสทางอีเมล" links land there. Supabase's built-in mailer sends only a
   few e-mails per hour and only to real inboxes; for production set a custom SMTP (Auth → Emails → SMTP Settings).
   E-mail templates (Auth → Emails → Templates) are in English by default and can be translated there.
6. `pnpm build && pnpm start`. Set `NEXT_PUBLIC_DEMO_MODE=false` in production (removes the prototype paragraph,
   role cards and the footer note).

### Environment variables

| Variable | Meaning |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase project |
| `SUPABASE_SERVICE_ROLE_KEY` | server only — invitations, CG-code → e-mail lookup, global code counters |
| `DATA_BACKEND` | `supabase` (default) / `memory` (seeded in-process store, tests & demos) / `postgres` (stub) |
| `NEXT_PUBLIC_DEMO_MODE` | `true` = login screen exactly like the Reference (role cards) + footer note |
| `APP_FIXED_TODAY` | optional `YYYY-MM-DD`, freezes "today" |
| `APP_TZ` | time zone for "today" and visit times (default `Asia/Bangkok`) |
| `CG_CODE_PREFIX` | optional `yymm` override for CG codes (e.g. `6911`); default = today's BE year + month |
| `APP_URL` | optional public base URL used in e-mailed set-password links (default = the address the request came from) |
| `SESSION_SECRET` | HMAC secret for the role cookie (and the memory backend's session cookie) |

All of these are read at **runtime** on the server, so one build serves every mode.

## Architecture

```
src/app/            routes: /login, /admin…, /hosp…, /cg… (one route per Reference page key), server actions
src/components/     React ports of the Reference render helpers and pages (App shell, pages, wizard, record form…)
src/lib/domain/     pure TS engine = line-by-line port of the Reference functions (sch, sinfo, sdl, hAppts, hCnt, recSpec…)
src/lib/data/       repository interfaces + adapters: memory, supabase, postgres (stub); world loader (rows → engine)
src/lib/auth/       AuthProvider interface (memory, supabase), session guard, signed role cookie
src/lib/server/     mutations: permission matrix in code + zod validation + repository call
```

- Every mutation is a Server Action (`src/app/actions.ts`) → `src/lib/server/ops.ts` (permission check in code, zod,
  repository) → `revalidatePath`. RLS (0002) is defense in depth.
- Components never import `@supabase/supabase-js`; only `src/lib/data/supabase*.ts` and `src/lib/auth/provider.ts` do.
- The Reference's UI globals (`MI`, `HSD`, `HD`, `STEP`, history stack `NH`, …) live in one client store in the role
  layout, so they survive route changes exactly as in the prototype; `bk()` restores them on back navigation.

## Tests — `pnpm verify`

Runs, in order: `tsc --noEmit`, `eslint`, `next build`, DB tests (`SKIPPED (no docker)` without Docker), unit tests
(vitest), e2e flows and parity (Playwright), then regenerates `PARITY.md`. Tests use `DATA_BACKEND=memory`,
`APP_FIXED_TODAY=2026-12-01`, `NEXT_PUBLIC_DEMO_MODE=true`, `CG_CODE_PREFIX=6911`.

- `tests/parity/text.spec.ts` — normalized `innerText` + class sequence of `.body`, Reference vs App, every page.
- `tests/parity/visual.spec.ts` — full-page screenshots at 390/768/1100/1913, pixelmatch threshold 0.1, ≤ 0.5 %.
- `tests/e2e/*.spec.ts` — behaviour flows executed on the Reference **and** the App with identical inputs/assertions;
  transcripts must be equal.
- `tests/unit/domain.test.ts` — TS engine vs the Reference functions running in Chromium (seed + 40 random fixtures).
- `tests/unit/ops.test.ts` — server permission matrix; `tests/unit/sql.test.ts` — migrations + seed + RLS on PGlite.
- `pnpm extract` regenerates `reference/extract/*` from the Reference; `pnpm gen:seed` regenerates the seeds.
- If Playwright's bundled Chromium is unavailable, point `PW_CHROMIUM` at any Chromium/headless-shell binary.

## Migration to self-hosted PostgreSQL (later)

1. **Schema**: `supabase/migrations/0001_init.sql` is plain PostgreSQL — apply it as is. `0002_rls.sql` and
   `0003_storage.sql` are Supabase-only (auth.users FK, `auth.uid()`, storage) — skip them.
2. **Data layer**: implement `src/lib/data/postgres.ts` (currently a stub throwing `NotImplemented`) for each repository
   interface in `src/lib/data/repos.ts` with `pg` or drizzle; select it with `DATA_BACKEND=postgres`.
3. **Auth**: implement `AuthProvider` (`src/lib/auth/provider.ts`) with Auth.js/Lucia using the same `profiles` table
   plus a password-hash column; `inviteUser` sends your own set-password e-mail.
4. **Files**: implement `FileStore` with S3/MinIO/local disk (paths stay `{patient_id}/…`).
5. **Authorization**: the RLS rules are already enforced in code by `src/lib/server/ops.ts` (every action checks the
   role/facility/assignee); keep those checks as the single guard.
6. **Data export**: `pg_dump --schema=public --data-only` from Supabase. `profiles.id` equals the old `auth.users.id`;
   export `auth.users(id,email)` to recreate the accounts in the new auth system with the same ids.
