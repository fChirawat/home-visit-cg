-- 0014_missed_visits.sql — plain PostgreSQL (portable).
-- Owner request (2026-12-15): rounds that were not visited.
--  * missed_reports — the CG (or the รพ.สต. for patients it looks after itself) tells why a scheduled round was not
--    visited: one row per patient / day / round. Allowed for today's next round, or for a past day within 3 days
--    (later only after the รพ.สต. unlocked it). After a report, a past round may still be recorded late.
--  * visit_unlocks — a CG asks the รพ.สต. to unlock a round past the 3 days (status pending), the รพ.สต. allows
--    (approved, open until `until` = 1 day) or refuses (denied, optional note); the รพ.สต. may also unlock directly.
--  * visits.late — a visit recorded late (after a report): visited_at = the time the CG says it was visited,
--    created_at = when it was sent.
-- Safe to run again (if not exists).
create table if not exists missed_reports (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references patients(id) on delete cascade,
  day date not null,
  round text not null check (round in ('ช','ก','ย')),
  reason text not null check (length(reason) between 1 and 200),
  note text not null default '' check (length(note) <= 500),
  gps text not null default '' check (length(gps) <= 60),
  reported_by uuid references profiles(id) on delete set null,
  reported_by_type text not null check (reported_by_type in ('cg','hosp')),
  created_at timestamptz not null default now(),
  unique (patient_id, day, round)
);
create index if not exists missed_reports_patient on missed_reports (patient_id, day);

create table if not exists visit_unlocks (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references patients(id) on delete cascade,
  day date not null,
  round text not null check (round in ('ช','ก','ย')),
  status text not null default 'pending' check (status in ('pending','approved','denied')),
  requested_by uuid references profiles(id) on delete set null,
  requested_at timestamptz,
  note text not null default '' check (length(note) <= 500),
  decided_by uuid references profiles(id) on delete set null,
  decided_at timestamptz,
  until timestamptz,
  created_at timestamptz not null default now(),
  unique (patient_id, day, round)
);
create index if not exists visit_unlocks_patient on visit_unlocks (patient_id, day);

alter table visits add column if not exists late boolean not null default false;
