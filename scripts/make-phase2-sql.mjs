// Fills in the Phase 2 SQL with this project's URL + cron secret and copies it to the clipboard.
// Run: node --env-file=.env.local scripts/make-phase2-sql.mjs
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";

const sql = readFileSync(new URL("../supabase/phase2.template.sql", import.meta.url), "utf8")
  .replaceAll("__PROJECT_URL__", process.env.NEXT_PUBLIC_SUPABASE_URL)
  .replaceAll("__CRON_SECRET__", process.env.CRON_SECRET);
execSync("clip", { input: sql });
console.log(`Phase 2 SQL copied to clipboard (${sql.length} chars).`);
