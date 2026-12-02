-- 0007_profile_phone.sql — plain PostgreSQL (portable).
-- Owner-requested: phone number on accounts (used for CG accounts; '' = not given).
-- Existing RLS already covers it: hosp may update CG profiles of its own facility (prof_hosp_cg in 0002).
alter table profiles add column phone text not null default '';
