# Customizing

Stacy is meant to be changed. The fastest way is to open the folder in your AI coding tool (Claude Code, Codex, Cursor…) and describe what you want. [`AGENTS.md`](../AGENTS.md) gives it a map of the project. This page covers the same ground for doing it by hand.

## Name, voice and language

| What | Where |
|---|---|
| Your name, her name | `NEXT_PUBLIC_USER_NAME`, `NEXT_PUBLIC_ASSISTANT_NAME`, `USER_NAME` in `.env.local` |
| Voice | `NEXT_PUBLIC_DEFAULT_VOICE`: one of Gemini Live's prebuilt voices, e.g. `Aoede`, `Kore`, `Leda`, `Puck`, `Charon`, `Fenrir` |
| Stop words | `STOP_WORDS` in `src/lib/ears.ts`. Her name is added automatically. |
| Hindi / Hinglish replies | The *"If {name} speaks Hindi or Hinglish…"* line in `src/lib/persona.ts` |

`NEXT_PUBLIC_` values are baked in at build time: restart `npm run dev` or redeploy after changing them.

## Personality

Her whole personality is one prompt: `systemInstruction()` in [`src/lib/persona.ts`](../src/lib/persona.ts). It's plain English, split into *How you speak* and *What you do*. Edit it the way you'd brief a new assistant. What she says about herself lives in `supabase/functions/_shared/about.ts`.

The Telegram side has its own shorter prompt in `supabase/functions/_shared/brain.ts`.

## Adding a tool

A tool is something she can *do*, like a weather lookup, a Notion page or smart lights.

1. **Declare it** in [`src/lib/toolDefs.ts`](../src/lib/toolDefs.ts): a name, a description of when to use it, and its parameters. The description matters most, because Gemini reads it to decide when to call the tool.
2. **Implement it** in [`src/app/api/tools/route.ts`](../src/app/api/tools/route.ts): a `case` that does the work and returns a small JSON result.
3. **Mention it** in the prompt in `persona.ts` if it needs special rules (for example *"always confirm before…"*).
4. **Telegram too?** Put the definition and code in `supabase/functions/_shared/` so both sides share them, as `smart.ts` and `memory.ts` do.

Ask your AI tool: *"Add a get_weather tool using the free Open-Meteo API, available in voice and Telegram."*

## Timezone and daily messages

The web app uses your browser's timezone. Telegram and the daily messages use these values from `.env.local`:

```env
USER_TIMEZONE=Europe/London   # any name from the IANA list; daylight saving is handled
MORNING_TIME=06:30            # default 07:00
NIGHT_TIME=21:45              # default 22:30
```

After changing them, run `node --env-file=.env.local scripts/deploy-supabase.mjs --functions-only`.

## Tutor mode

Set `NEXT_PUBLIC_TUTOR_MODE=on` and she also teaches geopolitics and finance, with quizzes and debates. The lesson style is plain text in `supabase/functions/_shared/learn.ts`, so you can rewrite it for any subject.

## Look

- 3D character and animations: `src/three/character.ts`, `src/three/director.ts`
- City backdrop: `src/components/CityBackdrop.tsx`
- Colours, fonts, panels: `src/app/globals.css`
- App icon: `src/app/icon.svg`, then regenerate the PNGs with `npm i -D sharp && node scripts/make-icons.mjs`

## Backups

`scripts/backup-data.mjs` exports notes, tasks, people and memories to `Documents/Stacy-backups/` (outside the repo, because it holds personal details). On Windows, `scripts/schedule-backup.ps1` schedules it weekly.
