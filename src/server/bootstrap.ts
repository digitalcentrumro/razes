import "server-only";
import path from "node:path";
import { db, dbHolder } from "./db";
import { readonlyDemo } from "./demo-mode";

const g = globalThis as unknown as { __razesBoot?: Promise<void>; __razesDemo?: { credentials: { email: string; password: string } | null } };

/** How /demo signs a visitor in (set at start in read-only demo mode; never stored). */
g.__razesDemo ??= { credentials: null };
export const demoVisitor = g.__razesDemo;

async function migrateDb() {
  const folder = path.join(process.cwd(), "drizzle");
  if (dbHolder.kind === "pglite") {
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    // biome-ignore lint/suspicious/noExplicitAny: driver-specific db instance
    await migrate(dbHolder.db as any, { migrationsFolder: folder });
  } else if (process.env.AUTO_MIGRATE !== "false") {
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    // biome-ignore lint/suspicious/noExplicitAny: driver-specific db instance
    await migrate(dbHolder.db as any, { migrationsFolder: folder });
  }
}

export function bootstrap() {
  g.__razesBoot ??= (async () => {
    await migrateDb();
    if (readonlyDemo) {
      // The public demo: example commons in memory, a visitor that only reads; no jobs (nothing to back up or purge).
      const { seedReadonlyDemo } = await import("./seed/demo");
      demoVisitor.credentials = await seedReadonlyDemo();
      console.info("[razes] read-only demo loaded");
      return;
    }
    void db;
    const { scheduleJobs } = await import("./jobs");
    scheduleJobs();
    console.info(`[razes] ready (db=${dbHolder.kind})`);
  })().catch((e) => {
    g.__razesBoot = undefined;
    console.error("[razes] bootstrap failed", e);
    throw e;
  });
  return g.__razesBoot;
}
