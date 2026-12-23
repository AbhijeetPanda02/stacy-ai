// One-shot cloud setup: scheduler SQL, secrets, Supabase Edge Functions and the Telegram webhook.
// Run: node --env-file=.env.local scripts/deploy-supabase.mjs   (add --functions-only to redeploy just the functions)
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";

const E = process.env;
const ref = new URL(E.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
const api = (path, init = {}) => fetch(`https://api.supabase.com/v1/projects/${ref}${path}`, {
  ...init, headers: { Authorization: `Bearer ${E.SUPABASE_ACCESS_TOKEN}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
});
const step = (s) => console.log(`\n▶ ${s}`);
const need = ["SUPABASE_ACCESS_TOKEN", "TELEGRAM_BOT_TOKEN", "GEMINI_API_KEY", "CRON_SECRET", "TELEGRAM_WEBHOOK_SECRET", "PAIR_CODE"];
for (const k of need) if (!E[k]) { console.error(`Missing ${k} in .env.local`); process.exit(1); }

const SKIP_DB = process.argv.includes("--functions-only");
// 1) database
if (!SKIP_DB) step("Database: task pads, settings, telegram log, scheduler");
const sql = readFileSync(new URL("../supabase/migrations/02_task_pads_and_scheduler.template.sql", import.meta.url), "utf8")
  .replaceAll("__PROJECT_URL__", E.NEXT_PUBLIC_SUPABASE_URL).replaceAll("__CRON_SECRET__", E.CRON_SECRET)
  + "\n" + readFileSync(new URL("../supabase/migrations/03_google_accounts.sql", import.meta.url), "utf8")
  + "\n" + readFileSync(new URL("../supabase/migrations/04_people_and_memories.sql", import.meta.url), "utf8")
  + "\n" + readFileSync(new URL("../supabase/migrations/05_memory_search.sql", import.meta.url), "utf8");
let r;
if (!SKIP_DB) {
  r = await api("/database/query", { method: "POST", body: JSON.stringify({ query: sql }) });
  console.log(r.ok ? "  ok" : `  FAILED ${r.status}: ${(await r.text()).slice(0, 300)}`);
  if (!r.ok) process.exit(1);
}

// 2) secrets for the edge functions
step("Cloud secrets");
const secrets = ["GEMINI_API_KEY", "TELEGRAM_BOT_TOKEN", "CRON_SECRET", "TELEGRAM_WEBHOOK_SECRET", "PAIR_CODE", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "TAVILY_API_KEY", "USER_TIMEZONE", "MORNING_TIME", "NIGHT_TIME"]
  .filter((name) => E[name]).map((name) => ({ name, value: E[name] })).concat([
    { name: "USER_NAME", value: E.USER_NAME || E.NEXT_PUBLIC_USER_NAME || "friend" },
    { name: "ASSISTANT_NAME", value: E.NEXT_PUBLIC_ASSISTANT_NAME || "Stacy" },
    { name: "TUTOR_MODE", value: E.NEXT_PUBLIC_TUTOR_MODE === "on" ? "on" : "off" },
  ]);
r = await api("/secrets", { method: "POST", body: JSON.stringify(secrets) });
console.log(r.ok ? `  ok (${secrets.length} secrets)` : `  FAILED ${r.status}: ${(await r.text()).slice(0, 300)}`);
if (!r.ok) process.exit(1);

// 3) edge functions (bundled by Supabase's servers, no Docker needed)
for (const fn of ["stacy-cron", "stacy-telegram"]) {
  step(`Deploy function ${fn}`);
  execSync(`npx --yes supabase@latest functions deploy ${fn} --project-ref ${ref} --no-verify-jwt --use-api --yes`, {
    stdio: "inherit", env: { ...E }, cwd: new URL("..", import.meta.url),
  });
}

// 4) telegram webhook
step("Telegram webhook");
const tg = (m, body) => fetch(`https://api.telegram.org/bot${E.TELEGRAM_BOT_TOKEN}/${m}`, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
}).then((x) => x.json());
const wh = await tg("setWebhook", {
  url: `${E.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/stacy-telegram`,
  secret_token: E.TELEGRAM_WEBHOOK_SECRET, allowed_updates: ["message", "edited_message"], drop_pending_updates: true,
});
console.log(wh.ok ? "  ok" : `  FAILED: ${JSON.stringify(wh)}`);
await tg("setMyCommands", { commands: [{ command: "start", description: "Connect to Stacy" }] });
const me = await tg("getMe", {});
console.log(`\n✅ Done. Pairing link: https://t.me/${me.result.username}?start=<PAIR_CODE from .env.local>`);
