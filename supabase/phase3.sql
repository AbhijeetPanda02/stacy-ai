-- Stacy Phase 3: connected Google accounts (Gmail + Calendar).
create table if not exists google_accounts (
  email text primary key,
  nickname text,
  refresh_token text not null,
  access_token text,
  expires_at timestamptz,
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);
alter table google_accounts enable row level security;
