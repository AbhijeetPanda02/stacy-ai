// Checks your setup and says what to fix. Changes nothing. Run: npm run doctor
import { bad, bold, checkDatabase, checkGemini, dim, good, isPublicKey, readEnv } from "./lib.mjs";

const E = readEnv();
let problems = 0;
const test = (ok, yes, no) => { if (ok) good(yes); else { bad(no); problems++; } return ok; };
const optional = (on, name, doc) => console.log(`  ${on ? "●" : dim("○")} ${name}${on ? "" : dim(` (off, see ${doc})`)}`);

console.log(`\n${bold("Checking your assistant")}\n`);
test(Number(process.versions.node.split(".")[0]) >= 20, `Node.js ${process.versions.node}`, `Node.js ${process.versions.node} is too old. Install version 20 or newer from nodejs.org.`);
if (!test(Object.keys(E).length > 0, ".env.local found", "No .env.local yet. Run: npm run setup")) process.exit(1);

test(E.NEXT_PUBLIC_USER_NAME && E.NEXT_PUBLIC_ASSISTANT_NAME, `${E.NEXT_PUBLIC_ASSISTANT_NAME} works for ${E.NEXT_PUBLIC_USER_NAME}`, "Names are missing. Run: npm run setup");
const g = E.GEMINI_API_KEY ? await checkGemini(E.GEMINI_API_KEY) : { why: "GEMINI_API_KEY is empty." };
test(g.ok, "Gemini key works", `Gemini: ${g.why}`);
const url = E.NEXT_PUBLIC_SUPABASE_URL ?? "", key = E.SUPABASE_SERVICE_ROLE_KEY ?? "";
if (!url || url.includes("YOUR-PROJECT-REF") || !key) test(false, "", "Supabase URL or key is empty. Run: npm run setup");
else if (isPublicKey(key)) test(false, "", "SUPABASE_SERVICE_ROLE_KEY holds the public key. Use the service_role or secret key.");
else { const d = await checkDatabase(url, key); test(d.ok, "Database connected, all tables there", `Database: ${d.why}${d.tables ? ". Run supabase/setup.sql in the SQL Editor." : ""}`); }
test((E.APP_PASSWORD ?? "").length >= 8, "Password is set", "APP_PASSWORD needs at least 8 characters.");
test((E.SESSION_SECRET ?? "").length >= 32, "Session secret is set", "SESSION_SECRET needs at least 32 characters. Run: npm run setup");
const leaked = Object.keys(E).filter((k) => k.startsWith("NEXT_PUBLIC_") && /KEY|SECRET|TOKEN|PASSWORD/.test(k));
if (leaked.length) test(false, "", `Rename ${leaked.join(", ")}: anything starting with NEXT_PUBLIC_ is visible to everyone.`);

console.log(`\n${bold("Extras")}`);
optional(E.TELEGRAM_BOT_TOKEN, "Telegram bot", "docs/setup/06-telegram.md");
optional(E.GOOGLE_CLIENT_ID && E.GOOGLE_CLIENT_SECRET, "Gmail and Calendar", "docs/setup/07-google.md");
optional(E.TAVILY_API_KEY, "Web search", "docs/setup/08-web-search.md");
optional((E.MEMORY_LINK_TOKEN ?? "").length >= 32, "Live memory link", "docs/memory.md");

console.log(problems ? `\n${problems === 1 ? "1 thing" : `${problems} things`} to fix.\n` : "\nAll good. Start her with: npm run dev\n");
process.exitCode = problems ? 1 : 0;
