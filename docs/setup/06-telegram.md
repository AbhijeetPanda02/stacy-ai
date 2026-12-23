# 6. Telegram bot (optional)

With Telegram connected, Stacy works even when the app is closed:
- **7:00 in the morning:** a plan with today's tasks (yesterday's unfinished ones roll over)
- **22:30:** a night check-in
- **Reminders** delivered to your phone on time
- **Chat** with her by text, using the same tools and memory

The bot and the every-minute scheduler run as **Supabase Edge Functions**, so there's no extra server to manage.

> Without this step, reminders still work while the app is open. The app announces them itself.

## 1. Create the bot

1. In Telegram, open [@BotFather](https://t.me/BotFather) and send `/newbot`.
2. Choose a display name and a username ending in `bot`.
3. Copy the token it gives you.

## 2. Fill in `.env.local`

```env
TELEGRAM_BOT_TOKEN=123456789:AA...
TELEGRAM_WEBHOOK_SECRET=any-random-string     # Telegram sends this with every message, so fake requests are ignored
PAIR_CODE=any-random-word                     # links YOUR chat to the bot; nobody else can use it
CRON_SECRET=another-random-string             # protects the scheduler endpoint
SUPABASE_ACCESS_TOKEN=sbp_...                 # see below
USER_TIMEZONE=Europe/London                   # your timezone (npm run setup fills this in)
```

Create `SUPABASE_ACCESS_TOKEN` at [supabase.com/dashboard/account/tokens](https://supabase.com/dashboard/account/tokens) → **Generate new token**. Only the deploy script uses it.

## 3. Deploy

```bash
node --env-file=.env.local scripts/deploy-supabase.mjs
```

The script does four things:
1. Adds the every-minute scheduler to your database (`pg_cron` + `pg_net`)
2. Uploads your keys as Supabase secrets
3. Deploys the `stacy-cron` and `stacy-telegram` Edge Functions (bundled on Supabase's servers, so Docker isn't needed)
4. Points your bot's webhook at the function

At the end it prints a pairing link.

## 4. Pair your chat

Open the bot and send:

```
/start YOUR_PAIR_CODE
```

She replies with a greeting. From now on only this chat can talk to her.

**Check:** run `node --env-file=.env.local scripts/check-cloud.mjs morning` to trigger a test morning plan right away.

**After changing a key** (for example adding Gmail or web search later), redeploy only the functions:

```bash
node --env-file=.env.local scripts/deploy-supabase.mjs --functions-only
```

> **Times** follow `USER_TIMEZONE`, including daylight saving. To change when the daily messages arrive, see [Customizing](../customizing.md#timezone-and-daily-messages).

→ Next (optional): [7. Gmail & Calendar](07-google.md)
