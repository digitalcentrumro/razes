import "server-only";
import { and, asc, eq, gt, inArray, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "./db";

/**
 * Invitations still waiting for this email address (case-insensitive, not expired), oldest first, with the commons
 * and the inviter's name. Used so an invited person never lands in the "create your commons" onboarding.
 */
export async function pendingInvitationsFor(email: string) {
  return db
    .select({
      id: schema.invitation.id,
      organizationId: schema.invitation.organizationId,
      orgName: schema.organization.name,
      inviter: schema.user.name,
      inviterId: schema.invitation.inviterId,
      role: schema.invitation.role,
    })
    .from(schema.invitation)
    .innerJoin(schema.organization, eq(schema.organization.id, schema.invitation.organizationId))
    .innerJoin(schema.user, eq(schema.user.id, schema.invitation.inviterId))
    .where(
      and(
        sql`lower(${schema.invitation.email}) = ${email.trim().toLowerCase()}`,
        eq(schema.invitation.status, "pending"),
        gt(schema.invitation.expiresAt, new Date()),
      ),
    )
    .orderBy(asc(schema.invitation.createdAt));
}

/** Does this user belong to any commons yet? */
export async function hasMembership(userId: string) {
  const [r] = await db.select({ id: schema.member.id }).from(schema.member).where(eq(schema.member.userId, userId)).limit(1);
  return !!r;
}

/**
 * Someone invited by email who signs up (or signs in) without a commons of their own goes to the invitation, not to
 * the "create your commons" onboarding. `?fara-invitatie=1` lets them create their own commons anyway.
 */
export async function invitationFirst(user: { id: string; email: string }, optOut: string | undefined) {
  if (optOut === "1" || (await hasMembership(user.id))) return;
  const [inv] = await pendingInvitationsFor(user.email);
  if (inv) redirect(`/invitatie/${inv.id}`);
}

/**
 * After invitations are accepted: the function the inviter wrote (Contabil, Cenzor…) goes onto the new memberships.
 * Never overwrites a function the person already has in that commons.
 */
export async function applyInvitedTitles(userId: string, email: string) {
  await db.execute(sql`update member m set job_title = i.job_title from invitation i
    where m.user_id = ${userId} and m.organization_id = i.organization_id and lower(i.email) = ${email.trim().toLowerCase()}
      and i.status = 'accepted' and i.job_title is not null and m.job_title is null`);
}

/** Commons where the signed-in user can invite (owner or admin, not demo), for the "Echipă" checklist. */
export async function inviteTargets(userId: string) {
  return db
    .select({ id: schema.member.organizationId, name: schema.organization.name })
    .from(schema.member)
    .innerJoin(schema.organization, eq(schema.organization.id, schema.member.organizationId))
    .leftJoin(schema.commonsProfile, eq(schema.commonsProfile.organizationId, schema.member.organizationId))
    .where(
      and(eq(schema.member.userId, userId), inArray(schema.member.role, ["owner", "admin"]), sql`coalesce(${schema.commonsProfile.isDemo}, false) = false`),
    )
    .orderBy(schema.organization.name);
}
