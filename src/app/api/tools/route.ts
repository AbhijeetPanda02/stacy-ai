import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/supabase";
import { fmtLocal, parseUserTime } from "@/lib/time";
import { addDays, doneThisWeek, getPad, localDate, padText } from "@/lib/pads";
import { getToken, googleConfigured } from "@/lib/google";
import { GOOGLE_TOOL_NAMES, runGoogleTool } from "../../../../supabase/functions/_shared/googleTools.ts";
import { runSmartTool, SMART_TOOL_NAMES } from "../../../../supabase/functions/_shared/smart.ts";
import { deleteNote, removeTask } from "../../../../supabase/functions/_shared/remove.ts";
import { MEMORY_TOOL_NAMES, memoryContext, runMemoryTool } from "../../../../supabase/functions/_shared/memory.ts";
import { notifyOwner } from "@/lib/telegram";
import { USER_NAME } from "@/lib/persona";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // think_harder can take a while

type Args = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Finds a row whose text column best matches the spoken words. */
type Row = Record<string, string>;
type Query = ReturnType<ReturnType<ReturnType<typeof db>["from"]>["select"]>;
async function findByWords(table: string, column: string, words: string, extra?: (q: Query) => Query) {
  let q = db().from(table).select("*").order("created_at", { ascending: false }).limit(50) as unknown as Query;
  if (extra) q = extra(q);
  const { data, error } = await q;
  if (error) throw error;
  const terms = words.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  let best: Row | null = null, bestScore = 0;
  for (const row of (data ?? []) as unknown as Row[]) {
    const text = String(row[column]).toLowerCase();
    const score = terms.filter((t) => text.includes(t)).length + (text.includes(words.toLowerCase()) ? 3 : 0);
    if (score > bestScore) { best = row; bestScore = score; }
  }
  return best;
}

async function run(name: string, a: Args, tz: number) {
  const sb = db();
  switch (name) {
    case "add_note": {
      const tags = Array.isArray(a.tags) ? (a.tags as string[]).slice(0, 3) : [];
      const { error } = await sb.from("notes").insert({ content: str(a.content), tags });
      if (error) throw error;
      return { ok: true, saved: str(a.content) };
    }
    case "search_notes": {
      const query = str(a.query);
      let q = sb.from("notes").select("content,tags,created_at").order("created_at", { ascending: false }).limit(8);
      if (query) q = q.ilike("content", `%${query.split(/\s+/).join("%")}%`);
      const { data, error } = await q;
      if (error) throw error;
      return { notes: (data ?? []).map((n) => ({ ...n, created_at: fmtLocal(n.created_at, tz) })) };
    }
    case "delete_note": return deleteNote(sb, a);
    case "remove_task": return removeTask(sb, a);
    case "add_task": {
      const due = str(a.due_at) ? parseUserTime(str(a.due_at), tz) : null;
      const today = localDate(tz);
      const pad = str(a.pad_date) || (due ? localDate(tz, due) : today);
      const { error } = await sb.from("tasks").insert({ title: str(a.title), details: str(a.details) || null, due_at: due?.toISOString() ?? null, pad_date: pad });
      if (error) throw error;
      return { ok: true, task: str(a.title), pad: pad === today ? "today" : pad === addDays(today, 1) ? "tomorrow" : pad, due: due ? fmtLocal(due, tz) : null };
    }
    case "list_tasks": {
      const today = localDate(tz);
      const day = str(a.pad_date) || today;
      const tasks = await getPad(day);
      return { pad: day === today ? "today" : day === addDays(today, 1) ? "tomorrow" : day, tasks: padText(tasks), done_this_week: await doneThisWeek() };
    }
    case "move_task": {
      const t = await findByWords("tasks", "title", str(a.title), (q) => q.eq("status", "open"));
      if (!t) return { ok: false, error: "No open task matched." };
      await sb.from("tasks").update({ pad_date: str(a.pad_date) }).eq("id", t.id);
      return { ok: true, moved: t.title, to: str(a.pad_date) };
    }
    case "finish_checkin": {
      const today = localDate(tz);
      const hm = new Date(Date.now() + tz * 60_000).getUTCHours();
      await sb.from("settings").upsert({ key: "night_reply_date", value: hm < 5 ? addDays(today, -1) : today, updated_at: new Date().toISOString() });
      return { ok: true };
    }
    case "complete_task": {
      const t = await findByWords("tasks", "title", str(a.title), (q) => q.eq("status", "open"));
      if (!t) return { ok: false, error: "No open task matched." };
      await sb.from("tasks").update({ status: "done", done_at: new Date().toISOString() }).eq("id", t.id);
      return { ok: true, completed: t.title };
    }
    case "add_task_update": {
      const t = await findByWords("tasks", "title", str(a.title));
      const { error } = await sb.from("task_updates").insert({ task_id: t?.id ?? null, content: str(a.update) });
      if (error) throw error;
      return { ok: true, task: t?.title ?? "(no matching task, saved as general update)" };
    }
    case "set_reminder": {
      const when = parseUserTime(str(a.remind_at), tz);
      if (isNaN(when.getTime())) return { ok: false, error: "Couldn't understand the time." };
      if (when.getTime() < Date.now() - 60_000) return { ok: false, error: "That time is in the past." };
      const repeat = str(a.repeat) && str(a.repeat) !== "none" ? str(a.repeat) : null;
      const { error } = await sb.from("reminders").insert({ message: str(a.message), remind_at: when.toISOString(), repeat });
      if (error) throw error;
      return { ok: true, message: str(a.message), at: fmtLocal(when, tz), repeat };
    }
    case "list_reminders": {
      const { data, error } = await sb.from("reminders").select("message,remind_at,repeat")
        .eq("status", "pending").order("remind_at").limit(10);
      if (error) throw error;
      return { reminders: (data ?? []).map((r) => ({ ...r, remind_at: fmtLocal(r.remind_at, tz) })) };
    }
    case "cancel_reminder": {
      const r = await findByWords("reminders", "message", str(a.message), (q) => q.eq("status", "pending"));
      if (!r) return { ok: false, error: "No upcoming reminder matched." };
      await sb.from("reminders").update({ status: "cancelled" }).eq("id", r.id);
      return { ok: true, cancelled: r.message };
    }
    case "recall_conversations": {
      const words = str(a.query).split(/\s+/).filter((w) => w.length > 2);
      let q = sb.from("messages").select("role,text,created_at").eq("role", "user")
        .order("created_at", { ascending: false }).limit(10);
      for (const w of words.slice(0, 3)) q = q.ilike("text", `%${w}%`);
      const { data, error } = await q;
      if (error) throw error;
      return { said: (data ?? []).map((m) => ({ text: m.text, when: fmtLocal(m.created_at, tz) })) };
    }
    default:
      if (MEMORY_TOOL_NAMES.has(name)) {
        return runMemoryTool(name, a, { db: sb, ownerName: USER_NAME, geminiKey: process.env.GEMINI_API_KEY!, notifyOwner });
      }
      if (SMART_TOOL_NAMES.has(name)) {
        return runSmartTool(name, a, { geminiKey: process.env.GEMINI_API_KEY!, tavilyKey: process.env.TAVILY_API_KEY, spoken: true,
          about: name === "think_harder" ? await memoryContext(sb, USER_NAME) : undefined });
      }
      if (GOOGLE_TOOL_NAMES.has(name)) {
        if (!googleConfigured()) return { ok: false, error: "Gmail/Calendar isn't set up yet." };
        return runGoogleTool(name, a, { db: sb, getToken: getToken(), tz });
      }
      return { ok: false, error: `Unknown tool ${name}` };
  }
}

export async function POST(req: NextRequest) {
  const { name, args, tz } = await req.json();
  try {
    const result = await run(String(name), (args ?? {}) as Args, Number(tz ?? 330));
    return NextResponse.json({ result });
  } catch (e) {
    return NextResponse.json({ result: { ok: false, error: (e as Error).message } });
  }
}
