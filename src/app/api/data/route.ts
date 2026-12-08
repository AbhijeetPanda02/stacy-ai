import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/supabase";
import { addDays, doneThisWeek, getPad, localDate } from "@/lib/pads";

export const dynamic = "force-dynamic";

/** Everything the dashboard side panels show. */
export async function GET(req: NextRequest) {
  const tz = Number(req.nextUrl.searchParams.get("tz") ?? 330);
  try {
    const sb = db();
    const today = localDate(tz), tomorrow = addDays(today, 1);
    const [notes, reminders, todayPad, tomorrowPad, week] = await Promise.all([
      sb.from("notes").select("id,content,tags,created_at").order("created_at", { ascending: false }).limit(12),
      sb.from("reminders").select("id,message,remind_at,repeat").eq("status", "pending").order("remind_at").limit(10),
      getPad(today), getPad(tomorrow), doneThisWeek(),
    ]);
    const err = notes.error || reminders.error;
    if (err) throw err;
    return NextResponse.json({ notes: notes.data, reminders: reminders.data, todayPad, tomorrowPad, week });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
