import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/supabase";
import { linkAllowed, linkReady } from "@/lib/memoryLink";
import { saveImport, saveNewFacts } from "@/lib/memoryImport";
import { ASSISTANT_NAME, USER_NAME } from "@/lib/persona";
import { memoryContext, runMemoryTool } from "../../../../../supabase/functions/_shared/memory.ts";

/** Live memory link: a small MCP server (Streamable HTTP, stateless), so Claude or ChatGPT can keep her memory up to date.
 *  Auth: "Authorization: Bearer <MEMORY_LINK_TOKEN>", or /api/mcp/<MEMORY_LINK_TOKEN> for apps that can't send a header.
 *  It reaches memories and people only. It can't read email, send anything or delete. */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const S = (description: string) => ({ type: "string", description });
const TOOLS = [
  { name: "get_profile", description: `Read what ${ASSISTANT_NAME} remembers about ${USER_NAME}, their family and friends. Call this first, so you know what is already saved.`,
    inputSchema: { type: "object", properties: {} }, annotations: { readOnlyHint: true } },
  { name: "search_memory", description: `Search ${ASSISTANT_NAME}'s memory by meaning.`,
    inputSchema: { type: "object", properties: { query: S("what to look for") }, required: ["query"] }, annotations: { readOnlyHint: true } },
  { name: "save_memories", description: `Save lasting facts about ${USER_NAME}, or about one person in their life. Facts that are already known are skipped. Never save passwords, card numbers or ID numbers.`,
    inputSchema: { type: "object", properties: { facts: { type: "array", items: { type: "string" }, maxItems: 50, description: "short facts in the third person, one idea each" },
      about: S(`the person's name; leave empty for ${USER_NAME}`) }, required: ["facts"] }, annotations: { readOnlyHint: false, destructiveHint: false } },
  { name: "save_person", description: `Add or update someone in ${USER_NAME}'s life. Only send details you know.`,
    inputSchema: { type: "object", properties: { name: S("their name"), relation: S("sister, mom, best friend…"), called: S(`what ${USER_NAME} calls them`), nicknames: S("other nicknames"),
      birthday: S("YYYY-MM-DD, year 2000 if unknown"), language: S("language they like to talk in"), loves: S("things they love"), notes: S("anything else") }, required: ["name"] },
    annotations: { readOnlyHint: false, destructiveHint: false } },
];

async function callTool(name: string, a: Record<string, unknown>) {
  const sb = db();
  switch (name) {
    case "get_profile": return (await memoryContext(sb, USER_NAME)) || "Nothing is saved yet.";
    case "search_memory": return runMemoryTool("recall_memory", { query: String(a.query ?? "") }, { db: sb, ownerName: USER_NAME, geminiKey: process.env.GEMINI_API_KEY! });
    case "save_memories": {
      const about = String(a.about ?? "").trim();
      const me = !about || about.toLowerCase() === USER_NAME.toLowerCase();
      return saveNewFacts(sb, Array.isArray(a.facts) ? a.facts.map(String) : [], me ? "" : about, "link");
    }
    case "save_person": {
      if (!String(a.name ?? "").trim()) throw new Error("name is missing");
      await saveImport(sb, [], [{ ...(a as Record<string, string>), name: String(a.name), facts: [] }], "link");
      return { ok: true, saved: a.name };
    }
  }
  throw new Error(`Unknown tool ${name}`);
}

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: { name?: string; arguments?: Record<string, unknown>; protocolVersion?: string } };
const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];

async function answer(m: Rpc) {
  if (m.id === undefined || m.id === null) return null; // a notification: nothing to reply
  const ok = (result: unknown) => ({ jsonrpc: "2.0", id: m.id, result });
  switch (m.method) {
    case "initialize": return ok({
      protocolVersion: VERSIONS.includes(m.params?.protocolVersion ?? "") ? m.params!.protocolVersion : VERSIONS[1],
      capabilities: { tools: {} }, serverInfo: { name: `${ASSISTANT_NAME} memory`, version: "1.0.0" },
      instructions: `This is ${USER_NAME}'s personal assistant's memory. When ${USER_NAME} asks to sync or update it, call get_profile, then save only lasting things that are new.`,
    });
    case "ping": return ok({});
    case "tools/list": return ok({ tools: TOOLS });
    case "tools/call":
      try {
        const r = await callTool(m.params?.name ?? "", m.params?.arguments ?? {});
        return ok({ content: [{ type: "text", text: typeof r === "string" ? r : JSON.stringify(r) }] });
      } catch (e) { return ok({ content: [{ type: "text", text: (e as Error).message }], isError: true }); }
  }
  return { jsonrpc: "2.0", id: m.id, error: { code: -32601, message: "Method not found" } };
}

type Ctx = { params: Promise<{ key?: string[] }> };
export async function POST(req: NextRequest, { params }: Ctx) {
  if (!linkReady()) return NextResponse.json({ error: "The memory link is off. Set MEMORY_LINK_TOKEN to turn it on." }, { status: 404 });
  const bearer = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!linkAllowed(bearer ?? (await params).key?.[0])) return NextResponse.json({ error: "Wrong or missing token." }, { status: 401 });
  const body = (await req.json().catch(() => null)) as Rpc | Rpc[] | null;
  if (!body || typeof body !== "object") return NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400 });
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.slice(0, 20).map(answer))).filter(Boolean);
    return out.length ? NextResponse.json(out) : new NextResponse(null, { status: 202 });
  }
  const out = await answer(body);
  return out ? NextResponse.json(out) : new NextResponse(null, { status: 202 });
}
/** No server-initiated stream and no sessions to close. */
export const GET = () => new NextResponse(null, { status: 405, headers: { Allow: "POST" } });
export const DELETE = GET;
