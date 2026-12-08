-- Stacy database. Paste this whole file into Supabase -> SQL Editor -> Run.

create table if not exists notes (
  id uuid primary key default gen_random_uuid(),
  content text not null,
  tags text[] default '{}',
  created_at timestamptz not null default now()
);

create table if not exists tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  details text,
  status text not null default 'open' check (status in ('open', 'done')),
  due_at timestamptz,
  created_at timestamptz not null default now(),
  done_at timestamptz
);

create table if not exists task_updates (
  id uuid primary key default gen_random_uuid(),
  task_id uuid references tasks(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now()
);

create table if not exists reminders (
  id uuid primary key default gen_random_uuid(),
  message text not null,
  remind_at timestamptz not null,
  repeat text check (repeat in ('daily', 'weekdays', 'weekly', 'monthly')),
  status text not null default 'pending' check (status in ('pending', 'sent', 'cancelled')),
  created_at timestamptz not null default now()
);
create index if not exists reminders_due_idx on reminders (status, remind_at);

create table if not exists conversations (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now()
);

create table if not exists messages (
  id bigint generated always as identity primary key,
  conversation_id uuid references conversations(id) on delete cascade,
  role text not null check (role in ('user', 'stacy', 'action')),
  text text not null,
  created_at timestamptz not null default now()
);
create index if not exists messages_conv_idx on messages (conversation_id, created_at);

-- Only the server (service-role key) may read/write. Browsers get nothing directly.
alter table notes enable row level security;
alter table tasks enable row level security;
alter table task_updates enable row level security;
alter table reminders enable row level security;
alter table conversations enable row level security;
alter table messages enable row level security;
