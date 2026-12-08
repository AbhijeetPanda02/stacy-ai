// Telegram webhook: only the paired owner can talk to Stacy.
import { env, getSetting, setSetting, tg } from "../_shared/stacy.ts";
import { think } from "../_shared/brain.ts";

Deno.serve(async (req) => {
  if (req.headers.get("x-telegram-bot-api-secret-token") !== env("TELEGRAM_WEBHOOK_SECRET")) {
    return new Response("forbidden", { status: 403 });
  }
  const update = await req.json().catch(() => ({}));
  const msg = update.message ?? update.edited_message;
  const text: string | undefined = msg?.text;
  const chat = msg?.chat?.id ? String(msg.chat.id) : null;
  if (!chat || !text) return new Response("ok");

  const owner = await getSetting("telegram_chat_id");

  // pairing: /start <PAIR_CODE> links this chat as the owner
  if (text.startsWith("/start")) {
    const code = text.split(/\s+/)[1] ?? "";
    if (code === env("PAIR_CODE") && (!owner || owner === chat)) {
      await setSetting("telegram_chat_id", chat);
      await tg("sendMessage", { chat_id: chat, text: `Hey ${env("USER_NAME") || "there"}! 💖 Stacy here — we're connected.\n\nI'll send your plan at 7:00 AM ☀️ and a wrap-up at 10:30 PM 🌙, plus your reminders.\nYou can text me anytime: "add gym tomorrow 7am", "2 done", "note: …", "remind me at 6 to call mom".` });
    } else if (owner !== chat) {
      await tg("sendMessage", { chat_id: chat, text: "This is a private assistant. 🔒" });
    }
    return new Response("ok");
  }
  if (owner !== chat) {
    await tg("sendMessage", { chat_id: chat, text: "This is a private assistant. 🔒" });
    return new Response("ok");
  }

  await tg("sendChatAction", { chat_id: chat, action: "typing" });
  let reply: string;
  try { reply = await think(text); } catch (e) { reply = "Hmm, my brain glitched for a sec 😵‍💫 — try again in a minute? (" + String(e).slice(0, 80) + ")"; }
  await tg("sendMessage", { chat_id: chat, text: reply, disable_web_page_preview: true });
  return new Response("ok");
});
