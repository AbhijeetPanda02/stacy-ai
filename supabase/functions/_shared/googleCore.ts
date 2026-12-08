// Gmail + Google Calendar over plain REST (no SDK). Shared by the Next.js app and Supabase edge functions.
// The caller supplies a `getToken(email?)` that returns a valid access token for an account.

export type TokenFn = (email?: string) => Promise<{ token: string; email: string }>;

export const SCOPES = [
  "openid", "email",
  "https://www.googleapis.com/auth/gmail.modify",
  "https://www.googleapis.com/auth/calendar.events",
];

export type Mail = { n: number; id: string; threadId: string; from: string; subject: string; snippet: string; unread: boolean; date: string };
export type CalEvent = { id: string; title: string; start: string; end: string; allDay: boolean; location: string; attendees: number };

async function gfetch(token: string, url: string, init: RequestInit = {}) {
  const r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) } });
  if (!r.ok) throw new Error(`Google ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.status === 204 ? null : r.json();
}

/** Exchange a refresh token for a fresh access token. */
export async function refreshAccess(clientId: string, clientSecret: string, refreshToken: string) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`Google sign-in expired (${j.error ?? r.status}). Reconnect the account.`);
  return { access_token: j.access_token as string, expires_at: new Date(Date.now() + (j.expires_in - 60) * 1000).toISOString() };
}

const hdr = (m: { payload?: { headers?: { name: string; value: string }[] } }, name: string) =>
  m.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";
const cleanSnippet = (s: string) => s.replace(/[͏​-‏­﻿]/g, "").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

// ------------------------------------------------------------------ Gmail
export async function listMail(getToken: TokenFn, query = "is:unread in:inbox", max = 6, account?: string): Promise<{ email: string; mails: Mail[] }> {
  const { token, email } = await getToken(account);
  const base = "https://gmail.googleapis.com/gmail/v1/users/me/messages";
  const list = await gfetch(token, `${base}?q=${encodeURIComponent(query)}&maxResults=${max}`);
  const ids: { id: string }[] = list.messages ?? [];
  const mails = await Promise.all(ids.map(async ({ id }, i) => {
    const m = await gfetch(token, `${base}/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`);
    return {
      n: i + 1, id, threadId: m.threadId,
      from: hdr(m, "From").replace(/\s*<.*?>/, "").replace(/"/g, "").trim() || hdr(m, "From"),
      subject: hdr(m, "Subject") || "(no subject)", snippet: cleanSnippet(m.snippet ?? "").slice(0, 180),
      unread: (m.labelIds ?? []).includes("UNREAD"), date: hdr(m, "Date"),
    } as Mail;
  }));
  return { email, mails };
}

function b64urlDecode(s: string) {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}
function b64std(s: string) {
  const bytes = new TextEncoder().encode(s);
  let bin = ""; bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}
const b64urlEncode = (s: string) => b64std(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
type Part = { mimeType?: string; body?: { data?: string }; parts?: Part[] };
function textOf(p: Part): string {
  if (p.mimeType === "text/plain" && p.body?.data) return b64urlDecode(p.body.data);
  for (const c of p.parts ?? []) { const t = textOf(c); if (t) return t; }
  if (p.mimeType === "text/html" && p.body?.data) return b64urlDecode(p.body.data).replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, " ");
  return "";
}

export async function readMail(getToken: TokenFn, id: string, account?: string) {
  const { token } = await getToken(account);
  const base = "https://gmail.googleapis.com/gmail/v1/users/me/messages";
  const m = await gfetch(token, `${base}/${id}?format=full`);
  await gfetch(token, `${base}/${id}/modify`, { method: "POST", body: JSON.stringify({ removeLabelIds: ["UNREAD"] }) }).catch(() => {});
  return {
    from: hdr(m, "From"), subject: hdr(m, "Subject"), date: hdr(m, "Date"),
    body: textOf(m.payload ?? {}).replace(/\s+/g, " ").trim().slice(0, 2500),
    threadId: m.threadId as string, messageId: hdr(m, "Message-ID"), replyTo: hdr(m, "Reply-To") || hdr(m, "From"),
  };
}

export async function sendMail(getToken: TokenFn, o: { to: string; subject: string; body: string; threadId?: string; inReplyTo?: string; account?: string }) {
  const { token, email } = await getToken(o.account);
  const lines = [
    `From: ${email}`, `To: ${o.to}`, `Subject: =?UTF-8?B?${b64std(o.subject)}?=`,
    "MIME-Version: 1.0", 'Content-Type: text/plain; charset="UTF-8"',
    ...(o.inReplyTo ? [`In-Reply-To: ${o.inReplyTo}`, `References: ${o.inReplyTo}`] : []),
    "", o.body,
  ];
  await gfetch(token, "https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST", body: JSON.stringify({ raw: b64urlEncode(lines.join("\r\n")), ...(o.threadId ? { threadId: o.threadId } : {}) }),
  });
  return email;
}

export async function unreadCount(getToken: TokenFn, account?: string) {
  const { token } = await getToken(account);
  const j = await gfetch(token, "https://gmail.googleapis.com/gmail/v1/users/me/labels/INBOX");
  return (j.messagesUnread ?? 0) as number;
}

// ------------------------------------------------------------------ Calendar
export async function listEvents(getToken: TokenFn, from: Date, to: Date, account?: string): Promise<CalEvent[]> {
  const { token } = await getToken(account);
  const u = new URL("https://www.googleapis.com/calendar/v3/calendars/primary/events");
  u.searchParams.set("timeMin", from.toISOString());
  u.searchParams.set("timeMax", to.toISOString());
  u.searchParams.set("singleEvents", "true");
  u.searchParams.set("orderBy", "startTime");
  u.searchParams.set("maxResults", "20");
  const j = await gfetch(token, u.toString());
  return (j.items ?? []).filter((e: { status?: string }) => e.status !== "cancelled").map((e: {
    id: string; summary?: string; location?: string; attendees?: unknown[];
    start: { dateTime?: string; date?: string }; end: { dateTime?: string; date?: string };
  }) => ({
    id: e.id, title: e.summary ?? "(no title)", location: e.location ?? "", attendees: e.attendees?.length ?? 0,
    start: e.start.dateTime ?? e.start.date ?? "", end: e.end.dateTime ?? e.end.date ?? "", allDay: !e.start.dateTime,
  }));
}

export async function createEvent(getToken: TokenFn, o: { title: string; start: Date; minutes: number; location?: string; attendees?: string[]; account?: string }) {
  const { token } = await getToken(o.account);
  const body = {
    summary: o.title, location: o.location || undefined,
    start: { dateTime: o.start.toISOString() }, end: { dateTime: new Date(o.start.getTime() + o.minutes * 60_000).toISOString() },
    attendees: o.attendees?.length ? o.attendees.map((email) => ({ email })) : undefined,
  };
  const send = o.attendees?.length ? "all" : "none";
  return gfetch(token, `https://www.googleapis.com/calendar/v3/calendars/primary/events?sendUpdates=${send}`, { method: "POST", body: JSON.stringify(body) });
}

export async function deleteEvent(getToken: TokenFn, id: string, account?: string) {
  const { token } = await getToken(account);
  await gfetch(token, `https://www.googleapis.com/calendar/v3/calendars/primary/events/${id}?sendUpdates=all`, { method: "DELETE" });
}
