# Setup guide

<img src="../images/steps.png" width="100%" alt="Get the code, give her a voice, give her memory, say hello" />

From an empty laptop to your own voice assistant on your phone. Every step uses a free plan, and no credit card is needed.

## The quick way

```bash
git clone https://github.com/AbhijeetPanda02/stacy-ai.git
cd stacy-ai
npm install
npm run setup
npm run dev
```

`npm run setup` does steps 2 to 4 below with you: it opens the right pages, tests each key and creates the tables. When she's talking, continue with step 5. `npm run doctor` tells you what's wrong if something fails.

## Every step

| Step | What you get | Time | Needed? |
|---|---|---|---|
| [1. Get the code](01-get-the-code.md) | The project on your computer | 5 min | Required |
| [2. Gemini API key](02-gemini.md) | Her voice and brain | 2 min | Required |
| [3. Supabase](03-supabase.md) | Her memory: notes, tasks, people | 10 min | Required |
| [4. Run it locally](04-run-locally.md) | Talking to her at `localhost:3000` | 5 min | Required |
| [5. Deploy to Vercel](05-deploy-vercel.md) | Your own URL, installable on your phone | 10 min | Recommended |
| [6. Telegram bot](06-telegram.md) | Morning plan, night check-in, reminders on your phone | 10 min | Optional |
| [7. Gmail & Calendar](07-google.md) | Read and reply to email, manage your calendar | 15 min | Optional |
| [8. Web search](08-web-search.md) | Live news, scores and prices | 2 min | Optional |

Prefer to do it by hand? Follow the pages in order. Each one ends with a quick check.

Then [teach her about you](../memory.md).

## Before you start

- A computer with **Node.js 20.12 or newer** ([nodejs.org](https://nodejs.org), the LTS version). Check with `node -v`.
- **Git** ([git-scm.com](https://git-scm.com)).
- A Google account (for Gemini, and for Gmail if you want it).
- A browser with a microphone. Chrome or Edge work best.

## Where your keys go

All keys live in one file, `.env.local`, in the project folder. It's git-ignored, so it never gets uploaded. When you deploy, the same values go into Vercel's and Supabase's settings. [`.env.example`](../../.env.example) lists every variable with a short note.

> **Stuck?** See [Troubleshooting](../troubleshooting.md), or open the folder in your AI coding tool (Claude Code, Codex, Cursor…) and paste the error. The repo's [`AGENTS.md`](../../AGENTS.md) already explains the project to it.
