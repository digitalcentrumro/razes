#!/usr/bin/env node
// Decrypts an off-site Răzeș backup (.rzb) and writes it out. Never runs automatically.
//
//   BACKUP_ENCRYPTION_KEY=… node scripts/restore-offsite.mjs backup.rzb out.jsonl      → JSON lines (one row per line)
//   BACKUP_ENCRYPTION_KEY=… node scripts/restore-offsite.mjs backup.rzb out.sql --sql  → INSERT statements for psql
//
// File format "RZB1": magic(4) | salt(16) | iv(12) | AES-256-GCM ciphertext | tag(16); key = scrypt(passphrase, salt, 32).
// Same layout as src/server/backup/crypto.ts.
import { createDecipheriv, scryptSync } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const [input, output, flag] = process.argv.slice(2);
const passphrase = process.env.BACKUP_ENCRYPTION_KEY;
if (!input || !output || !passphrase) {
  console.error("Usage: BACKUP_ENCRYPTION_KEY=… node scripts/restore-offsite.mjs <backup.rzb> <out.jsonl|out.sql> [--sql]");
  process.exit(1);
}

const file = readFileSync(input);
if (file.subarray(0, 4).toString() !== "RZB1") {
  console.error("Not a Răzeș backup file (RZB1).");
  process.exit(1);
}
const salt = file.subarray(4, 20);
const iv = file.subarray(20, 32);
const tag = file.subarray(file.length - 16);
const decipher = createDecipheriv("aes-256-gcm", scryptSync(passphrase, salt, 32), iv);
decipher.setAuthTag(tag);
let plain;
try {
  plain = gunzipSync(Buffer.concat([decipher.update(file.subarray(32, file.length - 16)), decipher.final()])).toString("utf8");
} catch {
  console.error("Decryption failed: wrong BACKUP_ENCRYPTION_KEY or a damaged file.");
  process.exit(1);
}

const lines = plain.split("\n").filter(Boolean);
const header = JSON.parse(lines[0]);
if (flag !== "--sql") {
  writeFileSync(output, plain);
} else {
  const lit = (v) => {
    if (v === null || v === undefined) return "NULL";
    if (typeof v === "number" || typeof v === "bigint") return String(v);
    if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
    const s = typeof v === "object" ? JSON.stringify(v) : String(v);
    return `'${s.replace(/'/g, "''")}'`;
  };
  const out = [
    "-- Răzeș off-site backup restore. Run on an EMPTY database that already has the schema (start the app once so it migrates).",
    "BEGIN;",
    "SET session_replication_role = replica; -- skips foreign-key checks while loading (needs a superuser)",
  ];
  for (const line of lines.slice(1)) {
    const { t, r } = JSON.parse(line);
    const cols = Object.keys(r);
    out.push(`INSERT INTO "${t}" (${cols.map((c) => `"${c}"`).join(", ")}) VALUES (${cols.map((c) => lit(r[c])).join(", ")});`);
  }
  out.push("SET session_replication_role = DEFAULT;", "COMMIT;");
  writeFileSync(output, `${out.join("\n")}\n`);
}
console.log(`Backup from ${header.createdAt}: ${lines.length - 1} rows in ${header.tables.length} tables → ${output}`);
console.log('Next steps: see docs/DEPLOY.md → "Restaurare din copia off-site". Do not restore over a database that is in use.');
