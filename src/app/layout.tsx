import type { Metadata, Viewport } from "next";
import { Bangers, Comic_Neue, Space_Mono } from "next/font/google";
import "./globals.css";

// Spider-Verse comic look: Bangers for headlines, Comic Neue for reading, Space Mono for little labels
const display = Bangers({ variable: "--font-display", subsets: ["latin"], weight: ["400"] });
const sans = Comic_Neue({ variable: "--font-sans", subsets: ["latin"], weight: ["400", "700"] });
const mono = Space_Mono({ variable: "--font-mono", subsets: ["latin"], weight: ["400", "700"] });

export const metadata: Metadata = {
  title: "Stacy",
  description: "Your personal intelligence — talk, note, remember.",
  applicationName: "Stacy",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Stacy", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#FFF6E0", width: "device-width", initialScale: 1, viewportFit: "cover" };

const registerSW = `if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${display.variable} ${sans.variable} ${mono.variable}`}>
        {children}
        <script dangerouslySetInnerHTML={{ __html: registerSW }} />
      </body>
    </html>
  );
}
