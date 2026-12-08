import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/supabase";
import { USER_NAME } from "@/lib/persona";
import { findPerson, type Person } from "../../../../supabase/functions/_shared/memory.ts";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PERSON_FIELDS = ["name", "relation", "called", "nicknames", "birthday", "language", "loves", "owner_feelings", "notes"] as const;

/** Everything Stacy remembers: owner facts + people with their facts. */
export async function GET() {
  const sb = db();
  const [{ data: facts }, { data: people }] = await Promise.all([
    sb.from("memories").select("id,fact,person_id,source,created_at").neq("source", "work").order("created_at", { ascending: false }).limit(500),
    sb.from("people").select("*").order("created_at"),
  ]);
  return NextResponse.json({
    owner: (facts ?? []).filter((f) => !f.person_id),
    people: ((people ?? []) as Person[]).map((p) => ({ ...p, facts: (facts ?? []).filter((f) => f.person_id === p.id) })),
  });
}

type ImportResult = { owner_facts?: string[]; people?: { name: string; relation?: string; nicknames?: string; birthday?: string; loves?: string; facts?: string[] }[] };

async function extract(text: string): Promise<ImportResult> {
  const prompt = `Below is what another AI assistant remembered about its user, ${USER_NAME}. Turn it into clean memory items.
Return JSON: {"owner_facts": [short third-person facts about ${USER_NAME}], "people": [{"name","relation","nicknames","birthday" (YYYY-MM-DD, use 2000 if year unknown, omit if unknown),"loves","facts":[short facts]}]}.
Rules: one idea per fact, under 20 words, no duplicates, drop anything trivial or about the AI itself. People = family / close friends mentioned by name.

TEXT:
${text.slice(0, 24000)}`;
  for (const model of ["gemini-3.5-flash-lite", "gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-3.5-flash"]) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.2 } }),
    });
    if (!r.ok) { console.warn("memory import:", model, r.status); continue; }
    const j = await r.json();
    const txt = (j.candidates?.[0]?.content?.parts ?? []).filter((p: { thought?: boolean }) => !p.thought)
      .map((p: { text?: string }) => p.text ?? "").join("").replace(/^\s*```(?:json)?|```\s*$/g, "").trim();
    try {
      const parsed = JSON.parse(txt);
      if (parsed && (Array.isArray(parsed.owner_facts) || Array.isArray(parsed.people))) return parsed;
      console.warn("memory import: unexpected shape", txt.slice(0, 200));
    } catch { console.warn("memory import: bad JSON", txt.slice(0, 200)); }
  }
  throw new Error("BUSY");
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const sb = db();
  try {
    if (body.action === "import") {
      const text = String(body.text ?? "").trim();
      if (text.length < 10) return NextResponse.json({ error: "Paste some text first." }, { status: 400 });
      const res = await extract(text);
      const own = (res.owner_facts ?? []).filter(Boolean);
      if (own.length) await sb.from("memories").insert(own.map((fact) => ({ fact, source: "import" })));
      let peopleCount = 0, personFacts = 0;
      for (const p of res.people ?? []) {
        if (!p.name) continue;
        let person = await findPerson(sb, p.name);
        const fields: Record<string, string> = {};
        for (const k of ["relation", "nicknames", "loves"] as const) if (p[k]) fields[k] = p[k]!;
        if (p.birthday && /^\d{4}-\d{2}-\d{2}$/.test(p.birthday)) fields.birthday = p.birthday;
        if (person) await sb.from("people").update(fields).eq("id", person.id);
        else person = (await sb.from("people").insert({ name: p.name, ...fields }).select("*").single()).data as Person;
        peopleCount++;
        const facts = (p.facts ?? []).filter(Boolean);
        if (person && facts.length) { await sb.from("memories").insert(facts.map((fact) => ({ fact, person_id: person!.id, source: "import" }))); personFacts += facts.length; }
      }
      return NextResponse.json({ ok: true, owner: own.length, people: peopleCount, personFacts });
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
      return NextResponse.json({ error: "Google's free AI is busy right now — nothing was saved. Try Import again in a minute." }, { status: 503 });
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
