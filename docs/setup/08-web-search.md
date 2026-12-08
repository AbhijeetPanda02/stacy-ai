# 8. Web search (optional)

Gemini's built-in search has no free quota on most keys, so Stacy uses [Tavily](https://tavily.com) for anything that changes: news, scores, prices and releases.

1. Sign up at [tavily.com](https://tavily.com). The free plan includes about 1,000 searches a month, with no card needed.
2. Copy your API key (it starts with `tvly-`):

   ```env
   TAVILY_API_KEY=tvly-...
   ```

3. Add it to Vercel and redeploy. If you use Telegram, also run:

   ```bash
   node --env-file=.env.local scripts/deploy-supabase.mjs --functions-only
   ```

**Check:** ask *"What's the latest news on the stock market today?"* She mentions where the answer came from.

---

That's everything. Next, make her your own: [Customizing](../customizing.md).
