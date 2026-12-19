import "server-only";
import { gzipSync } from "node:zlib";
import { sql } from "drizzle-orm";
import { db } from "../db";

/** Postgres returns the rows themselves, the built-in database (PGlite) an object that holds them. */
function rowsOf<T>(r: unknown): T[] {
  return (Array.isArray(r) ? r : ((r as { rows?: T[] }).rows ?? [])) as T[];
}

/** Every public table as JSON lines: a header line, then {"t": table, "r": row} per row. */
export async function dump(): Promise<Buffer> {
  const tables = rowsOf<{ table_name: string }>(
    await db.execute(sql`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`),
  );
  const lines: string[] = [JSON.stringify({ format: "razes-backup-v1", createdAt: new Date().toISOString(), tables: tables.map((x) => x.table_name) })];
  for (const { table_name } of tables) {
    const rows = rowsOf<Record<string, unknown>>(await db.execute(sql.raw(`select * from "${table_name.replace(/"/g, '""')}"`)));
    // Binary columns (archive files) as base64, not as JSON arrays of numbers (four times larger).
    for (const r of rows)
      lines.push(
        JSON.stringify({ t: table_name, r }, function (this: Record<string, unknown>, k, v) {
          // Buffer.toJSON runs before the replacer: look at the original value.
          const raw = this[k];
          return raw instanceof Uint8Array ? { $base64: Buffer.from(raw).toString("base64") } : v;
        }),
      );
  }
  return gzipSync(Buffer.from(`${lines.join("\n")}\n`, "utf8"), { level: 9 });
}
