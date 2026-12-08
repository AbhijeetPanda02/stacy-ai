// Stacy service worker: makes the app installable and shows a friendly page when offline.
// It never caches private data — every request goes to the network.
const OFFLINE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Stacy</title>
<body style="margin:0;height:100vh;display:grid;place-items:center;background:#050507;color:#f4f2f6;font-family:system-ui;text-align:center">
<div><div style="font-size:42px">🕸️</div><h2 style="letter-spacing:.2em">STACY IS OFFLINE</h2><p style="opacity:.6">Check your internet connection and try again.</p></div>`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return; // let everything else pass straight through
  e.respondWith(fetch(e.request).catch(() => new Response(OFFLINE, { headers: { "Content-Type": "text/html; charset=utf-8" } })));
});
