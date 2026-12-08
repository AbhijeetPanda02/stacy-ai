# Build your own Stacy: step by step

This guide takes you from zero to a working voice assistant on your phone. Steps 1–5 get her talking on your laptop (~20 min). Steps 6–8 are optional extras.

> **Tip:** stuck on any step? Open this folder in [Claude Code](https://claude.com/claude-code) and paste the error. [`CLAUDE.md`](../CLAUDE.md) already explains the project to it.

---

## 1. Get the code

Install [Node.js 20+](https://nodejs.org), then:

```bash
git clone https://github.com/AbhijeetPanda02/stacy-ai.git
cd stacy-ai
npm install
cp .env.example .env.local
```

Open `.env.local` and set your name and your assistant's name:

```env
NEXT_PUBLIC_USER_NAME=Alex
NEXT_PUBLIC_ASSISTANT_NAME=Stacy
USER_NAME=Alex
```

## 2. Gemini key (voice + brain)

1. Go to [aistudio.google.com/apikey](https://aistudio.google.com/apikey) → **Create API key**.
2. Paste it into `GEMINI_API_KEY`.

The free tier is enough for personal use. If you see quota errors, wait a minute. Free limits are per minute and per day.

## 3. Supabase (memory, notes, tasks)

1. Create a free project at [supabase.com](https://supabase.com). Pick the region closest to you.
2. **Project Settings → API**: copy the **Project URL** into `NEXT_PUBLIC_SUPABASE_URL` and the **service_role** key into `SUPABASE_SERVICE_ROLE_KEY`.
   ⚠️ The service_role key bypasses all security. It's only used on the server. Never put it in a `NEXT_PUBLIC_` variable.
3. Set `CRON_SECRET` to any random string. Then build the database script:

   ```bash
   node --env-file=.env.local scripts/make-setup-sql.mjs
   ```

4. Open `supabase/setup.local.sql`, copy everything, and paste it into **Supabase → SQL Editor → Run**. Delete the file afterwards (it holds your secret).

## 4. Lock it with a password

```env
APP_PASSWORD=choose-a-strong-password
SESSION_SECRET=a-random-string-of-at-least-32-characters
```

## 5. Talk to her

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), log in, allow the microphone and tap **Talk**. Say *"Hi Stacy, remember that my favourite food is biryani"*, then later *"what's my favourite food?"*.

The first visit downloads a ~40 MB offline speech model, used for the stop words. After that it's cached.

## 6. Put her on your phone (Vercel)

1. Create a free [Vercel](https://vercel.com) account.
2. Run:

   ```bash
   node --env-file=.env.local scripts/deploy-vercel.mjs --env
   ```

   This links a project (named from `VERCEL_PROJECT`), uploads your env vars and deploys.
3. Open the URL on your phone → browser menu → **Add to Home Screen**. She now works like an app.

## 7. Telegram bot + daily briefs (optional)

1. Message [@BotFather](https://t.me/BotFather) → `/newbot` → copy the token into `TELEGRAM_BOT_TOKEN`.
2. Set `TELEGRAM_WEBHOOK_SECRET` and `PAIR_CODE` to random strings.
3. Create a Supabase access token at [supabase.com/dashboard/account/tokens](https://supabase.com/dashboard/account/tokens) → `SUPABASE_ACCESS_TOKEN`.
4. Run:

   ```bash
   node --env-file=.env.local scripts/deploy-phase2.mjs
   ```

   It sets up the database scheduler, uploads secrets, deploys the Edge Functions and connects the webhook.
5. In Telegram, send your bot `/start YOUR_PAIR_CODE`. Only that chat can use her.

## 8. Gmail, Calendar and web search (optional)

**Google:**
1. In [Google Cloud Console](https://console.cloud.google.com), create a project and enable the **Gmail API** and **Google Calendar API**.
2. **OAuth consent screen** → External → add yourself as a test user.
3. **Credentials → Create OAuth client ID → Web application.** Add the redirect URI `https://YOUR-APP.vercel.app/api/google/callback`, plus `http://localhost:3000/api/google/callback` for local testing.
4. Put the ID and secret in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, redeploy, then open `/api/google/connect` in the app to sign in.

**Web search:** get a free key at [tavily.com](https://tavily.com) → `TAVILY_API_KEY`.

After changing env vars, run `scripts/deploy-vercel.mjs --env` again. For Telegram, also run `scripts/deploy-phase2.mjs --functions-only`.

---

## Common problems

| Problem | Fix |
|---|---|
| "APP_PASSWORD isn't set" | It must be at least 8 characters. Restart `npm run dev` after editing `.env.local`. |
| She doesn't hear you | Allow the microphone. Phones need HTTPS (the Vercel URL), not `localhost`. |
| Quota / 429 errors | Free Gemini limits reset every minute and every day. Wait, or use a paid key. |
| Memory search finds nothing | Make sure the SQL in step 3 ran without errors (it enables `pgvector`). |
| Telegram doesn't reply | Re-run `deploy-phase2.mjs` and send `/start YOUR_PAIR_CODE` again. |
| Wrong times for reminders/briefs | Times use India time (`Asia/Kolkata`). Brief times are in `supabase/functions/stacy-cron/index.ts`. Ask Claude Code to switch the timezone everywhere. |

## Backups

`scripts/backup-data.mjs` exports all memories, notes and tasks to a JSON file **outside** the repo. On Windows, `scripts/schedule-backup.ps1` runs it weekly.
