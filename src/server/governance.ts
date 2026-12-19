import "server-only";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { itemOutcomes, type Presence } from "@/lib/domain/assembly";
import { followStatusOf, isCurrent, mandateState, roleRank } from "@/lib/domain/governance";
import { db, schema } from "./db";

const { boardMandate, assembly, assemblyRoll, agendaItem, vote } = schema;

/* ───────────── mandates ───────────── */

export type Mandate = Awaited<ReturnType<typeof listMandates>>[number];

/** Every mandate of the commons, leadership order (president first), newest term first within a role. */
export async function listMandates(orgId: string) {
  const rows = await db
    .select({
      id: boardMandate.id,
      role: boardMandate.role,
      roleTitle: boardMandate.roleTitle,
      personName: boardMandate.personName,
      commonerId: boardMandate.commonerId,
      startDate: boardMandate.startDate,
      endDate: boardMandate.endDate,
      electedBy: boardMandate.electedBy,
      endedOn: boardMandate.endedOn,
      endReason: boardMandate.endReason,
      registryNo: schema.commoner.registryNo,
    })
    .from(boardMandate)
    .leftJoin(schema.commoner, eq(schema.commoner.id, boardMandate.commonerId))
    .where(eq(boardMandate.organizationId, orgId))
    .orderBy(desc(boardMandate.startDate), asc(boardMandate.personName));
  return rows.sort((a, b) => roleRank(a.role) - roleRank(b.role));
}

/** The president in office on `today`, for the signature line of the convocation (null when none is recorded). */
export async function currentPresident(orgId: string, today: string) {
  const rows = await db
    .select({ personName: boardMandate.personName, startDate: boardMandate.startDate, endDate: boardMandate.endDate, endedOn: boardMandate.endedOn })
    .from(boardMandate)
    .where(and(eq(boardMandate.organizationId, orgId), eq(boardMandate.role, "president")))
    .orderBy(desc(boardMandate.startDate));
  return rows.find((m) => isCurrent(mandateState(m, today)))?.personName ?? null;
}

/* ───────────── decisions ───────────── */

export type TrackedDecision = {
  id: string;
  position: number;
  title: string;
  status: "todo" | "in_progress" | "done";
  owner: string | null;
  due: string | null;
  note: string | null;
  updatedAt: Date | null;
};
export type DecisionGroup = { assembly: { id: string; title: string; heldAt: string }; decisions: TrackedDecision[] };

/**
 * The decisions adopted by the commons' closed assemblies, newest assembly first, each with its follow-up. Outcomes are
 * computed from the votes with the same rules as the printed minutes, so a reopened and re-closed assembly stays right.
 */
export async function listDecisions(orgId: string): Promise<DecisionGroup[]> {
  const closed = await db
    .select({
      id: assembly.id,
      title: assembly.title,
      heldAt: assembly.heldAt,
      votingMode: assembly.votingMode,
      quorumBasis: assembly.quorumBasis,
      quorumPct: assembly.quorumPct,
    })
    .from(assembly)
    .where(and(eq(assembly.organizationId, orgId), eq(assembly.status, "closed"), isNull(assembly.deletedAt)))
    .orderBy(desc(assembly.heldAt));
  if (!closed.length) return [];
  const ids = closed.map((a) => a.id);
  const [roll, items] = await Promise.all([
    db
      .select({
        assemblyId: assemblyRoll.assemblyId,
        commonerId: assemblyRoll.commonerId,
        sharesUnits: assemblyRoll.sharesUnits,
        presence: assemblyRoll.presence,
      })
      .from(assemblyRoll)
      .where(and(eq(assemblyRoll.organizationId, orgId), inArray(assemblyRoll.assemblyId, ids))),
    db
      .select()
      .from(agendaItem)
      .where(and(eq(agendaItem.organizationId, orgId), inArray(agendaItem.assemblyId, ids)))
      .orderBy(asc(agendaItem.position)),
  ]);
  const votes = items.length
    ? await db
        .select({ agendaItemId: vote.agendaItemId, commonerId: vote.commonerId, choice: vote.choice })
        .from(vote)
        .where(
          and(
            eq(vote.organizationId, orgId),
            inArray(
              vote.agendaItemId,
              items.map((i) => i.id),
            ),
          ),
        )
    : [];
  return closed
    .map((a) => {
      const own = items.filter((i) => i.assemblyId === a.id);
      const ownIds = new Set(own.map((i) => i.id));
      const outcomes = itemOutcomes({
        roll: roll.filter((r) => r.assemblyId === a.id).map((r) => ({ ...r, presence: r.presence as Presence })),
        items: own,
        votes: votes.filter((v) => ownIds.has(v.agendaItemId)),
        votingMode: a.votingMode,
        quorumBasis: a.quorumBasis,
        quorumPct: a.quorumPct,
      });
      return {
        assembly: { id: a.id, title: a.title, heldAt: a.heldAt },
        decisions: own
          .filter((i) => outcomes.get(i.id) === "adopted")
          .map((i) => ({
            id: i.id,
            position: i.position,
            title: i.title,
            status: followStatusOf(i.followStatus),
            owner: i.followOwner,
            due: i.followDue,
            note: i.followNote,
            updatedAt: i.followUpdatedAt,
          })),
      };
    })
    .filter((g) => g.decisions.length > 0);
}

/** Adopted decisions not yet carried out (for the dashboard and the assemblies page). */
export async function openDecisionCount(orgId: string) {
  return (await listDecisions(orgId)).reduce((n, g) => n + g.decisions.filter((d) => d.status !== "done").length, 0);
}
