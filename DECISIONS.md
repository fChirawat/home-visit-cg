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
- Font: `next/font/google` cannot be relied on offline; the app links the same Google Fonts stylesheet URL as the Reference in `<head>` (identical font resolution, silent fallback to the CSS stack). Recorded as a deviation from §2's `next/font` wording because it gives byte-identical `font-family` resolution with the Reference.
