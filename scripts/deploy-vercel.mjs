// Deploys the Stacy web app to Vercel (project name from VERCEL_PROJECT, default "stacy-ai") with env vars from .env.local.
// Run: node --env-file=.env.local scripts/deploy-vercel.mjs   (add --env to (re)upload env vars)
import { execSync } from "node:child_process";

const E = process.env;
const cwd = new URL("..", import.meta.url);
const run = (cmd, input) => execSync(`npx --yes vercel@latest ${cmd}`, { cwd, input, stdio: input ? ["pipe", "inherit", "inherit"] : "inherit", env: { ...E, VERCEL_TELEMETRY_DISABLED: "1" } });

const PROJECT = E.VERCEL_PROJECT || "stacy-ai";
console.log(`▶ Link project ${PROJECT}`);
run(`link --yes --project ${PROJECT}`);

if (process.argv.includes("--env")) {
  const NAMES = ["GEMINI_API_KEY", "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "APP_PASSWORD", "SESSION_SECRET", "TELEGRAM_BOT_TOKEN", "TAVILY_API_KEY", "MEMORY_LINK_TOKEN", "NEXT_PUBLIC_USER_NAME", "NEXT_PUBLIC_ASSISTANT_NAME", "NEXT_PUBLIC_DEFAULT_VOICE", "NEXT_PUBLIC_TUTOR_MODE"];
  for (const n of NAMES) {
    if (!E[n]) { console.log(`  skip ${n} (empty)`); continue; }
    try { execSync(`npx --yes vercel@latest env rm ${n} production --yes`, { cwd, stdio: "ignore" }); } catch {}
    run(`env add ${n} production`, E[n]);
    console.log(`  set ${n}`);
  }
}

console.log("▶ Deploy to production");
run("deploy --prod --yes");
