import type { Metadata, Viewport } from "next";
import { Anybody, IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import "./globals.css";

// THE MAXIMO WOOD FACES (spec 2026-11-28). Anybody is variable in width and
// is set WIDE — that is the brand's voice in titles and key figures. Plex
// Sans is for words, Plex Mono for data. next/font self-hosts all three.
const anybody = Anybody({
  subsets: ["latin"],
  axes: ["wdth"],
  display: "swap",
  variable: "--font-anybody",
  // next/font's automatic fallback is a metric-matched Arial, which is
  // NARROW: without Anybody the brand's wide figures would arrive as plain
  // bold text and jump on swap. Name wide faces instead.
  adjustFontFallback: false,
  fallback: ["Arial Black", "Segoe UI Black", "Helvetica Neue", "system-ui", "sans-serif"],
});
const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-plex-sans",
});
const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-plex-mono",
});
import { OfflineProvider } from "@/components/offline-provider";
import { NavBar } from "@/components/nav-bar";
import { SetupBanner } from "@/components/setup-banner";
import { SwRegister } from "@/components/sw-register";
import { TabBar } from "@/components/tab-bar";

export const metadata: Metadata = {
  title: "Maximo Sales",
  description: "Record once — update everything.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Maximo Sales",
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
      suppressHydrationWarning
    >
      {/* PREVIEW ONLY (2026-11-28, not for publish): the proposed map palette,
          on when the frame is named for it (/palette-compare.html) or the
          address says ?palette=maximo. Goes away with the block in
          globals.css once Andre and Bia choose. */}
      {process.env.NODE_ENV !== "production" && (
        <head>
          <script
            dangerouslySetInnerHTML={{
              __html:
                'try{if(window.name==="palette-maximo"||/[?&]palette=maximo/.test(location.search)){window.name="palette-maximo";document.documentElement.setAttribute("data-palette","maximo")}}catch(e){}',
            }}
          />
        </head>
      )}
      <body
        className="min-h-dvh"
        style={{ fontFamily: "var(--font-text)" }}
      >
        <OfflineProvider>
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
        </OfflineProvider>
        <SwRegister />
      </body>
    </html>
  );
}
