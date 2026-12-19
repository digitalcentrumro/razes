// Heuristic: finds visible text in .tsx that is not wrapped in t() — JSX text nodes and literal UI attributes.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../src/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const only = process.argv.slice(2);
const files = [];
(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) {
      if (!p.includes(join("components", "ui"))) walk(p);
    } else if (f.endsWith(".tsx")) files.push(p);
  }
})(root);
const text = />\s*([^<>{}\n]*[A-Za-zĂÎȘȚÂăîșțâ]{2,}[^<>{}\n]*)\s*</g;
const attr = /\b(placeholder|aria-label|title|label|alt|description)="([^"]*[A-Za-zăîșțâ]{3,}[^"]*)"/g;
let n = 0;
for (const f of files) {
  const rel = f.replace(root, "");
  if (only.length && !only.some((o) => rel.includes(o))) continue;
  const lines = readFileSync(f, "utf8").split("\n");
  lines.forEach((line, i) => {
    if (/^\s*(\/\/|\*|import )/.test(line)) return;
    for (const m of line.matchAll(text)) {
      const s = m[1].trim();
      if (!s || /^(&[a-z]+;|[·—–/|:.,()%+−→]+)$/.test(s) || /=>|&&|\?\s|className|\bconst\b/.test(s)) continue;
      console.log(`${rel}:${i + 1}  ${s}`);
      n++;
    }
    for (const m of line.matchAll(attr)) {
      console.log(`${rel}:${i + 1}  ${m[1]}="${m[2]}"`);
      n++;
    }
  });
}
console.log(`${n} posibile texte netraduse`);
