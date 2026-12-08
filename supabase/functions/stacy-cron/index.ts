// Called every minute by pg_cron. Delivers reminders and sends the 7:00 AM / 10:30 PM briefings (India time).
import { deliverDueReminders, env, getSetting, localDate, localHM, morningBrief, nightBrief, rollover } from "../_shared/stacy.ts";

const MORNING = 7 * 60;        // 07:00
const NIGHT = 22 * 60 + 30;    // 22:30

Deno.serve(async (req) => {
  if (req.headers.get("x-cron-secret") !== env("CRON_SECRET")) return new Response("forbidden", { status: 403 });
  const url = new URL(req.url);
  const force = url.searchParams.get("force"); // manual test: ?force=morning | night
  const out: Record<string, unknown> = {};
  try {
    out.reminders = await deliverDueReminders();
    const today = localDate(), hm = localHM();
    if (force === "morning" || (hm >= MORNING && hm < 12 * 60 && (await getSetting("morning_date")) !== today)) {
      await morningBrief(); out.morning = true;
    } else if (hm >= MORNING && hm < 12 * 60) {
      await rollover(today); // keep pads tidy even if the brief already went out
    }
    if (force === "night" || (hm >= NIGHT && (await getSetting("night_date")) !== today)) {
      await nightBrief(); out.night = true;
    }
  } catch (e) {
    out.error = String(e);
  }
  return Response.json(out);
});
