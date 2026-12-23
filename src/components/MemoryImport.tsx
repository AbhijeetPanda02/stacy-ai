"use client";

import { useRef, useState } from "react";
import { readFile, split } from "@/lib/chatExport";
import { ASSISTANT_NAME } from "@/lib/persona";

type Fact = { fact: string; match?: { id: string; fact: string; sure: boolean } };
type Person = { name: string; existing?: string; facts: Fact[]; relation?: string; called?: string; nicknames?: string; birthday?: string; language?: string; loves?: string; notes?: string };
type Preview = { owner: Fact[]; people: Person[]; known: number };
type Choice = "add" | "replace" | "skip";
type Row = Fact & { id: number; choice: Choice; person: number | null };

const FULL = `Write down everything you know and remember about me, so I can move it to my own assistant.

Include: who I am, my work or studies, goals, projects, likes and dislikes, habits, health notes I've shared, important dates, and how I like to be talked to. Then list every person in my life I've mentioned: their name, how they're related to me, what I call them, their birthday, and what they like.

Use short bullet points, one fact each. Only include things I actually told you. Don't guess, and leave out passwords and ID numbers.`;
const UPDATE = `Only list what is NEW or has CHANGED about me since {date}: my work, goals, projects, likes, plans, important dates, and the people in my life.

Use short bullet points, one fact each. Only include things I actually told you. If nothing changed, say "nothing new".`;

const SOURCES = {
  chatgpt: { label: "ChatGPT", steps: ["Open ChatGPT and start a new chat.", "Copy the message below and send it.", "Copy the whole answer and paste it here."],
    more: "Also open Settings → Personalization → Memory in ChatGPT and copy anything that's missing." },
  claude: { label: "Claude", steps: ["Open Claude and start a new chat.", "Copy the message below and send it.", "Copy the whole answer and paste it here."],
    more: "Claude can also update this by itself. See “Live link” below." },
  gemini: { label: "Gemini", steps: ["Open Gemini and start a new chat.", "Copy the message below and send it.", "Copy the whole answer and paste it here."], more: "" },
  file: { label: "A file", steps: ["Choose a text file (.txt or .md), or conversations.json from a ChatGPT or Claude data export.", "Unzip the export first.", "Only the messages you wrote are used, newest first."],
    more: "A full export can hold private things. Up to about 100,000 characters of your messages go to Google's Gemini to be sorted, and Google may use free-tier text to improve its products." },
  type: { label: "Type it", steps: ["Write about yourself and your people the way you'd tell a friend.", "Hindi, Hinglish or any other language is fine."], more: "" },
} as const;
type Source = keyof typeof SOURCES;

const FIELD: [keyof Person, string][] = [["relation", "relation"], ["called", "you call them"], ["nicknames", "nicknames"], ["birthday", "birthday"], ["language", "talks in"], ["loves", "loves"], ["notes", "notes"]];
const nice = (k: string, v: string) => (k === "birthday" ? new Date(v + "T00:00:00Z").toLocaleDateString(undefined, { day: "numeric", month: "long", timeZone: "UTC" }) : v);
const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

export default function MemoryImport({ syncedAt, onSaved }: { syncedAt: string | null; onSaved: () => void }) {
  const [src, setSrc] = useState<Source>("chatgpt");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [copied, setCopied] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [people, setPeople] = useState<(Person & { on: boolean })[]>([]);
  const [known, setKnown] = useState(0);
  const [fresh, setFresh] = useState(true); // full import, or only what's new
  const file = useRef<HTMLInputElement>(null);

  const S = SOURCES[src];
  const asks = src === "chatgpt" || src === "claude" || src === "gemini";
  const prompt = syncedAt && !fresh ? UPDATE.replace("{date}", new Date(syncedAt).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })) : FULL;

  const copy = async () => {
    try { await navigator.clipboard.writeText(prompt); setCopied(true); setTimeout(() => setCopied(false), 1800); }
    catch { setMsg("Couldn't copy. Select the text and copy it yourself."); }
  };

  const post = (body: unknown) => fetch("/api/memory", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    .then((r) => r.json()).catch(() => ({ error: "No connection. Try again." }));

  const read = async () => {
    const { pieces, dropped } = split(text);
    if (!pieces.length || text.trim().length < 10) { setMsg("Add some text first."); return; }
    setMsg("");
    const all: Preview = { owner: [], people: [], known: 0 };
    let failed = 0, why = "";
    for (let i = 0; i < pieces.length; i++) {
      setBusy(pieces.length > 1 ? `Reading part ${i + 1} of ${pieces.length}…` : "Reading…");
      const r = await post({ action: "preview", text: pieces[i] });
      if (!r.ok) { failed++; why = r.error ?? ""; continue; }
      all.known += r.known;
      const has = new Set(all.owner.map((f) => f.fact.toLowerCase()));
      all.owner.push(...r.owner.filter((f: Fact) => !has.has(f.fact.toLowerCase())));
      for (const p of r.people as Person[]) { // the same person can show up in several parts
        const old = all.people.find((x) => x.name.toLowerCase() === p.name.toLowerCase());
        if (!old) { all.people.push(p); continue; }
        const f = new Set(old.facts.map((x) => x.fact.toLowerCase()));
        Object.assign(old, { ...p, ...old, facts: [...old.facts, ...p.facts.filter((x) => !f.has(x.fact.toLowerCase()))] });
      }
    }
    setBusy("");
    if (failed === pieces.length) { setMsg(why || "Couldn't read that. Try again."); return; }
    const notes = [failed && `${plural(failed, "part")} couldn't be read, so run it again later`, dropped && `the oldest ${dropped.toLocaleString()} characters were left out`].filter(Boolean);
    if (notes.length) setMsg(`Note: ${notes.join("; ")}.`);
    let id = 0;
    const row = (person: number | null) => (f: Fact): Row => ({ ...f, id: id++, person, choice: f.match?.sure ? "skip" : "add" });
    setRows([...all.owner.map(row(null)), ...all.people.flatMap((p, i) => p.facts.map(row(i)))]);
    setPeople(all.people.map((p) => ({ ...p, on: true })));
    setKnown(all.known);
  };

  const save = async () => {
    if (!rows) return;
    setBusy("Saving…");
    const pick = (person: number | null) => rows.filter((r) => r.person === person && r.choice !== "skip")
      .map((r) => ({ fact: r.fact, ...(r.choice === "replace" && r.match ? { replace: r.match.id } : {}) }));
    const r = await post({ action: "save", owner: pick(null), people: people.map((p, i) => ({ ...p, facts: pick(i) })).filter((p) => p.on) });
    setBusy("");
    if (!r.ok) { setMsg(r.error ?? "Couldn't save."); return; }
    setMsg(`Done! ${plural(r.facts, "new memory", "new memories")}${r.replaced ? `, ${r.replaced} updated` : ""}${r.people ? `, ${plural(r.people, "person", "people")}` : ""}.`);
    setRows(null); setPeople([]); setText("");
    onSaved();
  };

  const set = (id: number, choice: Choice) => setRows((rs) => rs!.map((r) => (r.id === id ? { ...r, choice } : r)));
  const line = (r: Row) => (
    <div key={r.id} className={`rv-row ${r.choice === "skip" ? "off" : ""}`}>
      <label><input type="checkbox" checked={r.choice !== "skip"} onChange={(e) => set(r.id, e.target.checked ? "add" : "skip")} /><span>{r.fact}</span></label>
      {r.match && (
        <div className="rv-match">Similar to: <i>{r.match.fact}</i>
          <select value={r.choice} onChange={(e) => set(r.id, e.target.value as Choice)} aria-label="What to do with this fact">
            <option value="add">Keep both</option><option value="replace">Replace the old one</option><option value="skip">Skip</option>
          </select>
        </div>
      )}
    </div>
  );

  if (rows) {
    const n = rows.filter((r) => r.choice !== "skip" && (r.person === null || people[r.person].on)).length, ppl = people.filter((p) => p.on).length;
    return (
      <div className="rv">
        <div className="howto"><b>Check before saving.</b> Untick anything wrong or too private.{known > 0 && ` ${ASSISTANT_NAME} already knew ${plural(known, "of these", "of these")}, so ${known === 1 ? "it was" : "they were"} left out.`}</div>
        {rows.length === 0 && people.length === 0 && <div className="empty">Nothing new. {ASSISTANT_NAME} is up to date.</div>}
        {rows.some((r) => r.person === null) && <><h3>About you</h3>{rows.filter((r) => r.person === null).map(line)}</>}
        {people.map((p, i) => (
          <div key={i} className={`rv-person ${p.on ? "" : "off"}`}>
            <h3><label><input type="checkbox" checked={p.on} onChange={(e) => setPeople((ps) => ps.map((x, k) => (k === i ? { ...x, on: e.target.checked } : x)))} /><span>{p.name}</span></label>
              <small>{p.existing ? "update" : "new person"}</small></h3>
            <div className="rv-fields">{FIELD.filter(([k]) => p[k]).map(([k, l]) => <span key={k} className="tag">{l}: {nice(k, String(p[k]))}</span>)}</div>
            {p.on && rows.filter((r) => r.person === i).map(line)}
          </div>
        ))}
        <div className="actions">
          {(rows.length > 0 || people.length > 0) && <button className="talk small" disabled={!!busy || (!n && !ppl)} onClick={save}><span>{busy || `Save ${plural(n, "memory", "memories")}${ppl ? ` + ${plural(ppl, "person", "people")}` : ""}`}</span></button>}
          <button className="mini-btn" disabled={!!busy} onClick={() => { setRows(null); setMsg(""); }}>Back</button>
          {msg && <em role="status">{msg}</em>}
        </div>
      </div>
    );
  }

  return (
    <div className="imp">
      <div className="tabs" role="tablist">
        {(Object.keys(SOURCES) as Source[]).map((k) => <button key={k} role="tab" aria-selected={src === k} onClick={() => { setSrc(k); setMsg(""); }}>{SOURCES[k].label}</button>)}
      </div>
      <ol className="steps">{S.steps.map((s) => <li key={s}>{s}</li>)}</ol>
      {asks && (
        <div className="prompt-box">
          {syncedAt && (
            <div className="seg">
              <button className={fresh ? "on" : ""} onClick={() => setFresh(true)}>Everything</button>
              <button className={fresh ? "" : "on"} onClick={() => setFresh(false)}>Only what&apos;s new</button>
            </div>
          )}
          <pre>{prompt}</pre>
          <button className="mini-btn" onClick={copy}>{copied ? "Copied!" : "Copy message"}</button>
        </div>
      )}
      {src === "file" && (
        <>
          <input ref={file} type="file" hidden accept=".txt,.md,.json,text/plain,application/json" onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = "";
            if (!f) return;
            setBusy("Opening…"); setMsg("");
            try { setText(await readFile(f)); setMsg(`${f.name} is ready. Press “Read it”.`); } catch (x) { setMsg((x as Error).message); }
            setBusy("");
          }} />
          <button className="mini-btn pick" onClick={() => file.current?.click()}>Choose a file</button>
        </>
      )}
      <textarea className="paste" rows={6} value={text.length > 60_000 ? `${text.slice(0, 2000)}\n…` : text} readOnly={text.length > 60_000} onChange={(e) => { setText(e.target.value); setMsg(""); }}
        aria-label="Text to import" placeholder={src === "type" ? "I'm a nurse in Pune. My sister Riya loves K-dramas and her birthday is 12 March. I call her Riyu. My best friend Arjun…" : src === "file" ? "The text from your file shows up here." : "Paste the answer here…"} />
      {S.more && <p className="fine">{S.more}</p>}
      <div className="actions">
        <button className="talk small" onClick={read} disabled={!!busy}><span>{busy || "Read it"}</span></button>
        {text && !busy && <button className="mini-btn" onClick={() => { setText(""); setMsg(""); }}>Clear</button>}
        {msg && <em role="status">{msg}</em>}
      </div>
    </div>
  );
}
