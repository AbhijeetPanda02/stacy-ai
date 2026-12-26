# Troubleshooting

Start with this. It checks every key and tells you what to fix:

```bash
npm run doctor
```

### Setup

| Symptom | Cause and fix |
|---|---|
| `npm` *"cannot be loaded because running scripts is disabled"* (Windows) | PowerShell is blocking it. Use **Command Prompt** instead: press Start, type `cmd`, press Enter. |
| `npm` or `git` *"is not recognized"* / *"command not found"* | Install [Node.js](https://nodejs.org) or [Git](https://git-scm.com), then open a new terminal. |
| `localhost:3000` doesn't open | She isn't running. Open a terminal in the `stacy-ai` folder, run `npm run dev`, and keep that window open. |
| Google rejects a brand-new Gemini key | New keys can take a minute to start working. Wait, then paste it again. |
| `APP_PASSWORD isn't set on the server` | It must be at least 8 characters. Restart `npm run dev` after editing `.env.local`. On Vercel, add it to Environment Variables and redeploy. |
| `SESSION_SECRET missing` | It must be at least 32 characters. Generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. |
| `GEMINI_API_KEY is missing` | The key isn't in `.env.local` (locally) or in Vercel's env vars (deployed). |
| Panels say *"database not connected yet"* | `NEXT_PUBLIC_SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY` is wrong, or `setup.sql` wasn't run. Check **Table Editor** in Supabase. |
| SQL Editor error `type "vector" does not exist` | Run the whole `setup.sql`, not part of it. It enables `pgvector` before using it. |

### Voice

| Symptom | Cause and fix |
|---|---|
| She doesn't hear you | Allow the microphone (the lock icon in the address bar). On a phone you must use the HTTPS Vercel URL; phones block the microphone on plain `http://`. |
| She answers, then stops mid-sentence | Background sound triggered a stop word. Try headphones, or remove `"but"` from `STOP_WORDS` in `src/lib/ears.ts`. |
| *"Quota exceeded"* / 429 errors | Free Gemini limits are per minute and per day. Wait a minute. If it happens daily, turn on billing for the key. |
| Long pause before the first reply | The first visit downloads the ~40 MB stop-word model. After that it's cached. |

### Memory

| Symptom | Cause and fix |
|---|---|
| She worked before, but now her memory doesn't | Supabase pauses free projects after about a week without enough use. Open the [Supabase dashboard](https://supabase.com/dashboard), pick your project and click **Resume project**. Your memories are still there. You have up to a year. |
| *"Google's free AI is busy"* during an import | Nothing was saved. Wait a minute and press **Read it** again. |
| Only part of a big export was read | Imports stop at about 100,000 characters. Paste a summary from the assistant instead. |
| Claude or ChatGPT can't connect to the live link | `404` means `MEMORY_LINK_TOKEN` is missing or shorter than 32 characters; redeploy after adding it. `401` means the token doesn't match. |

### Telegram

| Symptom | Cause and fix |
|---|---|
| Bot doesn't reply | Run `node --env-file=.env.local scripts/check-cloud.mjs`. It shows the webhook status and Telegram's last error. Re-run `scripts/deploy-supabase.mjs` if the webhook is missing. |
| *"This is a private assistant"* | The `/start` code didn't match `PAIR_CODE`, or another chat is already paired. To move to a new chat, delete the `telegram_chat_id` row in the `settings` table, then send `/start YOUR_PAIR_CODE` again. |
| No morning or night message | Check **Database → Cron Jobs** in Supabase for the `stacy-minute` job, or run `check-cloud.mjs morning` to trigger one now. |

### Gmail & Calendar

| Symptom | Cause and fix |
|---|---|
| `redirect_uri_mismatch` | The callback URL in Google Cloud must match exactly, including `https` and with no trailing slash: `https://YOUR-APP.vercel.app/api/google/callback`. |
| `access_denied` / *"has not completed the Google verification process"* | Add your Gmail address under **Audience → Test users**. |
| Asks you to reconnect every week | Your Google app is in **Testing** mode. See [the 7-day limit](setup/07-google.md#important-the-7-day-sign-in-limit). |

### Still stuck?

Open the project in your AI coding tool (Claude Code, Codex, Cursor…), paste the exact error, and ask it to fix it. Or [open an issue](https://github.com/AbhijeetPanda02/stacy-ai/issues/new/choose) with the error message and the step you were on. **Remove any keys before posting.**
