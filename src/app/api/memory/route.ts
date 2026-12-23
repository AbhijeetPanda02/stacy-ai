import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/supabase";
import { CHUNK, exportMarkdown, previewImport, saveImport } from "@/lib/memoryImport";
import { linkReady } from "@/lib/memoryLink";
import type { Person } from "../../../../supabase/functions/_shared/memory.ts";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PERSON_FIELDS = ["name", "relation", "called", "nicknames", "birthday", "language", "loves", "owner_feelings", "notes"] as const;

/** Everything Stacy remembers: owner facts + people with their facts. */
export async function GET(req: NextRequest) {
  const sb = db();
  if (req.nextUrl.searchParams.get("format") === "md") {
    return new NextResponse(await exportMarkdown(sb), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
  }
  const [{ data: facts }, { data: people }, { data: sync }] = await Promise.all([
    sb.from("memories").select("id,fact,person_id,source,created_at").neq("source", "work").order("created_at", { ascending: false }).limit(500),
    sb.from("people").select("*").order("created_at"),
    sb.from("settings").select("value").eq("key", "memory_synced_at").maybeSingle(),
  ]);
  return NextResponse.json({
    syncedAt: sync?.value ?? null,
    linkOn: linkReady(),
    owner: (facts ?? []).filter((f) => !f.person_id),
    people: ((people ?? []) as Person[]).map((p) => ({ ...p, facts: (facts ?? []).filter((f) => f.person_id === p.id) })),
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const sb = db();
  try {
    if (body.action === "preview") { // read the text and show what would be saved
      const text = String(body.text ?? "").trim();
      if (text.length < 10) return NextResponse.json({ error: "Paste some text first." }, { status: 400 });
      if (text.length > CHUNK) return NextResponse.json({ error: `Send at most ${CHUNK} characters at a time.` }, { status: 413 });
      return NextResponse.json({ ok: true, ...(await previewImport(sb, text)) });
    }
    if (body.action === "save") {
      const count = await saveImport(sb, Array.isArray(body.owner) ? body.owner : [], Array.isArray(body.people) ? body.people : []);
      return NextResponse.json({ ok: true, ...count });
    }
    if (body.action === "fact") {
      const fact = String(body.fact ?? "").trim();
      if (!fact) return NextResponse.json({ error: "Write the fact first." }, { status: 400 });
      await sb.from("memories").insert({ fact, person_id: body.person_id || null, source: "manual" });
      return NextResponse.json({ ok: true });
    }
    if (body.action === "person") {
      const row: Record<string, string | null> = {};
      for (const k of PERSON_FIELDS) if (k in body) row[k] = String(body[k] ?? "").trim() || null;
      if (row.birthday && !/^\d{4}-\d{2}-\d{2}$/.test(row.birthday)) row.birthday = null;
      if (!body.id && !row.name) return NextResponse.json({ error: "Give them a name." }, { status: 400 });
      const q = body.id ? sb.from("people").update(row).eq("id", body.id) : sb.from("people").insert(row);
      const { error } = await q;
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "unknown action" }, { status: 400 });
  } catch (e) {
    if ((e as Error).message === "BUSY") {
      return NextResponse.json({ error: "Google's free AI is busy right now. Nothing was saved. Try again in a minute." }, { status: 503 });
    }
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const kind = req.nextUrl.searchParams.get("kind"), id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id missing" }, { status: 400 });
  await db().from(kind === "person" ? "people" : "memories").delete().eq("id", id);
  return NextResponse.json({ ok: true });
}
