// Gmail + Calendar tools for Stacy (voice app and Telegram). Risky actions need confirmed=true.
import { createEvent, deleteEvent, listEvents, listMail, readMail, sendMail, type TokenFn } from "./googleCore.ts";
import { listAccounts, resolveAccount, setActive } from "./googleAccounts.ts";

// deno-lint-ignore no-explicit-any
type Db = any;
const S = (description: string) => ({ type: "STRING", description });
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "OBJECT", properties, required });
const CONFIRMED = { type: "BOOLEAN", description: "true ONLY after you read the details back and the user clearly said yes" };
const ACCOUNT = S("optional: which connected account (email or nickname); empty = active account");

export const GOOGLE_TOOL_DEFS = [
  { name: "check_email", description: "List emails (default: unread in inbox). Use Gmail search syntax in query, e.g. 'from:amazon', 'is:important newer_than:2d'.",
    parameters: obj({ query: S("Gmail search; default 'is:unread in:inbox'"), count: { type: "INTEGER", description: "max 8" }, account: ACCOUNT }) },
  { name: "read_email", description: "Read one email from the last list (by number like 1, sender or subject words).",
    parameters: obj({ which: S("number, sender or subject words") }, ["which"]) },
  { name: "reply_email", description: "Reply to an email from the last list. First call WITHOUT confirmed to get a preview, read it to the user, then call again with confirmed=true if they say yes.",
    parameters: obj({ which: S("number, sender or subject words"), body: S("the reply text"), confirmed: CONFIRMED }, ["which", "body"]) },
  { name: "send_email", description: "Send a new email. First call WITHOUT confirmed to get a preview, read it to the user, then call again with confirmed=true if they say yes.",
    parameters: obj({ to: S("recipient email address"), subject: S("subject"), body: S("email text"), account: ACCOUNT, confirmed: CONFIRMED }, ["to", "subject", "body"]) },
  { name: "list_events", description: "List calendar events for a day or range.",
    parameters: obj({ date: S("start date YYYY-MM-DD (default today)"), days: { type: "INTEGER", description: "how many days, default 1" }, account: ACCOUNT }) },
  { name: "create_event", description: "Create a calendar event. If it invites other people, first call WITHOUT confirmed, read the details back, then call with confirmed=true.",
    parameters: obj({ title: S("event title"), start: S("ISO 8601 start with timezone offset"), duration_minutes: { type: "INTEGER", description: "default 60" },
      location: S("optional"), attendees: S("optional comma-separated emails to invite"), account: ACCOUNT, confirmed: CONFIRMED }, ["title", "start"]) },
  { name: "delete_event", description: "Delete/cancel a calendar event by title on a date. First call WITHOUT confirmed, then with confirmed=true after the user says yes.",
    parameters: obj({ title: S("words from the event title"), date: S("YYYY-MM-DD"), confirmed: CONFIRMED }, ["title", "date"]) },
  { name: "list_accounts", description: "List connected Google accounts and which is active.", parameters: obj({}) },
  { name: "switch_account", description: "Switch the active Gmail/Calendar account (email or nickname).", parameters: obj({ account: S("email or nickname") }, ["account"]) },
];
export const GOOGLE_TOOL_NAMES = new Set(GOOGLE_TOOL_DEFS.map((t) => t.name));

const fmt = (iso: string, tz: number, withDay = true) =>
  new Date(new Date(iso).getTime() + tz * 60_000).toLocaleString("en-IN", {
    timeZone: "UTC", ...(withDay ? { weekday: "short", day: "numeric", month: "short" } : {}), hour: "numeric", minute: "2-digit",
  });
const parseTime = (s: string, tz: number) =>
  /([+-]\d{2}:?\d{2}|Z)$/i.test(s.trim()) ? new Date(s) : new Date(new Date(s.trim() + "Z").getTime() - tz * 60_000);
const dayStart = (ymd: string, tz: number) => new Date(new Date(ymd + "T00:00:00Z").getTime() - tz * 60_000);
const todayYmd = (tz: number) => new Date(Date.now() + tz * 60_000).toISOString().slice(0, 10);

async function lastList(db: Db): Promise<{ id: string; from: string; subject: string; account: string }[]> {
  const { data } = await db.from("settings").select("value").eq("key", "last_mail_list").maybeSingle();
  try { return JSON.parse(data?.value ?? "[]"); } catch { return []; }
}
async function pickMail(db: Db, which: string) {
  const list = await lastList(db);
  const w = which.toLowerCase().trim();
  const words: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, last: list.length, latest: 1 };
  const n = words[w] ?? (/^\d+$/.test(w) ? Number(w) : 0);
  if (n && list[n - 1]) return list[n - 1];
  return list.find((m) => m.subject.toLowerCase().includes(w) || m.from.toLowerCase().includes(w)) ?? null;
}

export async function runGoogleTool(name: string, a: Record<string, unknown>, ctx: { db: Db; getToken: TokenFn; tz: number }) {
  const { db, getToken, tz } = ctx;
  const s = (k: string) => (typeof a[k] === "string" ? (a[k] as string).trim() : "");
  const account = s("account") || undefined;
  switch (name) {
    case "check_email": {
      const { email, mails } = await listMail(getToken, s("query") || "is:unread in:inbox", Math.min(Number(a.count) || 5, 8), account);
      await db.from("settings").upsert({ key: "last_mail_list", value: JSON.stringify(mails.map((m) => ({ id: m.id, from: m.from, subject: m.subject, account: email }))) });
      return { account: email, emails: mails.map((m) => `${m.n}. ${m.from} — ${m.subject}${m.unread ? " (unread)" : ""}: ${m.snippet.slice(0, 100)}`) };
    }
    case "read_email": {
      const m = await pickMail(db, s("which"));
      if (!m) return { ok: false, error: "Couldn't tell which email. Check emails first, then say e.g. 'read the first one'." };
      const full = await readMail(getToken, m.id, m.account);
      return { from: full.from, subject: full.subject, date: full.date, body: full.body.slice(0, 1500) };
    }
    case "reply_email": {
      const m = await pickMail(db, s("which"));
      if (!m) return { ok: false, error: "Couldn't tell which email to reply to." };
      if (a.confirmed !== true) return { needs_confirmation: true, preview: `Reply to ${m.from} (re: ${m.subject}): "${s("body")}"`, instruction: "Read this back and ask if you should send it." };
      const full = await readMail(getToken, m.id, m.account);
      const subj = /^re:/i.test(full.subject) ? full.subject : `Re: ${full.subject}`;
      await sendMail(getToken, { to: full.replyTo, subject: subj, body: s("body"), threadId: full.threadId, inReplyTo: full.messageId, account: m.account });
      return { ok: true, sent_to: full.replyTo };
    }
    case "send_email": {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s("to"))) return { ok: false, error: "That doesn't look like an email address. Ask the user to spell it." };
      const from = await resolveAccount(db, account);
      if (a.confirmed !== true) return { needs_confirmation: true, preview: `From ${from} to ${s("to")}, subject "${s("subject")}": "${s("body")}"`, instruction: "Read this back and ask if you should send it." };
      const sent = await sendMail(getToken, { to: s("to"), subject: s("subject"), body: s("body"), account });
      return { ok: true, sent_from: sent };
    }
    case "list_events": {
      const start = dayStart(s("date") || todayYmd(tz), tz);
      const days = Math.min(Math.max(Number(a.days) || 1, 1), 14);
      const evs = await listEvents(getToken, start, new Date(start.getTime() + days * 864e5), account);
      return { events: evs.map((e) => `${e.allDay ? `${e.start} (all day)` : fmt(e.start, tz)} — ${e.title}${e.location ? ` @ ${e.location}` : ""}`) };
    }
    case "create_event": {
      const start = parseTime(s("start"), tz);
      if (isNaN(start.getTime())) return { ok: false, error: "Couldn't understand the start time." };
      const attendees = s("attendees").split(",").map((x) => x.trim()).filter((x) => x.includes("@"));
      const mins = Number(a.duration_minutes) || 60;
      if (attendees.length && a.confirmed !== true) {
        return { needs_confirmation: true, preview: `"${s("title")}" on ${fmt(start.toISOString(), tz)} for ${mins} min, inviting ${attendees.join(", ")}`, instruction: "Read back and ask before sending invites." };
      }
      await createEvent(getToken, { title: s("title"), start, minutes: mins, location: s("location"), attendees, account });
      return { ok: true, created: s("title"), when: fmt(start.toISOString(), tz) };
    }
    case "delete_event": {
      const start = dayStart(s("date"), tz);
      const evs = await listEvents(getToken, start, new Date(start.getTime() + 864e5), account);
      const w = s("title").toLowerCase();
      const ev = evs.find((e) => e.title.toLowerCase().includes(w)) ?? evs.find((e) => w.split(/\s+/).some((p) => p.length > 2 && e.title.toLowerCase().includes(p)));
      if (!ev) return { ok: false, error: "No matching event that day." };
      if (a.confirmed !== true) return { needs_confirmation: true, preview: `Delete "${ev.title}" on ${ev.allDay ? ev.start : fmt(ev.start, tz)}?` };
      await deleteEvent(getToken, ev.id, account);
      return { ok: true, deleted: ev.title };
    }
    case "list_accounts": {
      const accts = await listAccounts(db);
      return { accounts: accts.map((x) => `${x.email}${x.nickname ? ` (${x.nickname})` : ""}${x.is_active ? " — active" : ""}`) };
    }
    case "switch_account": {
      const email = await resolveAccount(db, s("account"));
      await setActive(db, email);
      return { ok: true, active: email };
    }
  }
  return { ok: false, error: `unknown tool ${name}` };
}
