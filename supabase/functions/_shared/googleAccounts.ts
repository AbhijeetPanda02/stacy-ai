// Connected Google accounts (stored in Supabase). Shared by the Next.js app and edge functions.
import { refreshAccess, type TokenFn } from "./googleCore.ts";

// deno-lint-ignore no-explicit-any
type Db = any;
export type Account = { email: string; nickname: string | null; is_active: boolean };

export async function listAccounts(db: Db): Promise<Account[]> {
  const { data } = await db.from("google_accounts").select("email,nickname,is_active").order("created_at");
  return data ?? [];
}

/** Resolve "college", "work", "me@…", "myname123" or empty (= active account) to an email. */
export async function resolveAccount(db: Db, name?: string): Promise<string> {
  const accts = await listAccounts(db);
  if (!accts.length) throw new Error("No Google account is connected yet. Connect one from the app (Accounts → + add).");
  const n = (name ?? "").toLowerCase().trim();
  if (!n || n === "active" || n === "current") return (accts.find((a) => a.is_active) ?? accts[0]).email;
  const hit = accts.find((a) => a.email.toLowerCase() === n) ?? accts.find((a) => (a.nickname ?? "").toLowerCase() === n)
    ?? accts.find((a) => a.email.toLowerCase().includes(n) || n.includes(a.email.split("@")[0].toLowerCase()))
    ?? accts.find((a) => (a.nickname ?? "") && n.includes((a.nickname ?? "").toLowerCase()));
  if (!hit) throw new Error(`No connected account matches "${name}". Connected: ${accts.map((a) => a.email).join(", ")}`);
  return hit.email;
}

export async function setActive(db: Db, email: string) {
  await db.from("google_accounts").update({ is_active: false }).neq("email", email);
  await db.from("google_accounts").update({ is_active: true }).eq("email", email);
}

export function tokenProvider(db: Db, clientId: string, clientSecret: string): TokenFn {
  return async (name?: string) => {
    const email = await resolveAccount(db, name);
    const { data: a } = await db.from("google_accounts").select("*").eq("email", email).single();
    if (a.access_token && a.expires_at && new Date(a.expires_at).getTime() > Date.now() + 30_000) return { token: a.access_token, email };
    const fresh = await refreshAccess(clientId, clientSecret, a.refresh_token);
    await db.from("google_accounts").update(fresh).eq("email", email);
    return { token: fresh.access_token, email };
  };
}
