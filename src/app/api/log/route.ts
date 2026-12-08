import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** Starts a conversation (no body) or appends transcript lines to one. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  try {
    const sb = db();
    if (!body.conversationId) {
      const { data, error } = await sb.from("conversations").insert({}).select("id").single();
      if (error) throw error;
      return NextResponse.json({ conversationId: data.id });
    }
    const rows = (body.lines ?? [])
      .filter((l: { role: string; text: string }) => l.text?.trim())
      .map((l: { role: string; text: string }) => ({ conversation_id: body.conversationId, role: l.role, text: l.text.trim() }));
    if (rows.length) {
      const { error } = await sb.from("messages").insert(rows);
      if (error) throw error;
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

/** Recent conversation lines, for showing history when the app opens. */
export async function GET() {
  try {
    const { data, error } = await db().from("messages").select("role,text,created_at")
      .order("created_at", { ascending: false }).limit(30);
    if (error) throw error;
    return NextResponse.json({ lines: (data ?? []).reverse() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
