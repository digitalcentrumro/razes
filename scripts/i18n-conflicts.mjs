// Lists keys translated differently in two src/i18n/hu/*.ts files (the later spread in hu/index.ts wins).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dir = new URL("../src/i18n/hu/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const entry = /^\s*(?:("(?:[^"\\]|\\.)*")|([\p{L}_$][\p{L}\p{N}_$]*))\s*:\s*\n?\s*("(?:[^"\\]|\\.)*")/gmu;
const seen = new Map();
let n = 0;
for (const f of readdirSync(dir).filter((f) => f !== "index.ts")) {
  for (const m of readFileSync(join(dir, f), "utf8").matchAll(entry)) {
    const k = m[1] ? JSON.parse(m[1]) : m[2];
    const v = JSON.parse(m[3]);
    const prev = seen.get(k);
    if (prev && prev.v !== v) {
      n++;
      console.log(`${JSON.stringify(k)}\n   ${prev.f}: ${JSON.stringify(prev.v)}\n   ${f}: ${JSON.stringify(v)}`);
    }
    if (!prev) seen.set(k, { f, v });
  }
}
console.log(`${n} traduceri diferite pentru aceeași cheie`);
