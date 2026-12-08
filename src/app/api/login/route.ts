import { NextRequest, NextResponse } from "next/server";
import { COOKIE, MAX_AGE, makeSession, sameString } from "@/lib/session";

export const dynamic = "force-dynamic";

// simple in-memory throttle per IP (resets when the server restarts; fine for one person)
const fails = new Map<string, { n: number; until: number }>();

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const f = fails.get(ip);
  if (f && f.until > Date.now()) {
    return NextResponse.json({ error: `Too many tries. Wait ${Math.ceil((f.until - Date.now()) / 1000)}s.` }, { status: 429 });
  }
  const { password } = await req.json().catch(() => ({ password: "" }));
  const real = process.env.APP_PASSWORD ?? "";
  if (real.length < 8) return NextResponse.json({ error: "APP_PASSWORD isn't set on the server." }, { status: 500 });

  if (!sameString(String(password ?? ""), real)) {
    const n = (f?.n ?? 0) + 1;
    fails.set(ip, { n, until: n >= 5 ? Date.now() + Math.min(15 * 60_000, 30_000 * 2 ** (n - 5)) : 0 });
    await new Promise((r) => setTimeout(r, 700));
    return NextResponse.json({ error: "Wrong password." }, { status: 401 });
  }
  fails.delete(ip);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, await makeSession(), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: MAX_AGE, path: "/",
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(COOKIE);
  return res;
}
