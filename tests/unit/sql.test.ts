// SQL validation without Docker: applies the real migrations + generated seed to PGlite (PostgreSQL in WASM).
// Supabase-only objects (auth.users, auth.uid(), storage.*) are replaced by minimal stubs so 0002/0003 and the
// RLS matrix can execute. This does NOT replace `pnpm db:test` against a real Supabase stack.
import fs from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';

const rd = (f: string) => fs.readFileSync(f, 'utf8');
let db: PGlite;

const STUBS = `
create schema auth;
create table auth.users (instance_id uuid, id uuid primary key, aud text, role text, email text, encrypted_password text,
  email_confirmed_at timestamptz, raw_app_meta_data jsonb, raw_user_meta_data jsonb, created_at timestamptz, updated_at timestamptz,
  confirmation_token text, recovery_token text, email_change_token_new text, email_change text);
create table auth.identities (id uuid, user_id uuid, provider_id text, identity_data jsonb, provider text, last_sign_in_at timestamptz,
  created_at timestamptz, updated_at timestamptz, primary key (provider_id, provider));
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create role authenticated;
grant usage on schema public, auth to authenticated;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security; -- as on Supabase
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'),1)-1] $$;
grant usage on schema storage to authenticated;
`;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(rd('supabase/migrations/0001_init.sql').replace('create extension if not exists pgcrypto;', ''));
  await db.exec(STUBS);
  // seed: crypt()/gen_salt() come from pgcrypto on Supabase; stub them here
  await db.exec(`create function crypt(p text, s text) returns text language sql as $$ select 'x' $$; create function gen_salt(t text) returns text language sql as $$ select 'x' $$;`);
  await db.exec(rd('supabase/seed.sql'));
  await db.exec(rd('supabase/migrations/0002_rls.sql'));
  await db.exec(rd('supabase/migrations/0003_storage.sql'));
  await db.exec('create publication supabase_realtime;'); // exists on every Supabase project
  await db.exec(rd('supabase/migrations/0004_realtime.sql'));
  await db.exec(rd('supabase/migrations/0005_notification_reads.sql'));
  await db.exec(rd('supabase/migrations/0006_notification_reads_rls.sql'));
  await db.exec(rd('supabase/migrations/0007_profile_phone.sql'));
  await db.exec(rd('supabase/migrations/0008_cg_notifications.sql'));
  await db.exec(rd('supabase/migrations/0009_cg_notifications_rls.sql'));
  await db.exec(rd('supabase/migrations/0010_cg_releases.sql'));
  await db.exec(rd('supabase/migrations/0011_cg_releases_rls.sql'));
  await db.exec(`grant select, insert, update, delete on all tables in schema public to authenticated; revoke update on visits from authenticated; grant update (comment) on visits to authenticated; grant select, insert on storage.objects to authenticated;`);
});
afterAll(async () => db?.close());

const one = async (q: string) => (await db.query<Record<string, unknown>>(q)).rows[0];
async function as<T>(email: string, fn: () => Promise<T>): Promise<T> {
  const id = (await one(`select id from profiles where email='${email}'`)).id as string;
  await db.exec(`set test.uid = '${id}'; set role authenticated;`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; set test.uid = '';`);
  }
}
const count = async (t: string, where = 'true') => Number((await one(`select count(*)::int as n from ${t} where ${where}`)).n);

describe('SQL migrations + seed (PGlite)', () => {
  it('seed row counts match the Reference extract', async () => {
    expect(await count('facilities')).toBe(3);
    expect(await count('profiles')).toBe(5);
    expect(await count('patients')).toBe(6);
    expect(await count('topics')).toBe(12);
    expect(await count('topic_days')).toBe(422);
    expect(await count('visits')).toBe(9);
    expect(await count('facilities', "code='HC003'")).toBe(0);
    expect(await count('topic_days', "day='2026-12-01'")).toBe(8); // PT001-PT004, 2 topics each, include today
  });
  it('check constraints: rounds subset, assignee consistency, facility status', async () => {
    await expect(db.exec(`update topics set rounds='ชx' where position=0`)).rejects.toThrow();
    await expect(db.exec(`update patients set assignee_type='cg', assigned_cg_id=null where code='PT001'`)).rejects.toThrow();
    await expect(db.exec(`update facilities set status='x' where code='HC001'`)).rejects.toThrow();
  });
  it('RLS: cg sees only own patients and cannot update', async () => {
    await as('saijai@example.com', async () => {
      expect(await count('patients')).toBe(2);
      expect(await count('visits')).toBe(4); // Reference V: PT001 x4, PT003 x0
      expect(await count('topics')).toBe(4);
      expect(await count('facilities')).toBe(1);
      await db.exec(`update patients set symptom='x' where code='PT001'`);
    });
    expect((await one(`select symptom from patients where code='PT001'`)).symptom).toBe('ติดเตียง');
  });
  it('RLS: cg may insert visits only for own patient, as itself', async () => {
    const pt = async (c: string) => (await one(`select id from patients where code='${c}'`)).id;
    const me = (await one(`select id from profiles where email='saijai@example.com'`)).id;
    const own = await pt('PT001'),
      other = await pt('PT002');
    await as('saijai@example.com', async () => {
      await db.exec(`insert into visits (patient_id, recorded_by_type, recorded_by, visited_at) values ('${own}','cg','${me}', now())`);
      await expect(db.exec(`insert into visits (patient_id, recorded_by_type, recorded_by, visited_at) values ('${other}','cg','${me}', now())`)).rejects.toThrow();
    });
  });
  it('RLS: hosp sees its facility; records only HOSP-assigned; updates only visits.comment', async () => {
    const me = (await one(`select id from profiles where email='wiang@example.com'`)).id;
    const pt = (await one(`select id from patients where code='PT002'`)).id;
    await as('wiang@example.com', async () => {
      expect(await count('patients')).toBe(6);
      expect(await count('facilities')).toBe(1);
      await expect(db.exec(`insert into visits (patient_id, recorded_by_type, recorded_by, visited_at) values ('${pt}','hosp','${me}', now())`)).rejects.toThrow();
      await db.exec(`update patients set assignee_type='hosp', assigned_cg_id=null where id='${pt}'`);
      await db.exec(`insert into visits (patient_id, recorded_by_type, recorded_by, visited_at) values ('${pt}','hosp','${me}', now())`);
      await db.exec(`update visits set comment='ดี' where patient_id='${pt}'`);
      await expect(db.exec(`update visits set status='x' where patient_id='${pt}'`)).rejects.toThrow();
    });
  });
  it('RLS: admin reads all facilities, cannot write patients', async () => {
    await as('admin@example.com', async () => {
      expect(await count('facilities')).toBe(3);
      await expect(db.exec(`insert into patients (code, facility_id, name) select 'PT999', id, 'x' from facilities limit 1`)).rejects.toThrow();
    });
  });
  it('storage policies: cg uploads only under own patient folder', async () => {
    const own = (await one(`select id from patients where code='PT001'`)).id;
    const other = (await one(`select id from patients where code='PT004'`)).id;
    await as('saijai@example.com', async () => {
      await db.exec(`insert into storage.objects (bucket_id, name) values ('visit-files', '${own}/a.png')`);
      await expect(db.exec(`insert into storage.objects (bucket_id, name) values ('visit-files', '${other}/a.png')`)).rejects.toThrow();
    });
  });
  it('notification_reads (bell): own rows only, only for visible visits, realtime publication', async () => {
    const vis = async (code: string) => (await one(`select v.id from visits v join patients p on p.id=v.patient_id where p.code='${code}' limit 1`)).id;
    const own = await vis('PT001'), // saijai's
      other = await vis('PT002'); // aree's
    const sai = (await one(`select id from profiles where email='saijai@example.com'`)).id;
    const wiang = (await one(`select id from profiles where email='wiang@example.com'`)).id;
    await as('saijai@example.com', async () => {
      await db.exec(`insert into notification_reads (profile_id, visit_id) values ('${sai}','${own}')`);
      await expect(db.exec(`insert into notification_reads (profile_id, visit_id) values ('${sai}','${other}')`)).rejects.toThrow();
      await expect(db.exec(`insert into notification_reads (profile_id, visit_id) values ('${wiang}','${own}')`)).rejects.toThrow();
      await db.exec(`insert into notification_reads (profile_id, visit_id) values ('${sai}','${own}') on conflict do nothing`);
    });
    await as('wiang@example.com', async () => {
      await db.exec(`insert into notification_reads (profile_id, visit_id) values ('${wiang}','${other}')`);
      expect(await count('notification_reads')).toBe(1); // sees only its own row
    });
    expect(await count('notification_reads')).toBe(2);
    expect(await count('pg_publication_tables', "pubname='supabase_realtime' and tablename='notification_reads'")).toBe(1);
  });
  it('profiles.phone (owner-requested): hosp updates its CGs, cg cannot update', async () => {
    await as('wiang@example.com', async () => {
      await db.exec(`update profiles set phone='081' where code='CG6911001'`);
    });
    expect((await one(`select phone from profiles where code='CG6911001'`)).phone).toBe('081');
    await as('saijai@example.com', async () => {
      await db.exec(`update profiles set phone='999' where code='CG6911001'`); // no update policy for cg: 0 rows
    });
    expect((await one(`select phone from profiles where code='CG6911001'`)).phone).toBe('081');
    expect((await one(`select phone from profiles where code='CG6911002'`)).phone).toBe('');
  });
  it('CG notifications (owner-requested): patients.assigned_at; notification_keys own rows only, realtime', async () => {
    expect((await one(`select assigned_at from patients where code='PT001'`)).assigned_at).toBeNull();
    await as('wiang@example.com', async () => {
      await db.exec(`update patients set assigned_at=now() where code='PT001'`); // hosp sets it when assigning
    });
    expect((await one(`select assigned_at from patients where code='PT001'`)).assigned_at).not.toBeNull();
    const sai = (await one(`select id from profiles where email='saijai@example.com'`)).id;
    const aree = (await one(`select id from profiles where email='aree@example.com'`)).id;
    await as('saijai@example.com', async () => {
      await db.exec(`insert into notification_keys (profile_id, key) values ('${sai}','td:2026-12-01')`);
      await expect(db.exec(`insert into notification_keys (profile_id, key) values ('${aree}','td:2026-12-01')`)).rejects.toThrow();
      await expect(db.exec(`insert into notification_keys (profile_id, key) values ('${sai}','${'x'.repeat(65)}')`)).rejects.toThrow();
    });
    await as('aree@example.com', async () => {
      expect(await count('notification_keys')).toBe(0);
    });
    expect(await count('pg_publication_tables', "pubname='supabase_realtime' and tablename='notification_keys'")).toBe(1);
  });
  it('cg_releases (owner-requested): hosp writes for its own CGs only; each CG reads only its own; realtime', async () => {
    const id = async (e: string) => (await one(`select id from profiles where email='${e}'`)).id as string;
    const sai = await id('saijai@example.com'),
      aree = await id('aree@example.com'),
      wiang = await id('wiang@example.com');
    const fac = (await one(`select facility_id from profiles where email='wiang@example.com'`)).facility_id as string;
    const other = (await one(`select id from facilities where id <> '${fac}' limit 1`)).id as string;
    const ins = (cg: string, f: string) => `insert into cg_releases (cg_id, facility_id, patient_code, patient_name, to_name) values ('${cg}','${f}','PT001','นางสมพร ใจดี','')`;
    await as('wiang@example.com', async () => {
      await db.exec(ins(sai, fac));
      await expect(db.exec(ins(sai, other))).rejects.toThrow(); // not its facility
      await expect(db.exec(ins(wiang, fac))).rejects.toThrow(); // not a CG
    });
    await as('saijai@example.com', async () => {
      expect(await count('cg_releases')).toBe(1);
      await expect(db.exec(ins(aree, fac))).rejects.toThrow(); // a CG cannot write
    });
    await as('aree@example.com', async () => {
      expect(await count('cg_releases')).toBe(0);
    });
    expect(await count('pg_publication_tables', "pubname='supabase_realtime' and tablename='cg_releases'")).toBe(1);
  });
});