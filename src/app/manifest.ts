import type { MetadataRoute } from "next";

// Bump when the icons change. Browsers ignore this field; what makes them
// pick up new icons is the new icon URLs (the version is in the file names,
// e.g. icon-v4-192.png) while `id` stays the same.
const MANIFEST_VERSION = "4";

// Served at /manifest.webmanifest; Next.js adds the <link rel="manifest">.
export default function manifest(): MetadataRoute.Manifest {
  const manifest: MetadataRoute.Manifest & { version: string } = {
    // A stable id equal to the start URL, which is what browsers assumed for
    // installs made before the field existed. Keeping it identical means an
    // existing install is treated as the same app and gets the new icons,
    // rather than being orphaned as a different app.
    id: "/",
    version: MANIFEST_VERSION,
    name: "CAT Case Tracker",
    short_name: "CAT Tracker",
    description:
      "Track CAT cases, cause lists and live hearing alerts for the Srinagar and Jammu benches.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0D3928",
    theme_color: "#0D3928",
    icons: [
      // One file per size, each drawn and sharpened for that size, so the
      // desktop shortcut and taskbar (48-256px) aren't blurry downscales.
      ...[48, 64, 96, 128, 192, 256, 512].map((s) => ({
        src: `/icons/icon-v4-${s}.png`,
        sizes: `${s}x${s}`,
        type: "image/png",
        purpose: "any" as const,
      })),
      { src: "/icons/icon-v4-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-v4-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return manifest;
}
