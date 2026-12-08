/** Function declarations Stacy can call during a live conversation (shared by browser + server). */
import type { FunctionDeclaration } from "@google/genai";
import { GOOGLE_TOOL_DEFS } from "../../supabase/functions/_shared/googleTools.ts";
import { SMART_TOOL_DEFS } from "../../supabase/functions/_shared/smart.ts";
import { DELETE_NOTE_DEF, REMOVE_TASK_DEF } from "../../supabase/functions/_shared/remove.ts";
import { MEMORY_TOOL_DEFS } from "../../supabase/functions/_shared/memory.ts";

const S = (description: string) => ({ type: "STRING", description });
const obj = (properties: Record<string, unknown>, required: string[] = []) =>
  ({ type: "OBJECT", properties, required }) as FunctionDeclaration["parameters"];

export const TOOL_DEFS: FunctionDeclaration[] = [
  {
    name: "add_note",
    description: "Save a note, idea, thought or piece of information the user wants remembered.",
    parameters: obj({ content: S("the note text, cleaned up but faithful to what the user said"),
      tags: { type: "ARRAY", items: { type: "STRING" }, description: "1-3 short topic tags e.g. ideas, work, personal" } }, ["content"]),
  },
  {
    name: "search_notes",
    description: "Find saved notes by keyword or topic, or list the latest notes when query is empty.",
    parameters: obj({ query: S("words to search for; empty for latest notes") }),
  },
  {
    name: "add_task",
    description: "Add a task to a day's task pad (default: today; use tomorrow's date when planning tomorrow).",
    parameters: obj({ title: S("short task title"), details: S("optional extra details"),
      pad_date: S("which day's pad, YYYY-MM-DD (today or tomorrow from the context)"),
      due_at: S("optional exact time, ISO 8601 with timezone offset") }, ["title"]),
  },
  {
    name: "list_tasks",
    description: "Show a day's task pad (default today) and how many tasks were done this week.",
    parameters: obj({ pad_date: S("YYYY-MM-DD; empty = today") }),
  },
  {
    name: "move_task",
    description: "Move an unfinished task to another day's pad (e.g. push to tomorrow).",
    parameters: obj({ title: S("words from the task title"), pad_date: S("YYYY-MM-DD") }, ["title", "pad_date"]),
  },
  {
    name: "finish_checkin",
    description: "Call once the night check-in is complete (today's open tasks resolved and tomorrow's pad planned).",
    parameters: obj({}),
  },
  {
    name: "complete_task",
    description: "Mark a task as done. Identify it by words from its title.",
    parameters: obj({ title: S("words from the task title") }, ["title"]),
  },
  {
    name: "add_task_update",
    description: "Record a progress update the user gives about a task (what they did, what's left, blockers).",
    parameters: obj({ title: S("words from the task title"), update: S("the progress update") }, ["title", "update"]),
  },
  {
    name: "set_reminder",
    description: "Set a reminder at a specific time, optionally repeating.",
    parameters: obj({ message: S("what to remind about, phrased as the reminder"),
      remind_at: S("ISO 8601 date-time WITH the user's timezone offset, e.g. 2026-11-24T18:00:00+05:30"),
      repeat: { type: "STRING", enum: ["none", "daily", "weekdays", "weekly", "monthly"], description: "default none" } },
      ["message", "remind_at"]),
  },
  {
    name: "list_reminders",
    description: "List upcoming reminders.",
    parameters: obj({}),
  },
  {
    name: "cancel_reminder",
    description: "Cancel an upcoming reminder, identified by words from its message.",
    parameters: obj({ message: S("words from the reminder message") }, ["message"]),
  },
  {
    name: "recall_conversations",
    description: "Look up what the user said in past conversations about a topic.",
    parameters: obj({ query: S("topic or words to look for") }, ["query"]),
  },
];

TOOL_DEFS.push(...([DELETE_NOTE_DEF, REMOVE_TASK_DEF] as unknown as FunctionDeclaration[]));
TOOL_DEFS.push(...(GOOGLE_TOOL_DEFS as unknown as FunctionDeclaration[]));
TOOL_DEFS.push(...(MEMORY_TOOL_DEFS as unknown as FunctionDeclaration[]));
TOOL_DEFS.push(...(SMART_TOOL_DEFS as unknown as FunctionDeclaration[]));

export const TOOL_LABELS: Record<string, string> = {
  remember_fact: "Remembered that",
  recall_memory: "Searched her memory",
  web_search: "Searched the web",
  think_harder: "Thought it through",
  forget_fact: "Forgot that",
  save_person: "Saved to My people",
  set_speaker: "Said hi",
  message_for_owner: "Message passed on",
  check_email: "Checked email",
  read_email: "Opened an email",
  reply_email: "Reply email",
  send_email: "Email",
  list_events: "Checked the calendar",
  create_event: "Added to calendar",
  delete_event: "Calendar event",
  list_accounts: "Checked accounts",
  switch_account: "Switched account",
  add_note: "Saved a note",
  search_notes: "Looked through notes",
  delete_note: "Deleted a note",
  remove_task: "Removed a task",
  add_task: "Added a task",
  list_tasks: "Checked the task pad",
  move_task: "Moved a task",
  finish_checkin: "Night check-in complete",
  complete_task: "Completed a task",
  add_task_update: "Logged a progress update",
  set_reminder: "Set a reminder",
  list_reminders: "Checked reminders",
  cancel_reminder: "Cancelled a reminder",
  recall_conversations: "Searched past conversations",
};
