import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Geist, Geist_Mono } from "next/font/google";
import { ServiceWorkerRegister } from "@/components/service-worker-register";
import { ThemeProvider } from "@/components/theme-provider";
import { AppNav } from "@/components/app-nav";
import { ClientDiagnostics } from "@/components/client-diagnostics";
import { THEMES, THEME_IDS } from "@/lib/themes";
import "./globals.css";

// Runs before hydration so the stored theme applies on first paint instead
// of flashing the default, then getting swapped client-side. Kept as a
// tiny inline script (not a module) since it must execute synchronously,
// before the browser paints the (server-rendered, default-themed) HTML.
const DARK_THEME_IDS = THEMES.filter((t) => t.isDark).map((t) => t.id);
const themeInitScript = `(function(){try{var t=localStorage.getItem("theme");var ids=${JSON.stringify(THEME_IDS)};var dark=${JSON.stringify(DARK_THEME_IDS)};if(t&&ids.indexOf(t)!==-1){document.documentElement.dataset.theme=t;if(dark.indexOf(t)!==-1){document.documentElement.classList.add("dark");}}}catch(e){}})();`;

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Serif for the firm name in the header.
const brandSerif = Cormorant_Garamond({
  variable: "--font-brand",
  subsets: ["latin"],
  weight: ["600", "700"],
});

export const metadata: Metadata = {
  title: "CAT Case Tracker",
  description: "Track CAT cases, cause lists and upcoming hearings.",
  // The manifest link comes from src/app/manifest.ts (/manifest.webmanifest)
  // and /favicon.ico from src/app/favicon.ico.
  applicationName: "CAT Case Tracker",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "CAT Case Tracker",
  },
  icons: {
    icon: [
      { url: "/icons/favicon-v3.ico", sizes: "16x16 24x24 32x32 48x48 64x64 128x128 256x256" },
      { url: "/icons/favicon-v3.png", sizes: "64x64", type: "image/png" },
      { url: "/icons/icon-v3-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon-v3.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#0D3928",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${brandSerif.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        <ThemeProvider>
          <ServiceWorkerRegister />
          <ClientDiagnostics />
          <AppNav />
          {/* Bottom padding clears the phone tab bar. */}
          <div className="flex flex-1 flex-col pb-24 md:pb-10">{children}</div>
        </ThemeProvider>
      </body>
    </html>
  );
}
