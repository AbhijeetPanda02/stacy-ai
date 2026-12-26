// Shared helpers for setup.mjs and doctor.mjs.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const at = (f) => fileURLToPath(new URL(`../${f}`, import.meta.url));
export const ENV = at(".env.local");
export const readEnv = () => (existsSync(ENV) ? parseEnv(readFileSync(ENV, "utf8")) : {});
export const setupSql = () => readFileSync(at("supabase/setup.sql"), "utf8");

/** Writes values into .env.local, keeping its comments and everything else as it was. */
export function writeEnv(values) {
  let text = readFileSync(existsSync(ENV) ? ENV : at(".env.example"), "utf8").replace(/\r\n/g, "\n");
  for (const [k, v] of Object.entries(values)) {
    const line = `${k}=${/^[\w./:@+-]*$/.test(v) ? v : `"${v}"`}`;
    const re = new RegExp(`^${k}=.*$`, "m");
    text = re.test(text) ? text.replace(re, () => line) : `${text.trimEnd()}\n${line}\n`;
  }
  writeFileSync(ENV, text, { mode: 0o600 });
}

const color = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (n) => (s) => (color ? `\x1b[${n}m${s}\x1b[0m` : s);
export const bold = paint(1), dim = paint(2), green = paint(32), red = paint(31), yellow = paint(33), cyan = paint(36), pink = paint(95);
export const good = (s) => console.log(`  ${green("✓")} ${s}`);
export const bad = (s) => console.log(`  ${red("✗")} ${s}`);

const get = (url, headers) => fetch(url, { headers, signal: AbortSignal.timeout(15_000) });
const offline = (e) => ({ ok: false, why: `no answer (${e.cause?.code ?? e.message}). Check your internet connection.` });

export async function checkGemini(key) {
  try {
    const r = await get("https://generativelanguage.googleapis.com/v1beta/models", { "x-goog-api-key": key });
    if (r.ok) return { ok: true };
    return { ok: false, why: r.status === 429 ? "Google says too many requests. Wait a minute." : "Google doesn't accept this key. Copy it again from AI Studio. If you just made it, wait a minute first." };
  } catch (e) { return offline(e); }
}

const TABLES = ["notes", "tasks", "reminders", "conversations", "messages", "settings", "people", "memories", "google_accounts"];
/** ok = everything is there; tables = the connection works but these tables are missing */
export async function checkDatabase(url, key) {
  try {
    const h = { apikey: key, Authorization: `Bearer ${key}` };
    const missing = [];
    for (const t of TABLES) {
      const r = await get(`${url}/rest/v1/${t}?select=*&limit=1`, h);
      if (r.ok) continue;
      if (r.status === 401 || r.status === 403) return { ok: false, why: "Supabase doesn't accept this key. Use the service_role (or secret) key, not the anon / publishable one." };
      if (r.status !== 404 && r.status !== 400) return { ok: false, why: `Supabase answered ${r.status}. If the project is paused, open it in the dashboard and restore it.` };
      missing.push(t);
    }
    return missing.length ? { ok: false, tables: missing, why: `tables missing: ${missing.join(", ")}` } : { ok: true };
  } catch (e) { return offline(e); }
}

/** Supabase Management API */
export async function supabaseApi(token, path, init = {}) {
  const r = await fetch(`https://api.supabase.com/v1${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new Error(r.status === 401 ? "Supabase doesn't accept this token." : `Supabase answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.status === 204 ? null : r.json();
}
/** The anon key can't write anything, so catch that mix-up early. */
export function isPublicKey(key) {
  if (key.startsWith("sb_publishable_")) return true;
  try { return JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString()).role === "anon"; } catch { return false; }
}
