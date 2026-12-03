-- 0009_cg_notifications_rls.sql — Supabase-only (skip on plain PostgreSQL; the server action checks the same).
-- Each user reads/writes only their own notification_keys rows. Realtime: another device of the same user
-- reloads when something is marked read, so the badge clears everywhere.
alter table notification_keys enable row level security;
create policy nk_own_read on notification_keys for select to authenticated using (profile_id = auth.uid());
create policy nk_own_insert on notification_keys for insert to authenticated with check (profile_id = auth.uid());
alter publication supabase_realtime add table notification_keys;
