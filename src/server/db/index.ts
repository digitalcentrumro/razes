import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { drizzle as drizzlePg } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL || `pglite://${path.join(process.env.RAZES_DATA_DIR || ".data", "pglite")}`;
// `next build` imports server modules in many parallel workers: they get a throwaway in-memory database, never the real one.
const building = process.env.NEXT_PHASE === "phase-production-build";

function create() {
  if (building) {
    const client = new PGlite();
    return { kind: "pglite" as const, db: drizzlePglite(client, { schema }), client };
  }
  // pglite://memory: nothing on disk (the public read-only demo).
  if (url === "pglite://memory") {
    const client = new PGlite();
    return { kind: "pglite" as const, db: drizzlePglite(client, { schema }), client };
  }
  if (url.startsWith("pglite://")) {
    const dir = path.resolve(url.slice("pglite://".length));
    mkdirSync(path.dirname(dir), { recursive: true });
    const client = new PGlite(dir);
    return { kind: "pglite" as const, db: drizzlePglite(client, { schema }), client };
  }
  const client = postgres(url, { prepare: false, max: 10, connect_timeout: 10 });
  return { kind: "postgres" as const, db: drizzlePg(client, { schema }), client };
}

type Holder = ReturnType<typeof create>;
const g = globalThis as unknown as { __razesDb?: Holder };
// PGlite is single-process: cache one instance per process (HMR-safe).
const holder: Holder = g.__razesDb ?? create();
g.__razesDb = holder;

export const db = holder.db as unknown as ReturnType<typeof drizzlePg<typeof schema>>;
export const dbKind = holder.kind;
export const dbHolder = holder;
export { schema };
