import "server-only";
import { asc, eq, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth, isOrgMember } from "./auth";
import { db, schema } from "./db";

export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

export async function requireSession() {
  const s = await getSession();
  if (!s) redirect("/autentificare");
  // An account scheduled for deletion only sees the page that lets it cancel the deletion.
  if ((s.user as { deletionScheduledAt?: Date | null }).deletionScheduledAt) redirect("/app/cont-sters");
  // A temporary password from an administrator: the person chooses their own before anything else.
  if ((s.user as { passwordTemporary?: boolean | null }).passwordTemporary) redirect("/app/parola-noua");
  return s;
}

/** When the owner asked to delete the commons: the date it will be purged, else null. */
export const deletionScheduledAt = cache(async (orgId: string) => {
  const [p] = await db
    .select({ at: schema.commonsProfile.deletionScheduledAt })
    .from(schema.commonsProfile)
    .where(eq(schema.commonsProfile.organizationId, orgId))
    .limit(1);
  return p?.at ?? null;
});

/**
 * The commons a person can still open: every live one, plus the ones they own that wait to be purged (only the owner
 * can cancel the deletion; for the rest of the team the commons is gone). Live ones first, oldest first.
 */
export const openableCommons = cache(async (userId: string) => {
  const rows = await db
    .select({ orgId: schema.member.organizationId, role: schema.member.role, deletion: schema.commonsProfile.deletionScheduledAt })
    .from(schema.member)
    .leftJoin(schema.commonsProfile, eq(schema.commonsProfile.organizationId, schema.member.organizationId))
    .where(eq(schema.member.userId, userId))
    .orderBy(sql`${schema.commonsProfile.deletionScheduledAt} is not null`, asc(schema.member.createdAt));
  return rows.filter((r) => !r.deletion || r.role === "owner");
});

/**
 * Pages: the signed-in user and their active commons. A commons scheduled for deletion still resolves here, so the
 * (shell) layouts can show the restore / "no longer available" notice instead of the page. When the session points at
 * no commons, or at one the person left or that was purged, it moves to another one they can open; only someone with
 * none goes to /app/start.
 */
export async function requireOrg() {
  const s = await requireSession();
  let orgId = s.session.activeOrganizationId;
  let role = orgId ? await isOrgMember(s.user.id, orgId) : null;
  if (!orgId || !role) {
    const [next] = await openableCommons(s.user.id);
    if (!next) redirect("/app/start");
    await db.update(schema.session).set({ activeOrganizationId: next.orgId }).where(eq(schema.session.id, s.session.id));
    orgId = next.orgId;
    role = next.role;
  }
  return { user: s.user, session: { ...s.session, activeOrganizationId: orgId }, orgId, role };
}

/**
 * For server actions and API routes: never redirect, return null when unauthenticated, not a member, or when the
 * commons is scheduled for deletion (nothing can be changed or exported in the 30-day window; only the owner can
 * cancel the deletion, through cancelCommonsDeletionAction).
 */
export async function orgContext() {
  const s = await getSession();
  if (!s?.session.activeOrganizationId) return null;
  if ((s.user as { deletionScheduledAt?: Date | null }).deletionScheduledAt) return null;
  if ((s.user as { passwordTemporary?: boolean | null }).passwordTemporary) return null;
  const role = await isOrgMember(s.user.id, s.session.activeOrganizationId);
  if (!role) return null;
  if (await deletionScheduledAt(s.session.activeOrganizationId)) return null;
  return { user: s.user, orgId: s.session.activeOrganizationId, role };
}
