import "server-only";
import { sameString } from "./session";

/** The live link lets Claude, ChatGPT or another MCP app read and add memories. Off unless a long token is set. */
export const linkReady = () => (process.env.MEMORY_LINK_TOKEN ?? "").trim().length >= 32;
export const linkAllowed = (given?: string | null) => linkReady() && !!given && sameString(given, process.env.MEMORY_LINK_TOKEN!.trim());
