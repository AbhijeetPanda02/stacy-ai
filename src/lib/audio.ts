"use client";

/** Microphone -> 16 kHz 16-bit PCM chunks (base64), with a live level meter. */
const WORKLET = `
class PcmCapture extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Int16Array(1024); this.n = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      const s = Math.max(-1, Math.min(1, ch[i]));
      this.buf[this.n++] = s < 0 ? s * 0x8000 : s * 0x7fff;
      if (this.n === this.buf.length) { this.port.postMessage(this.buf.buffer.slice(0)); this.n = 0; }
    }
    return true;
  }
}
registerProcessor("pcm-capture", PcmCapture);
`;

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export class Mic {
  private ctx?: AudioContext;
  private stream?: MediaStream;
  private node?: AudioWorkletNode;
  analyser?: AnalyserNode;
  muted = false;

  async start(onChunk: (b64: string, rms: number, pcm: Int16Array) => void) {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    this.ctx = new AudioContext({ sampleRate: 16000 });
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
    await this.ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const src = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.node = new AudioWorkletNode(this.ctx, "pcm-capture");
    this.node.port.onmessage = (e) => {
      if (this.muted) return;
      const s = new Int16Array(e.data);
      let sum = 0;
      for (let i = 0; i < s.length; i += 4) { const v = s[i] / 32768; sum += v * v; }
      onChunk(toBase64(e.data), Math.sqrt(sum / (s.length / 4)), s);
    };
    src.connect(this.analyser);
    src.connect(this.node);
  }

  stop() {
    this.node?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ctx?.close();
    this.ctx = this.node = this.stream = this.analyser = undefined;
  }
}

/** Plays Gemini's 24 kHz PCM audio gap-free, supports instant stop on interruption. */
export class Speaker {
  private ctx = new AudioContext({ sampleRate: 24000 });
  private next = 0;
  private sources = new Set<AudioBufferSourceNode>();
  analyser: AnalyserNode;

  constructor() {
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.connect(this.ctx.destination);
  }

  get playing() { return this.sources.size > 0; }

  async resume() { if (this.ctx.state !== "running") await this.ctx.resume(); }

  play(b64: string) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const pcm = new Int16Array(bytes.buffer, 0, bytes.length >> 1);
    const buf = this.ctx.createBuffer(1, pcm.length, 24000);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.analyser);
    const now = this.ctx.currentTime;
    if (this.next < now + 0.02) this.next = now + 0.05; // small cushion against stutter
    src.start(this.next);
    this.next += buf.duration;
    this.sources.add(src);
    src.onended = () => this.sources.delete(src);
  }

  stop() {
    for (const s of this.sources) { try { s.stop(); } catch {} }
    this.sources.clear();
    this.next = 0;
  }

  /** Soft two-note chime (used for reminders). */
  chime() {
    const t = this.ctx.currentTime;
    [880, 1318.5].forEach((f, i) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t + i * 0.16);
      g.gain.linearRampToValueAtTime(0.18, t + i * 0.16 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.16 + 0.5);
      o.connect(g).connect(this.ctx.destination);
      o.start(t + i * 0.16); o.stop(t + i * 0.16 + 0.55);
    });
  }
}

/** 0..1 loudness from an analyser. */
export function level(a?: AnalyserNode): number {
  if (!a) return 0;
  const d = new Uint8Array(a.fftSize);
  a.getByteTimeDomainData(d);
  let sum = 0;
  for (const v of d) { const x = (v - 128) / 128; sum += x * x; }
  return Math.min(1, Math.sqrt(sum / d.length) * 4);
}
