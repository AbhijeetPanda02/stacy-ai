# 3. Supabase (memory)

Supabase is a hosted Postgres database. Stacy stores notes, task pads, reminders, people and memories there. Memory search uses the `pgvector` extension.

## Create the project

1. Sign up at [supabase.com](https://supabase.com) and click **New project**.
2. Give it a name (e.g. `stacy`) and generate a database password. Save the password somewhere safe; Stacy doesn't need it, but you might later.
3. **Region:** pick the one closest to you. Remember it, because you'll put the web server in the same area in step 5.
4. Click **Create new project** and wait about 2 minutes for it to finish.

## Copy the two values Stacy needs

Go to **Project Settings → API Keys** (older dashboards: **Project Settings → API**).

| In Supabase | Put in `.env.local` as |
|---|---|
| Project URL (`https://xxxx.supabase.co`, also shown on **Project Settings → Data API**) | `NEXT_PUBLIC_SUPABASE_URL` |
| `service_role` key (under **Legacy API keys** in newer dashboards; click **Reveal**) | `SUPABASE_SERVICE_ROLE_KEY` |

> ⚠️ The `service_role` key can read and write everything in your database. Stacy uses it only in server code. Never paste it into a `NEXT_PUBLIC_` variable, a screenshot or a chat.

## Create the tables

1. In Supabase, open **SQL Editor → New query**.
2. Open [`supabase/setup.sql`](../../supabase/setup.sql) from this repo, copy **all** of it, and paste it in.
3. Click **Run**.

You should see *Success. No rows returned*. This creates the tables (notes, tasks, reminders, people, memories, Google accounts, settings) and turns on `pgvector` for memory search. It's safe to run again.

Row Level Security is on for every table, with no public policies. Only the server, using the `service_role` key, can access your data.

**Check:** **Table Editor** shows tables like `notes`, `tasks`, `people` and `memories`.

<details>
<summary>Where does <code>setup.sql</code> come from?</summary>

It combines the files in [`supabase/migrations/`](../../supabase/migrations) in order, without the every-minute scheduler, which step 6 adds together with the cloud functions it calls. If you edit a migration, rebuild it with `node scripts/make-setup-sql.mjs`.
</details>

**Good to know:** Supabase pauses free projects after about a week without enough use, and emails you first. Nothing is lost. Open the project in the dashboard and click **Resume project**.

→ Next: [4. Run it locally](04-run-locally.md)
