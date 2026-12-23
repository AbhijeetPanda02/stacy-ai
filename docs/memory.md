# Her memory

Open it with the **heart** button in the app, or go to `/memory`.

## Bring what another assistant knows

Pick **ChatGPT**, **Claude** or **Gemini**, copy the message shown there, send it in a new chat, then paste the whole answer back and press **Read it**.

Nothing is saved yet. You first see a list of every fact and person:

- **Tick or untick** each one.
- Exact repeats are left out for you.
- If something is close to what she already knows, she shows both. Choose **Keep both**, **Replace the old one** or **Skip**.

## Use a file

**A file** accepts `.txt`, `.md` and `conversations.json` from a ChatGPT or Claude data export. Ask for the export in that app's settings, wait for the email, download it and unzip it.

- The file is opened in your browser. Only the messages *you* wrote are used, newest first.
- Up to about 100,000 characters are read, so the free AI limits aren't used up. The page tells you if older messages were left out.
- That text goes to Google's Gemini to be sorted into facts. On the free tier Google may use it to improve its products. A short summary from the assistant is more private than a full export.

## Type it yourself

**Type it** takes plain sentences:

> My sister Riya loves K-dramas and her birthday is 12 March. I call her Riyu. My best friend Arjun just moved to Pune.

Or scroll to **My people** and fill in a card for each person: what you call them, birthday, language, what they love.

## Keep it up to date

- **Talk to her.** She saves lasting things as you say them.
- **Refresh once a month.** After your first import, the ChatGPT, Claude and Gemini tabs offer **Only what's new**.
- **Live link.** See below.

## Live link

This lets Claude or ChatGPT read and add to her memory, so you can say *"update Stacy's memory with what's new about me"*. It's off until you turn it on. It can't read your email, send anything or delete anything.

**1. Turn it on.** Stacy has to be [online on Vercel](setup/05-deploy-vercel.md) first. Make a long random token:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Add it as `MEMORY_LINK_TOKEN` in Vercel (**Settings → Environment Variables**) and redeploy. If you said yes to the live link during `npm run setup`, the token is already in your `.env.local`.

**2. Connect Claude.** In Claude, open **Settings → Connectors → Add custom connector**:

| Field | Value |
|---|---|
| URL | `https://YOUR-APP.vercel.app/api/mcp` |
| Sign-in | No sign-in |
| Request header | `Authorization` = `Bearer YOUR_TOKEN` |

[Claude's connector help](https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors) shows the current screens.

**2b. Or connect ChatGPT.** Custom connectors need its developer mode, and which plans have it changes, so check [OpenAI's help page](https://help.openai.com/en/articles/12584461-developer-mode-and-mcp-connectors). Choose no authentication and use this address:

```
https://YOUR-APP.vercel.app/api/mcp/YOUR_TOKEN
```

This address contains your token. Treat it like a password.

**3. Try it.** Ask: *"What does Stacy remember about me?"* Then: *"Save to Stacy that I started learning the guitar."*

**Turn it off** by removing `MEMORY_LINK_TOKEN` and redeploying. If the token ever leaks, replace it with a new one.

## Take it with you

**Download everything she knows** gives you a Markdown file you can read, keep as a backup or paste into another assistant.
