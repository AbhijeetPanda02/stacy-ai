<div align="center">

<img src="docs/images/hero.png" width="100%" alt="Stacy flying over a night city. Build your own AI best friend." />

<br />

[![Stars](https://img.shields.io/github/stars/AbhijeetPanda02/stacy-ai?style=for-the-badge&color=FFE600&labelColor=141414&label=STARS)](https://github.com/AbhijeetPanda02/stacy-ai)
![Cost](https://img.shields.io/badge/COST-FREE-FF2E63?style=for-the-badge&labelColor=141414)
![Setup](https://img.shields.io/badge/SETUP-ONE_COMMAND-00C2FF?style=for-the-badge&labelColor=141414)
[![License](https://img.shields.io/badge/LICENSE-MIT-8F7BFF?style=for-the-badge&labelColor=141414)](LICENSE)

### [Build yours](#build-yours) &nbsp;·&nbsp; [What she can do](#what-she-can-do) &nbsp;·&nbsp; [Teach her about you](#teach-her-about-you) &nbsp;·&nbsp; [Get help](docs/troubleshooting.md)

</div>

Stacy is a voice assistant you build and own. You talk, she talks back, and she remembers. Tell her your sister's birthday once and she'll remind you on the day. Your memories are stored in your own private database.

<div align="center">
<img src="docs/images/demo.gif" width="100%" alt="Demo: Stacy sets a reminder, remembers what your sister likes, and adds a gift to tomorrow's list" />
<sub>The real app with sample data and a scripted conversation.</sub>
</div>

## Build yours

**Free to build, and no coding needed.** You mostly copy, paste and answer a few questions. Set aside about an hour, and you'll have an assistant of your own.

<img src="docs/images/steps.png" width="100%" alt="Four steps: get the code, give her a voice with a free Gemini key, give her memory with a free Supabase project, say hello" />

### The easy way: let your AI build her

Using Claude Code, Codex, Cursor or another AI coding tool? Paste this into it:

```text
Set up my own Stacy from https://github.com/AbhijeetPanda02/stacy-ai
Read AGENTS.md in that repo and follow "Set her up for someone".
Guide me one step at a time. I'm a beginner.
```

No AI coding tool yet? Some, like [Codex](https://developers.openai.com/codex/pricing), have a free plan with limits. Others, like Claude Code, need a paid one. You can also build her without any AI tool, using the steps below.

Your AI downloads her, checks your computer and walks you through the rest. You type your keys into the setup window yourself, never into the chat.

### Or do it yourself

**You need** a computer with [Node.js](https://nodejs.org) (version 20.12 or newer), [Git](https://git-scm.com) and a Google account. No credit card.

**On Windows,** type the commands in **Command Prompt** (press Start, type `cmd`, press Enter). PowerShell often blocks `npm`.

**1. Get the code**

```bash
git clone https://github.com/AbhijeetPanda02/stacy-ai.git
cd stacy-ai
npm install
```

**2. Set her up**

```bash
npm run setup
```

It asks your name, helps you get the two free keys, tests them, creates her memory and picks a password. You can stop and continue any time.

**3. Say hello**

```bash
npm run dev
```

Open [localhost:3000](http://localhost:3000) and press **Talk to Stacy**. Keep that window open while you use her.

**Next time,** open a terminal, go to the folder with `cd stacy-ai` and run `npm run dev` again. Or [put her online](docs/setup/05-deploy-vercel.md) once and open her any time, even from your phone.

Something not working? `npm run doctor` checks everything and tells you what to fix.

**Next:** [put her on your phone](docs/setup/05-deploy-vercel.md) &nbsp;·&nbsp; [add Telegram](docs/setup/06-telegram.md) &nbsp;·&nbsp; [connect Gmail and Calendar](docs/setup/07-google.md) &nbsp;·&nbsp; [web search](docs/setup/08-web-search.md) &nbsp;·&nbsp; [full guide](docs/setup/README.md)

## What she can do

<table>
<tr>
<td width="50%"><img src="docs/images/feature-talk.png" alt="Stacy answering a question out loud" /><br /><b>Talks like a friend</b><br />Real-time voice in English, Hindi and Hinglish. Say "wait" and she stops. The TV can't cut her off.</td>
<td width="50%"><img src="docs/images/feature-memory.png" alt="Stacy remembering what your sister likes" /><br /><b>Remembers your life</b><br />You, your family, your friends, your plans. She finds things by meaning, not exact words.</td>
</tr>
<tr>
<td><img src="docs/images/feature-day.png" alt="Stacy with a task list and a reminder" /><br /><b>Runs your day</b><br />Tasks, notes and reminders. Anything unfinished moves to tomorrow.</td>
<td><img src="docs/images/feature-inbox.png" alt="Stacy reading an email and offering a reply" /><br /><b>Handles your inbox</b><br />Reads Gmail, writes replies and plans your calendar. Nothing is sent until you say yes.</td>
</tr>
<tr>
<td><img src="docs/images/feature-family.png" alt="Stacy greeting your sister by her nickname" /><br /><b>Knows your people</b><br />Your sister can say hi, and Stacy greets her by the name you call her.</td>
<td><img src="docs/images/feature-phone.png" alt="Stacy sending a morning plan and a night check-in" /><br /><b>Checks in on you</b><br />A morning plan, a night check-in and reminders on Telegram, in your timezone.</td>
</tr>
</table>

<img src="docs/images/moods.png" width="100%" alt="Stacy's moods: hello, listening, thinking, got it, oh wow, aw no" />

## Teach her about you

<img src="docs/images/memory.png" width="100%" alt="ChatGPT, Claude, Gemini, a file or your own words go into Stacy, who then knows you, your sister and your mom" />

ChatGPT or Claude may already know you well. Bring that with you:

1. Press the **heart** button in the app to open her memory.
2. Pick **ChatGPT**, **Claude** or **Gemini**, copy the ready-made message and send it there.
3. Paste the answer back. Stacy sorts it into facts and people.
4. Check the list, untick anything you don't want, and save.

No other assistant? Choose **Type it** and write about yourself and your family the way you'd tell a friend. You can also add people one by one.

<img src="docs/images/memory-review.png" width="100%" alt="The review screen: every new fact and person has a tick box before saving" />

### Keep her up to date

| Way | How it works |
|---|---|
| **Just talk** | She saves new things as you mention them. |
| **Monthly refresh** | Choose **Only what's new**, paste the answer, done. Things she already knows are skipped. |
| **Live link** | Connect Claude or ChatGPT once, then tell it *"update Stacy's memory"*. |

You can download everything she knows at any time. The [memory guide](docs/memory.md) has the details.

## Make her yours

Change her name, voice, personality or look. The easiest way is to open the folder in Claude Code, Codex, Cursor or any AI coding tool and ask:

> *"Rename her to Nova, give her a calmer voice, and add a tool that tells me the weather."*

The repo includes a [guide for AI coding tools](AGENTS.md). Prefer doing it by hand? See [Customizing](docs/customizing.md).

## What it costs

Nothing, as long as you stay on the free plans. Stacy herself is free and open source, and these are the services she uses:

| Service | What it does | Free plan |
|---|---|---|
| Google AI Studio | Her voice and thinking | Yes, with daily limits |
| Supabase | Her memory and Telegram | Yes |
| Vercel | Puts her on your phone | Yes, for personal use |
| Telegram | Messages (optional) | Yes |
| Tavily | Web search (optional) | About 1,000 searches a month |

If you reach a daily limit on Google's free plan, she needs a break until it resets. You only pay if you choose to upgrade a service. Your AI coding tool is separate and may have its own price. Free plans can change, so check each provider's current limits.

Supabase pauses free projects after about a week without enough use. Your memories are kept: [here's how to wake her up](docs/troubleshooting.md#memory).

## Your privacy

- The app is locked with your password, and your keys stay on the server.
- Memories, notes and tasks are stored in your own Supabase project.
- What you say, and text you import, goes to Google's Gemini to be understood. On the free tier Google may use it to improve its products, so leave out anything very private or use a paid key.
- Emails and invites only go out after she reads them back and you say yes.

## How it works

```mermaid
flowchart LR
    You((You)) -->|voice| App["Web app<br/>Next.js + Three.js"]
    App <-->|live audio| Gemini["Gemini Live"]
    App -->|actions| API["API routes"]
    API --> DB[("Supabase<br/>Postgres + pgvector")]
    API --> Google["Gmail + Calendar"]
    AI["Claude / ChatGPT"] -.->|live link| API
    TG((Telegram)) --> Fn["Edge Functions"]
    Cron["Every minute"] --> Fn
    Fn --> DB
```

Read [how she's built](docs/architecture.md) for the voice loop, the memory search and the security design.

## Join in

Built your own? [Show it off or ask a question](https://github.com/AbhijeetPanda02/stacy-ai/issues/new/choose). Ideas, fixes and new tools are welcome. If a setup step confused you, that's a bug, so please report it.

**If Stacy made you smile, [give her a star](https://github.com/AbhijeetPanda02/stacy-ai).** It helps other people find her.

---

<div align="center">

Made by [**Abhijeet Panda**](https://github.com/AbhijeetPanda02) with [Claude Code](https://claude.com/claude-code). Stop words by [vosk-browser](https://github.com/ccoreilly/vosk-browser). [MIT License](LICENSE).

</div>
