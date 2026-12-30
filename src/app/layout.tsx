import { WallChatNotice } from "@/components/walls/wall-chat-notice";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

// THE MAXIMO WOOD FACES (spec 2026-11-28). Anybody is variable in width and
// is set WIDE — that is the brand's voice in titles and key figures. Plex
// Sans is for words, Plex Mono for data.
//
// THE FILES ARE IN THE REPOSITORY (src/fonts, 2026-12-07). They used to come
// from Google Fonts at every build (next/font/google), and a build failed
// whenever that fetch did — on Vercel and on GitHub alike. Now a build asks
// nobody for them.
const anybody = localFont({
  src: "../fonts/anybody-latin-wdth-normal.woff2",
  weight: "100 900",
  style: "normal",
  // The width axis: without this range `font-stretch` in the CSS does nothing.
  declarations: [{ prop: "font-stretch", value: "50% 150%" }],
  display: "swap",
  variable: "--font-anybody",
  // next/font's automatic fallback is a metric-matched Arial, which is
  // NARROW: without Anybody the brand's wide figures would arrive as plain
  // bold text and jump on swap. Name wide faces instead.
  adjustFontFallback: false,
  fallback: ["Arial Black", "Segoe UI Black", "Helvetica Neue", "system-ui", "sans-serif"],
});
const plexSans = localFont({
  src: [
    { path: "../fonts/ibm-plex-sans-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/ibm-plex-sans-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../fonts/ibm-plex-sans-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "../fonts/ibm-plex-sans-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  display: "swap",
  variable: "--font-plex-sans",
});
const plexMono = localFont({
  src: [
    { path: "../fonts/ibm-plex-mono-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/ibm-plex-mono-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../fonts/ibm-plex-mono-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "../fonts/ibm-plex-mono-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  display: "swap",
  variable: "--font-plex-mono",
});
import { OfflineProvider } from "@/components/offline-provider";
import { HelpBanner } from "@/components/help-banner";
import { NavBar } from "@/components/nav-bar";
import { SayPanel } from "@/components/say/say-panel";
import { SetupBanner } from "@/components/setup-banner";
import { SwRegister } from "@/components/sw-register";
import { TabBar } from "@/components/tab-bar";

export const metadata: Metadata = {
  title: "Maximo Channel",
  description: "Record once — update everything.",
  manifest: "/manifest.webmanifest",
  // THE TAB'S ICON: the graphite square with the MW mark (Andre, 7 Dec). The
  // mark fills more of the square than in the app icon (public/icon.svg, which
  // keeps the margin a home-screen mask needs), or it is a speck at 16 px.
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: "Maximo Channel",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#3F3E3E",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${anybody.variable} ${plexSans.variable} ${plexMono.variable}`}
    >
      <body
        className="min-h-dvh"
        style={{ fontFamily: "var(--font-text)" }}
      >
        <OfflineProvider>
          <HelpBanner />
          <SetupBanner />
          <NavBar />
          <main
            className="mx-auto w-full max-w-lg px-4 pt-2"
            style={{
              paddingBottom:
                "calc(var(--tabbar-h) + env(safe-area-inset-bottom, 0px) + 24px)",
            }}
          >
            {children}
          </main>
          <TabBar />
          <SayPanel />
          <WallChatNotice />
        </OfflineProvider>
        <SwRegister />
      </body>
    </html>
  );
}
