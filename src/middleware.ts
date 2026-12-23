import { NextRequest, NextResponse } from "next/server";
import { COOKIE, validSession } from "@/lib/session";

// Everything is private except the login page, the privacy page and the files a browser needs to install the app.
// /api/mcp has its own secret token (and is switched off unless MEMORY_LINK_TOKEN is set).
const PUBLIC = [/^\/login$/, /^\/api\/login$/, /^\/privacy$/, /^\/api\/mcp(\/[^/]+)?$/, /^\/manifest\.webmanifest$/, /^\/sw\.js$/, /^\/icons\//, /^\/favicon\.ico$/, /^\/icon/, /^\/apple-icon/];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((r) => r.test(pathname))) return NextResponse.next();
  if (await validSession(req.cookies.get(COOKIE)?.value)) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
