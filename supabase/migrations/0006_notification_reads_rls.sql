-- 0006_notification_reads_rls.sql — Supabase-only (skip on plain PostgreSQL; the server action checks the same).
-- Each user reads/writes only their own rows, and may only mark visits they are allowed to see
-- (the EXISTS runs under the caller's RLS on `visits`). Realtime: another device of the same user
-- reloads when something is marked read, so the badge clears everywhere.
alter table notification_reads enable row level security;
create policy nr_own_read on notification_reads for select to authenticated using (profile_id = auth.uid());
create policy nr_own_insert on notification_reads for insert to authenticated
  with check (profile_id = auth.uid() and exists (select 1 from visits v where v.id = visit_id));
alter publication supabase_realtime add table notification_reads;
