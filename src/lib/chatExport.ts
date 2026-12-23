/** Reads files people bring from other assistants. Runs in the browser, so the file itself is never uploaded. */

export const PIECE = 18_000;       // characters per AI call (the server accepts up to 20,000)
export const MAX_PIECES = 6;       // keeps a big export inside the free AI limits

type Msg = { t: number; text: string };
/* eslint-disable @typescript-eslint/no-explicit-any */

/** ChatGPT and Claude data exports (conversations.json): keeps only what YOU wrote, newest first. */
export function readExport(json: unknown): string | null {
  const list: any[] = Array.isArray(json) ? json : Array.isArray((json as any)?.conversations) ? (json as any).conversations : [];
  const mine: Msg[] = [];
  for (const c of list) {
    if (c?.mapping && typeof c.mapping === "object") { // ChatGPT
      for (const n of Object.values<any>(c.mapping)) {
        const m = n?.message;
        if (m?.author?.role !== "user") continue;
        const text = (m.content?.parts ?? []).filter((p: unknown) => typeof p === "string").join("\n").trim();
        if (text) mine.push({ t: Number(m.create_time ?? c.create_time) || 0, text });
      }
    } else if (Array.isArray(c?.chat_messages)) { // Claude
      for (const m of c.chat_messages) {
        if (m?.sender !== "human") continue;
        const text = String(m.text || (m.content ?? []).map((x: any) => x?.text ?? "").join("\n")).trim();
        if (text) mine.push({ t: Date.parse(m.created_at ?? c.created_at) || 0, text });
      }
    }
  }
  if (!mine.length) return null;
  // long pasted texts are rarely about you: keep the start of each message
  return mine.sort((a, b) => b.t - a.t).map((m) => m.text.slice(0, 600)).join("\n---\n");
}

export async function readFile(f: File): Promise<string> {
  if (/\.zip$/i.test(f.name)) throw new Error("Unzip it first, then choose conversations.json from inside.");
  if (f.size > 300 * 1024 * 1024) throw new Error("That file is over 300 MB. Paste a memory summary instead.");
  const raw = await f.text();
  if (!/\.json$/i.test(f.name)) return raw;
  let json: unknown;
  try { json = JSON.parse(raw); } catch { throw new Error("That JSON file is damaged or incomplete."); }
  return readExport(json) ?? raw;
}

/** Splits long text at line breaks. `dropped` = characters that didn't fit in MAX_PIECES. */
export function split(text: string): { pieces: string[]; dropped: number } {
  const pieces: string[] = [];
  let rest = text.trim();
  while (rest && pieces.length < MAX_PIECES) {
    if (rest.length <= PIECE) { pieces.push(rest); rest = ""; break; }
    const cut = rest.lastIndexOf("\n", PIECE);
    const at = cut > PIECE / 2 ? cut : PIECE;
    pieces.push(rest.slice(0, at));
    rest = rest.slice(at).trim();
  }
  return { pieces, dropped: rest.length };
}
