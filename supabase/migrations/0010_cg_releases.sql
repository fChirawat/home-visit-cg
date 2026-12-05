-- 0010_cg_releases.sql — plain PostgreSQL (portable).
-- Owner-requested CG notification: when a patient is taken away from a CG (moved to another caretaker or left
-- without one), that CG can no longer read the patient, so the notice is kept here: the CG's bell shows
-- "ไม่ต้องดูแลผู้ป่วยนี้แล้ว". Patient code/name and the new caretaker's name are copied (the CG cannot read them).
create table if not exists cg_releases (
  id uuid primary key default gen_random_uuid(),
  cg_id uuid not null references profiles(id) on delete cascade,
  facility_id uuid not null references facilities(id) on delete cascade,
  patient_code text not null,
  patient_name text not null,
  to_name text not null default '', -- '' = no caretaker now
  created_at timestamptz not null default now()
);
create index if not exists cg_releases_cg on cg_releases (cg_id, created_at);
