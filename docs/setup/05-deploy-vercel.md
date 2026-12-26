# 5. Deploy to Vercel

Vercel hosts the web app for free and gives you an HTTPS URL. Phones only allow the microphone on HTTPS, so this is what puts Stacy on your phone.

**Didn't fork the project?** Change the region below if you need to, skip the commit, and use [Option B](#option-b-from-the-terminal). It sends her straight from your computer.

## Pick the server region

Open [`vercel.json`](../../vercel.json). `regions` decides where the server code runs. Put it next to your Supabase region, because every memory lookup goes from Vercel to Supabase:

| Supabase region | Vercel region |
|---|---|
| Mumbai (`ap-south-1`) | `bom1` |
| Singapore (`ap-southeast-1`) | `sin1` |
| Frankfurt (`eu-central-1`) | `fra1` |
| London (`eu-west-2`) | `lhr1` |
| N. Virginia (`us-east-1`) | `iad1` |
| Oregon (`us-west-2`) | `pdx1` |

Commit and push the change to your fork.

## Option A: Vercel dashboard (easiest)

1. Sign in to [vercel.com](https://vercel.com) with GitHub.
2. **Add New… → Project**, then **Import** your `stacy-ai` fork.
3. Open **Environment Variables** and add every non-empty line from your `.env.local`. You can paste the whole file into the first box and Vercel splits it.
4. Click **Deploy**. After about a minute you get a URL like `https://stacy-ai-xxxx.vercel.app`.

From now on, every `git push` to your fork redeploys automatically.

## Option B: from the terminal

```bash
npx vercel login                                         # one time
node --env-file=.env.local scripts/deploy-vercel.mjs --env
```

This links a Vercel project (named from `VERCEL_PROJECT`, default `stacy-ai`), uploads your env vars and deploys to production. Later deploys don't need `--env` unless you changed a variable.

## Install it on your phone

Open your Vercel URL on the phone and log in:
- **Android (Chrome):** menu ⋮ → **Add to Home screen** / **Install app**
- **iPhone (Safari):** Share → **Add to Home Screen**

It opens full-screen like a normal app.

> **Changed a `NEXT_PUBLIC_` value** (name, voice)? These are baked in when the app is built, so redeploy after changing them.

**Check:** you can log in on your phone and talk to her.

→ Next (optional): [6. Telegram bot](06-telegram.md)
