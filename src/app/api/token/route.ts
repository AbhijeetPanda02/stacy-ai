import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Gives the browser a short-lived, single-use token for the Gemini Live API.
 *  The real API key never leaves the server. */
export async function POST() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "GEMINI_API_KEY is missing in .env.local" }, { status: 500 });
  }
  try {
    const ai = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: "v1beta" } });
    const token = await ai.authTokens.create({
      config: {
        uses: 1,
        expireTime: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
        // 10 minutes, so the app can fetch it ahead of time and connect instantly
        newSessionExpireTime: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      },
    });
    return NextResponse.json({ token: token.name });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
