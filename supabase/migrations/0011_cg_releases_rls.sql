-- 0011_cg_releases_rls.sql — Supabase-only (skip on plain PostgreSQL; the server action checks the same).
-- The CG reads its own notices; the รพ.สต. writes (and reads) them only for CGs of its own facility.
-- Realtime: the CG's open page shows the notice by itself.
alter table cg_releases enable row level security;
create policy cr_cg_read on cg_releases for select to authenticated using (cg_id = auth.uid());
create policy cr_hosp_read on cg_releases for select to authenticated
  using (public.auth_role() = 'hosp' and facility_id = public.auth_facility());
create policy cr_hosp_insert on cg_releases for insert to authenticated
  with check (
    public.auth_role() = 'hosp' and facility_id = public.auth_facility()
    and exists (select 1 from profiles g where g.id = cg_id and g.role = 'cg' and g.facility_id = public.auth_facility())
  );
alter publication supabase_realtime add table cg_releases;
