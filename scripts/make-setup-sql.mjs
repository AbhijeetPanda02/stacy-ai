// Builds the complete database setup (all tables, memory search and the scheduler) into one file
// you can paste into Supabase → SQL Editor → Run. Works on Windows, macOS and Linux.
// Run: node --env-file=.env.local scripts/make-setup-sql.mjs
import { readFileSync, writeFileSync } from "node:fs";

const E = process.env;
for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "CRON_SECRET"]) {
  if (!E[k]) { console.error(`Missing ${k} in .env.local`); process.exit(1); }
}
const read = (f) => readFileSync(new URL(`../supabase/${f}`, import.meta.url), "utf8");
const sql = [
  read("schema.sql"),
  read("phase2.template.sql").replaceAll("__PROJECT_URL__", E.NEXT_PUBLIC_SUPABASE_URL).replaceAll("__CRON_SECRET__", E.CRON_SECRET),
  read("phase3.sql"),
  read("phase5.sql"),
  read("phase6.sql"),
].join("\n\n");
const out = new URL("../supabase/setup.local.sql", import.meta.url);
writeFileSync(out, sql);
console.log(`Wrote supabase/setup.local.sql (${sql.length} chars). Paste it into Supabase → SQL Editor → Run.`);
console.log("It contains your CRON_SECRET, so it is git-ignored. Delete it after running.");
