import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand";
import { SITE_DESCRIPTION_SHORT } from "@/lib/site-description";

/** Installable web app (desktop and laptop first). Icons come from scripts/brand-export.mjs. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/app",
    name: BRAND.fullName,
    short_name: BRAND.name,
    description: SITE_DESCRIPTION_SHORT,
    lang: "ro",
    dir: "ltr",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    display_override: ["window-controls-overlay", "standalone"],
    orientation: "any",
    background_color: BRAND.colors.canvas,
    theme_color: BRAND.colors.canvas,
    categories: ["business", "productivity"],
    icons: [
      { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-monochrome-512.png", sizes: "512x512", type: "image/png", purpose: "monochrome" },
    ],
    shortcuts: [
      { name: "Membri", url: "/app/membri", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Adunări generale", short_name: "Adunări", url: "/app/adunari", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Împărțiri", url: "/app/impartiri", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
