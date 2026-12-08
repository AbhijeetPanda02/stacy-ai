import "server-only";
import { db } from "./supabase";

/** Send a Telegram message to the paired owner (no-op if Telegram isn't configured). */
export async function notifyOwner(text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return false;
  const { data } = await db().from("settings").select("value").eq("key", "telegram_chat_id").maybeSingle();
  if (!data?.value) return false;
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: data.value, text, disable_web_page_preview: true }),
  });
  return true;
}
