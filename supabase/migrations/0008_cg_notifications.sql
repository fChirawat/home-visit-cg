-- 0008_cg_notifications.sql — plain PostgreSQL (portable).
-- Owner-requested CG notifications:
--  * patients.assigned_at — when the patient was last assigned to its CG (every assignment to a CG, also a
--    repeated one to the same CG); the CG's bell shows "ได้รับมอบหมายให้ดูแล" for it.
--  * patients.schedule_changed_at — when a topic (appointment) of a CG-assigned patient was added, edited or
--    deleted; the CG's bell shows "นัดเยี่ยมมีการเปลี่ยนแปลง" for it.
--  * notification_keys — read state of bell items that are not visits (keys like 'as:<patient>:<ms>' for an
--    assignment, 'sc:<patient>:<ms>' for a schedule change, 'td:YYYY-MM-DD' for "today's appointments").
--    Visits keep using notification_reads.
-- Safe to run again (if not exists).
alter table patients add column if not exists assigned_at timestamptz;
alter table patients add column if not exists schedule_changed_at timestamptz;

create table if not exists notification_keys (
  profile_id uuid not null references profiles(id) on delete cascade,
  key text not null check (length(key) between 1 and 64),
  read_at timestamptz not null default now(),
  primary key (profile_id, key)
);
