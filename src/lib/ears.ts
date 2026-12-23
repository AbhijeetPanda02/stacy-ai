"use client";

/**
 * Stacy's "stop word" ears: a small offline speech model (Vosk, runs in the browser) that listens ONLY while
 * Stacy is talking. Other voices can't interrupt her any more; only a phrase that STARTS with a stop word does:
 * "wait", "Stacy wait", "but", "stop", "hold on", "hang on", "one second", "hey Stacy".
 * The model (/vosk/model.tar.gz, ~40 MB) downloads once and is then cached by the browser.
 */
import { ASSISTANT_NAME } from "./persona";
import type { KaldiRecognizer, Model } from "vosk-browser";

const NAME = ASSISTANT_NAME.toLowerCase().trim();
const NAMES = NAME === "stacy" ? ["stacy", "stacey"] : [NAME]; // renamed her? the new name works as a stop word too
const STOP_WORDS = ["wait", "stop", "but", "hold on", "hang on", "one second", ...NAMES];
// Common words give the recognizer something else to choose, so "bro" isn't forced into "but".
const COMMON = `a about actually after again all also am an and any are as ask at back bad be because been before being best better big bit
both bro brother bus by call came can come could cricket crazy day dear did do does done dont down dude each even ever every first for from
game get give go going gonna good got guys had has have he hear hello her here hey hi him his home how i if in into is it its just keep kind
know last later let like listen little look lot love make man match may maybe me mean more most much must my need never new next nice no not
now of off oh ok okay on one only or other our out over people please pretty put quite really right said same saw say see seen she should
show so some something sorry still such sure take talk tell than thank thanks that the their them then there these they thing think this
those though time to today told too two up us very want was watch way we well went were what when where which while who why will with work
would yeah year yes yesterday yet you your`.split(/\s+/);
const GRAMMAR = JSON.stringify([...new Set([...STOP_WORDS, ...COMMON, "[unk]"])]);

const LOUD = 0.02;       // mic level that counts as someone speaking near the device (her echo is far quieter)
const QUIET_END = 400;   // ms of quiet that ends a burst of speech
const CHUNK_MS = 64;

export type EarsVerdict = { stop: true; words: string } | { stop: false };

/** Looks only at how a burst of speech STARTS. Returns null while it can't tell yet. */
export function judge(partial: string, stacyRecent: string): EarsVerdict | null {
  const w = partial.toLowerCase().split(/\s+/).filter(Boolean);
  if (!w.length) return null;
  const [a, b] = w;
  const isName = (x?: string) => !!x && NAMES.includes(x);
  if (a === "[unk]") return { stop: false };
  if (a === "wait" || a === "stop" || isName(a)) return { stop: true, words: partial };
  if (a === "but") {
    // her own voice leaking back through the speakers says "but" a lot: ignore it if she just said it
    return /\bbut\b/i.test(stacyRecent.slice(-60)) ? { stop: false } : { stop: true, words: partial };
  }
  if (a === "hold" || a === "hang") return b === undefined ? null : { stop: b === "on", words: partial } as EarsVerdict;
  if (a === "one") return b === undefined ? null : { stop: b === "second", words: partial } as EarsVerdict;
  if (a === "hey" || a === "oh" || a === "ok" || a === "okay") {
    if (b === undefined) return null;
    return isName(b) || b === "wait" || b === "stop" ? { stop: true, words: partial } : { stop: false };
  }
  return { stop: false };
}

export class Ears {
  private model?: Model;
  private rec?: KaldiRecognizer;
  private loading?: Promise<void>;
  private burst = false;
  private quietMs = 0;
  private decided = false;
  private preroll: Float32Array[] = [];
  state: "off" | "loading" | "ready" | "failed" = "off";
  /** Called once per burst that starts with a stop word. */
  onStop: (words: string) => void = () => {};
  /** What Stacy said most recently (for the echo check). */
  stacyRecent: () => string = () => "";

  /** Starts loading the model in the background (safe to call many times). */
  load() {
    this.loading ??= (async () => {
      this.state = "loading";
      try {
        const { createModel } = await import("vosk-browser");
        this.model = await createModel(new URL("/vosk/model.tar.gz", location.href).href, -1);
        this.rec = new this.model.KaldiRecognizer(16000, GRAMMAR);
        this.rec.on("partialresult", (m) => { if (m.event === "partialresult") this.heard(m.result.partial); });
        this.rec.on("result", (m) => { if (m.event === "result") this.heard(m.result.text); });
        this.state = "ready";
      } catch (e) {
        console.warn("Stop-word listener unavailable:", e);
        this.state = "failed";
        this.loading = undefined; // allow another try next time
      }
    })();
    return this.loading;
  }

  get ready() { return this.state === "ready"; }

  private heard(text: string) {
    if (this.decided || !text) return;
    const v = judge(text, this.stacyRecent());
    if (!v) return;
    this.decided = true;
    if (v.stop) this.onStop(v.words);
  }

  /** Feed one 64 ms mic chunk while Stacy is talking. Only bursts of nearby speech reach the recognizer. */
  feed(pcm: Int16Array, rms: number) {
    if (!this.rec) return;
    const f = new Float32Array(pcm.length);
    for (let i = 0; i < pcm.length; i++) f[i] = pcm[i] / 32768;
    if (rms >= LOUD) {
      if (!this.burst) {
        this.burst = true; this.decided = false;
        for (const p of this.preroll) this.rec.acceptWaveformFloat(p, 16000);
      }
      this.quietMs = 0;
      this.rec.acceptWaveformFloat(f, 16000);
    } else if (this.burst) {
      this.rec.acceptWaveformFloat(f, 16000);
      this.quietMs += CHUNK_MS;
      if (this.quietMs >= QUIET_END) this.endBurst();
    }
    this.preroll.push(f);
    if (this.preroll.length > 3) this.preroll.shift();
  }

  /** Stacy stopped talking (or was stopped): forget the current burst. */
  endBurst() {
    if (this.burst) { this.burst = false; try { this.rec?.retrieveFinalResult(); } catch {} }
    this.quietMs = 0;
    this.decided = true; // late results from this burst must not stop her next answer
  }
}
