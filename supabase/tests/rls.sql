-- RLS matrix checks (run by `pnpm db:test` after `supabase db reset`). Each block impersonates a seeded user.
-- Fails (raises) on the first violated expectation.
create or replace function pg_temp.as_user(email text) returns void language plpgsql as $$
declare uid uuid;
begin
  select id into uid from auth.users where auth.users.email = as_user.email;
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create or replace function pg_temp.expect(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'RLS expectation failed: %', what; end if; end $$;

begin;
select pg_temp.as_user('saijai@example.com');
select pg_temp.expect((select count(*) from patients) = 2, 'cg sees only own 2 patients');
select pg_temp.expect((select count(*) from visits) = (select count(*) from visits v join patients p on p.id = v.patient_id), 'cg visits consistent');
select pg_temp.expect(not exists (select 1 from patients where code = 'PT002'), 'cg cannot see PT002');
update patients set symptom = 'x' where code = 'PT001';
select pg_temp.expect((select symptom from patients where code = 'PT001') <> 'x', 'cg cannot update patients');
rollback;

begin;
select pg_temp.as_user('wiang@example.com');
select pg_temp.expect((select count(*) from patients) = 6, 'hosp sees its 6 patients');
select pg_temp.expect((select count(*) from facilities) = 1, 'hosp sees only its facility');
rollback;

begin;
select pg_temp.as_user('admin@example.com');
select pg_temp.expect((select count(*) from facilities) = 3, 'admin sees all facilities');
rollback;

select 'RLS OK' as result;
