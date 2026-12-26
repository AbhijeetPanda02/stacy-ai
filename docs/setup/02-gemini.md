# 2. Gemini API key

Gemini Live gives Stacy her voice and handles the conversation. A text model handles "think harder", the Telegram chat and memory search.

1. Open [aistudio.google.com/apikey](https://aistudio.google.com/apikey) and sign in with your Google account.
2. Click **Create API key**. If asked, let it create a new Google Cloud project.
3. Copy the key into `.env.local`:

   ```env
   GEMINI_API_KEY=your-key
   ```

**About the free tier**
- It's enough for daily personal use. Limits are per minute and per day. If you hit one, she switches to a backup voice line or asks you to try again shortly.
- On the free tier, Google may use your inputs to improve its products. If you plan to discuss sensitive things, turn on billing for the key in AI Studio. Personal use usually costs very little.

**Security:** the key stays on the server. The browser only receives a short-lived, single-use token from `/api/token`, so your key never reaches the page.

A brand-new key can take a minute to start working.

**Check:** the key is pasted with no spaces or quotes around it.

→ Next: [3. Supabase](03-supabase.md)
