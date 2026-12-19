import { and, eq, isNull, ne } from "drizzle-orm";
import { DeletionNotice } from "@/components/settings/delete-commons";
import { db, schema } from "@/server/db";
import { deletionScheduledAt, requireOrg } from "@/server/session";

/**
 * The pages of one commons (panel, register, assemblies…). While the open commons waits to be purged they show only
 * the notice that lets its owner cancel the deletion; the frame around them (commons menu, Setări, Contact, account)
 * stays, so the person can still restore it, open another commons or add a new one.
 */
export default async function CommonsPagesLayout({ children }: { children: React.ReactNode }) {
  const { user, orgId, role } = await requireOrg();
  const at = await deletionScheduledAt(orgId);
  if (!at) return children;
  const [[org], others] = await Promise.all([
    db.select({ name: schema.organization.name }).from(schema.organization).where(eq(schema.organization.id, orgId)),
    db
      .select({ id: schema.organization.id, name: schema.organization.name })
      .from(schema.member)
      .innerJoin(schema.organization, eq(schema.organization.id, schema.member.organizationId))
      .leftJoin(schema.commonsProfile, eq(schema.commonsProfile.organizationId, schema.member.organizationId))
      .where(and(eq(schema.member.userId, user.id), ne(schema.member.organizationId, orgId), isNull(schema.commonsProfile.deletionScheduledAt))),
  ]);
  return <DeletionNotice orgName={org?.name ?? ""} date={at.toISOString()} isOwner={role === "owner"} otherOrgs={others} />;
}
