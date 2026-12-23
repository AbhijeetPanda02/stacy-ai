# How Stacy works

Stacy has two halves that share one database:

- **The voice app:** a Next.js app on Vercel. You talk; Gemini Live listens, thinks and talks back; API routes carry out what she decides to do.
- **The cloud companion:** two Supabase Edge Functions. One is the Telegram bot; the other is a scheduler that runs every minute for reminders and the daily briefs.

```mermaid
flowchart TB
    subgraph Browser
      Mic[Microphone] --> Gate{"Is she<br/>speaking?"}
      Gate -->|no| WS[Gemini Live websocket]
      Gate -->|yes| Ears["Offline stop-word listener<br/>Vosk, in the browser"]
      Ears -->|wait / stop / her name| Hush[Stop playback]
      WS --> Speaker[Speaker + 3D character]
    end
    WS -->|tool call| Tools["/api/tools"]
    Tools --> DB[(Supabase Postgres)]
    Tools --> G[Gmail / Calendar]
    Tools --> T[Tavily search]
    Token["/api/token"] -.->|single-use token| WS
    Context["/api/context"] -.->|today's pad + memories| WS
```

## The voice loop

1. When you press **Talk**, the app gets a **single-use, short-lived token** from `/api/token`. The real `GEMINI_API_KEY` never leaves the server.
2. At the same time it loads **context** from `/api/context`: today's and tomorrow's task pads, recent progress, what she remembers about you, and any birthdays today. This goes into the system prompt from `src/lib/persona.ts`.
3. The browser opens a websocket to **Gemini Live** and streams 16 kHz microphone audio in 64 ms chunks. Gemini decides when you've finished speaking (after about 500 ms of silence) and replies with audio, which is played back as it arrives.
4. If a model is overloaded, the app moves to a **backup live model** with the same voice, so you hear a short notice instead of silence.

Main file: [`src/lib/useStacy.ts`](../src/lib/useStacy.ts).

## Tools

Gemini doesn't touch your data directly. It **calls tools** declared in [`src/lib/toolDefs.ts`](../src/lib/toolDefs.ts) and in the shared files under `supabase/functions/_shared/`. Each call goes to [`/api/tools`](../src/app/api/tools/route.ts), runs on the server with the Supabase service key, and returns a small JSON result that she turns into speech.

| Group | Tools |
|---|---|
| Notes | `add_note`, `search_notes`, `delete_note` |
| Task pads | `add_task`, `list_tasks`, `show_pad`, `move_task`, `complete_task`, `remove_task`, `add_task_update`, `finish_checkin` |
| Reminders | `set_reminder`, `list_reminders`, `cancel_reminder` |
| Memory | `remember_fact`, `recall_memory`, `forget_fact`, `save_person`, `set_speaker`, `message_for_owner`, `recall_conversations` |
| Google | `check_email`, `read_email`, `reply_email`, `send_email`, `list_events`, `create_event`, `delete_event`, `list_accounts`, `switch_account` |
| Thinking | `web_search`, `think_harder` |

Actions that reach other people (`send_email`, `reply_email`, `create_event` with guests, `delete_event`) use a **two-step confirm**. The first call returns a preview, which she reads to you. Only a second call with `confirmed=true`, after your yes, carries it out.

## Interruptions

A common problem with voice assistants is that any sound, like a TV or someone else talking, cuts them off. Stacy avoids this:

- **While she's speaking**, the microphone audio is **not** sent to Gemini. Gemini gets silence instead, so it can't be triggered by other voices.
- That audio goes to a small **offline speech recognizer** ([vosk-browser](https://github.com/ccoreilly/vosk-browser), ~40 MB, cached after the first load). It listens only for stop words: *wait, stop, hold on, hang on, one second,* and her name. *"But"* counts only if she didn't just say it herself.
- On a stop word she stops talking, and the last ~1.5 s of your audio is **replayed** to Gemini, so it hears what you said right after "wait".
- If the recognizer can't load, the app falls back to normal behaviour, where any voice interrupts.

Main file: [`src/lib/ears.ts`](../src/lib/ears.ts).

## Memory

Memory has two layers:

- **People** (`people` table): name, relation, what you call them, birthday, how you feel about them. Family members can talk to her too. She notices who's speaking (`set_speaker`) and greets them by the name *you* use.
- **Facts** (`memories` table): short statements like *"prefers tea over coffee"*, optionally linked to a person.

New facts are saved immediately. The next time she searches, any facts without an embedding get one from `gemini-embedding-001` (768 dimensions). `recall_memory` then embeds your question and searches with pgvector (`match_memories`), so *"what does my sister like?"* finds *"Riya loves chocolate cake"* without shared keywords.

At the start of each session, recent facts about you and the people in your life are added to her prompt, so everyday things don't need a search.

**Importing** ([`src/lib/memoryImport.ts`](../src/lib/memoryImport.ts)) sends text to Gemini in pieces, compares each new fact with what's stored (exact match, then embedding similarity) and shows a review screen. Only ticked items are saved.

**The live link** (`/api/mcp`) is a small MCP server with four tools: `get_profile`, `search_memory`, `save_memories` and `save_person`. It's off unless `MEMORY_LINK_TOKEN` is set.

Main file: [`supabase/functions/_shared/memory.ts`](../supabase/functions/_shared/memory.ts).

## Telegram and the scheduler

- `pg_cron` calls the `stacy-cron` Edge Function **every minute**, using a shared `CRON_SECRET`. It delivers due reminders, rolls unfinished tasks to the next day, and sends the morning plan and night check-in (7:00 and 22:30 in your timezone, unless you change them).
- `stacy-telegram` receives your messages through a webhook (checked with `TELEGRAM_WEBHOOK_SECRET`) and answers with a Gemini text model and the same shared tools. Only the chat paired with `PAIR_CODE` gets replies.
- Reminders are claimed once in the database. The app and Telegram never announce the same one twice, and if the cloud misses one, the open app delivers it.

## Security model

| Layer | Protection |
|---|---|
| App access | `APP_PASSWORD` → HMAC-signed session cookie (`SESSION_SECRET`). The middleware blocks every page and API route without it. |
| Gemini key | Server-only. The browser receives single-use tokens. |
| Database | Row Level Security on all tables with no public policies. Only the server's `service_role` key can read or write. |
| Live link | Off by default. Needs a 32+ character token, compared in constant time. Can't delete, send or read email. |
| Google | OAuth refresh tokens stored in your database. Sending anything needs a spoken confirmation. |
| Telegram | Webhook secret plus a single paired chat. |
| Scheduler | `x-cron-secret` header. |
