import type { MetadataRoute } from "next";

// Bump when the icons change. Browsers ignore this field; what makes them
// pick up new icons is the new icon URLs (the version is in the file names,
// e.g. icon-v2-192.png) while `id` stays the same.
const MANIFEST_VERSION = "2";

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
      { src: "/icons/icon-v2-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-v2-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-v2-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-v2-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return manifest;
}
