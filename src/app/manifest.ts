import type { MetadataRoute } from "next";

// Served at /manifest.webmanifest; Next.js adds the <link rel="manifest">.
export default function manifest(): MetadataRoute.Manifest {
  return {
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
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
