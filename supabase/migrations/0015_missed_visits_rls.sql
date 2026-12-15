-- 0015_missed_visits_rls.sql — Supabase-only (skip on plain PostgreSQL; the server actions check the same).
-- missed_reports: the รพ.สต. reads its facility's rows and writes them for patients it looks after itself; a CG
-- reads and writes rows of its own patients (as itself). visit_unlocks: the รพ.สต. reads/writes its facility's
-- rows; a CG reads rows of its own patients and asks (insert / re-ask as pending) for them.
-- Realtime: other devices reload when a report / request / decision is saved.
alter table missed_reports enable row level security;
create policy mr_hosp_read on missed_reports for select to authenticated
  using (public.auth_role() = 'hosp' and public.patient_facility(patient_id) = public.auth_facility());
create policy mr_hosp_insert on missed_reports for insert to authenticated
  with check (
    public.auth_role() = 'hosp' and public.patient_facility(patient_id) = public.auth_facility()
    and public.patient_assignee(patient_id) = 'hosp' and reported_by = auth.uid() and reported_by_type = 'hosp'
  );
create policy mr_cg_read on missed_reports for select to authenticated
  using (public.auth_role() = 'cg' and public.patient_cg(patient_id) = auth.uid());
create policy mr_cg_insert on missed_reports for insert to authenticated
  with check (
    public.auth_role() = 'cg' and public.patient_cg(patient_id) = auth.uid()
    and reported_by = auth.uid() and reported_by_type = 'cg'
  );

alter table visit_unlocks enable row level security;
create policy ul_hosp_all on visit_unlocks for all to authenticated
  using (public.auth_role() = 'hosp' and public.patient_facility(patient_id) = public.auth_facility())
  with check (public.auth_role() = 'hosp' and public.patient_facility(patient_id) = public.auth_facility());
create policy ul_cg_read on visit_unlocks for select to authenticated
  using (public.auth_role() = 'cg' and public.patient_cg(patient_id) = auth.uid());
create policy ul_cg_insert on visit_unlocks for insert to authenticated
  with check (
    public.auth_role() = 'cg' and public.patient_cg(patient_id) = auth.uid()
    and status = 'pending' and requested_by = auth.uid()
  );
create policy ul_cg_reask on visit_unlocks for update to authenticated
  using (public.auth_role() = 'cg' and public.patient_cg(patient_id) = auth.uid())
  with check (
    public.auth_role() = 'cg' and public.patient_cg(patient_id) = auth.uid()
    and status = 'pending' and requested_by = auth.uid()
  );

alter publication supabase_realtime add table missed_reports;
alter publication supabase_realtime add table visit_unlocks;
