# CLAUDE.md: guide for AI coding agents

This file explains Stacy AI to Claude Code (or any coding agent), so you can customise your own assistant just by asking.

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
