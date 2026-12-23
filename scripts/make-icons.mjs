// Generates the app icons (PNG) from an SVG. Run: node scripts/make-icons.mjs
import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const svg = (pad) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="g" cx="50%" cy="42%" r="65%"><stop offset="0" stop-color="#2a0f22"/><stop offset="1" stop-color="#050507"/></radialGradient>
    <filter id="glow"><feGaussianBlur stdDeviation="10"/></filter>
  </defs>
  <rect width="512" height="512" fill="url(#g)"/>
  <g transform="translate(256 262) scale(${1 - pad})">
    <!-- hood -->
    <path d="M0 -190 C 120 -190 175 -95 168 10 C 162 110 95 168 0 172 C -95 168 -162 110 -168 10 C -175 -95 -120 -190 0 -190 Z" fill="#f6f4f7"/>
    <path d="M0 -150 C 95 -150 128 -70 122 14 C 116 92 66 132 0 134 C -66 132 -116 92 -122 14 C -128 -70 -95 -150 0 -150 Z" fill="#ff2e88"/>
    <!-- mask -->
    <ellipse cx="0" cy="8" rx="104" ry="118" fill="#f6f4f7"/>
    <!-- lenses -->
    <g fill="#ffffff" stroke="#ff2e88" stroke-width="13" stroke-linejoin="round">
      <path d="M -14 22 C -30 -22 -70 -36 -98 -16 C -96 18 -62 40 -14 22 Z"/>
      <path d="M 14 22 C 30 -22 70 -36 98 -16 C 96 18 62 40 14 22 Z"/>
    </g>
  </g>
  <circle cx="400" cy="112" r="16" fill="#19e3c2" filter="url(#glow)"/>
  <circle cx="400" cy="112" r="10" fill="#19e3c2"/>
</svg>`;

mkdirSync(new URL("../public/icons/", import.meta.url), { recursive: true });
for (const [name, size, pad] of [["icon-192.png", 192, 0.12], ["icon-512.png", 512, 0.12], ["maskable-512.png", 512, 0.3], ["apple-touch-icon.png", 180, 0.12]]) {
  await sharp(Buffer.from(svg(pad))).resize(size, size).png().toFile(fileURLToPath(new URL(`../public/icons/${name}`, import.meta.url)));
  console.log("made", name);
}
writeFileSync(new URL("../src/app/icon.svg", import.meta.url), svg(0.12).trim());
console.log("made src/app/icon.svg (favicon)");
