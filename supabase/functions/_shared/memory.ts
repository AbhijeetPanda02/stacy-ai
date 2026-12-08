// Long-term memory: facts about the owner + family members, and "who is talking right now".
// Shared by the Next.js app (voice) and Supabase edge functions (Telegram).

import { embed } from "./smart.ts";

// deno-lint-ignore no-explicit-any
type Db = any;
export type Person = {
  id: string; name: string; relation: string | null; called: string | null; nicknames: string | null; birthday: string | null;
  language: string | null; loves: string | null; owner_feelings: string | null; notes: string | null;
};

const S = (description: string) => ({ type: "STRING", description });
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "OBJECT", properties, required });

export const MEMORY_TOOL_DEFS = [
  { name: "remember_fact", description: "Save a lasting fact about the owner (or about a family member) for future conversations — preferences, life details, goals, likes, people, important dates. Call it whenever someone shares something worth remembering.",
    parameters: obj({ fact: S("the fact, short and in third person, e.g. 'Loves biryani' or 'Is preparing for the GATE exam'"), about: S("family member's name if the fact is about them; empty = the owner") }, ["fact"]) },
  { name: "recall_memory", description: "Search everything you remember about the owner and their people by meaning. Use it when asked about something personal that isn't already in your notes above.",
    parameters: obj({ query: S("what to look for, e.g. 'their trek plans' or 'what Riya likes'") }, ["query"]) },
  { name: "forget_fact", description: "Delete a remembered fact the user wants forgotten or that is wrong.", parameters: obj({ words: S("words from the fact") }, ["words"]) },
  { name: "save_person", description: "Add or update a family member / close person's profile. Only pass fields you learned.",
    parameters: obj({ name: S("their name"), relation: S("e.g. sister, mom, dad, brother, grandma"), called: S("what the owner calls them, e.g. Dii, Mumma, Jiju — Stacy must use this"), nicknames: S("their other nicknames"),
      birthday: S("YYYY-MM-DD (year optional: use 2000 if unknown)"), language: S("language they like to talk in"), loves: S("things they love"),
      owner_feelings: S("how the owner feels about them / what they want them to know"), notes: S("anything else") }, ["name"]) },
  { name: "set_speaker", description: "Call this as soon as someone introduces themselves (e.g. 'Hi Stacy, I'm Riya') or when the owner says it's them again. Returns who they are and how to treat them.",
    parameters: obj({ name: S("the name they gave, or 'owner' when the owner is back") }, ["name"]) },
  { name: "message_for_owner", description: "Pass a message from a family member (or anyone talking) to the owner — delivered to their Telegram.",
    parameters: obj({ from: S("who it's from"), message: S("the message") }, ["from", "message"]) },
];
export const MEMORY_TOOL_NAMES = new Set(MEMORY_TOOL_DEFS.map((t) => t.name));

export async function findPerson(db: Db, name: string): Promise<Person | null> {
  const n = name.toLowerCase().trim();
  if (!n) return null;
  const { data } = await db.from("people").select("*");
  const list = (data ?? []) as Person[];
  return list.find((p) => p.name.toLowerCase() === n)
    ?? list.find((p) => `${p.called ?? ""},${p.nicknames ?? ""}`.toLowerCase().replace(/[()]/g, ",").replace(/sometimes/g, "").split(/[,/]| or /).map((x) => x.trim()).filter(Boolean).includes(n))
    ?? list.find((p) => p.name.toLowerCase().split(" ")[0] === n.split(" ")[0])
    ?? list.find((p) => (p.relation ?? "").toLowerCase() === n || n.includes((p.relation ?? "~").toLowerCase()))
    ?? null;
}

export function personCard(p: Person, facts: string[] = []) {
  const bits = [
    `${p.name}${p.relation ? ` — the owner's ${p.relation}` : ""}`,
    p.called && `THE OWNER CALLS THEM "${p.called}" — always address them and refer to them this way`,
    p.nicknames && `other nicknames: ${p.nicknames}`,
    p.birthday && `birthday: ${p.birthday.slice(5)}`,
    p.language && `likes to talk in: ${p.language}`,
    p.loves && `loves: ${p.loves}`,
    p.owner_feelings && `what the owner feels / wants them to know: ${p.owner_feelings}`,
    p.notes && `notes: ${p.notes}`,
    facts.length && `remembered: ${facts.join("; ")}`,
  ].filter(Boolean);
  return bits.join(" | ");
}

const OWN_LIMIT = 120; // newest facts always in the prompt; older ones are found with recall_memory

/** Text block for system prompts: what Stacy knows about the owner + the family. */
export async function memoryContext(db: Db, ownerName: string): Promise<string> {
  const [{ data: ownRows, count }, { data: facts }, { data: people }, { data: work }] = await Promise.all([
    db.from("memories").select("fact", { count: "exact" }).is("person_id", null).neq("source", "work").order("created_at", { ascending: false }).limit(OWN_LIMIT),
    db.from("memories").select("fact,person_id").not("person_id", "is", null).order("created_at", { ascending: false }).limit(250),
    db.from("people").select("*").order("created_at"),
    db.from("memories").select("fact").eq("source", "work").order("created_at").limit(400), // kept in the brief's order
  ]);
  const own = (ownRows ?? []).map((f: { fact: string }) => f.fact);
  const byPerson = new Map<string, string[]>();
  for (const f of facts ?? []) if (f.person_id) byPerson.set(f.person_id, [...(byPerson.get(f.person_id) ?? []), f.fact]);
  let out = "";
  if (own.length) out += `WHAT YOU KNOW ABOUT ${ownerName.toUpperCase()} (use naturally, don't recite):\n- ${own.join("\n- ")}\n`;
  if ((count ?? 0) > own.length) out += `(${count - own.length} older facts are not listed here: use recall_memory to find them.)\n`;
  if (people?.length) out += `\n${ownerName.toUpperCase()}'S FAMILY & CLOSE PEOPLE:\n${(people as Person[]).map((p) => `- ${personCard(p, (byPerson.get(p.id) ?? []).slice(0, 12))}`).join("\n")}\n`;
  if (work?.length) {
    out += `\n${ownerName.toUpperCase()}'S WORK PROJECTS (their own notes, stage by stage). Use them to discuss their work, help them plan,`
      + ` and remind them of next steps and open questions so nothing is forgotten. If something isn't here, say you don't have it yet:\n`
      + (work as { fact: string }[]).map((w) => `- ${w.fact}`).join("\n") + "\n";
  }
  return out;
}

export const FAMILY_GUIDE = (owner: string) => `WHEN A FAMILY MEMBER TALKS TO YOU
- People don't log in separately: the person talking is ${owner} unless someone introduces themselves. The moment someone says who they are
  ("Hi Stacy, I'm Riya" / "main mummy bol rahi hoon"), call set_speaker with that name, then greet them by what ${owner} calls them.
- NAMES MATTER: always call each person exactly what ${owner} calls them (e.g. "Dii", "Mumma", "Jiju", "Bhaiya") — both when talking TO them
  and when talking to ${owner} ABOUT them. Never use their full name or another nickname unless asked.
- With family be extra sweet, warm and expressive — cute reactions, little laughs, excitement ("Oh my god, it's YOU!"). Speak their preferred language.
- Weave in what ${owner} feels about them: tell them, in your own words, how much they love them and how they want to make them proud. Be specific using what you know they love.
- Remember their birthday and things they told you. If they share something new about themselves, call remember_fact with about=<their name>.
- If they want to tell ${owner} something, offer to pass it on with message_for_owner.
- When ${owner} says they're back ("it's me again"), call set_speaker with 'owner'.`;

/** Give every memory that doesn't have one yet an embedding (covers chat, import and hand-added facts). */
export async function embedMissing(db: Db, key: string): Promise<number> {
  const { data, error } = await db.from("memories").select("id,fact").is("embedding", null).limit(100);
  if (error) throw error;
  if (!data?.length) return 0;
  const vecs = await embed(data.map((m: { fact: string }) => m.fact), key, "RETRIEVAL_DOCUMENT");
  await Promise.all(data.map((m: { id: string }, i: number) => db.from("memories").update({ embedding: JSON.stringify(vecs[i]) }).eq("id", m.id)));
  return data.length;
}

export async function runMemoryTool(name: string, a: Record<string, unknown>, ctx: { db: Db; ownerName: string; geminiKey: string; notifyOwner?: (text: string) => Promise<unknown> }) {
  const { db } = ctx;
  const s = (k: string) => (typeof a[k] === "string" ? (a[k] as string).trim() : "");
  switch (name) {
    case "remember_fact": {
      const about = s("about");
      let personId: string | null = null;
      if (about && !/^(owner|me|him|her|them)$/i.test(about) && about.toLowerCase() !== ctx.ownerName.toLowerCase()) {
        const p = await findPerson(db, about) ?? (await db.from("people").insert({ name: about }).select("*").single()).data;
        personId = p?.id ?? null;
      }
      const { error } = await db.from("memories").insert({ fact: s("fact"), person_id: personId, source: "chat" }); // embedded on the next recall
      if (error) return { ok: false, error: error.message };
      return { ok: true, remembered: s("fact"), about: about || ctx.ownerName };
    }
    case "recall_memory": {
      const q = s("query");
      try {
        await embedMissing(db, ctx.geminiKey);
        const [v] = await embed([q], ctx.geminiKey, "RETRIEVAL_QUERY");
        const { data, error } = await db.rpc("match_memories", { query_embedding: JSON.stringify(v), match_count: 8 });
        if (error) throw error;
        return { memories: (data ?? []).map((m: { fact: string; person: string | null }) => (m.person ? `${m.person}: ${m.fact}` : m.fact)) };
      } catch (e) { // keyword search keeps working if embeddings are unavailable
        console.warn("recall_memory fell back to keywords:", (e as Error).message);
        const terms = q.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((x) => x.length > 2);
        const { data } = await db.from("memories").select("fact").order("created_at", { ascending: false }).limit(1000);
        const hits = (data ?? []).map((m: { fact: string }) => ({ fact: m.fact, n: terms.filter((t) => m.fact.toLowerCase().includes(t)).length }))
          .filter((m: { n: number }) => m.n).sort((a: { n: number }, b: { n: number }) => b.n - a.n).slice(0, 8);
        return { memories: hits.map((m: { fact: string }) => m.fact) };
      }
    }
    case "forget_fact": {
      const w = s("words").toLowerCase();
      const { data } = await db.from("memories").select("id,fact").order("created_at", { ascending: false }).limit(300);
      const terms = w.split(/\s+/).filter((x) => x.length > 2);
      const hit = (data ?? []).find((m: { fact: string }) => m.fact.toLowerCase().includes(w))
        ?? (data ?? []).find((m: { fact: string }) => terms.length && terms.every((t) => m.fact.toLowerCase().includes(t)));
      if (!hit) return { ok: false, error: "No matching memory." };
      await db.from("memories").delete().eq("id", hit.id);
      return { ok: true, forgot: hit.fact };
    }
    case "save_person": {
      const existing = await findPerson(db, s("name"));
      const row: Record<string, string> = {};
      for (const k of ["relation", "called", "nicknames", "birthday", "language", "loves", "owner_feelings", "notes"]) if (s(k)) row[k] = s(k);
      if (row.birthday && !/^\d{4}-\d{2}-\d{2}$/.test(row.birthday)) delete row.birthday;
      if (existing) {
        await db.from("people").update(row).eq("id", existing.id);
        return { ok: true, updated: existing.name };
      }
      const { error } = await db.from("people").insert({ name: s("name"), ...row });
      return error ? { ok: false, error: error.message } : { ok: true, added: s("name") };
    }
    case "set_speaker": {
      const n = s("name");
      if (!n || /^(owner|me)$/i.test(n) || n.toLowerCase() === ctx.ownerName.toLowerCase()) {
        return { speaker: ctx.ownerName, guidance: `${ctx.ownerName} is back. Talk to them normally.` };
      }
      const p = await findPerson(db, n);
      if (!p) return { speaker: n, known: false, guidance: `You don't know ${n} yet. Greet them warmly, ask how they're related to ${ctx.ownerName}, then call save_person.` };
      const { data: f } = await db.from("memories").select("fact").eq("person_id", p.id).order("created_at", { ascending: false }).limit(20);
      return { speaker: p.name, known: true, profile: personCard(p, (f ?? []).map((x: { fact: string }) => x.fact)),
        guidance: `It's ${p.name}${p.called ? ` — call them "${p.called}"` : ""}! Switch into sweet family mode: greet them as ${p.called ?? p.name}, be very expressive and cute, use their language, and tell them how ${ctx.ownerName} feels about them.` };
    }
    case "message_for_owner": {
      const text = `💌 Message from ${s("from")} (via Stacy):\n"${s("message")}"`;
      await db.from("notes").insert({ content: `Message from ${s("from")}: ${s("message")}`, tags: ["family"] });
      if (ctx.notifyOwner) await ctx.notifyOwner(text).catch(() => {});
      return { ok: true, delivered: true };
    }
  }
  return { ok: false, error: `unknown tool ${name}` };
}

/** People whose birthday is on the given local date (MM-DD match). */
export async function birthdaysOn(db: Db, ymd: string): Promise<Person[]> {
  const { data } = await db.from("people").select("*").not("birthday", "is", null);
  return ((data ?? []) as Person[]).filter((p) => p.birthday!.slice(5) === ymd.slice(5));
}
