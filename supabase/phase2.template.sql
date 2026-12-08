-- Stacy Phase 2: daily task pads, settings, Telegram chat log, and the every-minute scheduler.
-- (scripts/make-phase2-sql.mjs fills in __PROJECT_URL__ and __CRON_SECRET__ and copies it to the clipboard)

-- 1) task pads: every task belongs to a day (India time). Unfinished tasks roll forward.
alter table tasks add column if not exists pad_date date;
alter table tasks add column if not exists carried int not null default 0;
update tasks set pad_date = coalesce((due_at at time zone 'Asia/Kolkata')::date, (created_at at time zone 'Asia/Kolkata')::date)
  where pad_date is null;
alter table tasks alter column pad_date set default ((now() at time zone 'Asia/Kolkata')::date);
alter table tasks alter column pad_date set not null;
create index if not exists tasks_pad_idx on tasks (pad_date, status);

-- 2) reminders remember when they were delivered (so the app can speak them too)
alter table reminders add column if not exists sent_at timestamptz;

-- 3) small key/value settings (telegram chat id, last briefing dates, ...)
create table if not exists settings (
  key text primary key,
  value text,
  updated_at timestamptz not null default now()
);
alter table settings enable row level security;

-- 4) recent Telegram chat, so Stacy remembers the thread
create table if not exists telegram_messages (
  id bigint generated always as identity primary key,
  role text not null check (role in ('user', 'stacy')),
  text text not null,
  created_at timestamptz not null default now()
);
alter table telegram_messages enable row level security;

-- 5) scheduler: call the cloud function every minute
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
select cron.unschedule(jobid) from cron.job where jobname = 'stacy-minute';
select cron.schedule(
  'stacy-minute',
  '* * * * *',
  $job$
  select net.http_post(
    url := '__PROJECT_URL__/functions/v1/stacy-cron',
    headers := '{"Content-Type": "application/json", "x-cron-secret": "__CRON_SECRET__"}'::jsonb,
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $job$
);
