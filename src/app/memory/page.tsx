"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import CityBackdrop from "@/components/CityBackdrop";
import MemoryImport from "@/components/MemoryImport";
import { ASSISTANT_NAME } from "@/lib/persona";

type Fact = { id: string; fact: string; source: string };
type Person = {
  id: string; name: string; relation: string | null; called: string | null; nicknames: string | null; birthday: string | null; language: string | null;
  loves: string | null; owner_feelings: string | null; notes: string | null; facts: Fact[];
};
type Mem = { owner: Fact[]; people: Person[]; syncedAt: string | null; linkOn: boolean };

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
          {p.facts.length === 0 && <div className="empty">Nothing yet. Tell {ASSISTANT_NAME}, or add below.</div>}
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
  const [mem, setMem] = useState<Mem>({ owner: [], people: [], syncedAt: null, linkOn: false });
  const [err, setErr] = useState("");
  const [fact, setFact] = useState("");
  const [v, setV] = useState(0);
  const load = useCallback(async () => { const m = await call("GET").catch(() => ({ error: "No connection." })); if (m.error) { setErr(m.error); return; } setErr(""); setMem(m); setV((x) => x + 1); }, []);
  useEffect(() => { void load(); }, [load]);

  const download = async () => {
    const md = await fetch("/api/memory?format=md").then((r) => r.text());
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
    a.download = `${ASSISTANT_NAME.toLowerCase()}-memory-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <>
      <CityBackdrop />
      <main className="mem-page">
        <header className="mem-top">
          <Link href="/" className="mini-btn back">← Back to {ASSISTANT_NAME}</Link>
          <h1 className="misprint">{ASSISTANT_NAME}&apos;s memory</h1>
        </header>

        {err && <div className="err">⚠ {err}</div>}

        <section className="panel mem-section import">
          <div className="p-head"><span>Bring your memory</span><small>{mem.syncedAt ? `last updated ${new Date(mem.syncedAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}` : "start here"}</small></div>
          <div className="mem-body"><MemoryImport syncedAt={mem.syncedAt} onSaved={load} /></div>
        </section>

        <section className="panel mem-section">
          <div className="p-head"><span>About me</span><small>{mem.owner.length} memories</small></div>
          <div className="mem-body">
            <form className="add-fact" onSubmit={async (e) => { e.preventDefault(); if (!fact.trim()) return; await call("POST", { action: "fact", fact }); setFact(""); void load(); }}>
              <input value={fact} onChange={(e) => setFact(e.target.value)} placeholder="Add something about you, e.g. “Wants to learn the guitar”" /><button className="mini-btn">+</button>
            </form>
            <div className="fact-grid">
              {mem.owner.length === 0 && <div className="empty">{ASSISTANT_NAME} doesn&apos;t know much yet. Import, add a fact, or just tell her things.</div>}
              {mem.owner.map((f) => (
                <div key={f.id} className="fact">{f.fact}<button title="Forget" onClick={async () => { await call("DELETE", undefined, `?kind=fact&id=${f.id}`); void load(); }}>✕</button></div>
              ))}
            </div>
          </div>
        </section>

        <section className="panel mem-section sync">
          <div className="p-head"><span>Keep it up to date</span><small>live link {mem.linkOn ? "on" : "off"}</small></div>
          <div className="mem-body">
            <p className="fine"><b>Just talk to her.</b> {ASSISTANT_NAME} remembers new things as you say them.</p>
            <p className="fine"><b>Refresh from ChatGPT, Claude or Gemini.</b> Once a month, use “Bring your memory” above with <i>Only what&apos;s new</i>. Repeats are skipped.</p>
            <p className="fine"><b>Live link.</b> Connect Claude or ChatGPT once, then tell it <i>“update {ASSISTANT_NAME}&apos;s memory”</i>.{" "}
              <a href="https://github.com/AbhijeetPanda02/stacy-ai/blob/main/docs/memory.md#live-link" target="_blank" rel="noreferrer">How to {mem.linkOn ? "connect an app" : "turn it on"}</a>.</p>
            <div className="actions"><button className="mini-btn" onClick={download}>Download everything she knows</button></div>
          </div>
        </section>

        <h2 className="mem-h2 misprint">My people</h2>
        <p className="mem-note">When one of them talks to {ASSISTANT_NAME}, they just say who they are: <i>“Hi {ASSISTANT_NAME}, I&apos;m Riya!”</i> She switches to family mode and greets them by the name you use.</p>
        <div className="people-grid" key={v}>
          {mem.people.map((p) => <PersonCard key={p.id} p={p} onChange={load} />)}
          <PersonCard p={null} onChange={load} />
        </div>
      </main>
    </>
  );
}
