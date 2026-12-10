-- 0012_patient_extra.sql — plain PostgreSQL (portable).
-- Owner request (PDF header like the paper IN HOME SSS form): house number, หมู่, village name and the
-- caregiver's age in "1. ข้อมูลผู้ป่วย". Safe to run again (if not exists). Existing RLS covers the new columns.
alter table patients add column if not exists house_no text not null default '';
alter table patients add column if not exists moo text not null default '';
alter table patients add column if not exists village text not null default '';
alter table patients add column if not exists caregiver_age text not null default '';
