import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/supabase";
import { addDays, doneThisWeek, getPad, localDate, padText } from "@/lib/pads";
import { birthdaysOn, memoryContext } from "../../../../supabase/functions/_shared/memory.ts";
import { USER_NAME } from "@/lib/persona";

export const dynamic = "force-dynamic";

/** Day context for Stacy's voice persona: today's + tomorrow's pads and night check-in state. */
export async function GET(req: NextRequest) {
  const tz = Number(req.nextUrl.searchParams.get("tz") ?? 330);
  try {
    const today = localDate(tz), tomorrow = addDays(today, 1);
    const hour = new Date(Date.now() + tz * 60_000).getUTCHours();
    const [{ data: s }, tp, mp, week, memory, bdays] = await Promise.all([
      db().from("settings").select("value").eq("key", "night_reply_date").maybeSingle(),
      getPad(today), getPad(tomorrow), doneThisWeek(), memoryContext(db(), USER_NAME), birthdaysOn(db(), today),
    ]);
    const replied = s?.value === today;
    return NextResponse.json({
      today, tomorrow,
      todayPad: padText(tp), tomorrowPad: padText(mp), week,
      checkinDue: hour >= 21 && !replied,
      memory,
      birthdays: bdays.map((p) => `${p.name}${p.relation ? ` (${p.relation})` : ""}`).join(", "),
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
