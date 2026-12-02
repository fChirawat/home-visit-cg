-- 0005_notification_reads.sql — plain PostgreSQL (portable).
-- Owner-requested notification bell: which visits each user has already seen in the bell, so the unread
-- state is the same on every device. One row per (user, visit); deleting either removes the row.
create table notification_reads (
  profile_id uuid not null references profiles(id) on delete cascade,
  visit_id uuid not null references visits(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (profile_id, visit_id)
);
