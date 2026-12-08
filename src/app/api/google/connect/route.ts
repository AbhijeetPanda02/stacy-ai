import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { SCOPES, googleConfigured } from "@/lib/google";

export const dynamic = "force-dynamic";

/** Starts Google sign-in for one more account. ?nickname=work (optional) */
export async function GET(req: NextRequest) {
  if (!googleConfigured()) return NextResponse.json({ error: "GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET missing in .env.local" }, { status: 500 });
  const state = randomBytes(16).toString("hex");
  const nickname = req.nextUrl.searchParams.get("nickname") ?? "";
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID!);
  u.searchParams.set("redirect_uri", `${req.nextUrl.origin}/api/google/callback`);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", SCOPES.join(" "));
  u.searchParams.set("access_type", "offline");
  u.searchParams.set("prompt", "consent select_account");
  u.searchParams.set("include_granted_scopes", "true");
  u.searchParams.set("state", state);
  const res = NextResponse.redirect(u.toString());
  res.cookies.set("g_state", JSON.stringify({ state, nickname }), { httpOnly: true, sameSite: "lax", maxAge: 600, path: "/" });
  return res;
}
