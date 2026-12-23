// Timezone maths that stays right when clocks change (daylight saving). Used by the cloud side.

const cache = new Map<string, Intl.DateTimeFormat>();

/** Minutes east of UTC in `zone` at the moment `at` (India = 330, New York = -300 or -240). */
export function offsetMin(zone: string, at = new Date()): number {
  let f = cache.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
    cache.set(zone, f);
  }
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, Number(x.value)]));
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(at.getTime() / 1000) * 1000) / 60_000);
}

/** A local wall-clock time (given as if it were UTC) → the real moment. */
export function fromLocal(zone: string, asUtc: Date): Date {
  const guess = new Date(asUtc.getTime() - offsetMin(zone, asUtc) * 60_000);
  return new Date(asUtc.getTime() - offsetMin(zone, guess) * 60_000);
}

export function isZone(zone: string): boolean {
  try { new Intl.DateTimeFormat("en-US", { timeZone: zone }); return true; } catch { return false; }
}

/** "+05:30" */
export const offsetText = (min: number) => `${min < 0 ? "-" : "+"}${String(Math.floor(Math.abs(min) / 60)).padStart(2, "0")}:${String(Math.abs(min) % 60).padStart(2, "0")}`;

/** "07:00" → 420; falls back when it isn't a valid time */
export function clock(text: string | undefined, fallback: number): number {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec((text ?? "").trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : fallback;
}
