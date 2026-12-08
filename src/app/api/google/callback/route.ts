import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/supabase";
import { listAccounts } from "@/lib/google";

export const dynamic = "force-dynamic";

/** Google redirects here after sign-in: store the account's refresh token in Supabase. */
export async function GET(req: NextRequest) {
  const back = (msg: string) => NextResponse.redirect(`${req.nextUrl.origin}/?google=${encodeURIComponent(msg)}`);
  const code = req.nextUrl.searchParams.get("code");
  const err = req.nextUrl.searchParams.get("error");
  if (err) return back(`cancelled: ${err}`);
  let saved: { state?: string; nickname?: string } = {};
  try { saved = JSON.parse(req.cookies.get("g_state")?.value ?? "{}"); } catch {}
  if (!code || !saved.state || saved.state !== req.nextUrl.searchParams.get("state")) return back("error: sign-in expired, try again");

  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: `${req.nextUrl.origin}/api/google/callback`, grant_type: "authorization_code",
    }),
  });
  const tok = await r.json();
  if (!r.ok) return back(`error: ${tok.error_description ?? tok.error ?? r.status}`);
  const payload = JSON.parse(Buffer.from(String(tok.id_token).split(".")[1], "base64url").toString());
  const email = String(payload.email).toLowerCase();

  const sb = db();
  const existing = await listAccounts(sb);
  const row: Record<string, unknown> = {
    email, access_token: tok.access_token, expires_at: new Date(Date.now() + (tok.expires_in - 60) * 1000).toISOString(),
  };
  if (tok.refresh_token) row.refresh_token = tok.refresh_token;
  if (saved.nickname) row.nickname = saved.nickname.toLowerCase();
  if (!existing.length) row.is_active = true;
  if (!tok.refresh_token && !existing.some((a) => a.email === email)) return back("error: Google didn't give offline access; remove Stacy at myaccount.google.com/permissions and try again");
  const { error } = await sb.from("google_accounts").upsert(row);
  if (error) return back(`error: ${error.message}`);
  const res = back(`connected ${email}`);
  res.cookies.delete("g_state");
  return res;
}
