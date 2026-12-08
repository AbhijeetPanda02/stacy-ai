// Health check for the cloud part (scheduler, Telegram, functions). Run: node --env-file=.env.local scripts/check-cloud.mjs [morning|night]
const E = process.env;
const ref = new URL(E.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
const force = process.argv[2];

const cron = await fetch(`${E.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/stacy-cron${force ? `?force=${force}` : ""}`, {
  method: "POST", headers: { "x-cron-secret": E.CRON_SECRET, "Content-Type": "application/json" }, body: "{}",
});
console.log("stacy-cron:", cron.status, await cron.text());

const bad = await fetch(`${E.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/stacy-telegram`, { method: "POST", body: "{}" });
console.log("stacy-telegram without secret (should be 403):", bad.status);

const q = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
  method: "POST", headers: { Authorization: `Bearer ${E.SUPABASE_ACCESS_TOKEN}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query: "select status, return_message, start_time from cron.job_run_details order by start_time desc limit 3; " }),
});
console.log("scheduler runs:", JSON.stringify(await q.json()).slice(0, 400));

const wh = await (await fetch(`https://api.telegram.org/bot${E.TELEGRAM_BOT_TOKEN}/getWebhookInfo`)).json();
console.log("webhook:", wh.result?.url ? "set" : "MISSING", "pending:", wh.result?.pending_update_count, "last error:", wh.result?.last_error_message ?? "none");
