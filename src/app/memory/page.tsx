"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import CityBackdrop from "@/components/CityBackdrop";
import { ASSISTANT_NAME } from "@/lib/persona";

type Fact = { id: string; fact: string; source: string };
type Person = {
  id: string; name: string; relation: string | null; called: string | null; nicknames: string | null; birthday: string | null; language: string | null;
  loves: string | null; owner_feelings: string | null; notes: string | null; facts: Fact[];
};
type Mem = { owner: Fact[]; people: Person[] };

const FIELDS: { k: keyof Person; label: string; ph: string; area?: boolean; type?: string }[] = [
  { k: "relation", label: "Relation", ph: "sister, mom, dad, best friend…" },
  { k: "called", label: "What you call them", ph: `Dii, Mumma, Jiju… (${ASSISTANT_NAME} uses this)` },
  { k: "nicknames", label: "Other nicknames", ph: "Bulbul, Happy…" },
  { k: "birthday", label: "Birthday", ph: "", type: "date" },
  { k: "language", label: "Talks in", ph: "Hindi, Odia, English, Hinglish…" },
  { k: "loves", label: "Loves", ph: "dancing, K-dramas, chocolate…", area: true },
  { k: "owner_feelings", label: "What you feel / want them to know", ph: "I love her so much, she's my best friend, I want to make her proud…", area: true },
  { k: "notes", label: "Anything else", ph: "studies in class 10, scared of exams…", area: true },
];

async function call(method: string, body?: unknown, qs = "") {
  const r = await fetch(`/api/memory${qs}`, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  return r.json();
}

function PersonCard({ p, onChange }: { p: Person | null; onChange: () => void }) {
  const [form, setForm] = useState<Record<string, string>>(() => {
    const f: Record<string, string> = { name: p?.name ?? "" };
    for (const x of FIELDS) f[x.k] = (p?.[x.k] as string | null) ?? "";
    return f;
  });
  const [fact, setFact] = useState("");
  const [msg, setMsg] = useState("");
  const save = async () => {
    const r = await call("POST", { action: "person", id: p?.id, ...form });
    setMsg(r.ok ? "Saved!" : r.error ?? "Couldn't save");
    if (r.ok) { onChange(); if (!p) setForm({ name: "" }); }
    setTimeout(() => setMsg(""), 2500);
  };
  return (
    <div className={`panel person ${p ? "" : "new"}`}>
      <div className="p-head"><span>{p ? p.name : "+ Add someone"}</span>
        {p && <button className="x" title="Remove" onClick={async () => { if (confirm(`Remove ${p.name} and everything ${ASSISTANT_NAME} knows about them?`)) { await call("DELETE", undefined, `?kind=person&id=${p.id}`); onChange(); } }}>✕</button>}
      </div>
      <div className="form">
        {!p && <label>Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Riya" /></label>}
        {FIELDS.map((f) => (
          <label key={f.k} className={f.area ? "wide" : ""}>{f.label}
            {f.area
              ? <textarea rows={2} value={form[f.k] ?? ""} onChange={(e) => setForm({ ...form, [f.k]: e.target.value })} placeholder={f.ph} />
              : <input type={f.type ?? "text"} value={form[f.k] ?? ""} onChange={(e) => setForm({ ...form, [f.k]: e.target.value })} placeholder={f.ph} />}
          </label>
        ))}
        <div className="actions"><button className="mini-btn" onClick={save}>{p ? "Save" : "Add"}</button>{msg && <em>{msg}</em>}</div>
      </div>
      {p && (
        <div className="facts">
          <div className="facts-h">{ASSISTANT_NAME} remembers about {p.name.split(" ")[0]}</div>
          {p.facts.length === 0 && <div className="empty">Nothing yet — tell {ASSISTANT_NAME}, or add below.</div>}
          {p.facts.map((f) => <div key={f.id} className="fact">{f.fact}<button onClick={async () => { await call("DELETE", undefined, `?kind=fact&id=${f.id}`); onChange(); }}>✕</button></div>)}
          <form className="add-fact" onSubmit={async (e) => { e.preventDefault(); if (!fact.trim()) return; await call("POST", { action: "fact", fact, person_id: p.id }); setFact(""); onChange(); }}>
            <input value={fact} onChange={(e) => setFact(e.target.value)} placeholder="Add a fact about them…" /><button className="mini-btn">+</button>
          </form>
        </div>
      )}
    </div>
  );
}

export default function MemoryPage() {
  const [mem, setMem] = useState<Mem>({ owner: [], people: [] });
  const [paste, setPaste] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const [fact, setFact] = useState("");
  const [v, setV] = useState(0);
  const load = useCallback(async () => { setMem(await call("GET")); setV((x) => x + 1); }, []);
  useEffect(() => { void load(); }, [load]);

  const doImport = async () => {
    if (paste.trim().length < 10) { setResult("Paste your old assistant's memory first."); return; }
    setBusy(true); setResult("Reading it… (a few seconds)");
    const r = await call("POST", { action: "import", text: paste });
    setBusy(false);
    if (r.ok) { setResult(`Done! Learned ${r.owner} things about you${r.people ? ` and ${r.people} people (${r.personFacts} facts)` : ""}.`); setPaste(""); void load(); }
    else setResult(r.error ?? "Import failed.");
  };

  return (
    <>
      <CityBackdrop />
      <main className="mem-page">
        <header className="mem-top">
          <Link href="/" className="mini-btn back">← Back to {ASSISTANT_NAME}</Link>
          <h1 className="misprint">{ASSISTANT_NAME}&apos;s memory</h1>
        </header>

        <section className="panel mem-section">
          <div className="p-head"><span>About me</span><small>{mem.owner.length} memories</small></div>
          <div className="mem-body">
            <div className="howto">
              <b>Bring your old assistant&apos;s memory:</b> ask it <i>“Write down everything you know and remember about me, as a detailed list”</i>,
              copy the answer and paste it here. {ASSISTANT_NAME} will sort it into memories (and people she finds).
            </div>
            <textarea className="paste" rows={6} value={paste} onChange={(e) => { setPaste(e.target.value); setResult(""); }} placeholder="Paste here…" />
            <div className="actions"><button className="talk small" onClick={doImport} disabled={busy}><span>{busy ? "Reading…" : "Import memories"}</span></button>{result && <em>{result}</em>}</div>

            <form className="add-fact" onSubmit={async (e) => { e.preventDefault(); if (!fact.trim()) return; await call("POST", { action: "fact", fact }); setFact(""); void load(); }}>
              <input value={fact} onChange={(e) => setFact(e.target.value)} placeholder="Add something about you, e.g. “Wants to build his own startup”" /><button className="mini-btn">+</button>
            </form>
            <div className="fact-grid">
              {mem.owner.length === 0 && <div className="empty">{ASSISTANT_NAME} doesn&apos;t know much yet — import, add, or just tell her things.</div>}
              {mem.owner.map((f) => (
                <div key={f.id} className="fact">{f.fact}<button title="Forget" onClick={async () => { await call("DELETE", undefined, `?kind=fact&id=${f.id}`); void load(); }}>✕</button></div>
              ))}
            </div>
          </div>
        </section>

        <h2 className="mem-h2 misprint">My people</h2>
        <p className="mem-note">When one of them talks to {ASSISTANT_NAME}, they just say who they are — <i>“Hi {ASSISTANT_NAME}, I&apos;m Riya!”</i> — and she switches to sweet family mode.</p>
        <div className="people-grid" key={v}>
          {mem.people.map((p) => <PersonCard key={p.id} p={p} onChange={load} />)}
          <PersonCard p={null} onChange={load} />
        </div>
      </main>
    </>
  );
}
