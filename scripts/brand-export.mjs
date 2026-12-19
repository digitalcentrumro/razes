// Regenerates every brand asset from one source of truth. Run: `pnpm brand:export` (needs devDependencies satori + sharp).
// Outputs: public/brand/*, public/icons/*, public/og/razes-og.png, src/app/icon.svg, src/app/favicon.ico, src/app/apple-icon.png.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import satori from "satori";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = (p) => join(root, p);

// Keep in sync with src/lib/brand.ts
const C = {
  canvas: "#fdfefc",
  ink: "#191f19",
  inkSoft: "#4f554d",
  spruce: "#246a47",
  spruceSoft: "#e3f6ea",
  spruceInk: "#f9fdfa",
  wood: "#f4e5c5",
  woodTick: "#856d52",
};

/* ── Mark: a stânjen measuring rod with three ticks (same geometry as src/components/brand/logo.tsx) ── */
const markSvg = (rod = C.spruce, ticks = C.spruceInk) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><rect x="2.5" y="8" width="19" height="8" rx="1.6" fill="${rod}"/><path d="M7 8v3.6M12 8v5.2M17 8v3.6" stroke="${ticks}" stroke-width="1.6" stroke-linecap="round"/></svg>\n`;

/** One-colour mark: the ticks are cut out of the rod, so it works on any background. */
const markMonoSvg = (color = C.ink) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><defs><mask id="t"><rect width="24" height="24" fill="#fff"/><path d="M7 8v3.6M12 8v5.2M17 8v3.6" stroke="#000" stroke-width="1.6" stroke-linecap="round"/></mask></defs><rect x="2.5" y="8" width="19" height="8" rx="1.6" fill="${color}" mask="url(#t)"/></svg>\n`;

/**
 * App icon tile (favicon, PWA, Apple): the rod inverted on a spruce square.
 * `bleed` = full-bleed square without rounded corners (Apple / maskable add their own mask); `scale` shrinks the rod into the safe zone.
 */
const tileSvg = ({ bleed = false, scale = 1, mono = false } = {}) => {
  const s = 64;
  const rodW = 46 * scale;
  const rodH = 18 * scale;
  const x = (s - rodW) / 2;
  const y = (s - rodH) / 2;
  const tick = (f, len) => `M${x + rodW * f} ${y}v${len * scale}`;
  const ticks = [tick(0.24, 8), tick(0.5, 11.5), tick(0.76, 8)].join("");
  if (mono)
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}"><defs><mask id="t"><rect width="${s}" height="${s}" fill="#fff"/><path d="${ticks}" stroke="#000" stroke-width="${3.6 * scale}" stroke-linecap="round"/></mask></defs><rect x="${x}" y="${y}" width="${rodW}" height="${rodH}" rx="${3.6 * scale}" fill="#fff" mask="url(#t)"/></svg>\n`;
  const bg = bleed ? `<rect width="${s}" height="${s}" fill="${C.spruce}"/>` : `<rect width="${s}" height="${s}" rx="14" fill="${C.spruce}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}">${bg}<rect x="${x}" y="${y}" width="${rodW}" height="${rodH}" rx="${3.6 * scale}" fill="${C.spruceInk}"/><path d="${ticks}" stroke="${C.spruce}" stroke-width="${3.6 * scale}" stroke-linecap="round"/></svg>\n`;
};

/* ── Fonts for the wordmark (satori only falls back between differently named fonts, hence "…Ext" for the latin-ext subset) and the OG fallback (static @fontsource files: latin + latin-ext for ă ș ț â î) ── */
const font = (pkg, file) => readFile(out(`node_modules/@fontsource/${pkg}/files/${file}`));
const fonts = [
  { name: "Bricolage", data: await font("bricolage-grotesque", "bricolage-grotesque-latin-600-normal.woff"), weight: 600, style: "normal" },
  { name: "BricolageExt", data: await font("bricolage-grotesque", "bricolage-grotesque-latin-ext-600-normal.woff"), weight: 600, style: "normal" },
  { name: "Bricolage", data: await font("bricolage-grotesque", "bricolage-grotesque-latin-700-normal.woff"), weight: 700, style: "normal" },
  { name: "BricolageExt", data: await font("bricolage-grotesque", "bricolage-grotesque-latin-ext-700-normal.woff"), weight: 700, style: "normal" },
  { name: "Hanken", data: await font("hanken-grotesk", "hanken-grotesk-latin-400-normal.woff"), weight: 400, style: "normal" },
  { name: "HankenExt", data: await font("hanken-grotesk", "hanken-grotesk-latin-ext-400-normal.woff"), weight: 400, style: "normal" },
  { name: "Hanken", data: await font("hanken-grotesk", "hanken-grotesk-latin-500-normal.woff"), weight: 500, style: "normal" },
  { name: "HankenExt", data: await font("hanken-grotesk", "hanken-grotesk-latin-ext-500-normal.woff"), weight: 500, style: "normal" },
];

/** Minimal hyperscript for satori (no JSX in .mjs). */
const h = (type, props, ...children) => ({ type, props: { ...props, children: children.length <= 1 ? children[0] : children } });
const dataUri = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

/** Wordmark logo as an SVG with the text converted to outlines (renders the same everywhere, ș included). */
async function logoSvg({ textColor, rod, ticks, mono }) {
  const height = 120;
  const node = (width) =>
    h(
      "div",
      { style: { display: "flex", alignItems: "center", width, height, gap: 22 } },
      h("img", { src: dataUri(mono ? markMonoSvg(rod) : markSvg(rod, ticks)), width: 104, height: 104, style: { marginLeft: -10 } }),
      h(
        "div",
        { style: { fontFamily: "Bricolage, BricolageExt", fontWeight: 600, fontSize: 92, letterSpacing: -1.8, color: textColor, lineHeight: 1 } },
        "Răzeș",
      ),
    );
  // pass 1: generous canvas, measure the inked width; pass 2: exact width
  const wide = await satori(node(800), { width: 800, height, fonts });
  const { info } = await sharp(Buffer.from(wide)).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true });
  const width = Math.ceil(info.width + Math.abs(info.trimOffsetLeft ?? 0) + 8);
  return satori(node(width), { width, height, fonts });
}

const png = (svg, w, h2) =>
  sharp(Buffer.from(svg), { density: 600 })
    .resize(w, h2 ?? w, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9 })
    .toBuffer();

/** ICO container with embedded PNG images (supported by every current browser and Windows). */
function ico(pngs) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  let offset = 6 + 16 * pngs.length;
  const dir = pngs.map(({ size, data }) => {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0);
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt8(0, 2);
    e.writeUInt8(0, 3);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    return e;
  });
  return Buffer.concat([header, ...dir, ...pngs.map((p) => p.data)]);
}

/** Static Open Graph fallback (1200×630), same composition as src/lib/og.tsx. Absolute layout: satori sizes the root as a content box. */
async function ogPng() {
  const abs = (style) => ({ display: "flex", position: "absolute", ...style });
  const node = h(
    "div",
    { style: { display: "flex", position: "relative", width: 1200, height: 630, background: C.canvas } },
    h("div", { style: abs({ left: 0, top: 0, width: 1200, height: 14, background: C.spruce }) }),
    h(
      "div",
      { style: abs({ left: 80, top: 64, alignItems: "center", gap: 16 }) },
      h("img", { src: dataUri(markSvg()), width: 64, height: 64 }),
      h("span", { style: { fontFamily: "Bricolage, BricolageExt", fontWeight: 600, fontSize: 44, color: C.ink, letterSpacing: -1 } }, "Răzeș"),
    ),
    h(
      "div",
      { style: abs({ left: 80, top: 176, width: 1040, flexDirection: "column", gap: 20 }) },
      h(
        "div",
        { style: { fontFamily: "Bricolage, BricolageExt", fontWeight: 700, fontSize: 66, lineHeight: 1.05, color: C.ink, letterSpacing: -2 } },
        "Registrul obștii, la zi și fără certuri",
      ),
      h(
        "div",
        { style: { fontFamily: "Hanken, HankenExt", fontWeight: 500, fontSize: 28, lineHeight: 1.3, color: C.inkSoft, maxWidth: 960 } },
        "Membri și cote, moșteniri cu actul lor, adunări cu cvorum, împărțirea lemnelor. Pentru obști și composesorate.",
      ),
    ),
    h(
      "div",
      { style: abs({ left: 80, top: 506, width: 1040, flexDirection: "column", gap: 10 }) },
      h(
        "div",
        { style: { display: "flex", position: "relative", width: 1040, height: 40, borderRadius: 6, background: C.wood, overflow: "hidden" } },
        h("div", { style: { width: 666, height: 40, background: C.spruce } }),
        h("div", { style: abs({ left: 530, top: 0, width: 4, height: 40, background: C.ink }) }),
      ),
      h(
        "div",
        { style: { display: "flex", justifyContent: "space-between", fontFamily: "Hanken, HankenExt", fontSize: 22, color: C.inkSoft } },
        h("span", {}, "Cvorum 64,2 %"),
        h("span", {}, "prag 51 %"),
      ),
    ),
  );
  const svg = await satori(node, { width: 1200, height: 630, fonts });
  return sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
}

async function write(path, data) {
  await mkdir(dirname(out(path)), { recursive: true });
  await writeFile(out(path), data);
  console.log("  ", path);
}

console.log("Brand assets:");
// Marks
await write("public/brand/razes-mark.svg", markSvg());
await write("public/brand/razes-mark-mono.svg", markMonoSvg());
await write("public/brand/razes-mark-white.svg", markMonoSvg("#ffffff"));
await write("public/brand/razes-mark-512.png", await png(markSvg(), 512));
await write("public/brand/razes-mark-1024.png", await png(markSvg(), 1024));
// Logos (outlined text)
const logo = await logoSvg({ textColor: C.ink, rod: C.spruce, ticks: C.spruceInk });
const logoWhite = await logoSvg({ textColor: "#ffffff", rod: "#ffffff", mono: true });
await write("public/brand/razes-logo.svg", logo);
await write("public/brand/razes-logo-white.svg", logoWhite);
const logoAspect = (svg) => {
  const m = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg) ?? /width="([\d.]+)" height="([\d.]+)"/.exec(svg);
  return m ? Number(m[2]) / Number(m[1]) : 0.3;
};
await write("public/brand/razes-logo-1200.png", await png(logo, 1200, Math.round(1200 * logoAspect(logo))));
await write("public/brand/razes-logo-white-1200.png", await png(logoWhite, 1200, Math.round(1200 * logoAspect(logoWhite))));
// App icons
await write("src/app/icon.svg", tileSvg());
await write("public/icons/icon.svg", tileSvg());
await write("src/app/apple-icon.png", await png(tileSvg({ bleed: true, scale: 0.86 }), 180));
await write("public/icons/icon-192.png", await png(tileSvg(), 192));
await write("public/icons/icon-512.png", await png(tileSvg(), 512));
await write("public/icons/icon-maskable-512.png", await png(tileSvg({ bleed: true, scale: 0.72 }), 512));
await write("public/icons/icon-monochrome-512.png", await png(tileSvg({ mono: true }), 512));
await write("src/app/favicon.ico", ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await png(tileSvg(), size) })))));
// Social
await write("public/og/razes-og.png", await ogPng());
console.log("Done.");
