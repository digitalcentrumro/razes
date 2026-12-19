// Windows icon (16–256 px, PNG entries) from the app icon, for Razes.exe, the shortcuts and the installer.
//   node packaging/windows/make-ico.mjs <out.ico>
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const out = process.argv[2] || "dist/windows/razes.ico";
const source = readFileSync("public/icons/icon.svg");
const sizes = [16, 24, 32, 48, 64, 128, 256];
const images = await Promise.all(sizes.map((s) => sharp(source, { density: 384 }).resize(s, s).png().toBuffer()));
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(images.length, 4);
const entries = [];
let offset = 6 + 16 * images.length;
images.forEach((img, i) => {
  const e = Buffer.alloc(16);
  const s = sizes[i] === 256 ? 0 : sizes[i];
  e.writeUInt8(s, 0);
  e.writeUInt8(s, 1);
  e.writeUInt16LE(1, 4);
  e.writeUInt16LE(32, 6);
  e.writeUInt32LE(img.length, 8);
  e.writeUInt32LE(offset, 12);
  offset += img.length;
  entries.push(e);
});
writeFileSync(out, Buffer.concat([header, ...entries, ...images]));
console.log(`${out}: ${sizes.join(", ")} px`);
