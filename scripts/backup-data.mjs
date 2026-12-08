// Exports Stacy's data to one JSON file on this laptop (outside the git repo: it holds family details).
// Google sign-in tokens are left out on purpose; reconnect Gmail if you ever restore.
// Run: node --env-file=.env.local scripts/backup-data.mjs
// With --auto (the weekly Windows task "Stacy weekly backup"): retries, and sends a Telegram message if it still fails.
import { createClient } from "@supabase/supabase-js";
import { appendFileSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const AUTO = process.argv.includes("--auto");
const dir = join(homedir(), "Documents", "Stacy-backups");
mkdirSync(dir, { recursive: true });
const log = (s) => { console.log(s); if (AUTO) appendFileSync(join(dir, "backup-log.txt"), `${new Date().toLocaleString("en-IN")}  ${s}\n`); };

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
// table -> a unique column to page by
const TABLES = { people: "id", memories: "id", notes: "id", tasks: "id", task_updates: "id", reminders: "id", conversations: "id", messages: "id", telegram_messages: "id", settings: "key" };
const PAGE = 1000;

async function backup() {
  const out = { exported_at: new Date().toISOString(), tables: {} };
  for (const [t, key] of Object.entries(TABLES)) {
    const rows = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await db.from(t).select("*").order(key).range(from, from + PAGE - 1);
      if (error) throw new Error(`${t}: ${error.message}`);
      rows.push(...data);
      if (data.length < PAGE) break;
    }
    if (t === "memories") for (const r of rows) delete r.embedding; // rebuilt automatically on the next recall
    out.tables[t] = rows;
  }
  const file = join(dir, `stacy-${out.exported_at.slice(0, 10)}.json`);
  writeFileSync(file + ".part", JSON.stringify(out, null, 1));
  renameSync(file + ".part", file); // a crash midway never damages an existing backup
  log(`Saved ${file} (${Object.entries(out.tables).map(([t, r]) => `${t}: ${r.length}`).join(", ")})`);
}

const tries = AUTO ? 4 : 1;
for (let i = 1; i <= tries; i++) {
  try { await backup(); break; } catch (e) {
    log(`Backup FAILED (try ${i} of ${tries}): ${e.message}`);
    if (i < tries) { await new Promise((r) => setTimeout(r, 60_000)); continue; }
    process.exitCode = 1;
    if (AUTO) {
      try {
        const { data } = await db.from("settings").select("value").eq("key", "telegram_chat_id").maybeSingle();
        if (data?.value) await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: data.value, text: "⚠️ This week's backup of my memories failed. Ask Claude to check it." }),
        });
      } catch { /* offline: the log file still has it */ }
    }
  }
}
