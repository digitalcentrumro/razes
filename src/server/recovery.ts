import "server-only";
import { and, count, eq, isNull } from "drizzle-orm";
import { db, schema } from "./db";

/** How many unused recovery codes a person has (Contul meu shows it; the setup asks for them once). */
export async function recoveryCodesLeft(userId: string) {
  const [r] = await db
    .select({ n: count() })
    .from(schema.recoveryCode)
    .where(and(eq(schema.recoveryCode.userId, userId), isNull(schema.recoveryCode.usedAt)));
  return r?.n ?? 0;
}
