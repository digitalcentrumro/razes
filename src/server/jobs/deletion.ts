import "server-only";
import { and, eq, isNotNull, lte } from "drizzle-orm";
import { db, schema } from "../db";
import { deleteOrgFiles } from "../file-store";

/**
 * Purges commons whose 30-day deletion window has passed. Deleting the organization row cascades to the profile,
 * register, mutations, assemblies, distributions, team, documents and audit log.
 * Idempotent: a purged commons no longer matches the query.
 */
export async function runDeletionJob(now: Date) {
  const due = await db
    .select({ id: schema.organization.id, name: schema.organization.name })
    .from(schema.commonsProfile)
    .innerJoin(schema.organization, eq(schema.organization.id, schema.commonsProfile.organizationId))
    .where(and(isNotNull(schema.commonsProfile.deletionScheduledAt), lte(schema.commonsProfile.deletionScheduledAt, now)));
  for (const org of due) {
    await db.delete(schema.organization).where(eq(schema.organization.id, org.id));
    await deleteOrgFiles(org.id);
    console.info(`[jobs] deletion: purged commons ${org.id} ("${org.name}")`);
  }
}

/**
 * Accounts whose 30-day deletion window has passed (deleteAccountAction). Runs after the commons purge above, which
 * already removed the commons scheduled with the account; deleting the user cascades to sessions, accounts and
 * memberships.
 */
export async function runAccountDeletionJob(now: Date) {
  const due = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(and(isNotNull(schema.user.deletionScheduledAt), lte(schema.user.deletionScheduledAt, now)));
  for (const u of due) {
    await db.delete(schema.user).where(eq(schema.user.id, u.id));
    console.info(`[jobs] deletion: purged account ${u.id}`);
  }
}
