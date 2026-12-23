// Friendly setup: asks a few questions, tests every key and writes .env.local.
// Run: npm run setup      (safe to run again: press Enter to keep what you have)
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import readline from "node:readline";
import { bad, bold, checkDatabase, checkGemini, cyan, dim, good, isPublicKey, pink, readEnv, setupSql, supabaseApi, writeEnv, yellow } from "./lib.mjs";

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const lines = rl[Symbol.asyncIterator]();
async function ask(q, { def = "", check } = {}) {
  for (;;) {
    rl.setPrompt(`  ${q}${def ? dim(` [${def}]`) : ""} ${cyan("›")} `); // so editing keys redraw the question too
    rl.prompt();
    const n = await lines.next();
    if (n.done) { console.log(`\n\n${yellow("Stopped.")} What you finished is saved. Run ${bold("npm run setup")} again to continue.`); process.exit(1); }
    const v = n.value.trim() || def;
    const wrong = check?.(v);
    if (!wrong) return v;
    bad(wrong);
  }
}
const yes = async (q, def = "n") => /^y/i.test(await ask(`${q} (y/n)`, { def }));
const open = (url) => {
  console.log(`  ${cyan(url)}`);
  if (!process.stdin.isTTY) return;
  const [cmd, args] = process.platform === "win32" ? ["rundll32", ["url.dll,FileProtocolHandler", url]] : process.platform === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
  spawn(cmd, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
};
function copy(text) { // to the clipboard, if this computer has a tool for it
  const [cmd, ...args] = process.platform === "win32" ? ["clip"] : process.platform === "darwin" ? ["pbcopy"] : ["xclip", "-selection", "clipboard"];
  return new Promise((ok) => {
    const p = spawn(cmd, args, { stdio: ["pipe", "ignore", "ignore"] });
    p.on("error", () => ok(false)).on("close", (c) => ok(c === 0));
    p.stdin.on("error", () => {});
    p.stdin.end(text);
  });
}
const step = (n, title, why) => console.log(`\n${pink(bold(`${n}/4  ${title}`))}\n  ${dim(why)}\n`);
const plain = (max) => (v) => (!v ? "Please type something." : v.length > max ? `Keep it under ${max} characters.` : /["$\\`#]/.test(v) ? `Leave out these characters: " $ \\ \` #` : "");
const E = readEnv();
const old = (k, sample) => (E[k] && E[k] !== sample ? E[k] : "");

console.log(`\n${bold("Hi! Let's build your own Stacy.")}\n${dim("About 10 minutes. Everything here is free and no card is needed. Press Enter to accept a value in [brackets].")}`);

// ------------------------------------------------------------------ 1. you
step(1, "You and her", "She uses these names when you talk.");
const me = await ask("What should she call you?", { def: old("NEXT_PUBLIC_USER_NAME", "Alex"), check: plain(40) });
const her = await ask("What's her name?", { def: old("NEXT_PUBLIC_ASSISTANT_NAME") || "Stacy", check: plain(30) });
const zone = await ask("Your timezone?", { def: old("USER_TIMEZONE") || Intl.DateTimeFormat().resolvedOptions().timeZone,
  check: (z) => { try { new Intl.DateTimeFormat("en", { timeZone: z }); return ""; } catch { return "Use a name like Asia/Kolkata, Europe/London or America/New_York."; } } });
writeEnv({ NEXT_PUBLIC_USER_NAME: me, USER_NAME: me, NEXT_PUBLIC_ASSISTANT_NAME: her, USER_TIMEZONE: zone });
good(`Nice to meet you, ${me}.`);

// ------------------------------------------------------------------ 2. voice
step(2, "Her voice and brain (Gemini)", "Sign in with Google, click “Create API key”, and copy it.");
let key = old("GEMINI_API_KEY");
if (key && !(await checkGemini(key)).ok) key = "";
if (key) good("Your Gemini key already works.");
else open("https://aistudio.google.com/apikey");
while (!key) {
  const v = await ask("Paste the key", { check: (x) => (!x || /\s/.test(x) ? "Paste the key on its own, without spaces." : "") });
  const r = await checkGemini(v);
  if (r.ok) { key = v; good("Google accepts the key."); } else bad(r.why);
}
writeEnv({ GEMINI_API_KEY: key });

// ------------------------------------------------------------------ 3. memory
step(3, "Her memory (Supabase)", "A free private database. Only you can open it.");
let url = old("NEXT_PUBLIC_SUPABASE_URL", "https://YOUR-PROJECT-REF.supabase.co"), secret = old("SUPABASE_SERVICE_ROLE_KEY");
let state = url && secret ? await checkDatabase(url, secret) : { ok: false };
if (state.ok) good("Your database is already connected.");
else {
  if (!(url && secret && state.tables)) {
    console.log("  First, create a project (any name, the region closest to you) and wait until it's ready:");
    open("https://supabase.com/dashboard/new/_");
    await ask("Press Enter when the project is ready");
    console.log(`\n  Two ways to connect it:\n   ${bold("1")}  One token, and this script does the rest ${dim("(easiest)")}\n   ${bold("2")}  Copy two values and run the SQL yourself`);
    if ((await ask("1 or 2?", { def: "1", check: (v) => (/^[12]$/.test(v) ? "" : "Type 1 or 2.") })) === "1") await withToken();
    while (!state.ok && !state.tables) await byHand();
  }
  if (state.tables) await makeTables();
  if (!state.ok) { bad(state.why); console.log(`  Your answers are saved. Fix that, then run ${bold("npm run setup")} again.`); process.exit(1); }
  good("Database connected, and her memory is ready.");
}

async function withToken() {
  console.log("\n  Click “Generate new token”, then copy it. You can delete the token again once this is done.");
  open("https://supabase.com/dashboard/account/tokens");
  try {
    const token = await ask("Paste the token (starts with sbp_)", { check: (v) => (v ? "" : "Paste the token.") });
    const all = await supabaseApi(token, "/projects");
    if (!all.length) throw new Error("There's no project in this account yet.");
    all.forEach((p, i) => console.log(`   ${bold(i + 1)}  ${p.name} ${dim(p.region ?? "")}`));
    const n = all.length === 1 ? 1 : Number(await ask("Which project is for Stacy?", { check: (v) => (all[v - 1] ? "" : `Type a number from 1 to ${all.length}.`) }));
    const p = all[n - 1], ref = p.id ?? p.ref;
    if (!(await yes(`Create Stacy's tables in “${p.name}”?`, "y"))) return;
    const keys = await supabaseApi(token, `/projects/${ref}/api-keys?reveal=true`);
    const k = keys.find((x) => x.name === "service_role" && x.api_key) ?? keys.find((x) => x.type === "secret" && x.api_key && !x.api_key.includes("·"));
    if (!k) throw new Error("Couldn't read the project's key.");
    url = `https://${ref}.supabase.co`; secret = k.api_key;
    await supabaseApi(token, `/projects/${ref}/database/query`, { method: "POST", body: JSON.stringify({ query: setupSql() }) });
    for (let i = 0; i < 6; i++) { // new tables take a few seconds to show up
      state = await checkDatabase(url, secret);
      if (!state.tables) break;
      await new Promise((r) => setTimeout(r, 2000));
    }
    if (state.ok || state.tables) writeEnv({ NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: secret });
    if (await yes("Keep the token for the Telegram bot step later?")) writeEnv({ SUPABASE_ACCESS_TOKEN: token });
  } catch (e) { bad(`${e.message} Let's do it by hand instead.`); }
}

async function byHand() {
  console.log(`\n  In your project, open ${bold("Project Settings → API Keys")} (and Data API for the URL).`);
  url = await ask("Project URL", { check: (v) => (/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(v) || /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(v) ? "" : "It looks like https://abcdefgh.supabase.co") });
  url = url.replace(/\/$/, "");
  secret = await ask("service_role key (or a secret key, sb_secret_…)", { check: (v) => (!v ? "Paste the key." : isPublicKey(v) ? "That's the public key. She needs the service_role or secret key." : "") });
  state = await checkDatabase(url, secret);
  if (state.ok || state.tables) writeEnv({ NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: secret });
  else bad(state.why);
}

async function makeTables() {
  const copied = await copy(setupSql());
  console.log(`\n  Last thing: create her tables. ${copied ? "The SQL is already on your clipboard." : `Copy everything in ${bold("supabase/setup.sql")}.`}\n  Paste it into the SQL Editor and click ${bold("Run")}.`);
  const ref = /^https:\/\/([a-z0-9-]+)\.supabase\.co/.exec(url)?.[1];
  open(ref ? `https://supabase.com/dashboard/project/${ref}/sql/new` : url);
  for (let i = 0; i < 5 && state.tables; i++) {
    await ask("Press Enter when it says “Success”");
    state = await checkDatabase(url, secret);
    if (state.tables) bad(`Not there yet (${state.why}). Make sure you pasted the whole file.`);
  }
}

// ------------------------------------------------------------------ 4. lock
step(4, "Her lock", "She'll know a lot about you, so the app always asks for a password.");
let pw = old("APP_PASSWORD");
if (pw.length >= 8) good("You already have a password.");
else {
  const v = await ask("Choose a password (8+ characters), or press Enter to get a strong one", { check: (x) => (!x ? "" : x.length < 8 ? "Use at least 8 characters." : plain(100)(x) || (/\s/.test(x) ? "Leave out spaces." : "")) });
  pw = v || randomBytes(9).toString("base64url");
  if (!v) good(`Your password: ${bold(pw)}  ${dim("(also in .env.local)")}`);
}
const lock = { APP_PASSWORD: pw };
if (old("SESSION_SECRET").length < 32) lock.SESSION_SECRET = randomBytes(32).toString("hex");
if (!old("MEMORY_LINK_TOKEN") && (await yes(`Let Claude or ChatGPT update ${her}'s memory later? You can turn this on any time`))) {
  lock.MEMORY_LINK_TOKEN = randomBytes(32).toString("hex");
  good("Live link is on. docs/memory.md shows how to connect.");
}
writeEnv(lock);

console.log(`\n${pink(bold(`${her} is ready.`))}\n
  ${bold("npm run dev")}      then open ${cyan("http://localhost:3000")} and press “Talk to ${her}”
  ${bold("npm run doctor")}   if anything acts up\n
  ${dim("Next: teach her about you on the memory page, then put her on your phone (docs/setup/05-deploy-vercel.md).")}\n`);
rl.close();
