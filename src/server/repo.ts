import "server-only";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { allocate, toHundredths } from "@/lib/domain/distribution";
import { EGAL_UNIT, isAdultOn, turns18In } from "@/lib/domain/egalitarian";
import { type Fraction, splitUnits } from "@/lib/domain/shares";
import { db, schema } from "./db";

const { commoner, mutation, shareEntry, commonsProfile, assembly, assemblyRoll, agendaItem, vote, distribution, allocation, auditLog } = schema;

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** User-facing error. `message` is a Romanian i18n key; `vars` fill its {placeholders}. */
export class DomainError extends Error {
  constructor(
    message: string,
    public vars?: Record<string, string | number>,
  ) {
    super(message);
  }
}

/* ───────────── profile ───────────── */

export async function getProfile(orgId: string) {
  const [p] = await db.select().from(commonsProfile).where(eq(commonsProfile.organizationId, orgId)).limit(1);
  return p ?? null;
}

export async function audit(
  tx: Tx | typeof db,
  orgId: string,
  actorId: string | null,
  action: string,
  entity: string,
  entityId?: string | null,
  data?: unknown,
) {
  await tx.insert(auditLog).values({ organizationId: orgId, actorId, action, entity, entityId: entityId ?? null, data: data ?? null });
}

export async function markOnboarding(orgId: string, step: string) {
  const [p] = await db.select({ o: schema.commonsProfile.onboarding }).from(schema.commonsProfile).where(eq(schema.commonsProfile.organizationId, orgId));
  if (!p || p.o[step]) return;
  await db
    .update(schema.commonsProfile)
    .set({ onboarding: { ...p.o, [step]: true } })
    .where(eq(schema.commonsProfile.organizationId, orgId));
}

/* ───────────── registry ───────────── */

// Explicitly qualified: drizzle may drop table prefixes in single-table selects, which breaks correlated subqueries.
const balanceExpr = sql<number>`coalesce((select sum(se.delta_units) from share_entry se where se.commoner_id = "commoner"."id"), 0)`.mapWith(Number);

export async function listCommoners(orgId: string, opts: { includeDeleted?: boolean } = {}) {
  return db
    .select({
      id: commoner.id,
      registryNo: commoner.registryNo,
      fullName: commoner.fullName,
      locality: commoner.locality,
      address: commoner.address,
      phone: commoner.phone,
      email: commoner.email,
      status: commoner.status,
      birthDate: commoner.birthDate,
      deathDate: commoner.deathDate,
      notes: commoner.notes,
      units: balanceExpr,
      deletedAt: commoner.deletedAt,
      voidedAt: commoner.voidedAt,
    })
    .from(commoner)
    .where(and(eq(commoner.organizationId, orgId), opts.includeDeleted ? undefined : isNull(commoner.deletedAt)))
    .orderBy(asc(commoner.registryNo));
}

export type CommonerRow = Awaited<ReturnType<typeof listCommoners>>[number];

export async function registryTotals(orgId: string) {
  const rows = await listCommoners(orgId);
  const totalUnits = rows.reduce((a, r) => a + r.units, 0);
  const holders = rows.filter((r) => r.units > 0);
  return {
    members: rows.length,
    holders: holders.length,
    totalUnits,
    deceasedWithShares: rows.filter((r) => r.status === "deceased" && r.units > 0).length,
    pendingSuccession: rows.filter((r) => r.status === "succession").length,
    suspended: rows.filter((r) => r.status === "suspended").length,
  };
}

/**
 * Several members with their history and distributions, in three queries whatever their number (statements printed in
 * batch). Same shape as getCommoner; members removed from the register are skipped.
 */
export async function getCommonersDetailed(orgId: string, ids: string[]) {
  const rows = await listCommoners(orgId, { includeDeleted: true });
  const total = rows.reduce((a, r) => a + (r.deletedAt ? 0 : r.units), 0);
  const wanted = new Set(ids);
  const picked = rows.filter((r) => wanted.has(r.id) && !r.deletedAt);
  if (!picked.length) return [];
  const pickedIds = picked.map((r) => r.id);
  const history = await db
    .select({
      commonerId: shareEntry.commonerId,
      entryId: shareEntry.id,
      delta: shareEntry.deltaUnits,
      mutationId: mutation.id,
      kind: mutation.kind,
      summary: mutation.summary,
      docType: mutation.docType,
      docNumber: mutation.docNumber,
      docDate: mutation.docDate,
      effectiveDate: mutation.effectiveDate,
      createdAt: mutation.createdAt,
      reversedById: mutation.reversedById,
    })
    .from(shareEntry)
    .innerJoin(mutation, eq(mutation.id, shareEntry.mutationId))
    .where(and(eq(shareEntry.organizationId, orgId), inArray(shareEntry.commonerId, pickedIds)))
    .orderBy(desc(mutation.createdAt));
  const allocations = await db
    .select({
      commonerId: allocation.commonerId,
      id: allocation.id,
      amount: allocation.amount,
      net: allocation.net,
      deliveredAt: allocation.deliveredAt,
      title: distribution.title,
      unit: distribution.unit,
      kind: distribution.kind,
      distributionId: distribution.id,
      createdAt: distribution.createdAt,
    })
    .from(allocation)
    .innerJoin(distribution, eq(distribution.id, allocation.distributionId))
    // Only approved distributions: a proposal is not yet owed to anyone (statements, member page, /m).
    .where(
      and(eq(allocation.organizationId, orgId), inArray(allocation.commonerId, pickedIds), eq(distribution.status, "final"), isNull(distribution.deletedAt)),
    )
    .orderBy(desc(distribution.createdAt));
  const group = <T extends { commonerId: string }>(xs: T[]) => {
    const m = new Map<string, T[]>();
    for (const x of xs) m.set(x.commonerId, [...(m.get(x.commonerId) ?? []), x]);
    return m;
  };
  const h = group(history);
  const al = group(allocations);
  return picked.map((c) => ({ ...c, history: h.get(c.id) ?? [], allocations: al.get(c.id) ?? [], totalUnits: total }));
}

export async function getCommoner(orgId: string, id: string) {
  const rows = await listCommoners(orgId, { includeDeleted: true });
  const c = rows.find((r) => r.id === id);
  if (!c) return null;
  const history = await db
    .select({
      entryId: shareEntry.id,
      delta: shareEntry.deltaUnits,
      mutationId: mutation.id,
      kind: mutation.kind,
      summary: mutation.summary,
      docType: mutation.docType,
      docNumber: mutation.docNumber,
      docDate: mutation.docDate,
      effectiveDate: mutation.effectiveDate,
      createdAt: mutation.createdAt,
      reversedById: mutation.reversedById,
    })
    .from(shareEntry)
    .innerJoin(mutation, eq(mutation.id, shareEntry.mutationId))
    .where(and(eq(shareEntry.organizationId, orgId), eq(shareEntry.commonerId, id)))
    .orderBy(desc(mutation.createdAt));
  const allocations = await db
    .select({
      id: allocation.id,
      amount: allocation.amount,
      net: allocation.net,
      deliveredAt: allocation.deliveredAt,
      title: distribution.title,
      unit: distribution.unit,
      kind: distribution.kind,
      distributionId: distribution.id,
      createdAt: distribution.createdAt,
    })
    .from(allocation)
    .innerJoin(distribution, eq(distribution.id, allocation.distributionId))
    // Only approved distributions: a proposal is not yet owed to anyone (statements, member page, /m).
    .where(and(eq(allocation.organizationId, orgId), eq(allocation.commonerId, id), eq(distribution.status, "final"), isNull(distribution.deletedAt)))
    .orderBy(desc(distribution.createdAt));
  const total = rows.reduce((a, r) => a + (r.deletedAt ? 0 : r.units), 0);
  return { ...c, history, allocations, totalUnits: total };
}

async function nextRegistryNo(tx: Tx, orgId: string) {
  const [r] = await tx
    .select({ max: sql<number>`coalesce(max(${commoner.registryNo}), 0)`.mapWith(Number) })
    .from(commoner)
    .where(eq(commoner.organizationId, orgId));
  return (r?.max ?? 0) + 1;
}

async function balanceOf(tx: Tx, orgId: string, commonerId: string) {
  const [r] = await tx
    .select({ s: sql<number>`coalesce(sum(${shareEntry.deltaUnits}), 0)`.mapWith(Number) })
    .from(shareEntry)
    .where(and(eq(shareEntry.organizationId, orgId), eq(shareEntry.commonerId, commonerId)));
  return r?.s ?? 0;
}

async function ownCommoner(tx: Tx, orgId: string, id: string) {
  const [c] = await tx
    .select()
    .from(commoner)
    .where(and(eq(commoner.organizationId, orgId), eq(commoner.id, id), isNull(commoner.deletedAt)))
    .limit(1);
  if (!c) throw new DomainError("Membrul nu există în această obște.");
  return c;
}

export type Doc = { docType?: string | null; docNumber?: string | null; docDate?: string | null; docIssuer?: string | null; notes?: string | null };

export type ImportRow = {
  registryNo?: number | null;
  fullName: string;
  locality?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  units: number;
  birthDate?: string | null;
  status?: "active" | "deceased" | "succession" | "suspended" | "minor";
};

export async function importCommoners(
  orgId: string,
  actorId: string | null,
  rows: ImportRow[],
  opts: {
    effectiveDate: string;
    doc?: Doc;
    summary?: string;
    /** Journal entry instead of the default "import" (the assisted import records who asked and that the team did it). */
    audit?: { action: string; data: Record<string, unknown> };
  },
  tx0?: Tx,
) {
  const run = async (tx: Tx) => {
    let next = await nextRegistryNo(tx, orgId);
    const [m] = await tx
      .insert(mutation)
      .values({
        organizationId: orgId,
        kind: "import",
        effectiveDate: opts.effectiveDate,
        summary: opts.summary ?? `Import inițial: ${rows.length} membri`,
        createdBy: actorId,
        ...opts.doc,
      })
      .returning({ id: mutation.id });
    const values = rows.map((r) => ({
      organizationId: orgId,
      registryNo: r.registryNo ?? next++,
      fullName: r.fullName.trim(),
      locality: r.locality ?? null,
      address: r.address ?? null,
      phone: r.phone ?? null,
      email: r.email ?? null,
      birthDate: r.birthDate ?? null,
      status: r.status ?? "active",
      importMutationId: m.id,
    }));
    const created: { id: string }[] = [];
    for (let i = 0; i < values.length; i += 500) {
      created.push(
        ...(await tx
          .insert(commoner)
          .values(values.slice(i, i + 500))
          .returning({ id: commoner.id })),
      );
    }
    const entries = created
      .map((c, i) => ({ organizationId: orgId, mutationId: m.id, commonerId: c.id, deltaUnits: rows[i].units }))
      .filter((e) => e.deltaUnits !== 0);
    for (let i = 0; i < entries.length; i += 500) await tx.insert(shareEntry).values(entries.slice(i, i + 500));
    await audit(tx, orgId, actorId, opts.audit?.action ?? "import", "mutation", m.id, { count: rows.length, ...opts.audit?.data });
    return { mutationId: m.id, count: created.length, ids: created.map((c) => c.id) };
  };
  return tx0 ? run(tx0) : db.transaction(run);
}

/** Entries a member may hold and still be taken out of the register as a wrong entry: only their own registration. */
const REGISTRATION_KINDS = new Set(["import", "initial", "admission"]);

/**
 * "Scoate din registru" for members entered by mistake (a wrong import, a duplicate): one correction in the register
 * takes back their shares (so the total and every percentage stay right), then they are archived. Nothing is erased:
 * the correction shows in the register's changes, can be undone there (which brings the members back), and archived
 * members can later be anonymised. Members whose shares came or went through an inheritance, transfer or correction are
 * skipped: those need their own act, from the member's page.
 */
export async function removeFromRegister(orgId: string, actorId: string | null, input: { ids: string[]; reason: string; effectiveDate: string }) {
  return db.transaction(async (tx) => {
    const members = await tx
      .select({ id: commoner.id, registryNo: commoner.registryNo, fullName: commoner.fullName })
      .from(commoner)
      .where(and(eq(commoner.organizationId, orgId), inArray(commoner.id, input.ids), isNull(commoner.deletedAt)));
    if (!members.length) throw new DomainError("Membrii aleși nu mai sunt în registru.");
    const entries = await tx
      .select({ commonerId: shareEntry.commonerId, deltaUnits: shareEntry.deltaUnits, kind: mutation.kind })
      .from(shareEntry)
      .innerJoin(mutation, eq(mutation.id, shareEntry.mutationId))
      .where(
        and(
          eq(shareEntry.organizationId, orgId),
          inArray(
            shareEntry.commonerId,
            members.map((m) => m.id),
          ),
        ),
      );
    const balance = new Map<string, number>();
    const locked = new Set<string>();
    for (const e of entries) {
      balance.set(e.commonerId, (balance.get(e.commonerId) ?? 0) + e.deltaUnits);
      if (!REGISTRATION_KINDS.has(e.kind)) locked.add(e.commonerId);
    }
    const removable = members.filter((m) => !locked.has(m.id));
    const skipped = members.filter((m) => locked.has(m.id));
    if (!removable.length) return { removed: 0, skipped: skipped.map((m) => ({ registryNo: m.registryNo, fullName: m.fullName })), mutationId: null };
    const withShares = removable.filter((m) => (balance.get(m.id) ?? 0) > 0);
    let mutationId: string | null = null;
    if (withShares.length) {
      const [m] = await tx
        .insert(mutation)
        .values({
          organizationId: orgId,
          kind: "correction",
          effectiveDate: input.effectiveDate,
          summary: `Scoși din registru: ${removable.length} membri (${input.reason})`,
          notes: input.reason,
          createdBy: actorId,
        })
        .returning({ id: mutation.id });
      mutationId = m.id;
      const rows = withShares.map((c) => ({ organizationId: orgId, mutationId: m.id, commonerId: c.id, deltaUnits: -(balance.get(c.id) ?? 0) }));
      for (let i = 0; i < rows.length; i += 500) await tx.insert(shareEntry).values(rows.slice(i, i + 500));
    }
    const ids = removable.map((m) => m.id);
    for (let i = 0; i < ids.length; i += 500)
      await tx
        .update(commoner)
        .set({ deletedAt: new Date(), voidedAt: new Date() })
        .where(and(eq(commoner.organizationId, orgId), inArray(commoner.id, ids.slice(i, i + 500))));
    await audit(tx, orgId, actorId, "remove_from_register", "commoner", null, { count: ids.length, reason: input.reason, mutationId });
    return { removed: ids.length, skipped: skipped.map((m) => ({ registryNo: m.registryNo, fullName: m.fullName })), mutationId };
  });
}

export type HeirInput = { existingId?: string | null; fullName?: string | null; locality?: string | null; quota: Fraction; quotaLabel: string };

export async function recordInheritance(
  orgId: string,
  actorId: string | null,
  input: { deceasedId: string; deathDate?: string | null; effectiveDate: string; doc: Doc; heirs: HeirInput[] },
  tx0?: Tx,
) {
  const run = async (tx: Tx) => {
    const dec = await ownCommoner(tx, orgId, input.deceasedId);
    const units = await balanceOf(tx, orgId, dec.id);
    if (units <= 0) throw new DomainError("Membrul nu mai deține cote de transmis.");
    const { parts } = splitUnits(
      units,
      input.heirs.map((h) => h.quota),
    );
    let next = await nextRegistryNo(tx, orgId);
    const heirIds: string[] = [];
    for (const h of input.heirs) {
      if (h.existingId) {
        const e = await ownCommoner(tx, orgId, h.existingId);
        if (e.id === dec.id) throw new DomainError("Moștenitorul nu poate fi chiar membrul decedat.");
        heirIds.push(e.id);
      } else {
        if (!h.fullName?.trim()) throw new DomainError("Fiecare moștenitor nou are nevoie de nume.");
        const [c] = await tx
          .insert(commoner)
          .values({ organizationId: orgId, registryNo: next++, fullName: h.fullName.trim(), locality: h.locality ?? dec.locality })
          .returning({ id: commoner.id });
        heirIds.push(c.id);
      }
    }
    const [m] = await tx
      .insert(mutation)
      .values({
        organizationId: orgId,
        kind: "inheritance",
        effectiveDate: input.effectiveDate,
        summary: `Moștenire după ${dec.fullName} → ${input.heirs.length === 1 ? "1 moștenitor" : `${input.heirs.length} moștenitori`}`,
        createdBy: actorId,
        ...input.doc,
      })
      .returning({ id: mutation.id });
    await tx
      .insert(shareEntry)
      .values([
        { organizationId: orgId, mutationId: m.id, commonerId: dec.id, deltaUnits: -units },
        ...heirIds.map((hid, i) => ({ organizationId: orgId, mutationId: m.id, commonerId: hid, deltaUnits: parts[i] })),
      ]);
    await tx
      .update(commoner)
      .set({ status: "deceased", deathDate: input.deathDate ?? dec.deathDate })
      .where(eq(commoner.id, dec.id));
    await audit(tx, orgId, actorId, "inheritance", "mutation", m.id, { deceased: dec.id, heirs: heirIds });
    return { mutationId: m.id };
  };
  return tx0 ? run(tx0) : db.transaction(run);
}

export async function recordTransfer(
  orgId: string,
  actorId: string | null,
  input: { fromId: string; toId?: string | null; toName?: string | null; toLocality?: string | null; units: number; effectiveDate: string; doc: Doc },
  tx0?: Tx,
) {
  const run = async (tx: Tx) => {
    const from = await ownCommoner(tx, orgId, input.fromId);
    const bal = await balanceOf(tx, orgId, from.id);
    if (input.units <= 0) throw new DomainError("Cota transferată trebuie să fie mai mare decât zero.");
    if (input.units > bal) throw new DomainError("Cota transferată depășește cota deținută.");
    let toId = input.toId ?? null;
    let toName = "";
    if (toId) {
      const to = await ownCommoner(tx, orgId, toId);
      if (to.id === from.id) throw new DomainError("Alege un alt membru ca destinatar.");
      toName = to.fullName;
    } else {
      if (!input.toName?.trim()) throw new DomainError("Completează numele destinatarului.");
      const [c] = await tx
        .insert(commoner)
        .values({ organizationId: orgId, registryNo: await nextRegistryNo(tx, orgId), fullName: input.toName.trim(), locality: input.toLocality ?? null })
        .returning({ id: commoner.id });
      toId = c.id;
      toName = input.toName.trim();
    }
    const [m] = await tx
      .insert(mutation)
      .values({
        organizationId: orgId,
        kind: "transfer",
        effectiveDate: input.effectiveDate,
        summary: `Transfer de la ${from.fullName} către ${toName}`,
        createdBy: actorId,
        ...input.doc,
      })
      .returning({ id: mutation.id });
    await tx.insert(shareEntry).values([
      { organizationId: orgId, mutationId: m.id, commonerId: from.id, deltaUnits: -input.units },
      { organizationId: orgId, mutationId: m.id, commonerId: toId, deltaUnits: input.units },
    ]);
    await audit(tx, orgId, actorId, "transfer", "mutation", m.id, { from: from.id, to: toId, units: input.units });
    return { mutationId: m.id };
  };
  return tx0 ? run(tx0) : db.transaction(run);
}

export async function recordCorrection(
  orgId: string,
  actorId: string | null,
  input: { commonerId: string; newUnits: number; effectiveDate: string; doc: Doc },
) {
  return db.transaction(async (tx) => {
    const c = await ownCommoner(tx, orgId, input.commonerId);
    const bal = await balanceOf(tx, orgId, c.id);
    const delta = input.newUnits - bal;
    if (delta === 0) throw new DomainError("Cota nouă este identică cu cea actuală.");
    const [m] = await tx
      .insert(mutation)
      .values({
        organizationId: orgId,
        kind: "correction",
        effectiveDate: input.effectiveDate,
        summary: `Corecție cotă ${c.fullName}`,
        createdBy: actorId,
        ...input.doc,
      })
      .returning({ id: mutation.id });
    await tx.insert(shareEntry).values({ organizationId: orgId, mutationId: m.id, commonerId: c.id, deltaUnits: delta });
    await audit(tx, orgId, actorId, "correction", "mutation", m.id, { commoner: c.id, delta });
    return { mutationId: m.id };
  });
}

/** Reversal never deletes: it writes counter-entries and links both mutations. */
export async function reverseMutation(orgId: string, actorId: string | null, mutationId: string) {
  return db.transaction(async (tx) => {
    const [m] = await tx
      .select()
      .from(mutation)
      .where(and(eq(mutation.organizationId, orgId), eq(mutation.id, mutationId)))
      .limit(1);
    if (!m) throw new DomainError("Mutația nu există.");
    if (m.reversedById) throw new DomainError("Mutația a fost deja anulată.");
    if (m.kind === "reversal") throw new DomainError("O anulare nu poate fi anulată; înregistrează o corecție.");
    const entries = await tx.select().from(shareEntry).where(eq(shareEntry.mutationId, m.id));
    // reversing must not leave anyone negative
    for (const e of entries) {
      if (e.deltaUnits > 0 && (await balanceOf(tx, orgId, e.commonerId)) < e.deltaUnits)
        throw new DomainError("Nu se poate anula: cotele au fost deja transmise mai departe. Anulează întâi mutațiile ulterioare.");
    }
    const [r] = await tx
      .insert(mutation)
      .values({
        organizationId: orgId,
        kind: "reversal",
        effectiveDate: new Date().toISOString().slice(0, 10),
        summary: `Anulare: ${m.summary}`,
        reversesId: m.id,
        createdBy: actorId,
      })
      .returning({ id: mutation.id });
    if (entries.length)
      await tx
        .insert(shareEntry)
        .values(entries.map((e) => ({ organizationId: orgId, mutationId: r.id, commonerId: e.commonerId, deltaUnits: -e.deltaUnits })));
    await tx.update(mutation).set({ reversedById: r.id }).where(eq(mutation.id, m.id));
    if (m.kind === "inheritance" || m.kind === "removal") {
      const dec = entries.find((e) => e.deltaUnits < 0);
      if (dec) await tx.update(commoner).set({ status: "active", deathDate: null }).where(eq(commoner.id, dec.commonerId));
    }
    if (m.kind === "admission") {
      const ids = entries.filter((e) => e.deltaUnits > 0).map((e) => e.commonerId);
      if (ids.length)
        await tx
          .update(commoner)
          .set({ status: "minor" })
          .where(and(eq(commoner.organizationId, orgId), inArray(commoner.id, ids)));
    }
    // An archived member never holds shares: undoing a removal from the register brings them back to the list. If their
    // number was given to someone else meanwhile (a corrected import), they come back with the next free number.
    const back = [...new Set(entries.filter((e) => e.deltaUnits < 0).map((e) => e.commonerId))];
    let next: number | null = null;
    for (const id of back) {
      if ((await balanceOf(tx, orgId, id)) <= 0) continue;
      const [c] = await tx.select({ registryNo: commoner.registryNo, deletedAt: commoner.deletedAt }).from(commoner).where(eq(commoner.id, id));
      if (!c?.deletedAt) continue;
      const [taken] = await tx
        .select({ id: commoner.id })
        .from(commoner)
        .where(and(eq(commoner.organizationId, orgId), eq(commoner.registryNo, c.registryNo), isNull(commoner.deletedAt)))
        .limit(1);
      if (taken) next ??= await nextRegistryNo(tx, orgId);
      await tx
        .update(commoner)
        .set({ deletedAt: null, voidedAt: null, ...(taken ? { registryNo: (next as number)++ } : {}) })
        .where(and(eq(commoner.organizationId, orgId), eq(commoner.id, id)));
    }
    // Undoing an import takes out everyone it entered (members without a share too) as wrong entries: their numbers are
    // free for the corrected list.
    if (m.kind === "import")
      await tx
        .update(commoner)
        .set({ deletedAt: new Date(), voidedAt: new Date() })
        .where(and(eq(commoner.organizationId, orgId), eq(commoner.importMutationId, m.id), isNull(commoner.deletedAt)));
    await audit(tx, orgId, actorId, "reverse", "mutation", m.id, { reversal: r.id });
    return { reversalId: r.id };
  });
}

export async function listMutations(orgId: string, limit = 200) {
  const ms = await db.select().from(mutation).where(eq(mutation.organizationId, orgId)).orderBy(desc(mutation.createdAt)).limit(limit);
  if (!ms.length) return [];
  const entries = await db
    .select({
      mutationId: shareEntry.mutationId,
      commonerId: shareEntry.commonerId,
      delta: shareEntry.deltaUnits,
      fullName: commoner.fullName,
      registryNo: commoner.registryNo,
    })
    .from(shareEntry)
    .innerJoin(commoner, eq(commoner.id, shareEntry.commonerId))
    .where(
      inArray(
        shareEntry.mutationId,
        ms.map((m) => m.id),
      ),
    );
  const authorIds = [...new Set(ms.map((m) => m.createdBy).filter((x): x is string => !!x))];
  const users = authorIds.length
    ? await db.select({ id: schema.user.id, name: schema.user.name }).from(schema.user).where(inArray(schema.user.id, authorIds))
    : [];
  const nameOf = new Map(users.map((u) => [u.id, u.name]));
  return ms.map((m) => ({
    ...m,
    // Lists entered by the Răzeș team at the commons' request have no author account: "echipa" is shown as "Echipa Răzeș".
    author: m.createdBy ? (nameOf.get(m.createdBy) ?? "—") : m.summary.startsWith("Import la cererea obștii") ? "echipa" : "sistem",
    entries: entries.filter((e) => e.mutationId === m.id),
  }));
}

/* ───────────── egalitarian register (obști devălmașe) ───────────── */

/** Puts minors who reached 18 (or anyone not yet on the table) on the owners' table, one equal right each. */
export async function admitMembers(orgId: string, actorId: string | null, input: { ids: string[]; effectiveDate: string; doc: Doc }, tx0?: Tx) {
  const run = async (tx: Tx) => {
    if (!input.ids.length) throw new DomainError("Alege cel puțin o persoană.");
    const people = await tx
      .select()
      .from(commoner)
      .where(and(eq(commoner.organizationId, orgId), inArray(commoner.id, input.ids), isNull(commoner.deletedAt)));
    if (people.length !== new Set(input.ids).size) throw new DomainError("Membrul nu există în această obște.");
    for (const p of people) {
      if (p.status !== "minor") throw new DomainError("{name} este deja pe tabel.", { name: p.fullName });
      if (p.birthDate && !isAdultOn(p.birthDate, input.effectiveDate))
        throw new DomainError("{name} nu are încă 18 ani la data de {date}.", { name: p.fullName, date: input.effectiveDate });
    }
    const [m] = await tx
      .insert(mutation)
      .values({
        organizationId: orgId,
        kind: "admission",
        effectiveDate: input.effectiveDate,
        summary: people.length === 1 ? `Intrare pe tabel: ${people[0].fullName}` : `Intrări pe tabel: ${people.length} membri`,
        createdBy: actorId,
        ...input.doc,
      })
      .returning({ id: mutation.id });
    await tx.insert(shareEntry).values(people.map((p) => ({ organizationId: orgId, mutationId: m.id, commonerId: p.id, deltaUnits: EGAL_UNIT })));
    await tx
      .update(commoner)
      .set({ status: "active" })
      .where(and(eq(commoner.organizationId, orgId), inArray(commoner.id, input.ids)));
    await audit(tx, orgId, actorId, "admission", "mutation", m.id, { count: people.length });
    return { mutationId: m.id, count: people.length };
  };
  return tx0 ? run(tx0) : db.transaction(run);
}

export type RemovalReason = "death" | "renounce" | "other";

/** Takes a member off the owners' table (death, renunciation…). The right is not inherited: the total changes. */
export async function removeMember(
  orgId: string,
  actorId: string | null,
  input: { id: string; reason: RemovalReason; deathDate?: string | null; effectiveDate: string; doc: Doc },
  tx0?: Tx,
) {
  const run = async (tx: Tx) => {
    const c = await ownCommoner(tx, orgId, input.id);
    const units = await balanceOf(tx, orgId, c.id);
    if (units <= 0) throw new DomainError("{name} nu este pe tabel.", { name: c.fullName });
    const label = input.reason === "death" ? " (deces)" : input.reason === "renounce" ? " (renunțare)" : "";
    const [m] = await tx
      .insert(mutation)
      .values({
        organizationId: orgId,
        kind: "removal",
        effectiveDate: input.effectiveDate,
        summary: `Ieșire de pe tabel${label}: ${c.fullName}`,
        createdBy: actorId,
        ...input.doc,
      })
      .returning({ id: mutation.id });
    await tx.insert(shareEntry).values({ organizationId: orgId, mutationId: m.id, commonerId: c.id, deltaUnits: -units });
    await tx
      .update(commoner)
      .set(input.reason === "death" ? { status: "deceased", deathDate: input.deathDate || input.effectiveDate } : { status: "exited" })
      .where(eq(commoner.id, c.id));
    await audit(tx, orgId, actorId, "removal", "mutation", m.id, { commoner: c.id, reason: input.reason });
    return { mutationId: m.id };
  };
  return tx0 ? run(tx0) : db.transaction(run);
}

/**
 * Everything the yearly owners' table needs: who entered and who left in `year` (reversed entries excluded),
 * the full table as it stands now, and the minors who turn 18 in `year` and are not on it yet.
 */
export async function annualTable(orgId: string, year: number, today: string = new Date().toISOString().slice(0, 10)) {
  // Members removed from the register later still belong in the year's entries, exits and table.
  const all = await listCommoners(orgId, { includeDeleted: true });
  const rows = all.filter((r) => !r.deletedAt);
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const ms = await db
    .select({
      id: mutation.id,
      kind: mutation.kind,
      effectiveDate: mutation.effectiveDate,
      docType: mutation.docType,
      docNumber: mutation.docNumber,
      docDate: mutation.docDate,
    })
    .from(mutation)
    .where(
      and(
        eq(mutation.organizationId, orgId),
        inArray(mutation.kind, ["admission", "removal", "import"]),
        isNull(mutation.reversedById),
        sql`${mutation.effectiveDate} >= ${from} and ${mutation.effectiveDate} <= ${to}`,
      ),
    );
  const entries = ms.length
    ? await db
        .select({ mutationId: shareEntry.mutationId, commonerId: shareEntry.commonerId, delta: shareEntry.deltaUnits })
        .from(shareEntry)
        .where(
          inArray(
            shareEntry.mutationId,
            ms.map((m) => m.id),
          ),
        )
    : [];
  const byId = new Map(all.map((r) => [r.id, r]));
  const mById = new Map(ms.map((m) => [m.id, m]));
  // the very first import is the starting table, not "entries" of that year
  const firstImport = await db
    .select({ id: mutation.id })
    .from(mutation)
    .where(and(eq(mutation.organizationId, orgId), eq(mutation.kind, "import")))
    .orderBy(asc(mutation.createdAt))
    .limit(1);
  const startId = firstImport[0]?.id;
  const line = (e: (typeof entries)[number]) => {
    const m = mById.get(e.mutationId);
    const c = byId.get(e.commonerId);
    return c && m ? { ...c, date: m.effectiveDate, docType: m.docType, docNumber: m.docNumber, docDate: m.docDate } : null;
  };
  const sorted = <T extends { registryNo: number } | null>(xs: T[]) => xs.filter((x): x is NonNullable<T> => !!x).sort((a, b) => a.registryNo - b.registryNo);
  const entered = sorted(entries.filter((e) => e.delta > 0 && e.mutationId !== startId).map(line));
  const left = sorted(entries.filter((e) => e.delta < 0 && mById.get(e.mutationId)?.kind === "removal").map(line));
  const table = rows.filter((r) => r.units > 0);
  // The table the court receives for a year is the one at 31 December (today, for the current year): rebuilt from the
  // register entries in force on that date, so people admitted or removed later do not change a past year's table.
  const asOf = to < today ? to : today;
  const balances = await db
    .select({ commonerId: shareEntry.commonerId, units: sql<string>`sum(${shareEntry.deltaUnits})` })
    .from(shareEntry)
    .innerJoin(mutation, eq(mutation.id, shareEntry.mutationId))
    .where(and(eq(shareEntry.organizationId, orgId), sql`${mutation.effectiveDate} <= ${asOf}`))
    .groupBy(shareEntry.commonerId);
  const tableAsOf = sorted(
    balances
      .filter((b) => Number(b.units) > 0)
      .map((b) => (byId.get(b.commonerId) ? { ...(byId.get(b.commonerId) as (typeof all)[number]), units: Number(b.units) } : null)),
  );
  const upcoming = rows.filter((r) => r.status === "minor" && turns18In(r.birthDate, year));
  const minors = rows.filter((r) => r.status === "minor");
  return { year, entered, left, table, tableAsOf, asOf, upcoming, minors };
}

/* ───────────── assemblies ───────────── */

export async function eligibleForRoll(orgId: string) {
  const rows = await listCommoners(orgId);
  return rows.filter((r) => r.units > 0 && r.status === "active");
}

export async function createAssembly(
  orgId: string,
  actorId: string | null,
  input: { title: string; kind: string; heldAt: string; location?: string | null; call: string; agenda: { title: string; majority: string }[] },
  tx0?: Tx,
) {
  const profile = await getProfile(orgId);
  if (!profile) throw new DomainError("Completează întâi profilul obștii.");
  const eligible = await eligibleForRoll(orgId);
  const run = async (tx: Tx) => {
    const [a] = await tx
      .insert(assembly)
      .values({
        organizationId: orgId,
        title: input.title,
        kind: input.kind,
        heldAt: input.heldAt,
        location: input.location ?? null,
        call: input.call,
        votingMode: profile.votingMode,
        quorumBasis: profile.quorumBasis,
        quorumPct: input.call === "second" ? profile.secondCallQuorumPct : profile.quorumPct,
      })
      .returning({ id: assembly.id });
    if (input.agenda.length)
      await tx
        .insert(agendaItem)
        .values(input.agenda.map((it, i) => ({ organizationId: orgId, assemblyId: a.id, position: i + 1, title: it.title, majority: it.majority })));
    const roll = eligible.map((r) => ({ organizationId: orgId, assemblyId: a.id, commonerId: r.id, sharesUnits: r.units }));
    for (let i = 0; i < roll.length; i += 500) await tx.insert(assemblyRoll).values(roll.slice(i, i + 500));
    await audit(tx, orgId, actorId, "create", "assembly", a.id, { title: input.title, roll: roll.length });
    return { id: a.id };
  };
  return tx0 ? run(tx0) : db.transaction(run);
}

export async function listAssemblies(orgId: string) {
  return db
    .select({
      id: assembly.id,
      title: assembly.title,
      kind: assembly.kind,
      heldAt: assembly.heldAt,
      status: assembly.status,
      call: assembly.call,
      closedAt: assembly.closedAt,
      quorumPct: assembly.quorumPct,
      quorumBasis: assembly.quorumBasis,
      rollCount: sql<number>`(select count(*) from assembly_roll ar where ar.assembly_id = "assembly"."id")`.mapWith(Number),
      presentCount: sql<number>`(select count(*) from assembly_roll ar where ar.assembly_id = "assembly"."id" and ar.presence <> 'absent')`.mapWith(Number),
    })
    .from(assembly)
    .where(and(eq(assembly.organizationId, orgId), isNull(assembly.deletedAt)))
    .orderBy(desc(assembly.heldAt));
}

export async function getAssembly(orgId: string, id: string) {
  const [a] = await db
    .select()
    .from(assembly)
    .where(and(eq(assembly.organizationId, orgId), eq(assembly.id, id), isNull(assembly.deletedAt)))
    .limit(1);
  if (!a) return null;
  const roll = await db
    .select({
      id: assemblyRoll.id,
      commonerId: assemblyRoll.commonerId,
      sharesUnits: assemblyRoll.sharesUnits,
      presence: assemblyRoll.presence,
      proxyName: assemblyRoll.proxyName,
      checkedInAt: assemblyRoll.checkedInAt,
      fullName: commoner.fullName,
      registryNo: commoner.registryNo,
      locality: commoner.locality,
      address: commoner.address,
    })
    .from(assemblyRoll)
    .innerJoin(commoner, eq(commoner.id, assemblyRoll.commonerId))
    .where(and(eq(assemblyRoll.organizationId, orgId), eq(assemblyRoll.assemblyId, id)))
    .orderBy(asc(commoner.registryNo));
  const items = await db
    .select()
    .from(agendaItem)
    .where(and(eq(agendaItem.organizationId, orgId), eq(agendaItem.assemblyId, id)))
    .orderBy(asc(agendaItem.position));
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
  return { ...a, roll, items, votes };
}

/* ───────────── distributions ───────────── */

export async function createDistribution(
  orgId: string,
  actorId: string | null,
  input: { title: string; kind: "wood" | "money"; total: number; basis: "shares" | "equal"; cap?: number | null; taxPct?: number; decidedBy?: string | null },
  tx0?: Tx,
) {
  const eligible = await eligibleForRoll(orgId);
  if (!eligible.length) throw new DomainError("Nu există membri activi cu cote.");
  const res = allocate({
    total: toHundredths(input.total),
    recipients: eligible.map((e) => ({ commonerId: e.id, sharesUnits: e.units })),
    basis: input.basis,
    cap: input.cap ? toHundredths(input.cap) : null,
    step: input.kind === "wood" ? 10 : 1,
    taxPct: input.kind === "money" ? (input.taxPct ?? 0) : 0,
  });
  const run = async (tx: Tx) => {
    const [d] = await tx
      .insert(distribution)
      .values({
        organizationId: orgId,
        title: input.title,
        kind: input.kind,
        unit: input.kind === "wood" ? "m³" : "lei",
        totalAmount: input.total.toFixed(2),
        basis: input.basis,
        capPerMember: input.cap ? input.cap.toFixed(2) : null,
        taxPct: (input.kind === "money" ? (input.taxPct ?? 0) : 0).toFixed(2),
        decidedBy: input.decidedBy ?? null,
      })
      .returning({ id: distribution.id });
    const rows = res.allocations
      .filter((a) => a.amount > 0)
      .map((a) => ({
        organizationId: orgId,
        distributionId: d.id,
        commonerId: a.commonerId,
        amount: (a.amount / 100).toFixed(2),
        tax: (a.tax / 100).toFixed(2),
        net: (a.net / 100).toFixed(2),
      }));
    for (let i = 0; i < rows.length; i += 500) await tx.insert(allocation).values(rows.slice(i, i + 500));
    await audit(tx, orgId, actorId, "create", "distribution", d.id, { title: input.title, recipients: rows.length });
    return { id: d.id, undistributed: res.undistributed / 100 };
  };
  return tx0 ? run(tx0) : db.transaction(run);
}

export async function listDistributions(orgId: string) {
  return db
    .select({
      id: distribution.id,
      title: distribution.title,
      kind: distribution.kind,
      unit: distribution.unit,
      totalAmount: distribution.totalAmount,
      basis: distribution.basis,
      status: distribution.status,
      createdAt: distribution.createdAt,
      allocated: sql<string>`(select coalesce(sum(al.amount), 0) from allocation al where al.distribution_id = "distribution"."id")`,
      recipients: sql<number>`(select count(*) from allocation al where al.distribution_id = "distribution"."id")`.mapWith(Number),
      delivered: sql<number>`(select count(*) from allocation al where al.distribution_id = "distribution"."id" and al.delivered_at is not null)`.mapWith(
        Number,
      ),
    })
    .from(distribution)
    .where(and(eq(distribution.organizationId, orgId), isNull(distribution.deletedAt)))
    .orderBy(desc(distribution.createdAt));
}

export async function getDistribution(orgId: string, id: string) {
  const [d] = await db
    .select()
    .from(distribution)
    .where(and(eq(distribution.organizationId, orgId), eq(distribution.id, id), isNull(distribution.deletedAt)))
    .limit(1);
  if (!d) return null;
  const rows = await db
    .select({
      id: allocation.id,
      commonerId: allocation.commonerId,
      amount: allocation.amount,
      tax: allocation.tax,
      net: allocation.net,
      deliveredAt: allocation.deliveredAt,
      fullName: commoner.fullName,
      registryNo: commoner.registryNo,
      locality: commoner.locality,
    })
    .from(allocation)
    .innerJoin(commoner, eq(commoner.id, allocation.commonerId))
    .where(and(eq(allocation.organizationId, orgId), eq(allocation.distributionId, id)))
    .orderBy(asc(commoner.registryNo));
  return { ...d, rows };
}
