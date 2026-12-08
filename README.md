<div align="center">

# Stacy AI

**Your own real-time voice assistant. She talks, remembers, plans your day and handles your Gmail. Free to run.**

<img src="docs/demo.gif" alt="Stacy drafting an email reply, setting a Telegram reminder and moving a task" width="720" />

[Build your own](#build-your-own-stacy-in-30-minutes) · [How it works](#how-it-works) · [Customise with Claude Code](#customise-it-with-claude-code) · [Step-by-step guide](docs/BUILD_GUIDE.md)

![Next.js](https://img.shields.io/badge/Next.js-15-black) ![Gemini Live](https://img.shields.io/badge/Gemini-Live-4285F4) ![Supabase](https://img.shields.io/badge/Supabase-pgvector-3ECF8E) ![Three.js](https://img.shields.io/badge/Three.js-3D-000) ![License: MIT](https://img.shields.io/badge/license-MIT-blue)

</div>

---

## What Stacy can do

| | |
|---|---|
| 🎙️ **Real-time voice** | Natural back-and-forth conversation in English, Hindi or Hinglish, with sub-second replies via Gemini Live |
| ✋ **Smart interruptions** | Only *your* stop words ("wait", "stop", "Stacy"…) cut her off. An offline speech model runs in the browser, so other voices in the room can't. |
| 🧠 **Long-term memory** | Remembers facts about you, your family and friends, and recalls them **by meaning** (pgvector + Gemini embeddings) |
| ✅ **Task pads** | Today and tomorrow lists, with unfinished tasks rolling over and a guided night check-in |
| ⏰ **Reminders** | One-off and repeating, spoken in the app and sent to Telegram |
| 📧 **Gmail & Calendar** | Read, reply, send and schedule. She always reads it back and waits for your "yes". |
| 🌐 **Live web search** | News, scores, prices: anything that changes |
| 🤔 **Think harder** | Hands hard questions to a stronger model, then answers in her own voice |
| 👨‍👩‍👧 **Family mode** | Recognises who's talking and greets each person by what *you* call them |
| 📱 **Telegram bot** | 7 AM morning plan, 10:30 PM check-in, reminders and chat with all tools |
| 🦸 **3D character** | A comic-style animated avatar that reacts while she listens and talks (Three.js) |

Everything runs on **free tiers**: Gemini API, Supabase, Vercel and Telegram.

## How it works

```mermaid
flowchart LR
    U((You)) -- voice --> W[Web / phone app<br/>Next.js + Three.js]
    W -- live audio --> G[Gemini Live<br/>voice + brain]
    G -- tool calls --> A[/Next.js API routes/]
    A --> DB[(Supabase<br/>Postgres + pgvector)]
    A --> GG[Gmail & Calendar]
    A --> S[Tavily web search]
    W -. offline stop words .-> V[Vosk in browser]
    T((Telegram)) --> F[Supabase Edge Functions]
    C[pg_cron every minute] --> F
    F --> DB
    F --> GM[Gemini text]
```

- **Voice loop:** the browser streams mic audio to Gemini Live using a short-lived token from `/api/token`. Gemini answers in audio and calls tools when it needs to act.
- **Tools:** each tool call (add task, recall memory, send email…) hits `/api/tools`, which reads or writes Supabase and returns the result for Gemini to speak.
- **Memory:** facts are embedded with `gemini-embedding-001` and searched with pgvector, so "what does my sister like?" finds the right memories.
- **Telegram + scheduler:** Supabase Edge Functions run the Telegram bot. `pg_cron` fires every minute for reminders and the daily briefs.

Main files: [`src/lib/useStacy.ts`](src/lib/useStacy.ts) (voice session) · [`src/lib/persona.ts`](src/lib/persona.ts) (personality) · [`src/app/api/tools/route.ts`](src/app/api/tools/route.ts) (tool runner) · [`supabase/functions/_shared/`](supabase/functions/_shared) (memory, Gmail, Telegram brain) · [`src/three/`](src/three) (3D character)

## Build your own Stacy in ~30 minutes

You need **Node.js 20+** and free accounts on [Google AI Studio](https://aistudio.google.com/apikey), [Supabase](https://supabase.com) and [Vercel](https://vercel.com).

```bash
git clone https://github.com/AbhijeetPanda02/stacy-ai.git
cd stacy-ai
npm install
cp .env.example .env.local        # then fill in your name, Gemini key, Supabase keys and a password
node --env-file=.env.local scripts/make-setup-sql.mjs   # paste supabase/setup.local.sql into Supabase → SQL Editor → Run
npm run dev                       # open http://localhost:3000 and say hi 👋
```

Then deploy:

```bash
node --env-file=.env.local scripts/deploy-vercel.mjs --env       # web app on Vercel
node --env-file=.env.local scripts/deploy-phase2.mjs             # optional: Telegram bot + scheduler
```

📖 **New to this? Follow the [full step-by-step guide](docs/BUILD_GUIDE.md).** It covers every key, every click and the common errors.

## Customise it with Claude Code

This repo includes a [`CLAUDE.md`](CLAUDE.md) that explains the whole codebase to an AI coding agent. Open the folder in [Claude Code](https://claude.com/claude-code) and just ask:

> *"Rename my assistant to Jarvis, give him a deeper voice, make him speak only English and add a tool that tells me the weather."*

Some ideas to try:
- Change the name, voice and personality (`.env.local` + `src/lib/persona.ts`)
- Add a new tool: describe it to Claude and point it at `src/lib/toolDefs.ts`
- Swap the 3D character for your own style (`src/three/`)
- Change the timezone and daily brief times (see "Timezone" in `CLAUDE.md`)

## Privacy & safety

- The app is locked behind your own password (`APP_PASSWORD`).
- Keys live only in `.env.local`, Vercel env vars and Supabase secrets. `.env*` is git-ignored.
- Emails and calendar invites are **never** sent without reading them back and getting your spoken "yes".
- Free-tier note: on Gemini's free tier, Google may use inputs to improve its products. Use a paid key for sensitive conversations.

## Credits

Built by **[Abhijeet Panda](https://github.com/AbhijeetPanda02)** with [Claude Code](https://claude.com/claude-code) as coding partner.
Offline stop-word detection uses [vosk-browser](https://github.com/ccoreilly/vosk-browser) with the Vosk small English model (Apache 2.0).

If you build your own Stacy, ⭐ the repo and tag me. I'd love to see what you make!

MIT licensed. See [LICENSE](LICENSE).
