import "server-only";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { attendance, byLocality, dividendsByYear, type MoneyAllocation, missingData, successionsToRecord } from "@/lib/reports";
import { db, schema } from "./db";
import { getProfile, listAssemblies, listCommoners, listDistributions } from "./repo";

const { assemblyRoll, allocation, distribution } = schema;

/** The last closed assemblies the attendance report looks at. */
export const ATTENDANCE_LAST = 5;

/** Approved money distributions, one line per member and distribution, with the year the distribution was made. */
export async function moneyAllocations(orgId: string): Promise<MoneyAllocation[]> {
  const rows = await db
    .select({
      year: sql<number>`extract(year from ${distribution.createdAt})`.mapWith(Number),
      distributionId: allocation.distributionId,
      commonerId: allocation.commonerId,
      amount: allocation.amount,
      tax: allocation.tax,
      net: allocation.net,
    })
    .from(allocation)
    .innerJoin(distribution, eq(distribution.id, allocation.distributionId))
    .where(and(eq(allocation.organizationId, orgId), eq(distribution.kind, "money"), eq(distribution.status, "final"), isNull(distribution.deletedAt)));
  return rows.map((r) => ({ ...r, amount: Number(r.amount), tax: Number(r.tax), net: Number(r.net) }));
}

/** Everything the Rapoarte page shows, for one commons (members removed from the register are left out). */
export async function reportData(orgId: string) {
  const [members, assemblies, distributions, profile, money] = await Promise.all([
    listCommoners(orgId),
    listAssemblies(orgId),
    listDistributions(orgId),
    getProfile(orgId),
    moneyAllocations(orgId),
  ]);
  const closed = assemblies
    .filter((a) => a.status === "closed")
    .slice(0, ATTENDANCE_LAST)
    .map((a) => ({ id: a.id, title: a.title, heldAt: String(a.heldAt) }));
  const roll = closed.length
    ? await db
        .select({ assemblyId: assemblyRoll.assemblyId, commonerId: assemblyRoll.commonerId, presence: assemblyRoll.presence })
        .from(assemblyRoll)
        .where(
          and(
            eq(assemblyRoll.organizationId, orgId),
            inArray(
              assemblyRoll.assemblyId,
              closed.map((a) => a.id),
            ),
          ),
        )
    : [];
  return {
    profile,
    members,
    localities: byLocality(members),
    successions: successionsToRecord(members),
    missing: missingData(members),
    attendance: attendance(members, closed, roll, ATTENDANCE_LAST),
    undelivered: distributions.filter((d) => d.status === "final" && d.delivered < d.recipients),
    dividends: dividendsByYear(money),
    money,
  };
}
