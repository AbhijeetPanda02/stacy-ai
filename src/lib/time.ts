/** Time helpers. tzOffsetMin = minutes EAST of UTC (India = 330). */

export function parseUserTime(s: string, tzOffsetMin: number): Date {
  const hasZone = /([+-]\d{2}:?\d{2}|Z)$/i.test(s.trim());
  if (hasZone) return new Date(s);
  // no timezone given -> interpret as the user's local time
  const asUtc = new Date(s.trim() + "Z");
  return new Date(asUtc.getTime() - tzOffsetMin * 60_000);
}

/** Next occurrence for a repeating reminder (weekday logic in the user's local time). */
export function nextOccurrence(from: Date, repeat: string, tzOffsetMin: number): Date {
  const local = new Date(from.getTime() + tzOffsetMin * 60_000); // shift so UTC getters == local
  switch (repeat) {
    case "daily":
      local.setUTCDate(local.getUTCDate() + 1);
      break;
    case "weekdays":
      do local.setUTCDate(local.getUTCDate() + 1);
      while (local.getUTCDay() === 0 || local.getUTCDay() === 6);
      break;
    case "weekly":
      local.setUTCDate(local.getUTCDate() + 7);
      break;
    case "monthly":
      local.setUTCMonth(local.getUTCMonth() + 1);
      break;
  }
  return new Date(local.getTime() - tzOffsetMin * 60_000);
}

export function fmtLocal(d: Date | string, tzOffsetMin: number): string {
  const local = new Date(new Date(d).getTime() + tzOffsetMin * 60_000);
  return local.toLocaleString("en-IN", {
    timeZone: "UTC", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
  });
}
