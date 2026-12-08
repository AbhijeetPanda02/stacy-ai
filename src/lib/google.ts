import "server-only";
import { db } from "./supabase";
import { tokenProvider } from "../../supabase/functions/_shared/googleAccounts.ts";

export * from "../../supabase/functions/_shared/googleCore.ts";
export { listAccounts, resolveAccount, setActive } from "../../supabase/functions/_shared/googleAccounts.ts";

export const googleConfigured = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
export const getToken = () => tokenProvider(db(), process.env.GOOGLE_CLIENT_ID!, process.env.GOOGLE_CLIENT_SECRET!);
