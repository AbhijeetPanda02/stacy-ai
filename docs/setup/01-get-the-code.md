# 1. Get the code

**Fork first** if you plan to deploy: click **Fork** at the top of the GitHub page. Your copy is what Vercel deploys from, and you can change it freely.

Not deploying, or don't have a GitHub account? Skip the fork and use `AbhijeetPanda02` as the username below.

**On Windows,** use **Command Prompt** (press Start, type `cmd`, press Enter). PowerShell often blocks `npm`.

```bash
git clone https://github.com/<your-username>/stacy-ai.git
cd stacy-ai
npm install
```

Now run the guided setup, which covers steps 2 to 4 for you:

```bash
npm run setup
```

When it finishes, go to [4. Run it locally](04-run-locally.md#start-it).

## By hand instead

Create your settings file from the template:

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
USER_TIMEZONE=Europe/London         # your timezone, used by the Telegram bot
```

Leave the other values empty for now. The next steps fill them in.

**Check:** `npm install` finished without errors, and `.env.local` exists next to `package.json`.

→ Next: [2. Gemini API key](02-gemini.md)
