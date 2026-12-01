-- 0001_init.sql — plain PostgreSQL (no Supabase-only objects). Portable to self-hosted PostgreSQL 13+.
-- gen_random_uuid() is built in since PostgreSQL 13 (pgcrypto provides it on older versions).
create extension if not exists pgcrypto;

create table facilities (            -- admin-managed "รพ.สต." accounts (Reference: AC[])
  id uuid primary key default gen_random_uuid(),
  code text unique not null,         -- 'HC001'
  name text not null,                -- 'รพ.สต. บ้านเวียง'
  email text unique not null,
  status text not null default 'เปิดใช้งาน' check (status in ('เปิดใช้งาน','ระงับใช้งาน')),
  created_at timestamptz not null default now()
);

create table profiles (              -- one per auth user
  id uuid primary key,               -- = auth.users.id (FK added in 0002 for Supabase)
  role text not null check (role in ('admin','hosp','cg')),
  facility_id uuid references facilities(id),      -- null for admin
  code text unique,                  -- CG code 'CG6911001' (cg) / facility code (hosp)
  display_name text not null,        -- 'นางสาวสายใจ ใจดี' / 'รพ.สต. บ้านเวียง' / 'ผู้ดูแลระบบ'
  email text unique not null,
  status text not null default 'active',
  created_at timestamptz not null default now()
);

create table patients (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,         -- 'PT001' = 'PT' + lpad(count+1,3,'0')
  facility_id uuid not null references facilities(id),
  name text not null,                -- full name incl. prefix (Reference: n)
  phone text not null default '',    -- ph
  address text not null default '',  -- ad
  age text not null default '',      -- age
  sex text not null default '',      -- sex
  citizen_id text not null default '',  -- cid
  level_group text not null default '', -- grp
  disease text not null default '',  -- dz  (โรคประจำตัว)
  relative_name text not null default '',   -- rn
  relative_relation text not null default '', -- rr
  relative_phone text not null default '',  -- rp
  symptom text not null default '',  -- d   (อาการ)
  assignee_type text check (assignee_type in ('cg','hosp')),   -- null = ยังไม่มี CG
  assigned_cg_id uuid references profiles(id),                  -- set iff assignee_type='cg'
  created_at timestamptz not null default now(),
  check ((assignee_type='cg') = (assigned_cg_id is not null))
);

create table topics (                -- "หัวข้อในการตรวจ" (Reference: p.tk[])
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references patients(id) on delete cascade,
  position int not null default 0,   -- keeps Reference array order
  name text not null,
  rounds text not null check (rounds ~ '^[ชกย]{1,3}$'),  -- subset of ช ก ย, kept in ช,ก,ย order
  fields jsonb not null default '[]',-- [{l,k,rq,u?,o?}] k in text|num|check|photo|one|many|gps|sign
  created_at timestamptz not null default now()
);

create table topic_days (            -- real calendar dates (Reference used month-offset arrays)
  topic_id uuid not null references topics(id) on delete cascade,
  day date not null,
  primary key (topic_id, day)
);

create table visits (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references patients(id) on delete cascade,
  recorded_by_type text not null check (recorded_by_type in ('cg','hosp')),
  recorded_by uuid references profiles(id),      -- the CG, or the hosp staff profile
  visited_at timestamptz not null,               -- shown as 'D MMM YYYY(BE) · HH:mm'
  round text check (round in ('ช','ก','ย')),     -- informational; matching stays ORDER-BASED (§5.4)
  status text not null default 'ตรวจแล้ว',
  answers jsonb,                                  -- [{t,l,k,v,path?}] topic-driven form
  legacy jsonb,                                   -- {bp,hr,tp,sy,ac,nt,ev} for seed visits that predate answers
  comment text not null default '',               -- cm : รพ.สต. comment on a visit
  created_at timestamptz not null default now()
);
create index on visits (patient_id, visited_at);
create index on topics (patient_id, position);
create index on visits (patient_id, created_at desc);
