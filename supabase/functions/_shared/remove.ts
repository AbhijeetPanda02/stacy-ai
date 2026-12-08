// Deleting notes and tasks by description. Shared by the web app (voice) and the Telegram bot.
// Never guesses: no clear single match means nothing is deleted and the choices go back to Stacy to ask about.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;
type Row = { id: string; text: string };

const S = (description: string) => ({ type: "STRING", description });
const B = (description: string) => ({ type: "BOOLEAN", description });

export const DELETE_NOTE_DEF = {
  name: "delete_note",
  description: "Permanently delete a saved note when the user asks to delete, remove or clear it. If several notes match, it returns them: ask which one, then call again with its id.",
  parameters: { type: "OBJECT", properties: {
    words: S("key words from the note, e.g. 'dada bro aai maa'"),
    id: S("exact note id, only from an earlier delete_note result"),
    latest: B("true for 'my last note' / 'the note I just made'"),
    all: B("true only if the user wants EVERY note deleted"),
    confirmed: B("only for all: true after the user clearly said yes to deleting every note"),
  } },
};
export const REMOVE_TASK_DEF = {
  name: "remove_task",
  description: "Delete / drop an unfinished task the user no longer wants (not for finished ones: use complete_task for those). If several match, ask which one, then call again with its id.",
  parameters: { type: "OBJECT", properties: { title: S("words from the task title"), id: S("exact task id, only from an earlier remove_task result") } },
};

const FILLER = new Set("the and for that this with from about note notes task tasks please delete remove clear one you was have has".split(" "));

/** The one row the words clearly point to, or several when it's unclear, or none. */
export function matchRows(rows: Row[], words: string): Row[] {
  const terms = [...new Set(words.toLowerCase().split(/[^\p{L}\p{N}\p{M}]+/u).filter((w) => w.length > 1 && !FILLER.has(w)))];
  if (!terms.length) return [];
  const scored = rows.map((r) => {
    const have = new Set(r.text.toLowerCase().split(/[^\p{L}\p{N}\p{M}]+/u));
    const n = terms.filter((t) => have.has(t) || (t.length > 3 && r.text.toLowerCase().includes(t))).length;
    return { r, n };
  }).filter((x) => x.n * 2 >= terms.length); // at least half the words must be there
  const best = Math.max(0, ...scored.map((x) => x.n));
  return scored.filter((x) => x.n === best).map((x) => x.r);
}

const choices = (rows: Row[]) => rows.slice(0, 6).map((r) => ({ id: r.id, text: r.text.slice(0, 90) }));

async function removeOne(db: Db, table: string, rows: Row[], words: string, id: string, what: string) {
  const hits = id ? rows.filter((r) => r.id === id) : matchRows(rows, words);
  if (hits.length !== 1) {
    return hits.length
      ? { ok: false, error: `Several ${what}s match. Nothing deleted. Ask which one.`, matches: choices(hits) }
      : { ok: false, error: rows.length ? `No ${what} clearly matched. Nothing deleted. Ask which of these they mean.` : `There are no ${what}s to delete.`, [`${what}s`]: choices(rows) };
  }
  const { error } = await db.from(table).delete().eq("id", hits[0].id);
  if (error) throw error;
  return { ok: true, deleted: hits[0].text.slice(0, 200) };
}

export async function deleteNote(db: Db, a: Record<string, unknown>) {
  const { data, error } = await db.from("notes").select("id,content,tags").order("created_at", { ascending: false }).limit(500);
  if (error) throw error;
  const rows: Row[] = (data ?? []).map((n: { id: string; content: string }) => ({ id: n.id, text: n.content }));
  if (a.all === true) {
    if (!rows.length) return { ok: false, error: "There are no notes to delete." };
    if (a.confirmed !== true) return { ok: false, needs_confirmation: true, count: rows.length, instruction: `Ask: "That's all ${rows.length} notes, gone for good. Sure?" Call again with all=true and confirmed=true only after a clear yes.` };
    const { error: e } = await db.from("notes").delete().in("id", rows.map((r) => r.id));
    if (e) throw e;
    return { ok: true, deleted_count: rows.length };
  }
  const id = String(a.id ?? "").trim() || (a.latest === true ? rows[0]?.id ?? "" : "");
  return removeOne(db, "notes", rows, String(a.words ?? ""), id, "note");
}

export async function removeTask(db: Db, a: Record<string, unknown>) {
  const { data, error } = await db.from("tasks").select("id,title").eq("status", "open").order("created_at", { ascending: false }).limit(500);
  if (error) throw error;
  const rows: Row[] = (data ?? []).map((t: { id: string; title: string }) => ({ id: t.id, text: t.title }));
  return removeOne(db, "tasks", rows, String(a.title ?? ""), String(a.id ?? "").trim(), "task");
}
