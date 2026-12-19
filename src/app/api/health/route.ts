import { sql } from "drizzle-orm";
import { db, dbKind } from "@/server/db";
import { version } from "../../../../package.json";

export const dynamic = "force-dynamic";

/** For the Windows launcher, Docker and hosting health checks: is the database answering, which version runs. */
export async function GET() {
  let ok = true;
  try {
    await db.execute(sql`select 1`);
  } catch {
    ok = false;
  }
  return Response.json({ status: ok ? "ok" : "degraded", db: ok ? dbKind : "down", version }, { status: ok ? 200 : 503 });
}
