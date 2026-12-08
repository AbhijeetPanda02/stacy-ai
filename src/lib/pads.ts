import "server-only";
import { db } from "./supabase";

/** YYYY-MM-DD in the user's local time (tz = minutes east of UTC) */
export const localDate = (tz: number, d = new Date()) => new Date(d.getTime() + tz * 60_000).toISOString().slice(0, 10);
export const addDays = (ymd: string, n: number) => {
  const d = new Date(ymd + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
};

export type PadTask = { id: string; title: string; status: string; pad_date: string; due_at: string | null; carried: number };

export async function getPad(ymd: string): Promise<PadTask[]> {
  const { data, error } = await db().from("tasks").select("id,title,status,pad_date,due_at,carried")
    .eq("pad_date", ymd).order("created_at");
  if (error) throw error;
  return (data ?? []) as PadTask[];
}

export async function doneThisWeek(): Promise<number> {
  const { count } = await db().from("tasks").select("id", { count: "exact", head: true })
    .eq("status", "done").gte("done_at", new Date(Date.now() - 7 * 864e5).toISOString());
  return count ?? 0;
}

export const padText = (ts: PadTask[]) =>
  ts.map((t, i) => `${i + 1}) [${t.status === "done" ? "x" : " "}] ${t.title}`).join("\n") || "(empty)";
