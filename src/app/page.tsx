"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { useStacy, type Line } from "@/lib/useStacy";
import { ASSISTANT_NAME } from "@/lib/persona";
import CityBackdrop from "@/components/CityBackdrop";

const StacyStage = dynamic(() => import("@/components/StacyStage"), { ssr: false });

type Note = { id: string; content: string; tags: string[]; created_at: string };
type Task = { id: string; title: string; status: string; due_at: string | null; carried: number };
type Reminder = { id: string; message: string; remind_at: string; repeat: string | null };
type Data = { notes: Note[]; todayPad: Task[]; tomorrowPad: Task[]; week: number; reminders: Reminder[]; error?: string };
const EMPTY: Data = { notes: [], todayPad: [], tomorrowPad: [], week: 0, reminders: [] };
type Account = { email: string; nickname: string | null; is_active: boolean };
type Ev = { id: string; title: string; start: string; allDay: boolean; location: string };
type Mail = { id: string; from: string; subject: string; unread: boolean };
type GoogleData = {
  configured: boolean; accounts: Account[]; error?: string; unread?: number | null;
  events?: Ev[] | { error: string }; inbox?: { email: string; mails: Mail[] } | { error: string };
};

const LINK_TEXT: Record<string, string> = {
  idle: "Standing by…", connecting: "Swinging in…", listening: "I'm all ears!", speaking: `${ASSISTANT_NAME} says…`, working: "On it!", error: "Uh-oh!",
};

function ago(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  if (m < 1440) return `${Math.round(m / 60)}h ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function Stamp({ iso, repeat }: { iso: string; repeat?: string | null }) {
  const d = new Date(iso);
  const day = new Date().toDateString() === d.toDateString() ? "today"
    : new Date(Date.now() + 864e5).toDateString() === d.toDateString() ? "tmrw"
    : d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  return (
    <div className="stamp">
      {d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false })}
      <small>{repeat || day}</small>
    </div>
  );
}

function Panel({ id, num, title, meta, className = "", children }:
  { id: string; num: string; title: string; meta?: string; className?: string; children: React.ReactNode }) {
  return (
    <section id={id} className={`panel ${className}`}>
      <div className="sweep" />
      <div className="p-head"><span><em>{num}</em>{title}</span><small>{meta}</small></div>
      {children}
    </section>
  );
}

export default function Home() {
  const [data, setData] = useState<Data>(EMPTY);
  const refresh = useCallback(async () => {
    const r = await fetch(`/api/data?tz=${-new Date().getTimezoneOffset()}`).then((x) => x.json()).catch(() => null);
    if (r) setData(r.error ? { ...EMPTY, error: r.error } : r);
  }, []);
  // keep panels fresh (Telegram changes, rollovers) while the app is open
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) void refresh(); }, 60_000); return () => clearInterval(t); }, [refresh]);
  const [g, setG] = useState<GoogleData>({ configured: false, accounts: [] });
  const refreshGoogle = useCallback(async () => {
    const r = await fetch(`/api/google?tz=${-new Date().getTimezoneOffset()}`).then((x) => x.json()).catch(() => null);
    if (r) setG(r);
  }, []);
  const refreshAll = useCallback(async () => { await Promise.all([refresh(), refreshGoogle()]); }, [refresh, refreshGoogle]);
  useEffect(() => { void refreshGoogle(); const t = setInterval(() => { if (!document.hidden) void refreshGoogle(); }, 120_000); return () => clearInterval(t); }, [refreshGoogle]);
  const [acctOpen, setAcctOpen] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const p = new URLSearchParams(location.search).get("google");
    if (p) { setNotice(p.startsWith("connected") ? `✓ ${p}` : `⚠ Google ${p}`); history.replaceState(null, "", "/"); setTimeout(() => setNotice(""), 6000); }
  }, []);
  const switchAccount = async (email: string) => {
    setAcctOpen(false);
    await fetch("/api/google", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
    void refreshGoogle();
  };
  const addAccount = () => {
    const nick = prompt("Nickname for this account? (e.g. personal, college, work — optional)") ?? "";
    location.href = `/api/google/connect${nick.trim() ? `?nickname=${encodeURIComponent(nick.trim())}` : ""}`;
  };
  const s = useStacy(refreshAll);
  const [now, setNow] = useState<Date | null>(null);
  const [text, setText] = useState("");
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void refresh();
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    fetch("/api/log").then((r) => r.json()).then((r) => {
      if (r.lines?.length) s.setLines(r.lines.map((l: { role: Line["role"]; text: string }, i: number) =>
        ({ id: -1000 + i, role: l.role, text: l.text, final: true })));
    }).catch(() => {});
    if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission();
    // flash the panel Stacy flies to
    const WORDS: Record<string, string[]> = {
      "panel-notes": ["THWIP!", "SCRIBBLE!", "GOT IT!"], "panel-tasks": ["BAM!", "POW!", "DONE!"],
      "panel-reminders": ["DING!", "TICK-TOCK!"], "panel-inbox": ["ZIP!", "WHOOSH!"],
      "panel-schedule": ["BOOKED!", "ZAP!"], "panel-log": ["FLIP!", "AHA!"],
    };
    const flash = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
      // comic sound-effect burst over the panel
      const r = el.getBoundingClientRect();
      const words = WORDS[id] ?? ["THWIP!"];
      const b = document.createElement("div");
      b.className = "burst";
      b.innerHTML = `<b>${words[Math.floor(Math.random() * words.length)]}</b>`;
      b.style.left = `${Math.min(innerWidth - 90, Math.max(90, r.left + r.width / 2))}px`;
      b.style.top = `${Math.max(70, r.top + 34)}px`;
      document.body.appendChild(b);
      setTimeout(() => b.remove(), 950);
    };
    window.addEventListener("stacy:visit", flash);
    const vis = () => document.body.classList.toggle("hidden-tab", document.hidden);
    document.addEventListener("visibilitychange", vis);
    return () => { clearInterval(t); window.removeEventListener("stacy:visit", flash); document.removeEventListener("visibilitychange", vis); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight, behavior: "smooth" }); }, [s.lines]);

  const on = s.status !== "idle" && s.status !== "error";
  const lastStacy = [...s.lines].reverse().find((l) => l.role === "stacy");
  const live = on && lastStacy && !lastStacy.final;
  const caption = live ? lastStacy!.text : on ? (s.status === "listening" ? "Go ahead — I'm listening." : s.status === "connecting" ? "Opening a secure link…" : "") : "";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    void s.sendText(text.trim());
    setText("");
  };

  const openTasks = data.todayPad.filter((t) => t.status === "open");
  const doneTasks = data.todayPad.filter((t) => t.status === "done");
  const tomorrowOpen = data.tomorrowPad.filter((t) => t.status === "open");
  const dbOk = !data.error;
  const activeAcct = g.accounts.find((a) => a.is_active) ?? g.accounts[0];
  const events = Array.isArray(g.events) ? g.events : undefined;
  const eventsErr = g.events && !Array.isArray(g.events) ? g.events.error : undefined;
  const mails = g.inbox && "mails" in g.inbox ? g.inbox.mails : undefined;
  const mailErr = g.inbox && "error" in g.inbox ? g.inbox.error : g.error;

  return (
    <>
      <div className="boot" aria-hidden>
        <div>
          <div className="boot-inner">
            <div>Meanwhile, in {ASSISTANT_NAME}&apos;s dimension…</div>
            <div className="boot-title">{ASSISTANT_NAME.toUpperCase()}</div>
            <div>Issue #1 · Personal Intelligence</div>
            <div>THWIP!</div>
          </div>
          <div className="boot-bar" />
        </div>
      </div>

      <CityBackdrop />

      <StacyStage mood={s.status} mic={s.micLevel} speaker={s.speakerLevel} />

      <div className={`alert-card ${s.toast ? "show" : ""}`} role="status">
        <div className="lbl">⏰ Reminder · now</div>
        <p>{s.toast}</p>
      </div>

      {notice && <div className="notice" role="status">{notice}</div>}
      {s.talker && <div className="speaker-chip" role="status">Talking with {s.talker} 💖</div>}

      <main className="deck">
        <header className="hud">
          <div className="brand">
            <div className="brand-mark" />
            <div>
              <h1>{ASSISTANT_NAME.toUpperCase()}</h1>
              <small>PERSONAL INTELLIGENCE · <b>v3.0</b></small>
            </div>
          </div>
          <div className="link" data-s={s.status} data-live={on ? 1 : 0}>
            <span className="bars"><i /><i /><i /><i /></span>{LINK_TEXT[s.status]}
          </div>
          <div className="sys">
            <div className="acct">
              <button className="acct-chip" onClick={() => setAcctOpen((o) => !o)} aria-expanded={acctOpen}>
                <span className={`dot ${activeAcct ? "on" : ""}`} />
                {activeAcct ? (activeAcct.nickname || activeAcct.email.split("@")[0]) : g.configured ? "Connect Gmail" : "Gmail · not set up"}
                {typeof g.unread === "number" && g.unread > 0 && <em>{g.unread}</em>}
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M6 9l6 6 6-6" /></svg>
              </button>
              {acctOpen && (
                <div className="acct-menu">
                  {g.accounts.map((a) => (
                    <button key={a.email} className={a.is_active ? "active" : ""} onClick={() => switchAccount(a.email)}>
                      <span className="av">{(a.nickname || a.email)[0].toUpperCase()}</span>
                      <span><b>{a.nickname || a.email.split("@")[0]}</b><small>{a.email}</small></span>
                      {a.is_active && <i>active</i>}
                    </button>
                  ))}
                  {g.configured
                    ? <button className="add" onClick={addAccount}>+ Connect a Google account</button>
                    : <div className="hint-sm">Gmail &amp; Calendar need the Google key in .env.local.</div>}
                  <button className="add" onClick={() => { location.href = "/memory"; }}>🧠 About me &amp; My people</button>
                  <button className="add logout" onClick={async () => { await fetch("/api/login", { method: "DELETE" }); location.href = "/login"; }}>⏻ Lock {ASSISTANT_NAME} (log out)</button>
                </div>
              )}
            </div>
            <div className="readout">
              <div>Voice <b className="ok">Gemini Live</b></div>
              <div>Memory <b className={dbOk ? "ok" : "bad"}>{dbOk ? "Synced" : "Offline"}</b></div>
            </div>
            <div className="time">
              {now?.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false })}
              <small>{now?.toLocaleDateString(undefined, { weekday: "short", day: "2-digit", month: "short" })}</small>
            </div>
          </div>
        </header>

        <div className="main">
          <div className="col left">
            <Panel id="panel-log" num="01" title="Our chat" meta="auto-saved" className="notes">
              <div className="log" ref={log}>
                {s.lines.length === 0 && (
                  <div className="empty">No transmissions yet.<br />Try: <b>“Note — call the bank Monday”</b> or <b>“Remind me at 6 to hit the gym.”</b></div>
                )}
                {s.lines.map((l) => l.role === "action"
                  ? <div key={l.id} className="msg action">✓ {l.text}</div>
                  : (
                    <div key={l.id} className={`msg ${l.role} ${l.final ? "" : "live"}`}>
                      <div className="who">{l.role === "user" ? "You" : ASSISTANT_NAME}</div>
                      <div className="txt">{l.text}</div>
                    </div>
                  ))}
              </div>
              <form className="composer" onSubmit={submit}>
                <b>&gt;</b>
                <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a command…" aria-label={`Message ${ASSISTANT_NAME}`} />
                <button>SEND</button>
              </form>
            </Panel>
            <Panel id="panel-schedule" num="05" title="Schedule" meta={events ? `${events.length} upcoming` : ""} className="schedule">
              <ul className="p-list">
                {!g.configured && <li className="empty">Calendar not set up yet.</li>}
                {g.configured && !activeAcct && <li className="empty">Connect a Google account (top right).</li>}
                {eventsErr && <li className="empty">⚠ {eventsErr.slice(0, 90)}</li>}
                {events?.length === 0 && <li className="empty">Nothing scheduled — clear skies.</li>}
                {events?.slice(0, 4).map((e, i) => (
                  <li key={e.id} className="row" style={{ animationDelay: `${i * 50}ms` }}>
                    <div className="stamp">{e.allDay ? "ALL" : new Date(e.start).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false })}
                      <small>{new Date(e.start).toDateString() === new Date().toDateString() ? "today" : new Date(e.start).toLocaleDateString(undefined, { weekday: "short" })}</small></div>
                    <div><p>{e.title}</p>{e.location && <div className="meta">{e.location}</div>}</div>
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel id="panel-inbox" num="06" title="Inbox" meta={typeof g.unread === "number" ? `${g.unread} unread` : ""} className="inbox">
              <ul className="p-list">
                {!g.configured && <li className="empty">Gmail not set up yet.</li>}
                {mailErr && <li className="empty">⚠ {mailErr.slice(0, 90)}</li>}
                {mails?.length === 0 && <li className="empty">Inbox zero ✨</li>}
                {mails?.slice(0, 4).map((m, i) => (
                  <li key={m.id} className={`row mail ${m.unread ? "unread" : ""}`} style={{ animationDelay: `${i * 50}ms` }}>
                    <span className="bullet" />
                    <div><p>{m.from}</p><div className="meta subj">{m.subject}</div></div>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>

          <div className="center">
            <div className={`caption ${caption ? "" : "dim"}`}>
              {caption && <span className="lbl">{live ? ASSISTANT_NAME : "System"}</span>}
              {caption}
            </div>
            {s.error && <div className="err">⚠ {s.error}</div>}
            <div className="dock">
              {on && (
                <button className={`icon-btn ${s.muted ? "alert" : ""}`} onClick={s.toggleMute} aria-label={s.muted ? "Unmute" : "Mute"} title={s.muted ? "Unmute mic" : "Mute mic"}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    {s.muted ? <path d="M3 3l18 18M9 9v2a3 3 0 0 0 5 2.2M15 9.3V6a3 3 0 0 0-5.9-.8M19 11a7 7 0 0 1-1.2 3.9M5 11a7 7 0 0 0 10.4 6.1M12 18v3" />
                             : <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>}
                  </svg>
                </button>
              )}
              <button className={`talk ${on ? "on" : ""}`} onClick={on ? s.stop : s.start}>
                {on ? <><svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2" /></svg><span>End link</span></>
                    : <><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg><span>Talk to {ASSISTANT_NAME}</span></>}
              </button>
              {s.status === "speaking" && (
                <button className="icon-btn" onClick={s.interrupt} aria-label={`Stop ${ASSISTANT_NAME} talking`} title="Stop talking (or say: wait / but / stop)">
                  <svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
                </button>
              )}
              <a className="icon-btn" href="/memory" title={`What ${ASSISTANT_NAME} knows about you`} aria-label="Memory">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.600-7 10-7 10z" /></svg>
              </a>
              <button className="icon-btn" title="Say hi" aria-label="Wave" onClick={() => window.dispatchEvent(new CustomEvent("stacy:react", { detail: "wave" }))}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M7 11V6.5a1.5 1.5 0 0 1 3 0V11m0-1V5a1.5 1.5 0 0 1 3 0v5m0-.5V6.5a1.5 1.5 0 0 1 3 0V13m0-3.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-1a7 7 0 0 1-5.7-3L4 14.5a1.6 1.6 0 0 1 2.6-1.8L7 13" /></svg>
              </button>
            </div>
          </div>

          <div className="col right">
            <Panel id="panel-reminders" num="02" title="Reminders" meta={`${data.reminders.length} queued`} className="reminders">
              <ul className="p-list">
                {data.reminders.length === 0 && <li className="empty">Queue empty.</li>}
                {data.reminders.map((r, i) => (
                  <li key={r.id} className="row" style={{ animationDelay: `${i * 60}ms` }}><Stamp iso={r.remind_at} repeat={r.repeat} /><p>{r.message}</p></li>
                ))}
              </ul>
            </Panel>
            <Panel id="panel-tasks" num="03" title="Today's pad" meta={`${doneTasks.length}/${data.todayPad.length} done · ${data.week} this week`} className="tasks">
              {data.todayPad.length > 0 && (
                <div className="progress"><i style={{ width: `${(doneTasks.length / data.todayPad.length) * 100}%` }} /></div>
              )}
              <ul className="p-list">
                {data.todayPad.length === 0 && <li className="empty">Nothing planned for today.</li>}
                {[...openTasks, ...doneTasks].map((t, i) => (
                  <li key={t.id} className={`row ${t.status === "done" ? "done" : ""}`} style={{ animationDelay: `${i * 50}ms` }}>
                    <span className="chk">{t.status === "done" && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="4"><path d="M5 12l5 5L20 7" /></svg>}</span>
                    <div>
                      <p>{t.title}</p>
                      {(t.due_at || t.carried > 0) && (
                        <div className="meta">
                          {t.due_at && <>at {new Date(t.due_at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })} </>}
                          {t.carried > 0 && <span className="carried">↻ carried {t.carried}×</span>}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
                {tomorrowOpen.length > 0 && (
                  <>
                    <li className="pad-divider">Tomorrow · {tomorrowOpen.length}</li>
                    {tomorrowOpen.map((t) => (
                      <li key={t.id} className="row later"><span className="bullet" /><div><p>{t.title}</p></div></li>
                    ))}
                  </>
                )}
              </ul>
            </Panel>
            <Panel id="panel-notes" num="04" title="Notes" meta={data.notes.length ? `${data.notes.length} recent` : ""} className="notes">
              <ul className="p-list">
                {!dbOk && <li className="empty">Memory bank offline — database not connected yet.</li>}
                {dbOk && data.notes.length === 0 && <li className="empty">Nothing stored. Say “note this…”.</li>}
                {data.notes.map((n, i) => (
                  <li key={n.id} className="row" style={{ animationDelay: `${i * 50}ms` }}>
                    <span className="bullet" />
                    <div><p>{n.content}</p><div className="meta">{n.tags?.map((t) => <span key={t} className="tag">#{t}</span>)}{ago(n.created_at)}</div></div>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>
        </div>
      </main>
    </>
  );
}
