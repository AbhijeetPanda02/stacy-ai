"use client";

import { EndSensitivity, GoogleGenAI, Modality, type LiveServerMessage, type Session } from "@google/genai";
import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Speaker } from "./audio";
import { Ears } from "./ears";
import { DEFAULT_VOICE, LIVE_MODEL, USER_NAME, systemInstruction, type DayContext } from "./persona";
import { TOOL_DEFS, TOOL_LABELS } from "./toolDefs";

export type Line = { id: number; role: "user" | "stacy" | "action"; text: string; final: boolean };
export type Status = "idle" | "connecting" | "listening" | "speaking" | "working" | "error";

const tz = () => -new Date().getTimezoneOffset();
const PANEL_FOR: Record<string, string> = {
  add_note: "panel-notes", search_notes: "panel-notes", delete_note: "panel-notes",
  add_task: "panel-tasks", list_tasks: "panel-tasks", complete_task: "panel-tasks", add_task_update: "panel-tasks", move_task: "panel-tasks", remove_task: "panel-tasks",
  set_reminder: "panel-reminders", list_reminders: "panel-reminders", cancel_reminder: "panel-reminders",
  recall_conversations: "panel-log", recall_memory: "panel-log", web_search: "panel-log", remember_fact: "panel-notes", save_person: "panel-notes", message_for_owner: "panel-notes",
  check_email: "panel-inbox", read_email: "panel-inbox", reply_email: "panel-inbox", send_email: "panel-inbox",
  list_events: "panel-schedule", create_event: "panel-schedule", delete_event: "panel-schedule",
};
let lineId = 0;
// tiny live diagnostics (visible as window.__stacyLive in the browser console)
const dbg = { chunks: 0, sent: 0, msgs: 0, last: "", closed: "", model: "", switches: 0, ears: "off", stops: [] as string[] };
const PCM = "audio/pcm;rate=16000";
// 64 ms of silence: sent instead of the mic while Stacy talks, so other voices can't cut her off
const SILENCE = typeof btoa === "undefined" ? "" : btoa(String.fromCharCode(...new Uint8Array(2048)));
// main model first, then backups that speak with the same voice
const MODELS = [LIVE_MODEL, "gemini-3.1-flash-live-preview", "gemini-2.5-flash-native-audio-latest"];
function startModelIdx() {
  try {
    const s = JSON.parse(localStorage.getItem("stacy-model") ?? "null");
    if (s && s.until > Date.now()) return Math.min(s.idx, MODELS.length - 1);
  } catch {}
  return 0;
}
if (typeof window !== "undefined") (window as unknown as { __stacyLive: typeof dbg }).__stacyLive = dbg;

type Prep = { res: { token?: string; error?: string }; ctx: (DayContext & { error?: string }) | null };
async function prepare(): Promise<Prep> {
  const [res, ctx] = await Promise.all([
    api<Prep["res"]>("/api/token", {}).catch((e) => ({ error: (e as Error).message })),
    fetch(`/api/context?tz=${tz()}`).then((r) => r.json()).catch(() => null),
  ]);
  return { res, ctx };
}

async function api<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(path, body === undefined ? undefined : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  return r.json();
}

export function useStacy(onDataChanged: () => void) {
  const [status, setStatus] = useState<Status>("idle");
  const [lines, setLines] = useState<Line[]>([]);
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);
  const [talker, setTalker] = useState<string | null>(null);
  const modelIdx = useRef(0);
  const watch = useRef({ loudMs: 0, lastLoud: 0, lastReply: 0, openedAt: 0, busy: 0 }); // family member currently talking (null = owner)

  const session = useRef<Session | null>(null);
  const mic = useRef<Mic | null>(null);
  const speaker = useRef<Speaker | null>(null);
  const active = useRef(false);           // user wants a conversation running
  const handle = useRef<string | undefined>(undefined); // session resumption handle
  const convId = useRef<string | null>(null);
  const pending = useRef<{ role: Line["role"]; text: string }[]>([]);
  const cur = useRef<{ user?: number; stacy?: number }>({});
  // stop words: while she talks, the mic goes to the offline listener instead of to her
  const ears = useRef<Ears | null>(null);
  const lastPlay = useRef(0);          // last moment her voice was playing
  const wasGated = useRef(false);
  const ring = useRef<string[]>([]);   // the last ~1.5 s of real mic audio, replayed to her after a stop word
  const genOpen = useRef(false);       // the server is still sending this answer
  const drop = useRef(false);          // ignore the rest of an answer that was stopped

  // ---------------------------------------------------------------- transcript helpers
  // side effects stay OUTSIDE the state updaters (React may run updaters twice in dev)
  const liveText = useRef<{ user: string; stacy: string }>({ user: "", stacy: "" });
  const upsert = useCallback((role: "user" | "stacy", chunk: string) => {
    let id = cur.current[role];
    if (id === undefined) {
      id = ++lineId;
      cur.current[role] = id;
      liveText.current[role] = chunk;
      const line: Line = { id, role, text: chunk, final: false };
      setLines((ls) => (ls.some((l) => l.id === line.id) ? ls : [...ls, line]));
    } else {
      liveText.current[role] += chunk;
      const text = liveText.current[role], lid = id;
      setLines((ls) => ls.map((l) => (l.id === lid ? { ...l, text } : l)));
    }
  }, []);

  const finalize = useCallback((role: "user" | "stacy") => {
    const id = cur.current[role];
    if (id === undefined) return;
    cur.current[role] = undefined;
    const text = liveText.current[role];
    liveText.current[role] = "";
    if (text.trim()) pending.current.push({ role, text });
    setLines((ls) => ls.map((l) => (l.id === id ? { ...l, final: true } : l)));
  }, []);

  const addAction = useCallback((text: string) => {
    setLines((ls) => [...ls, { id: ++lineId, role: "action", text, final: true }]);
    pending.current.push({ role: "action", text });
  }, []);

  // save transcript to Supabase every few seconds
  useEffect(() => {
    const t = setInterval(async () => {
      if (!pending.current.length) return;
      const batch = pending.current.splice(0);
      try {
        if (!convId.current) convId.current = (await api<{ conversationId: string }>("/api/log", {})).conversationId;
        await api("/api/log", { conversationId: convId.current, lines: batch });
      } catch { pending.current.unshift(...batch); }
    }, 4000);
    return () => clearInterval(t);
  }, []);

  // ---------------------------------------------------------------- live session
  const onMessage = useCallback(async (m: LiveServerMessage) => {
    dbg.msgs++; dbg.last = Object.keys(m).join(",");
    const sc0 = m.serverContent;
    if (m.toolCall || sc0?.modelTurn || sc0?.outputTranscription || sc0?.inputTranscription) watch.current.lastReply = Date.now();
    if (m.sessionResumptionUpdate?.resumable && m.sessionResumptionUpdate.newHandle) {
      handle.current = m.sessionResumptionUpdate.newHandle;
    }
    const sc = m.serverContent;
    if (sc) {
      if (sc.interrupted) { speaker.current?.stop(); finalize("stacy"); setStatus("listening"); drop.current = false; genOpen.current = false; }
      if (sc.inputTranscription?.text) { upsert("user", sc.inputTranscription.text); }
      if (sc.outputTranscription?.text && !drop.current) { finalize("user"); upsert("stacy", sc.outputTranscription.text); }
      for (const p of sc.modelTurn?.parts ?? []) {
        if (!p.inlineData?.data) continue;
        genOpen.current = true;
        if (drop.current) continue; // he said "wait": the rest of this answer is not played
        speaker.current?.play(p.inlineData.data); setStatus("speaking");
      }
      if (sc.turnComplete) { finalize("user"); finalize("stacy"); genOpen.current = false; drop.current = false; }
    }
    if (m.toolCall?.functionCalls?.length) {
      setStatus("working");
      finalize("user");
      const from = session.current; // answer the session that asked, even if we reconnect meanwhile
      watch.current.busy++;
      const responses = await Promise.all(m.toolCall.functionCalls.map(async (fc) => {
        const { result } = await api<{ result: Record<string, unknown> }>("/api/tools",
          { name: fc.name, args: fc.args, tz: tz() }).catch(() => ({ result: { ok: false, error: "network" } }));
        if (fc.name === "set_speaker") {
          const who = String((result as Record<string, unknown>)?.speaker ?? "");
          const isOwner = !who || who.toLowerCase() === USER_NAME.toLowerCase();
          setTalker(isOwner ? null : who);
          if (!isOwner) window.dispatchEvent(new CustomEvent("stacy:react", { detail: "wave" }));
        }
        if ((result as Record<string, unknown>)?.needs_confirmation) {
          addAction(`${TOOL_LABELS[fc.name ?? ""] ?? "Action"} — waiting for your OK`);
        } else if (result?.ok !== false) {
          addAction(`${TOOL_LABELS[fc.name ?? ""] ?? fc.name ?? "Action"}${/send|reply/.test(fc.name ?? "") ? " sent" : ""}`);
          const panel = PANEL_FOR[fc.name ?? ""];
          if (panel) window.dispatchEvent(new CustomEvent("stacy:visit", { detail: panel }));
        }
        return { id: fc.id, name: fc.name, response: { result } };
      }));
      watch.current.busy--;
      watch.current.lastReply = Date.now();
      if (from && from === session.current) from.sendToolResponse({ functionResponses: responses });
      onDataChanged();
    }
    if (m.goAway) reconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addAction, finalize, onDataChanged, upsert]);

  // fetch the (single-use) token and her memory ahead of time, so tapping Talk connects straight away
  const warm = useRef<{ at: number; data: Promise<Prep> } | null>(null);
  const prewarm = useCallback(() => { warm.current = { at: Date.now(), data: prepare() }; }, []);
  useEffect(() => {
    const tick = () => { if (!document.hidden && !active.current) prewarm(); };
    tick();
    const t = setInterval(tick, 120_000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); };
  }, [prewarm]);

  const open = useCallback(async () => {
    const w = warm.current;
    warm.current = null;
    let prep = w && Date.now() - w.at < 150_000 ? await w.data : null;
    if (!prep?.res.token) prep = await prepare();
    const { res, ctx } = prep;
    if (!res.token) throw new Error(res.error || "Could not get a session token");
    const ai = new GoogleGenAI({ apiKey: res.token, httpOptions: { apiVersion: "v1beta" } });
    const model = MODELS[modelIdx.current] ?? LIVE_MODEL;
    dbg.model = model;
    Object.assign(watch.current, { loudMs: 0, lastLoud: 0, lastReply: Date.now(), openedAt: Date.now() });
    const live = await ai.live.connect({
      model,
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: localStorage.getItem("stacy-voice") || DEFAULT_VOICE } } },
        systemInstruction: systemInstruction(new Date(), ctx && !ctx.error ? ctx : undefined),
        // NOTE: Google Search grounding has no free quota on free keys, so it's left out.
        tools: [{ functionDeclarations: TOOL_DEFS }],
        // reply sooner after he stops talking (measured: ~0.9s instead of ~1.2s)
        realtimeInputConfig: { automaticActivityDetection: { endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_HIGH, silenceDurationMs: 500 } },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        contextWindowCompression: { slidingWindow: {} },
        sessionResumption: { handle: handle.current },
      },
      callbacks: {
        onopen: () => setStatus("listening"),
        onmessage: (m) => { void onMessage(m); },
        onerror: (e) => setError(e.message || "Connection error"),
        onclose: (e) => {
          session.current = null;
          if (!active.current) return;
          const reason = e?.reason || "";
          if (/quota|billing|rate|exhausted|permission|api key|not found|not supported/i.test(reason)) {
            // permanent / limit errors: don't hammer the API with retries
            active.current = false;
            mic.current?.stop(); mic.current = null;
            setError(/quota|rate|exhausted/i.test(reason)
              ? "Stacy's free voice limit is used up for the moment. Try again in a minute — typing still saves notes once she's back."
              : `Voice link refused: ${reason.slice(0, 140)}`);
            setStatus("error");
            return;
          }
          if (reason) console.warn("Live closed:", reason);
          setTimeout(() => active.current && reconnect(), 400);
        },
      },
    });
    if (!active.current) { live.close(); return; } // he tapped End while we were connecting
    session.current = live;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onMessage]);

  // ---------------------------------------------------------------- backup voice lines
  // If the user clearly spoke but the model stays silent, switch to the next live model (Google's free
  // models sometimes go quiet under load). The working model is remembered for 6 hours.
  const switchModel = useCallback(async () => {
    if (!active.current || modelIdx.current >= MODELS.length - 1) {
      setError("Google's voice service isn't answering right now. Try again in a few minutes, or type to Stacy.");
      return;
    }
    modelIdx.current++;
    try { localStorage.setItem("stacy-model", JSON.stringify({ idx: modelIdx.current, until: Date.now() + 6 * 3600e3 })); } catch {}
    addAction("Switching to a backup voice line");
    handle.current = undefined; // resumption handles don't carry across models
    const old = session.current;
    session.current = null;
    try { old?.close(); } catch {}
    setStatus("connecting");
    try {
      await open();
      const live = () => session.current as Session | null;
      for (let i = 0; i < 30 && !live(); i++) await new Promise((r) => setTimeout(r, 100));
      live()?.sendRealtimeInput({ text: "[SYSTEM] The voice line just dropped what the user said. Say a quick, cute sorry (one short sentence) and ask them to say it again." });
    } catch (e) { setError((e as Error).message); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addAction]);

  useEffect(() => {
    const t = setInterval(() => {
      const w = watch.current;
      if (!active.current || !session.current || w.busy > 0) return; // a tool (e.g. think harder) is running
      const spokeAndStopped = w.loudMs >= 450 && Date.now() - w.lastLoud > 4000 && w.lastLoud > w.lastReply;
      if (spokeAndStopped) { w.loudMs = 0; dbg.switches++; void switchModel(); }
    }, 1000);
    return () => clearInterval(t);
  }, [switchModel]);

  const reconnect = useCallback(async () => {
    if (!active.current) return;
    const old = session.current;
    session.current = null;
    try { old?.close(); } catch {}
    setStatus("connecting");
    try { await open(); } catch (e) {
      handle.current = undefined;
      try { await open(); } catch { setError((e as Error).message); setStatus("error"); active.current = false; }
    }
  }, [open]);

  /** Stop Stacy mid-sentence. With replay=true (a stop word) she also hears what he just said. */
  const hush = useCallback((replay: boolean) => {
    if (!speaker.current?.playing && Date.now() - lastPlay.current > 250) return;
    speaker.current?.stop();
    lastPlay.current = 0;
    wasGated.current = false;
    ears.current?.endBurst();
    if (genOpen.current) drop.current = true;
    finalize("stacy");
    setStatus("listening");
    const live = session.current;
    if (replay && live) for (const c of ring.current.slice(-24)) live.sendRealtimeInput({ audio: { data: c, mimeType: PCM } });
    ring.current = [];
  }, [finalize]);

  const start = useCallback(async () => {
    if (active.current) return;
    setError("");
    setStatus("connecting");
    active.current = true;
    modelIdx.current = startModelIdx();
    try {
      speaker.current ??= new Speaker();
      await speaker.current.resume();
      ears.current ??= new Ears();
      ears.current.stacyRecent = () => liveText.current.stacy;
      ears.current.onStop = (words) => { dbg.stops = [...dbg.stops.slice(-4), words]; hush(true); };
      void ears.current.load().then(() => { dbg.ears = ears.current?.state ?? "off"; });
      mic.current = new Mic();
      const opening = open(); // connect while the microphone starts
      opening.catch(() => {}); // handled by the await below
      await mic.current.start((b64, rms, pcm) => {
        dbg.chunks++;
        // While she talks (and for a moment after), the mic goes to the stop-word listener, not to her.
        // If the listener couldn't load, she behaves as before: any voice interrupts.
        if (speaker.current?.playing) lastPlay.current = Date.now();
        const gated = !!ears.current?.ready && Date.now() - lastPlay.current < 250;
        if (gated) {
          ears.current!.feed(pcm, rms);
          ring.current.push(b64);
          if (ring.current.length > 24) ring.current.shift();
        } else if (wasGated.current) { ears.current?.endBurst(); ring.current = []; }
        wasGated.current = gated;
        if (!session.current) return;
        dbg.sent++;
        session.current.sendRealtimeInput({ audio: { data: gated ? SILENCE : b64, mimeType: PCM } });
        // track "the user is speaking" for the no-reply watchdog (each chunk = 64 ms)
        if (rms > 0.035 && !speaker.current?.playing) {
          const w = watch.current;
          if (Date.now() - w.lastLoud > 2500) w.loudMs = 0; // new utterance
          w.loudMs += 64; w.lastLoud = Date.now();
        }
      });
      await opening;
    } catch (e) {
      active.current = false;
      mic.current?.stop();
      try { session.current?.close(); } catch {}
      session.current = null;
      const msg = (e as Error).message;
      setError(/permission|denied|NotAllowed/i.test(msg) ? "Microphone access was blocked. Allow it in the browser's address bar." : msg);
      setStatus("error");
    }
  }, [open, hush]);

  const stop = useCallback(() => {
    active.current = false;
    handle.current = undefined;
    setTalker(null);
    mic.current?.stop();
    mic.current = null;
    speaker.current?.stop();
    ears.current?.endBurst();
    drop.current = false; genOpen.current = false; ring.current = [];
    try { session.current?.close(); } catch {}
    session.current = null;
    finalize("user"); finalize("stacy");
    convId.current = null;
    setStatus("idle");
    prewarm(); // fresh memory and token for the next chat
  }, [finalize, prewarm]);

  const sendText = useCallback(async (text: string) => {
    if (!session.current) {
      await start();
      for (let i = 0; i < 40 && !session.current; i++) await new Promise((r) => setTimeout(r, 150));
    }
    finalize("user"); finalize("stacy");
    setLines((ls) => [...ls, { id: ++lineId, role: "user", text, final: true }]);
    pending.current.push({ role: "user", text });
    session.current?.sendRealtimeInput({ text });
  }, [finalize, start]);

  const toggleMute = useCallback(() => {
    setMuted((m) => { if (mic.current) mic.current.muted = !m; return !m; });
  }, []);

  // after Stacy's audio finishes, go back to "listening"
  useEffect(() => {
    const t = setInterval(() => {
      setStatus((s) => (s === "speaking" && !speaker.current?.playing ? "listening" : s));
    }, 250);
    return () => clearInterval(t);
  }, []);

  // ---------------------------------------------------------------- reminders (while the app is open)
  const [toast, setToast] = useState("");
  const since = useRef(new Date().toISOString());
  useEffect(() => {
    const check = async () => {
      const res = await api<{ due?: { message: string }[]; now?: string }>("/api/reminders/due", { tz: tz(), since: since.current })
        .catch(() => ({ due: [] as { message: string }[], now: undefined }));
      if (res.now) since.current = res.now;
      const due = res.due;
      for (const r of due ?? []) {
        speaker.current ??= new Speaker();
        speaker.current.chime();
        window.dispatchEvent(new CustomEvent("stacy:react", { detail: "swing" }));
        setToast(r.message);
        setTimeout(() => setToast(""), 12000);
        addAction(`⏰ Reminder: ${r.message}`);
        if (session.current) {
          session.current.sendRealtimeInput({ text: `[SYSTEM] Reminder due now: "${r.message}". Tell the user about it naturally, like a friend would.` });
        } else {
          if ("Notification" in window && Notification.permission === "granted") new Notification("Stacy reminder", { body: r.message });
          const u = new SpeechSynthesisUtterance(`Hey! Reminder: ${r.message}`);
          u.voice = speechSynthesis.getVoices().find((v) => /female|zira|aria|jenny|heera|neerja/i.test(v.name)) ?? null;
          speechSynthesis.speak(u);
        }
      }
      if (due?.length) onDataChanged();
    };
    void check();
    const t = setInterval(check, 30_000);
    return () => clearInterval(t);
  }, [addAction, onDataChanged]);

  const micLevel = useCallback(() => mic.current?.analyser, []);
  const speakerLevel = useCallback(() => speaker.current?.analyser, []);

  const interrupt = useCallback(() => hush(false), [hush]);

  return { status, lines, setLines, error, muted, toast, start, stop, sendText, toggleMute, micLevel, speakerLevel, talker, interrupt };
}
