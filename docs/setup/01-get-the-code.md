# 1. Get the code

**Fork first** if you plan to deploy: click **Fork** at the top of the GitHub page. Your copy is what Vercel deploys from, and you can change it freely.

```bash
git clone https://github.com/<your-username>/stacy-ai.git
cd stacy-ai
npm install
```

Then create your settings file from the template:

```bash
# macOS / Linux
cp .env.example .env.local

# Windows (PowerShell)
Copy-Item .env.example .env.local
```

Open `.env.local` in any editor and set the names first:

```env
NEXT_PUBLIC_USER_NAME=Alex          # what she calls you
NEXT_PUBLIC_ASSISTANT_NAME=Stacy    # what you call her
USER_NAME=Alex                      # same as above, used by the Telegram bot
```

Leave the other values empty for now. The next steps fill them in.

**Check:** `npm install` finished without errors, and `.env.local` exists next to `package.json`.

→ Next: [2. Gemini API key](02-gemini.md)
