// Loads a Răzeș backup (razes-backup-….jsonl.gz from the backup folder) into an EMPTY Răzeș database.
//
//   1. Stop Răzeș.
//   2. Move the old data folder aside (or point DATABASE_URL at a new, empty database).
//   3. pnpm restore-backup "C:\Users\…\Documente\Răzeș\Backup\razes-backup-2027-01-15-03-00.jsonl.gz"
//      (in the packaged app: node scripts/restore-backup.mjs "…")
//   4. Start Răzeș: everything is back as it was at the time of the backup.
//
// Same database settings as the app: DATABASE_URL, or the built-in database in RAZES_DATA_DIR (default ./.data).
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";

function loadEnv() {
  for (const f of [".env.local", ".env"]) {
    if (!existsSync(f)) continue;
    for (const line of readFileSync(f, "utf8").split(/\r?\n/)) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
      if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

// Opens the database and creates the tables when it is new (the same migrations the app runs at start).
async function connect(url) {
  const migrations = path.resolve("drizzle");
  if (url.startsWith("pglite://")) {
    const { PGlite } = await import("@electric-sql/pglite");
    const dir = path.resolve(url.slice("pglite://".length));
    mkdirSync(path.dirname(dir), { recursive: true });
    const db = new PGlite(dir);
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    await migrate(drizzle(db), { migrationsFolder: migrations });
    return { query: async (sql, params) => (await db.query(sql, params)).rows, exec: (sql) => db.exec(sql), close: () => db.close() };
  }
  const { default: postgres } = await import("postgres");
  const sql = postgres(url, { max: 1 });
  const { drizzle } = await import("drizzle-orm/postgres-js");
  const { migrate } = await import("drizzle-orm/postgres-js/migrator");
  await migrate(drizzle(sql), { migrationsFolder: migrations });
  return { query: (q, params) => sql.unsafe(q, params), exec: (q) => sql.unsafe(q), close: () => sql.end() };
}

const file = process.argv[2];
if (!file || !existsSync(file)) {
  console.error('Folosire: pnpm restore-backup "<calea către razes-backup-….jsonl.gz>"');
  process.exit(1);
}
loadEnv();
const lines = gunzipSync(readFileSync(file)).toString("utf8").split("\n").filter(Boolean);
const header = JSON.parse(lines[0]);
if (header.format !== "razes-backup-v1") {
  console.error("Fișierul nu este un backup Răzeș.");
  process.exit(1);
}
const db = await connect(process.env.DATABASE_URL || `pglite://${path.join(process.env.RAZES_DATA_DIR || ".data", "pglite")}`);
try {
  const [{ n }] = await db.query(`select count(*)::int as n from "user"`);
  if (n > 0) {
    console.error("Baza de date nu este goală (are deja conturi). Restaurarea se face doar într-o bază nouă; vedeți pașii din capul fișierului.");
    process.exitCode = 1;
  } else {
    await db.exec("BEGIN; SET session_replication_role = replica;");
    let rows = 0;
    for (const line of lines.slice(1)) {
      const { t, r } = JSON.parse(line);
      const cols = Object.keys(r);
      const values = cols.map((c) => {
        const v = r[c];
        if (v && typeof v === "object" && "$base64" in v) return Buffer.from(v.$base64, "base64");
        if (v && typeof v === "object") return JSON.stringify(v);
        return v;
      });
      await db.query(`insert into "${t}" (${cols.map((c) => `"${c}"`).join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")})`, values);
      rows++;
    }
    await db.exec("SET session_replication_role = DEFAULT; COMMIT;");
    console.log(`Restaurat backup-ul din ${header.createdAt}: ${rows} rânduri în ${header.tables.length} tabele.`);
  }
} catch (e) {
  await db.exec("ROLLBACK;").catch(() => {});
  console.error("Restaurarea nu a reușit; baza a rămas cum era.", e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await db.close();
}
