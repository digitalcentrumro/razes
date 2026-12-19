"use server";
import { and, asc, eq, isNull } from "drizzle-orm";
import { db, schema } from "../db";
import { orgContext } from "../session";

export async function paletteMembersAction() {
  const ctx = await orgContext();
  if (!ctx) return [];
  return db
    .select({ id: schema.commoner.id, fullName: schema.commoner.fullName, registryNo: schema.commoner.registryNo, locality: schema.commoner.locality })
    .from(schema.commoner)
    .where(and(eq(schema.commoner.organizationId, ctx.orgId), isNull(schema.commoner.deletedAt)))
    .orderBy(asc(schema.commoner.registryNo))
    .limit(5000);
}
