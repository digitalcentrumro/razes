// Verifies every t("…") / plural keys used in src/ has a Hungarian translation in src/i18n/hu/*.ts.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../src/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const files = [];
(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(tsx?|ts)$/.test(f) && !p.includes(join("i18n", "hu"))) files.push(p);
  }
})(root);

const huKeys = new Set();
const huDir = join(root, "i18n", "hu");
for (const f of readdirSync(huDir)) {
  const huSrc = readFileSync(join(huDir, f), "utf8");
  // Keys may be quoted ("Mutații nouă":) or bare identifiers (Panou:) once Biome formats the file.
  for (const m of huSrc.matchAll(/^\s*(?:("(?:[^"\\]|\\.)*")|([\p{L}_$][\p{L}\p{N}_$]*))\s*:/gmu)) {
    const k = m[1] ? JSON.parse(m[1]) : m[2];
    huKeys.add(k);
  }
}
// The same key may appear in several area files; it must have the same translation everywhere.
const out = execFileSync(process.execPath, [new URL("./i18n-conflicts.mjs", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")], { encoding: "utf8" });
const conflicts = Number(/^(\d+) traduceri/m.exec(out)?.[1] ?? 0);
if (conflicts) console.error(out);

const used = new Map();
// t("…"), plural(n, "…", "…"), tk("…") — first string args of these helpers are keys
const callRe = /\b(?:t|tt|tk|key|DomainError|LimitError)\(\s*("(?:[^"\\]|\\.)*")/g;
const pluralRe = /\b(?:plural|pl)\([^)]*?,\s*("(?:[^"\\]|\\.)*")\s*,\s*("(?:[^"\\]|\\.)*")(?:\s*,\s*("(?:[^"\\]|\\.)*"))?/g;
const markRe = /\bi18nKey\(\s*("(?:[^"\\]|\\.)*")/g;
for (const f of files) {
  const src = readFileSync(f, "utf8");
  for (const m of src.matchAll(callRe)) used.set(JSON.parse(m[1]), f);
  for (const m of src.matchAll(markRe)) used.set(JSON.parse(m[1]), f);
  for (const m of src.matchAll(pluralRe)) for (const g of [m[1], m[2], m[3]]) if (g) used.set(JSON.parse(g), f);
}
const missing = [...used.entries()].filter(([k]) => !huKeys.has(k));
const unused = [...huKeys].filter((k) => !used.has(k));
if (missing.length) {
  console.error(`✗ ${missing.length} chei fără traducere maghiară:`);
  for (const [k, f] of missing) console.error(`  ${JSON.stringify(k)}  (${f.replace(root, "src/")})`);
}
console.log(`i18n: ${used.size} chei folosite, ${huKeys.size} traduse, ${unused.length} nefolosite`);
if (unused.length && process.argv.includes("--unused")) for (const k of unused) console.log(`  unused: ${JSON.stringify(k)}`);
process.exit(missing.length || conflicts ? 1 : 0);
