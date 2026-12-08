"use client";

import { useState } from "react";
import CityBackdrop from "@/components/CityBackdrop";

export default function Login() {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr("");
    const r = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pw }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) {
      const next = new URLSearchParams(location.search).get("next");
      location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
    } else { setErr(j.error ?? "Couldn't log in."); setBusy(false); setPw(""); }
  };

  return (
    <>
      <CityBackdrop />
      <main className="login">
        <form className="panel login-card" onSubmit={submit}>
          <div className="sweep" />
          <div className="brand"><div className="brand-mark" /><div><h1>STACY</h1><small>PERSONAL INTELLIGENCE · <b>SECURE</b></small></div></div>
          <label className="mono" htmlFor="pw">&gt; ACCESS KEY</label>
          <input id="pw" type="password" autoFocus autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="••••••••••" />
          {err && <div className="err">⚠ {err}</div>}
          <button className="talk" disabled={busy || !pw}><span>{busy ? "Verifying…" : "Unlock"}</span></button>
          <small className="mono note">Private assistant · authorised operator only</small>
        </form>
      </main>
    </>
  );
}
