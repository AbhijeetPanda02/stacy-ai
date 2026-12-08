-- Stacy Phase 5: long-term memory about the owner + family members.
create table if not exists people (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  relation text,
  nicknames text,
  birthday date,
  language text,
  loves text,
  owner_feelings text,
  notes text,
  created_at timestamptz not null default now()
);
create unique index if not exists people_name_idx on people (lower(name));

create table if not exists memories (
  id uuid primary key default gen_random_uuid(),
  person_id uuid references people(id) on delete cascade, -- null = about the owner
  fact text not null,
  source text not null default 'chat', -- chat | import | manual
  created_at timestamptz not null default now()
);
create index if not exists memories_person_idx on memories (person_id, created_at);

alter table people enable row level security;
alter table memories enable row level security;
alter table people add column if not exists called text;
