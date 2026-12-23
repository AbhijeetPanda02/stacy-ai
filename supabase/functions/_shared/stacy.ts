// Shared cloud logic for Stacy (runs on Supabase Edge Functions / Deno).
import { createClient } from "npm:@supabase/supabase-js@2";
import { tokenProvider, listAccounts } from "./googleAccounts.ts";
import { listEvents, listMail, unreadCount } from "./googleCore.ts";
import { birthdaysOn } from "./memory.ts";
import { fromLocal, isZone, offsetMin } from "./tz.ts";

export const env = (k: string) => Deno.env.get(k) ?? "";
export const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

// ------------------------------------------------------------------ google
export const googleReady = () => !!(env("GOOGLE_CLIENT_ID") && env("GOOGLE_CLIENT_SECRET"));
export const googleToken = () => tokenProvider(db, env("GOOGLE_CLIENT_ID"), env("GOOGLE_CLIENT_SECRET"));

/** Lines about meetings for a local day ("" if Google isn't connected). */
async function meetingLines(ymd: string): Promise<string> {
  if (!googleReady() || !(await listAccounts(db)).length) return "";
  try {
    const from = startOfLocalDay(ymd);
    const evs = await listEvents(googleToken(), from, startOfLocalDay(addDays(ymd, 1)));
    return evs.map((e) => `• ${e.allDay ? "All day" : fmtTime(e.start)} — ${e.title}`).join("\n") || "(none)";
  } catch (e) { return `(couldn't read calendar: ${String(e).slice(0, 80)})`; }
}

async function mailLines(): Promise<string> {
  if (!googleReady() || !(await listAccounts(db)).length) return "";
  try {
    const t = googleToken();
    const [n, { mails }] = await Promise.all([unreadCount(t), listMail(t, "is:unread in:inbox -category:promotions -category:social", 3)]);
    if (!n) return "Inbox zero ✨";
    return `${n} unread${mails.length ? `, top ones:\n${mails.map((m) => `• ${m.from} — ${m.subject}`).join("\n")}` : ""}`;
  } catch (e) { return `(couldn't read mail: ${String(e).slice(0, 80)})`; }
}

// ------------------------------------------------------------------ time (USER_TIMEZONE, e.g. "Asia/Kolkata" or "Europe/London")
export const ZONE = isZone(env("USER_TIMEZONE")) ? env("USER_TIMEZONE") : "Asia/Kolkata";
export const tzMin = (d = new Date()) => offsetMin(ZONE, d);
const shift = (d: Date) => new Date(d.getTime() + tzMin(d) * 60_000); // UTC getters now read local time
export const localDate = (d = new Date()) => shift(d).toISOString().slice(0, 10);
export const addDays = (ymd: string, n: number) => {
  const d = new Date(ymd + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
};
export const localHM = (d = new Date()) => { const s = shift(d); return s.getUTCHours() * 60 + s.getUTCMinutes(); };
export const fmtTime = (iso: string) =>
  shift(new Date(iso)).toLocaleTimeString("en-IN", { timeZone: "UTC", hour: "numeric", minute: "2-digit" });
export const fmtDay = (ymd: string) =>
  new Date(ymd + "T00:00:00Z").toLocaleDateString("en-IN", { timeZone: "UTC", weekday: "long", day: "numeric", month: "short" });
export const startOfLocalDay = (ymd: string) => fromLocal(ZONE, new Date(ymd + "T00:00:00Z"));

export function parseUserTime(s: string): Date {
  const t = s.trim();
  if (/([+-]\d{2}:?\d{2}|Z)$/i.test(t)) return new Date(t);
  return fromLocal(ZONE, new Date(t + (t.length <= 10 ? "T09:00:00Z" : "Z")));
}

export function nextOccurrence(from: Date, repeat: string): Date {
  const l = shift(from);
  if (repeat === "daily") l.setUTCDate(l.getUTCDate() + 1);
  else if (repeat === "weekdays") { do l.setUTCDate(l.getUTCDate() + 1); while (l.getUTCDay() === 0 || l.getUTCDay() === 6); }
  else if (repeat === "weekly") l.setUTCDate(l.getUTCDate() + 7);
  else if (repeat === "monthly") l.setUTCMonth(l.getUTCMonth() + 1);
  return fromLocal(ZONE, l);
}

// ------------------------------------------------------------------ settings
export async function getSetting(key: string): Promise<string | null> {
  const { data } = await db.from("settings").select("value").eq("key", key).maybeSingle();
  return data?.value ?? null;
}
export async function setSetting(key: string, value: string) {
  await db.from("settings").upsert({ key, value, updated_at: new Date().toISOString() });
}

// ------------------------------------------------------------------ telegram
export async function tg(method: string, body: Record<string, unknown>) {
  const r = await fetch(`https://api.telegram.org/bot${env("TELEGRAM_BOT_TOKEN")}/${method}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  return r.json();
}
export async function sendToOwner(text: string, log = true) {
  const chat = await getSetting("telegram_chat_id");
  if (!chat) return false;
  await tg("sendMessage", { chat_id: chat, text, disable_web_page_preview: true });
  if (log) await db.from("telegram_messages").insert({ role: "stacy", text });
  return true;
}

// ------------------------------------------------------------------ task pads
export type Task = { id: string; title: string; status: string; pad_date: string; due_at: string | null; carried: number; done_at: string | null };

export async function pad(ymd: string): Promise<Task[]> {
  const { data } = await db.from("tasks").select("id,title,status,pad_date,due_at,carried,done_at")
    .eq("pad_date", ymd).order("created_at");
  return (data ?? []) as Task[];
}

/** move every unfinished task from earlier days onto `today` */
export async function rollover(today: string) {
  const { data } = await db.from("tasks").select("id,carried").eq("status", "open").lt("pad_date", today);
  for (const t of data ?? []) await db.from("tasks").update({ pad_date: today, carried: (t.carried ?? 0) + 1 }).eq("id", t.id);
  return (data ?? []).length;
}

export async function doneThisWeek() {
  const { count } = await db.from("tasks").select("id", { count: "exact", head: true })
    .eq("status", "done").gte("done_at", new Date(Date.now() - 7 * 864e5).toISOString());
  return count ?? 0;
}

const list = (ts: Task[], mark = "•") =>
  ts.map((t, i) => `${mark === "#" ? `${i + 1})` : mark} ${t.title}${t.due_at ? ` (${fmtTime(t.due_at)})` : ""}${t.carried ? " ↻" : ""}`).join("\n");

// ------------------------------------------------------------------ briefings
export async function morningBrief() {
  const today = localDate();
  const moved = await rollover(today);
  const tasks = (await pad(today)).filter((t) => t.status === "open");
  const from = startOfLocalDay(today), to = startOfLocalDay(addDays(today, 1));
  const { data: rem } = await db.from("reminders").select("message,remind_at").eq("status", "pending")
    .gte("remind_at", from.toISOString()).lt("remind_at", to.toISOString()).order("remind_at");
  const checkedIn = (await getSetting("night_reply_date")) === addDays(today, -1);
  const week = await doneThisWeek();

  let msg = `Good morning ☀️ It's ${fmtDay(today)}.\n\n`;
  msg += tasks.length ? `📋 Today's pad:\n${list(tasks, "#")}\n` : `📋 Your pad for today is empty — tell me what you want to get done!\n`;
  if (rem?.length) msg += `\n⏰ Reminders today:\n${rem.map((r) => `• ${fmtTime(r.remind_at)} — ${r.message}`).join("\n")}\n`;
  const [bdToday, bdTomorrow] = await Promise.all([birthdaysOn(db, today), birthdaysOn(db, addDays(today, 1))]);
  if (bdToday.length) msg += `\n🎂 TODAY is ${bdToday.map((p) => `${p.name}'s${p.relation ? ` (your ${p.relation})` : ""}`).join(" and ")} birthday! Don't forget to wish them 💖\n`;
  if (bdTomorrow.length) msg += `\n🎁 Tomorrow is ${bdTomorrow.map((p) => `${p.name}'s`).join(" and ")} birthday — plan something?\n`;
  const [meet, mail] = await Promise.all([meetingLines(today), mailLines()]);
  if (meet && meet !== "(none)") msg += `\n📅 Meetings today:\n${meet}\n`;
  if (mail) msg += `\n📧 ${mail}\n`;
  if (!checkedIn && moved) msg += `\nWe skipped last night's check-in, so I carried over ${moved} unfinished task${moved > 1 ? "s" : ""} (↻). Reply if anything changed.\n`;
  if (week) msg += `\n🔥 ${week} task${week > 1 ? "s" : ""} done in the last 7 days.`;
  msg += `\nYou've got this, ${env("USER_NAME") || "boss"}! 💪`;
  await sendToOwner(msg);
  await setSetting("morning_date", today);
}

export async function nightBrief() {
  const today = localDate(), tomorrow = addDays(today, 1);
  const t = await pad(today);
  const done = t.filter((x) => x.status === "done"), open = t.filter((x) => x.status === "open");
  const next = (await pad(tomorrow)).filter((x) => x.status === "open");
  let msg = `Hey! Day's wrap-up 🌙\n\n`;
  if (!t.length) msg += `There was nothing on today's pad.\n`;
  else msg += `You planned ${t.length} thing${t.length > 1 ? "s" : ""} today.\n`;
  if (done.length) msg += `\n✅ Done:\n${list(done, "•")}\n`;
  if (open.length) msg += `\n⏳ Still open:\n${list(open, "#")}\n`;
  if (next.length) msg += `\n📅 Already on tomorrow's pad:\n${list(next, "•")}\n`;
  const meet = await meetingLines(tomorrow);
  if (meet && meet !== "(none)") msg += `\n🗓️ Tomorrow's meetings:\n${meet}\n`;
  msg += open.length
    ? `\nDid you finish any of the open ones? And what's the plan for tomorrow? Just reply normally — e.g. "2 done, add dentist 4pm".`
    : `\nWhat's the plan for tomorrow? Just reply normally — e.g. "gym 7am, finish slides, call mom".`;
  msg += `\n(If you don't reply, I'll carry the open ones to tomorrow.)`;
  await sendToOwner(msg);
  await setSetting("night_date", today);
}

// ------------------------------------------------------------------ reminders
export async function deliverDueReminders() {
  const now = new Date();
  const { data } = await db.from("reminders").select("*").eq("status", "pending").lte("remind_at", now.toISOString()).limit(20);
  let n = 0;
  for (const r of data ?? []) {
    // claim it (only if nobody else did) so it's never sent twice
    const patch = r.repeat
      ? { remind_at: (() => { let x = nextOccurrence(new Date(r.remind_at), r.repeat); while (x <= now) x = nextOccurrence(x, r.repeat); return x.toISOString(); })(), sent_at: now.toISOString() }
      : { status: "sent", sent_at: now.toISOString() };
    const { data: claimed } = await db.from("reminders").update(patch).eq("id", r.id).eq("status", "pending").eq("remind_at", r.remind_at).select("id");
    if (!claimed?.length) continue;
    await sendToOwner(`⏰ Reminder: ${r.message}${r.repeat ? `\n(repeats ${r.repeat})` : ""}`);
    n++;
  }
  return n;
}

// ------------------------------------------------------------------ fuzzy match
export async function findTask(words: string, onlyOpen = true): Promise<Task | null> {
  let q = db.from("tasks").select("id,title,status,pad_date,due_at,carried,done_at").order("pad_date", { ascending: false }).limit(60);
  if (onlyOpen) q = q.eq("status", "open");
  const { data } = await q;
  const w = words.toLowerCase().trim();
  const num = /^#?(\d+)$/.exec(w);
  if (num) { // "2" = 2nd item on today's pad
    const today = (data ?? []).filter((t) => t.pad_date === localDate());
    return (today[Number(num[1]) - 1] as Task) ?? null;
  }
  const terms = w.split(/\s+/).filter((x) => x.length > 2);
  let best: Task | null = null, score = 0;
  for (const t of (data ?? []) as Task[]) {
    const s = t.title.toLowerCase();
    const sc = terms.filter((x) => s.includes(x)).length + (s.includes(w) ? 3 : 0);
    if (sc > score) { best = t; score = sc; }
  }
  return best;
}
