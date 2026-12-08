import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/supabase";
import { getToken, googleConfigured, listAccounts, listEvents, listMail, setActive, unreadCount } from "@/lib/google";

export const dynamic = "force-dynamic";

/** Dashboard data: accounts + active account's next events and inbox. */
export async function GET(req: NextRequest) {
  const tz = Number(req.nextUrl.searchParams.get("tz") ?? 330);
  if (!googleConfigured()) return NextResponse.json({ configured: false, accounts: [] });
  try {
    const accounts = await listAccounts(db());
    if (!accounts.length) return NextResponse.json({ configured: true, accounts });
    const t = getToken();
    const localMidnight = new Date(Math.floor((Date.now() + tz * 60_000) / 864e5) * 864e5 - tz * 60_000);
    const [events, inbox, unread] = await Promise.all([
      listEvents(t, new Date(Math.max(Date.now() - 3600e3, localMidnight.getTime())), new Date(localMidnight.getTime() + 2 * 864e5)).catch((e) => ({ error: String(e) })),
      listMail(t, "in:inbox", 6).catch((e) => ({ error: String(e) })),
      unreadCount(t).catch(() => null),
    ]);
    return NextResponse.json({ configured: true, accounts, events, inbox, unread });
  } catch (e) {
    return NextResponse.json({ configured: true, accounts: [], error: (e as Error).message });
  }
}

/** Switch the active account: { email } */
export async function POST(req: NextRequest) {
  const { email } = await req.json();
  await setActive(db(), String(email));
  return NextResponse.json({ ok: true });
}
