-- 0004_realtime.sql — Supabase-only (skip on plain PostgreSQL).
-- Publishes row changes to Supabase Realtime so open browsers reload their data only when something changed
-- (src/components/LiveSync.tsx). Realtime enforces the RLS select policies from 0002 per subscriber.
alter publication supabase_realtime add table facilities, profiles, patients, topics, topic_days, visits;
