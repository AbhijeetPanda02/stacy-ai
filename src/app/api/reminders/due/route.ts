import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/supabase";
import { nextOccurrence } from "@/lib/time";

export const dynamic = "force-dynamic";

/**
 * Reminders the open app should announce.
 * The cloud scheduler (Supabase) delivers reminders to Telegram and stamps `sent_at`; the app announces anything
 * stamped since its last check. If the cloud missed one (overdue > 90s), the app claims and delivers it itself.
 */
export async function POST(req: NextRequest) {
  const { tz = 330, since } = await req.json().catch(() => ({}));
  const now = new Date();
  const sinceIso = since ?? new Date(now.getTime() - 60_000).toISOString();
  try {
    const sb = db();
    const out: { id: string; message: string }[] = [];

    const { data: recent } = await sb.from("reminders").select("id,message").gt("sent_at", sinceIso).lte("sent_at", now.toISOString());
    out.push(...(recent ?? []));

    const { data: overdue } = await sb.from("reminders").select("*").eq("status", "pending")
      .lte("remind_at", new Date(now.getTime() - 90_000).toISOString()).limit(10);
    for (const r of overdue ?? []) {
      let patch: Record<string, string>;
      if (r.repeat) {
        let next = nextOccurrence(new Date(r.remind_at), r.repeat, tz);
        while (next.getTime() <= now.getTime()) next = nextOccurrence(next, r.repeat, tz);
        patch = { remind_at: next.toISOString(), sent_at: now.toISOString() };
      } else patch = { status: "sent", sent_at: now.toISOString() };
      const { data: claimed } = await sb.from("reminders").update(patch).eq("id", r.id).eq("status", "pending").eq("remind_at", r.remind_at).select("id");
      if (claimed?.length && !out.some((x) => x.id === r.id)) out.push({ id: r.id, message: r.message });
    }
    return NextResponse.json({ due: out, now: now.toISOString() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message, due: [] }, { status: 500 });
  }
}
