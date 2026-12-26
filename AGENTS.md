# AGENTS.md: guide for AI coding tools

For Claude Code, Codex, Cursor, Gemini CLI or any other AI coding tool. There are two jobs here:

- **Someone wants their own Stacy** ("set her up for me"): follow [Set her up for someone](#set-her-up-for-someone).
- **Someone wants to change her:** use the code map below it.

## Set her up for someone

The person may never have coded before. Give them one step at a time in plain words, wait until it works, then go on. Don't change any code during setup.

**Keep their keys out of the chat.** Never ask for a key, token or password, and don't open, print or edit `.env.local`. They type secrets only into the setup window. If they paste one in the chat anyway, tell them to replace it with a new one. `npm run doctor` is safe to run: it never shows keys.

1. **Check the computer.** Run `node -v` (needs 20.12 or newer) and `git --version`. If one is missing, send them to [nodejs.org](https://nodejs.org) (the LTS version) or [git-scm.com](https://git-scm.com), then check again in a new terminal. On Windows, if `npm` says "running scripts is disabled", use `npm.cmd` instead. Don't change their security settings.
2. **Get the code.** Skip this if you're already in the project folder. Otherwise:
   ```bash
   git clone https://github.com/AbhijeetPanda02/stacy-ai.git
   cd stacy-ai
   ```
3. **Install.** Run `npm install`. Warnings are fine, errors aren't.
4. **Let them run the setup.** `npm run setup` asks questions, so it needs their own terminal. Don't run it yourself, and don't answer it for them. Tell them to open a new terminal window (on Windows, **Command Prompt**: Start, type `cmd`, Enter; PowerShell often blocks `npm`) and give them both commands, with the real full path:
   ```bash
   cd "<full path to the stacy-ai folder>"
   npm run setup
   ```
   On Windows, write `cd /d` instead of `cd`, so it also works on another drive.
   It takes about 10 minutes. Tell them what to expect: their name and timezone, a free Gemini key, a free Supabase project (option 1 is easiest) and a password. It opens the right web pages, and they can stop and run it again without losing anything. Ask them to say when it shows "is ready".
5. **Check it.** Run `npm run doctor`. If it lists problems, explain each one simply. For a missing or wrong key, they run `npm run setup` again. More fixes are in `docs/troubleshooting.md`.
6. **Start her.** Run `npm run dev` in the background and wait for the address, usually `http://localhost:3000`. They open it, enter their password, allow the microphone and press **Talk to Stacy**. If you can't keep a program running, have them run it in their terminal. Then show them how to open her next time: a terminal in this folder, `npm run dev`, and the same address.
7. **Teach her about them.** Show them the heart button. It brings in memories from ChatGPT, Claude or Gemini, or they can type about themselves and their family. Details: `docs/memory.md`.
8. **Offer the extras, one at a time.** Each has its own guide in `docs/setup/`: phone (`05`), Telegram (`06`), Gmail and Calendar (`07`), web search (`08`). Those guides ask for lines in `.env.local`: the person adds them in a text editor, not you. For the phone, if they don't have a GitHub fork, use Option B in `05`. Ask before anything that puts something online. Everything here works on free plans: never have them add a card or upgrade.

Setup is done when the doctor says "All good" and she has answered them out loud.

## What this is
A personal real-time voice assistant. A Next.js 15 web/PWA app streams the mic to **Gemini Live** (voice in, voice out). Gemini calls tools served by Next.js API routes, which read and write a **Supabase** Postgres database (with pgvector for memory search). A Telegram bot and a per-minute scheduler run as **Supabase Edge Functions** (Deno).

## Map of the code
| Path | What it does |
|---|---|
| `src/lib/persona.ts` | Names, default voice, live model and the **system prompt** (personality and rules). Start here for personality changes. |
| `src/lib/useStacy.ts` | Voice session: mic → Gemini Live websocket, audio playback, tool-call loop, interruptions |
| `src/lib/ears.ts` | Offline stop-word detection (vosk-browser, model in `public/vosk/`) so only the owner's "wait / stop / <name>" interrupts |
| `src/lib/toolDefs.ts` | Tool declarations sent to Gemini (notes, tasks, reminders…) |
| `src/app/api/tools/route.ts` | Runs every tool call server-side |
| `src/app/api/token/route.ts` | Issues short-lived Gemini Live tokens. The API key never reaches the browser. |
| `src/app/api/context/route.ts` | Loads today's/tomorrow's pads and memories into the prompt at session start |
| `src/app/api/login`, `src/middleware.ts` | Password lock (`APP_PASSWORD`, signed cookie with `SESSION_SECRET`) |
| `src/app/memory/page.tsx`, `src/components/MemoryImport.tsx` | Memory page: import with review, people and facts, download |
| `src/lib/memoryImport.ts` | Import logic: extract with Gemini, spot repeats (exact + embeddings), save, Markdown export |
| `src/lib/chatExport.ts` | Reads ChatGPT / Claude `conversations.json` in the browser |
| `src/app/api/mcp/`, `src/lib/memoryLink.ts` | Live memory link (MCP server, off unless `MEMORY_LINK_TOKEN` is set). Memory only: never add email, sending or deleting here. |
| `src/three/`, `src/components/` | Three.js 3D character, camera director, city backdrop |
| `supabase/functions/_shared/` | Shared by web + Telegram: `memory.ts` (facts, people, embeddings), `googleTools.ts` (Gmail/Calendar), `smart.ts` (web search, think harder), `learn.ts` (teaching mode), `about.ts` (what she says about herself), `brain.ts` (Telegram chat brain) |
| `supabase/functions/stacy-telegram/` | Telegram webhook (pairing via `/start <PAIR_CODE>`) |
| `supabase/functions/stacy-cron/` | Runs every minute: due reminders, morning plan, night check-in (times from env) |
| `supabase/migrations/` | Schema, in order (`01_core` … `05_memory_search`). `02_…template.sql` has `__PROJECT_URL__` / `__CRON_SECRET__` placeholders, filled by `deploy-supabase.mjs`. `supabase/setup.sql` = all migrations minus the scheduler, built by `scripts/make-setup-sql.mjs`. After editing a migration, rebuild it. |
| `scripts/` | `setup.mjs` (`npm run setup`), `doctor.mjs` (`npm run doctor`), shared `lib.mjs`, `deploy-vercel.mjs` (web app), `deploy-supabase.mjs` (scheduler, secrets, Edge Functions, Telegram webhook; `--functions-only`), `check-cloud.mjs` (health check), `sql.mjs` (run SQL via Management API), `make-setup-sql.mjs`, backups |

## Configuration
Everything personal is in `.env.local` (template: `.env.example`): `NEXT_PUBLIC_USER_NAME`, `NEXT_PUBLIC_ASSISTANT_NAME`, `NEXT_PUBLIC_DEFAULT_VOICE`, and `USER_NAME` for the Edge Functions. `NEXT_PUBLIC_*` values are baked in at build time, so restart `npm run dev` or redeploy after changing them.

## Common customisations
- **Rename / new personality:** edit env names, then the prompt text in `persona.ts` and `about.ts` (and `brain.ts` for Telegram). Stop words are in `ears.ts` (her name is added automatically).
- **New voice:** `NEXT_PUBLIC_DEFAULT_VOICE` (Gemini Live prebuilt voices, e.g. Aoede, Kore, Puck, Charon, Fenrir).
- **New tool:** 1) declare it in `toolDefs.ts` (or the shared defs in `_shared/` if Telegram should have it too), 2) implement it in `api/tools/route.ts`, 3) mention when to use it in the prompt in `persona.ts`, 4) if it needs a table, add `supabase/migrations/06_<name>.sql`, include it in `make-setup-sql.mjs` and `deploy-supabase.mjs`, and rebuild `setup.sql`.
- **Timezone:** the web app uses the browser's timezone. The cloud side uses `USER_TIMEZONE` (IANA name), `MORNING_TIME` and `NIGHT_TIME`; the maths is in `_shared/tz.ts`. Never hard-code an offset.
- **Tutor mode:** off unless `NEXT_PUBLIC_TUTOR_MODE=on`; text in `_shared/learn.ts`.
- **Language:** the "reply in Hindi/Hinglish" rule lives in `persona.ts`.
- **Look:** character and colours in `src/three/character.ts` and `globals.css`.

## Docs
User-facing docs live in `docs/` (setup guide in `docs/setup/`, `memory.md`, `architecture.md`, `customizing.md`, `troubleshooting.md`). If you change setup steps, env vars or file names, update them too.

## Rules for agents working here
- Never commit secrets. `.env*` and `*.local.sql` are git-ignored. Keep it that way.
- `SUPABASE_SERVICE_ROLE_KEY` is server-only: never import `src/lib/supabase.ts` into client components.
- Keep the "read back and wait for a clear yes" rule for sending email, invites or deleting events.
- After changing tools or prompts, test by voice with `npm run dev`. Type-check with `npx tsc --noEmit`.
