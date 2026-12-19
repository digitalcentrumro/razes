/**
 * Brand constants shared by metadata, the PWA manifest, Open Graph images and scripts/brand-export.mjs.
 * Hex values are the sRGB conversions of the OKLCH tokens in src/app/globals.css (see docs/BRAND.md).
 */
export const BRAND = {
  name: "Răzeș",
  fullName: "Răzeș — registrul obștii",
  tagline: "Registrul obștii, la zi",
  colors: {
    canvas: "#fdfefc", // oklch(0.995 0.002 120)
    surface: "#f6f7f4", // oklch(0.975 0.005 120)
    ink: "#191f19", // oklch(0.23 0.014 145)
    inkSoft: "#4f554d", // oklch(0.44 0.014 140)
    spruce: "#246a47", // oklch(0.47 0.09 158)
    spruceSoft: "#e3f6ea", // oklch(0.955 0.025 158)
    spruceInk: "#f9fdfa", // oklch(0.99 0.005 158)
    wood: "#f4e5c5", // oklch(0.925 0.045 85)
    woodTick: "#856d52", // oklch(0.55 0.05 70)
  },
} as const;

/** Where the project lives: the presentation site, the source code and who develops it. */
export const PROJECT = {
  site: "https://razes.ro",
  repo: "https://github.com/digitalcentrumro/razes",
  issues: "https://github.com/digitalcentrumro/razes/issues",
  license: "AGPL-3.0",
  developer: "DIGITAL CENTRUM SRL",
  developerSite: "https://digitalcentrum.ro",
  email: "contact@digitalcentrum.ro",
} as const;
