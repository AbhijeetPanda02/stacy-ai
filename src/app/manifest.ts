import type { MetadataRoute } from "next";
import { ASSISTANT_NAME } from "@/lib/persona";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${ASSISTANT_NAME} — Personal Intelligence`,
    short_name: ASSISTANT_NAME,
    description: "Your personal voice assistant: notes, tasks, reminders, mail and calendar.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#FFF6E0",
    theme_color: "#FFF6E0",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
