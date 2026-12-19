import "server-only";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, schema } from "./db";
import { audit, DomainError, getProfile } from "./repo";

/**
 * Deleting a commons or an account. Nothing is erased at once: everything waits 30 days, during which the owner can
 * cancel and take the data with them; then the deletion job purges it (jobs/deletion.ts). The app shows the date on
 * every screen of the commons; nothing is sent by email.
 */
export const DELETION_GRACE_DAYS = 30;
const graceEnd = (now: Date) => new Date(now.getTime() + DELETION_GRACE_DAYS * 86_400_000);

/** Who scheduled it. */
type By = { userId: string; name: string };

/** Schedules a commons' deletion in 30 days. An already scheduled date is kept. */
export async function scheduleCommonsDeletion(orgId: string, by: By) {
  const profile = await getProfile(orgId);
  if (!profile) throw new DomainError("Obștea nu există.");
  if (profile.isDemo) throw new DomainError("Obștea demo nu se poate șterge.");
  if (profile.deletionScheduledAt) return profile.deletionScheduledAt;
  const when = graceEnd(new Date());
  await db
    .update(schema.commonsProfile)
    .set({ deletionScheduledAt: when, deletionRequestedBy: by.userId })
    .where(eq(schema.commonsProfile.organizationId, orgId));
  await audit(db, orgId, by.userId, "schedule_delete", "organization", orgId, { until: when.toISOString() });
  return when;
}

/** The deletion is called off: everything comes back exactly as it was. */
export async function cancelCommonsDeletion(orgId: string, actorId: string) {
  const profile = await getProfile(orgId);
  if (!profile?.deletionScheduledAt) return false;
  await db.update(schema.commonsProfile).set({ deletionScheduledAt: null, deletionRequestedBy: null }).where(eq(schema.commonsProfile.organizationId, orgId));
  await audit(db, orgId, actorId, "cancel_delete", "organization", orgId);
  return true;
}

/**
 * What deleting this account takes with it, or why it cannot be deleted yet: the commons only this person uses go
 * with it; a commons others use needs another owner first.
 */
export async function accountDeletionPlan(userId: string) {
  const memberships = await db.select().from(schema.member).where(eq(schema.member.userId, userId));
  const commons: string[] = [];
  for (const m of memberships) {
    const others = await db
      .select({ role: schema.member.role })
      .from(schema.member)
      .where(and(eq(schema.member.organizationId, m.organizationId), sql`${schema.member.userId} <> ${userId}`));
    if (others.length === 0) commons.push(m.organizationId);
    else if (m.role === "owner" && !others.some((o) => o.role === "owner")) {
      const [org] = await db.select({ name: schema.organization.name }).from(schema.organization).where(eq(schema.organization.id, m.organizationId));
      throw new DomainError(
        "Ești singurul proprietar al obștii „{name}”, iar alți colegi o folosesc. Înainte să ștergi contul, fă-l pe unul dintre ei proprietar (Setări → Echipă) sau șterge obștea (Setări → Date și cont).",
        { name: org?.name ?? "" },
      );
    }
  }
  return { commons };
}

/**
 * Schedules an account's deletion in 30 days with the commons only it uses and signs it out everywhere. Signing in
 * again within the 30 days lands on /app/cont-sters, where it can be cancelled and the data downloaded.
 */
export async function scheduleAccountDeletion(userId: string, by: By) {
  const [u] = await db.select().from(schema.user).where(eq(schema.user.id, userId));
  if (!u) throw new DomainError("Contul nu există.");
  if (u.deletionScheduledAt) return u.deletionScheduledAt;
  const plan = await accountDeletionPlan(userId);
  const when = graceEnd(new Date());
  await db.transaction(async (tx) => {
    // The commons only this person uses are scheduled with the account (same date, so cancelling restores exactly these).
    if (plan.commons.length)
      await tx
        .update(schema.commonsProfile)
        .set({ deletionScheduledAt: when, deletionRequestedBy: userId })
        .where(and(inArray(schema.commonsProfile.organizationId, plan.commons), isNull(schema.commonsProfile.deletionScheduledAt)));
    await tx.update(schema.user).set({ deletionScheduledAt: when }).where(eq(schema.user.id, userId));
    await tx.delete(schema.session).where(eq(schema.session.userId, userId));
  });
  for (const orgId of plan.commons) await audit(db, orgId, by.userId, "schedule_delete", "organization", orgId, { until: when.toISOString(), account: true });
  return when;
}

/** Back as it was: the account and the commons scheduled with it (same date). */
export async function cancelAccountDeletion(userId: string) {
  const [u] = await db.select({ when: schema.user.deletionScheduledAt }).from(schema.user).where(eq(schema.user.id, userId));
  if (!u?.when) return false;
  const when = u.when;
  await db.transaction(async (tx) => {
    await tx
      .update(schema.commonsProfile)
      .set({ deletionScheduledAt: null, deletionRequestedBy: null })
      .where(and(eq(schema.commonsProfile.deletionRequestedBy, userId), eq(schema.commonsProfile.deletionScheduledAt, when)));
    await tx.update(schema.user).set({ deletionScheduledAt: null }).where(eq(schema.user.id, userId));
  });
  return true;
}
