<div align="center">

<img src="src/app/icon.svg" width="88" alt="" />

# Stacy

**A personal voice assistant you own.**
She talks in real time, remembers what matters to you, runs your day and handles your inbox.
Built on free tiers, and yours to change.

<br />

<img src="docs/images/demo.gif" width="760" alt="Stacy drafting an email reply, setting a reminder and moving a task to tomorrow" />

<br />
<br />

[**Set it up**](docs/setup/README.md) &nbsp;·&nbsp; [How it works](docs/architecture.md) &nbsp;·&nbsp; [Make it yours](docs/customizing.md) &nbsp;·&nbsp; [Troubleshooting](docs/troubleshooting.md)

<br />

![Next.js 15](https://img.shields.io/badge/Next.js-15-111?logo=nextdotjs)
![Gemini Live](https://img.shields.io/badge/Gemini-Live%20API-1a73e8?logo=googlegemini&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20pgvector-3ECF8E?logo=supabase&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-3D-111?logo=threedotjs)
![MIT](https://img.shields.io/badge/license-MIT-blue)

</div>

---

Most voice assistants forget you the moment you close them. Stacy doesn't. Tell her your sister's birthday once and she'll remind you on the day. Say *"move the gym to tomorrow"* and your task pad updates. Ask *"anything important in my inbox?"* and she reads you the two emails that matter, then drafts the reply you dictate. She sends nothing until you say yes.

It's a full-stack project you deploy to your own accounts, so **your data stays in your database**, and you can rewrite any part of her.

## Features

| | |
|---|---|
| **Real-time conversation** | Speaks and listens through the Gemini Live API, with natural turn-taking. English, Hindi and Hinglish. |
| **Interrupt-proof** | An offline speech model in the browser listens only for *your* stop words ("wait", "stop", her name). TVs and other people in the room can't cut her off. |
| **Long-term memory** | Remembers facts about you, your family and friends, and recalls them **by meaning** using pgvector embeddings. |
| **Task pads** | Today and tomorrow lists. Unfinished tasks roll over, and she walks you through a check-in every night. |
| **Reminders** | One-off or repeating. Spoken in the app and sent to your phone on Telegram. |
| **Gmail & Calendar** | Check, read, reply, send and schedule across several Google accounts. She always reads it back first. |
| **Web search & "think harder"** | Live answers for news, scores and prices, plus a deeper model for planning, maths and decisions. |
| **Family mode** | Recognises who's talking and greets each person by the name *you* use for them. |
| **Telegram companion** | 7 AM plan, 10:30 PM check-in, reminders and text chat with the same memory and tools. |
| **Installable app** | A PWA with an animated 3D character and a password lock. Works on desktop and phone. |

## Quick start

You need Node.js 20+, a free [Gemini API key](https://aistudio.google.com/apikey) and a free [Supabase](https://supabase.com) project.

```bash
git clone https://github.com/AbhijeetPanda02/stacy-ai.git
cd stacy-ai
npm install
cp .env.example .env.local     # add your name, Gemini key, Supabase URL + key, and a password
```

In Supabase, open **SQL Editor**, paste in [`supabase/setup.sql`](supabase/setup.sql) and click **Run**. Then:

```bash
npm run dev                    # open http://localhost:3000 and press "Talk to Stacy"
```

That's the core. **The [setup guide](docs/setup/README.md) covers each step in detail**: getting every key, deploying to Vercel, installing on your phone, and adding Telegram, Gmail, Calendar and web search.

## How it works

```mermaid
flowchart LR
    You((You)) -- voice --> App["Web app / PWA<br/>Next.js · Three.js"]
    App <-- "live audio" --> Gemini["Gemini Live"]
    Gemini -- "tool calls" --> API["API routes<br/>(Vercel)"]
    API --> DB[("Supabase<br/>Postgres · pgvector")]
    API --> Google["Gmail · Calendar"]
    API --> Web["Web search"]
    TG((Telegram)) --> Fn["Edge Functions<br/>(Supabase)"]
    Cron["pg_cron<br/>every minute"] --> Fn
    Fn --> DB
```

The browser streams your voice to Gemini Live using a short-lived token, so your API key never reaches the page. When Gemini decides to act ("add a task", "recall what Riya likes", "reply to that email"), it calls a tool. A Next.js API route does the work in Supabase or Google and returns the result for her to speak. Telegram and the daily briefs run as Supabase Edge Functions, woken every minute by `pg_cron`.

More detail, including the memory design and the interruption logic, is in [docs/architecture.md](docs/architecture.md).

## Make it yours

Everything personal comes from `.env.local`: your name, her name and her voice. Her personality is a single prompt in [`src/lib/persona.ts`](src/lib/persona.ts), written in plain English.

The repo ships with a [`CLAUDE.md`](CLAUDE.md) that maps the codebase for AI coding agents. Open the folder in [Claude Code](https://claude.com/claude-code) and describe what you want:

> *"Rename her to Nova, use the Kore voice, and add a tool that tells me the weather."*

> *"Switch the daily briefs to London time and send the morning plan at 6:30."*

See [Customizing](docs/customizing.md) for adding tools, changing the look and more.

## What it costs

| Service | Used for | Free plan |
|---|---|---|
| Google AI Studio | Voice, conversation, embeddings | Free tier with daily limits |
| Supabase | Database, memory, Telegram functions, scheduler | Free project |
| Vercel | Hosting the web app | Hobby plan |
| Telegram | Bot | Free |
| Tavily | Web search | ~1,000 searches/month |

For personal use, all of this runs at **₹0 / $0**. Free plans change over time, so check each provider's current limits.

## Privacy and safety

- The app is locked behind your own password. Every API route checks the session.
- Keys stay on the server (`.env.local`, Vercel and Supabase secrets). The browser only gets a single-use voice token.
- Your data lives in your own Supabase project, with Row Level Security on every table.
- Emails, invites and calendar deletions are only carried out after she reads them back and you confirm.
- On Gemini's free tier, Google may use inputs to improve its products. Use a billed key for anything sensitive.

## Project structure

```
src/
  app/            pages and API routes (tools, token, login, Google OAuth, reminders)
  lib/            voice session, persona, tool definitions, stop-word listener
  three/          3D character and camera director
supabase/
  migrations/     database schema, in order
  functions/      Edge Functions: Telegram bot, scheduler, shared memory/Gmail/search code
scripts/          deploy, health check, backups
docs/             setup guide, architecture, customizing, troubleshooting
```

## Contributing

Issues and pull requests are welcome, especially new tools, timezone and language support, and setup fixes. If a step in the guide confused you, that's a bug: please [open an issue](https://github.com/AbhijeetPanda02/stacy-ai/issues/new/choose).

## Credits

Built by [**Abhijeet Panda**](https://github.com/AbhijeetPanda02), with [Claude Code](https://claude.com/claude-code) as pair programmer.
Stop-word detection uses [vosk-browser](https://github.com/ccoreilly/vosk-browser) and the Vosk small English model (Apache 2.0).

If you build your own, star the repo and share what you made.

Released under the [MIT License](LICENSE).
