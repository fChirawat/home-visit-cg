-- 0002_rls.sql — Supabase-specific (auth.users FK, auth.uid(), RLS). Defense in depth: the same
-- permission matrix is enforced in code by src/lib/server/ops.ts. Skip this file on self-hosted PostgreSQL.

alter table profiles add constraint profiles_id_auth_fk foreign key (id) references auth.users(id) on delete cascade;

-- helpers (security definer: read profiles/patients without recursing into RLS)
create or replace function public.auth_role() returns text language sql stable security definer set search_path = public as
$$ select role from profiles where id = auth.uid() $$;
create or replace function public.auth_facility() returns uuid language sql stable security definer set search_path = public as
$$ select facility_id from profiles where id = auth.uid() $$;
create or replace function public.patient_facility(pid uuid) returns uuid language sql stable security definer set search_path = public as
$$ select facility_id from patients where id = pid $$;
create or replace function public.patient_cg(pid uuid) returns uuid language sql stable security definer set search_path = public as
$$ select assigned_cg_id from patients where id = pid $$;
create or replace function public.patient_assignee(pid uuid) returns text language sql stable security definer set search_path = public as
$$ select assignee_type from patients where id = pid $$;
create or replace function public.topic_patient(tid uuid) returns uuid language sql stable security definer set search_path = public as
$$ select patient_id from topics where id = tid $$;

alter table facilities enable row level security;
alter table profiles enable row level security;
alter table patients enable row level security;
alter table topics enable row level security;
alter table topic_days enable row level security;
alter table visits enable row level security;

-- facilities: admin full access; members read their own facility
create policy fac_admin_all on facilities for all to authenticated using (auth_role() = 'admin') with check (auth_role() = 'admin');
create policy fac_member_read on facilities for select to authenticated using (id = auth_facility());

-- profiles: self read; admin create/read/update; hosp manages CG profiles of its facility; cg reads CG names of its facility
create policy prof_self_read on profiles for select to authenticated using (id = auth.uid());
create policy prof_admin_read on profiles for select to authenticated using (auth_role() = 'admin');
create policy prof_admin_insert on profiles for insert to authenticated with check (auth_role() = 'admin');
create policy prof_admin_update on profiles for update to authenticated using (auth_role() = 'admin') with check (auth_role() = 'admin');
create policy prof_hosp_cg on profiles for all to authenticated
  using (auth_role() = 'hosp' and role = 'cg' and facility_id = auth_facility())
  with check (auth_role() = 'hosp' and role = 'cg' and facility_id = auth_facility());
create policy prof_cg_read on profiles for select to authenticated using (auth_role() = 'cg' and role = 'cg' and facility_id = auth_facility());

-- patients
create policy pt_admin_read on patients for select to authenticated using (auth_role() = 'admin');
create policy pt_hosp_all on patients for all to authenticated
  using (auth_role() = 'hosp' and facility_id = auth_facility())
  with check (auth_role() = 'hosp' and facility_id = auth_facility());
create policy pt_cg_read on patients for select to authenticated using (auth_role() = 'cg' and assigned_cg_id = auth.uid());

-- topics
create policy tk_admin_read on topics for select to authenticated using (auth_role() = 'admin');
create policy tk_hosp_all on topics for all to authenticated
  using (auth_role() = 'hosp' and patient_facility(patient_id) = auth_facility())
  with check (auth_role() = 'hosp' and patient_facility(patient_id) = auth_facility());
create policy tk_cg_read on topics for select to authenticated using (auth_role() = 'cg' and patient_cg(patient_id) = auth.uid());

-- topic_days
create policy td_admin_read on topic_days for select to authenticated using (auth_role() = 'admin');
create policy td_hosp_all on topic_days for all to authenticated
  using (auth_role() = 'hosp' and patient_facility(topic_patient(topic_id)) = auth_facility())
  with check (auth_role() = 'hosp' and patient_facility(topic_patient(topic_id)) = auth_facility());
create policy td_cg_read on topic_days for select to authenticated using (auth_role() = 'cg' and patient_cg(topic_patient(topic_id)) = auth.uid());

-- visits
create policy v_admin_read on visits for select to authenticated using (auth_role() = 'admin');
create policy v_hosp_read on visits for select to authenticated using (auth_role() = 'hosp' and patient_facility(patient_id) = auth_facility());
create policy v_hosp_insert on visits for insert to authenticated with check (
  auth_role() = 'hosp' and patient_facility(patient_id) = auth_facility()
  and patient_assignee(patient_id) = 'hosp' and recorded_by_type = 'hosp' and recorded_by = auth.uid());
create policy v_hosp_comment on visits for update to authenticated
  using (auth_role() = 'hosp' and patient_facility(patient_id) = auth_facility())
  with check (auth_role() = 'hosp' and patient_facility(patient_id) = auth_facility());
create policy v_cg_read on visits for select to authenticated using (auth_role() = 'cg' and patient_cg(patient_id) = auth.uid());
create policy v_cg_insert on visits for insert to authenticated with check (
  auth_role() = 'cg' and patient_cg(patient_id) = auth.uid() and recorded_by = auth.uid() and recorded_by_type = 'cg');

-- hosp may update only visits.comment (column privilege); nobody else updates/deletes visits
revoke update on visits from authenticated;
grant update (comment) on visits to authenticated;
