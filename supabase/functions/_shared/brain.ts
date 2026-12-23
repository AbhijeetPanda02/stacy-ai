// Stacy's Telegram brain: free Gemini text model + tools that edit task pads, notes and reminders.
import {
  addDays, db, env, findTask, fmtDay, fmtTime, googleReady, googleToken, localDate, localHM, nextOccurrence, pad, parseUserTime, setSetting, tzMin, ZONE, type Task,
} from "./stacy.ts";
import { GOOGLE_TOOL_DEFS, GOOGLE_TOOL_NAMES, runGoogleTool } from "./googleTools.ts";
import { ABOUT_STACY } from "./about.ts";
import { LEARNING_GUIDE } from "./learn.ts";
import { offsetText } from "./tz.ts";
import { DELETE_NOTE_DEF, deleteNote } from "./remove.ts";
import { runSmartTool, SMART_TOOL_DEFS, SMART_TOOL_NAMES } from "./smart.ts";
import { MEMORY_TOOL_DEFS, MEMORY_TOOL_NAMES, memoryContext, runMemoryTool } from "./memory.ts";

const MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-3.5-flash", "gemini-3.1-flash-lite"];

const S = (description: string) => ({ type: "STRING", description });
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "OBJECT", properties, required });
const DATE = S("YYYY-MM-DD; use today's / tomorrow's date from the context when the user says today / tomorrow");

const TOOLS = [
  { name: "complete_task", description: "Mark a task done. 'which' = words from the title, or its number on TODAY's pad (e.g. '2').", parameters: obj({ which: S("title words or pad number") }, ["which"]) },
  { name: "add_task", description: "Add a task to a day's pad (default tomorrow if it's evening, otherwise today).", parameters: obj({ title: S("short task title"), pad_date: DATE, due_at: S("optional exact time, ISO 8601 with the timezone offset from the context") }, ["title"]) },
  { name: "move_task", description: "Move an unfinished task to another day's pad.", parameters: obj({ which: S("title words or today's pad number"), pad_date: DATE }, ["which", "pad_date"]) },
  { name: "remove_task", description: "Delete a task the user no longer needs.", parameters: obj({ which: S("title words or today's pad number") }, ["which"]) },
  { name: "add_task_update", description: "Log a progress update on a task.", parameters: obj({ which: S("title words"), update: S("the update") }, ["which", "update"]) },
  { name: "show_pad", description: "Get the task pad for a day.", parameters: obj({ pad_date: DATE }, ["pad_date"]) },
  { name: "add_note", description: "Save a note / idea.", parameters: obj({ content: S("note text") }, ["content"]) },
  { name: "search_notes", description: "Find notes by words (empty = latest).", parameters: obj({ query: S("words") }) },
  { name: "set_reminder", description: "Set a reminder at an exact time.", parameters: obj({ message: S("reminder text"), remind_at: S("ISO 8601 with the timezone offset from the context"), repeat: { type: "STRING", enum: ["none", "daily", "weekdays", "weekly", "monthly"] } }, ["message", "remind_at"]) },
  { name: "list_reminders", description: "List upcoming reminders.", parameters: obj({}) },
  { name: "cancel_reminder", description: "Cancel a reminder by words from its text.", parameters: obj({ which: S("words") }, ["which"]) },
  { name: "finish_checkin", description: "Call once the night check-in is complete (open tasks resolved and tomorrow planned).", parameters: obj({}) },
  DELETE_NOTE_DEF,
  ...GOOGLE_TOOL_DEFS,
  ...SMART_TOOL_DEFS,
  ...MEMORY_TOOL_DEFS.filter((t) => !["set_speaker", "message_for_owner"].includes(t.name)),
];

const brief = (ts: Task[]) => ts.map((t, i) => `${i + 1}) [${t.status === "done" ? "x" : " "}] ${t.title}${t.due_at ? ` @${fmtTime(t.due_at)}` : ""}`).join("\n") || "(empty)";

async function runTool(name: string, a: Record<string, string>): Promise<unknown> {
  const today = localDate();
  switch (name) {
    case "complete_task": {
      const t = await findTask(a.which);
      if (!t) return { ok: false, error: "no matching open task" };
      await db.from("tasks").update({ status: "done", done_at: new Date().toISOString() }).eq("id", t.id);
      return { ok: true, done: t.title };
    }
    case "add_task": {
      const due = a.due_at ? parseUserTime(a.due_at) : null;
      const day = a.pad_date || (due ? localDate(due) : localHM() >= 18 * 60 ? addDays(today, 1) : today);
      await db.from("tasks").insert({ title: a.title, pad_date: day, due_at: due?.toISOString() ?? null });
      return { ok: true, added: a.title, pad: day, at: due ? fmtTime(due.toISOString()) : null };
    }
    case "move_task": {
      const t = await findTask(a.which);
      if (!t) return { ok: false, error: "no matching open task" };
      await db.from("tasks").update({ pad_date: a.pad_date }).eq("id", t.id);
      return { ok: true, moved: t.title, to: a.pad_date };
    }
    case "remove_task": {
      const t = await findTask(a.which, false);
      if (!t) return { ok: false, error: "no matching task" };
      await db.from("tasks").delete().eq("id", t.id);
      return { ok: true, removed: t.title };
    }
    case "add_task_update": {
      const t = await findTask(a.which, false);
      await db.from("task_updates").insert({ task_id: t?.id ?? null, content: a.update });
      return { ok: true, task: t?.title ?? "general" };
    }
    case "show_pad":
      return { pad: a.pad_date, tasks: brief(await pad(a.pad_date)) };
    case "add_note":
      await db.from("notes").insert({ content: a.content, tags: ["telegram"] });
      return { ok: true };
    case "delete_note": return deleteNote(db, a);
    case "search_notes": {
      let q = db.from("notes").select("content,created_at").order("created_at", { ascending: false }).limit(8);
      if (a.query) q = q.ilike("content", `%${a.query.split(/\s+/).join("%")}%`);
      const { data } = await q;
      return { notes: (data ?? []).map((n) => n.content) };
    }
    case "set_reminder": {
      const when = parseUserTime(a.remind_at);
      if (isNaN(when.getTime()) || when.getTime() < Date.now() - 60_000) return { ok: false, error: "time is invalid or in the past" };
      const repeat = a.repeat && a.repeat !== "none" ? a.repeat : null;
      await db.from("reminders").insert({ message: a.message, remind_at: when.toISOString(), repeat });
      return { ok: true, at: `${fmtDay(localDate(when))} ${fmtTime(when.toISOString())}`, repeat };
    }
    case "list_reminders": {
      const { data } = await db.from("reminders").select("message,remind_at,repeat").eq("status", "pending").order("remind_at").limit(10);
      return { reminders: (data ?? []).map((r) => `${fmtDay(localDate(new Date(r.remind_at)))} ${fmtTime(r.remind_at)} — ${r.message}${r.repeat ? ` (${r.repeat})` : ""}`) };
    }
    case "cancel_reminder": {
      const { data } = await db.from("reminders").select("id,message").eq("status", "pending");
      const w = a.which.toLowerCase();
      const r = (data ?? []).find((x) => x.message.toLowerCase().includes(w)) ??
        (data ?? []).find((x) => w.split(/\s+/).some((p) => p.length > 2 && x.message.toLowerCase().includes(p)));
      if (!r) return { ok: false, error: "no matching reminder" };
      await db.from("reminders").update({ status: "cancelled" }).eq("id", r.id);
      return { ok: true, cancelled: r.message };
    }
    case "finish_checkin":
      await setSetting("night_reply_date", localHM() < 5 * 60 ? addDays(today, -1) : today);
      return { ok: true };
  }
  if (MEMORY_TOOL_NAMES.has(name)) return runMemoryTool(name, a, { db, ownerName: env("USER_NAME") || "the owner", geminiKey: env("GEMINI_API_KEY") });
  if (SMART_TOOL_NAMES.has(name)) return runSmartTool(name, a, { geminiKey: env("GEMINI_API_KEY"), tavilyKey: env("TAVILY_API_KEY"),
    about: name === "think_harder" ? await memoryContext(db, env("USER_NAME") || "the owner") : undefined });
  if (GOOGLE_TOOL_NAMES.has(name)) {
    if (!googleReady()) return { ok: false, error: "Gmail/Calendar isn't set up yet." };
    return runGoogleTool(name, a, { db, getToken: googleToken(), tz: tzMin() });
  }
  return { ok: false, error: "unknown tool" };
}

async function gemini(body: unknown) {
  let last = "";
  for (const m of MODELS) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": env("GEMINI_API_KEY") }, body: JSON.stringify(body),
    });
    if (r.ok) return r.json();
    last = `${m}: ${r.status}`;
    if (![429, 500, 503, 404].includes(r.status)) break;
  }
  throw new Error("Gemini unavailable (" + last + ")");
}

/** Handle one Telegram message from the owner; returns Stacy's reply text. */
export async function think(userText: string): Promise<string> {
  const today = localDate(), tomorrow = addDays(today, 1);
  const hm = localHM();
  const nightDate = (await db.from("settings").select("value").eq("key", "night_date").maybeSingle()).data?.value;
  const replyDate = (await db.from("settings").select("value").eq("key", "night_reply_date").maybeSingle()).data?.value;
  const checkinOpen = nightDate === (hm < 5 * 60 ? addDays(today, -1) : today) && replyDate !== nightDate;
  const { data: hist } = await db.from("telegram_messages").select("role,text").order("created_at", { ascending: false }).limit(10);

  const now = new Date(Date.now() + tzMin() * 60_000);
  const system = `You are ${env("ASSISTANT_NAME") || "Stacy"}, ${env("USER_NAME") || "the user"}'s warm, witty personal assistant, chatting on Telegram.
Keep replies short (1-4 lines), friendly, natural, with an emoji now and then. Plain text only (no markdown).
Current time: ${now.toISOString().slice(0, 16).replace("T", " ")} (${ZONE}, UTC${offsetText(tzMin())}). Today = ${today} (${fmtDay(today)}), tomorrow = ${tomorrow}.
Use tools for every change; never claim you did something without calling a tool. Numbers like "2 done" refer to TODAY's pad below.
Memory: when they share something lasting about themselves or their family, call remember_fact / save_person. Use what you know naturally.
${await memoryContext(db, env("USER_NAME") || "the owner")}
${ABOUT_STACY(env("USER_NAME") || "the owner", env("TUTOR_MODE") === "on")}
${env("TUTOR_MODE") === "on" ? LEARNING_GUIDE(env("USER_NAME") || "the owner") : ""}
Use web_search for anything recent or changing, and think_harder for hard questions (planning, decisions, maths, code). Don't guess current facts.
Gmail/Calendar: summarise mail by sender + topic. NEVER send/reply/invite/delete without first showing the preview the tool returns and getting a clear "yes"; then call again with confirmed=true.
${checkinOpen ? `A NIGHT CHECK-IN IS IN PROGRESS: help the user mark finished tasks done, move or drop open ones, and plan tomorrow's pad. Any open task the user doesn't mention stays open (it will auto-carry to tomorrow). When it's settled, call finish_checkin and reply with tomorrow's pad.` : ""}

TODAY's pad (${today}):
${brief(await pad(today))}

TOMORROW's pad (${tomorrow}):
${brief(await pad(tomorrow))}`;

  const contents: unknown[] = (hist ?? []).reverse().map((m) => ({ role: m.role === "user" ? "user" : "model", parts: [{ text: m.text }] }));
  contents.push({ role: "user", parts: [{ text: userText }] });
  await db.from("telegram_messages").insert({ role: "user", text: userText });

  for (let step = 0; step < 6; step++) {
    const res = await gemini({ systemInstruction: { parts: [{ text: system }] }, contents, tools: [{ functionDeclarations: TOOLS }] });
    const content = res.candidates?.[0]?.content;
    const parts: { text?: string; functionCall?: { name: string; args: Record<string, string> } }[] = content?.parts ?? [];
    const calls = parts.filter((p) => p.functionCall);
    if (!calls.length) {
      const reply = parts.map((p) => p.text ?? "").join("").trim() || "Done ✅";
      await db.from("telegram_messages").insert({ role: "stacy", text: reply });
      return reply;
    }
    contents.push(content);
    const responses = [];
    for (const c of calls) {
      let result: unknown;
      try { result = await runTool(c.functionCall!.name, c.functionCall!.args ?? {}); } catch (e) { result = { ok: false, error: String(e) }; }
      responses.push({ functionResponse: { name: c.functionCall!.name, response: { result } } });
    }
    contents.push({ role: "user", parts: responses });
  }
  return "Done ✅";
}

export { nextOccurrence };
