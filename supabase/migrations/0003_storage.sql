-- 0003_storage.sql — Supabase Storage: private bucket `visit-files`, objects stored under '{patient_id}/…'.
-- Policies mirror `visits` access. (Self-hosted: replace with S3/MinIO/local FileStore + app-layer checks.)
insert into storage.buckets (id, name, public) values ('visit-files', 'visit-files', false) on conflict (id) do nothing;

create policy vf_read on storage.objects for select to authenticated using (
  bucket_id = 'visit-files' and (
    auth_role() = 'admin'
    or (auth_role() = 'hosp' and patient_facility(((storage.foldername(name))[1])::uuid) = auth_facility())
    or (auth_role() = 'cg' and patient_cg(((storage.foldername(name))[1])::uuid) = auth.uid())
  ));

create policy vf_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'visit-files' and (
    (auth_role() = 'hosp' and patient_facility(((storage.foldername(name))[1])::uuid) = auth_facility()
       and patient_assignee(((storage.foldername(name))[1])::uuid) = 'hosp')
    or (auth_role() = 'cg' and patient_cg(((storage.foldername(name))[1])::uuid) = auth.uid())
  ));
