-- 0008_cg_notifications.sql — plain PostgreSQL (portable).
-- Owner-requested CG notifications:
--  * patients.assigned_at — when the current CG was assigned (set by the app when the caretaker changes to a
--    different CG); the CG's bell shows "ได้รับมอบหมายให้ดูแล" for it.
--  * notification_keys — read state of bell items that are not visits (keys like 'as:<patient>:<ms>' for an
--    assignment, 'td:YYYY-MM-DD' for "today's appointments"). Visits keep using notification_reads.
alter table patients add column if not exists assigned_at timestamptz;

create table if not exists notification_keys (
  profile_id uuid not null references profiles(id) on delete cascade,
  key text not null check (length(key) between 1 and 64),
  read_at timestamptz not null default now(),
  primary key (profile_id, key)
);
