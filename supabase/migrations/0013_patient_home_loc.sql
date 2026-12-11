-- 0013_patient_home_loc.sql — plain PostgreSQL (portable).
-- Owner request: the house position of a patient, picked on a map in "1. ข้อมูลผู้ป่วย".
-- Stored as "lat, lng" (5 decimals, like the gps field); '' = not set. Safe to run again. Existing RLS covers it.
alter table patients add column if not exists home_loc text not null default '';
