# Customizing

Stacy is meant to be changed. The fastest way is to open the folder in [Claude Code](https://claude.com/claude-code) and describe what you want. [`CLAUDE.md`](../CLAUDE.md) gives it a map of the project. This page covers the same ground for doing it by hand.

## Name, voice and language

| What | Where |
|---|---|
| Your name, her name | `NEXT_PUBLIC_USER_NAME`, `NEXT_PUBLIC_ASSISTANT_NAME`, `USER_NAME` in `.env.local` |
| Voice | `NEXT_PUBLIC_DEFAULT_VOICE`: one of Gemini Live's prebuilt voices, e.g. `Aoede`, `Kore`, `Leda`, `Puck`, `Charon`, `Fenrir` |
| Stop words | `STOP_WORDS` in `src/lib/ears.ts`. If you rename her, add the new name here so it interrupts her. |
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

Ask Claude Code: *"Add a get_weather tool using the free Open-Meteo API, available in voice and Telegram."*

## Timezone

The web app uses your browser's timezone automatically. The cloud side (Telegram, scheduler) is set to India time (UTC+5:30, `330` minutes). To change it, update these together:

- `TZ_MIN` in `supabase/functions/_shared/stacy.ts`
- the two `330` values and the "India time" wording in `supabase/functions/_shared/brain.ts`
- `Asia/Kolkata` in `supabase/migrations/02_task_pads_and_scheduler.template.sql` (which day a task belongs to)
- `MORNING` and `NIGHT` in `supabase/functions/stacy-cron/index.ts`: brief times in minutes after local midnight

Then redeploy with `node --env-file=.env.local scripts/deploy-supabase.mjs`. Asking Claude Code *"switch the cloud timezone to Europe/London"* covers all of these.

## Look

- 3D character and animations: `src/three/character.ts`, `src/three/director.ts`
- City backdrop: `src/components/CityBackdrop.tsx`
- Colours, fonts, panels: `src/app/globals.css`
- App icon: `src/app/icon.svg`, then regenerate the PNGs with `npm i -D sharp && node scripts/make-icons.mjs`

## Backups

`scripts/backup-data.mjs` exports notes, tasks, people and memories to `Documents/Stacy-backups/` (outside the repo, because it holds personal details). On Windows, `scripts/schedule-backup.ps1` schedules it weekly.
