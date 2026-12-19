"use server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "../db";
import { audit, createAssembly, DomainError, eligibleForRoll, getAssembly, markOnboarding } from "../repo";
import { run } from "./_run";

const createSchema = z.object({
  title: z.string().trim().min(3).max(200),
  kind: z.enum(["ordinary", "extraordinary"]),
  heldAt: z.string().min(8).max(10),
  location: z.string().trim().max(200).optional().nullable(),
  call: z.enum(["first", "second"]),
  agenda: z.array(z.object({ title: z.string().trim().min(2).max(400), majority: z.enum(["simple", "absolute", "two_thirds"]) })).max(40),
});

export async function createAssemblyAction(input: z.input<typeof createSchema>) {
  return run(async (ctx) => {
    const v = createSchema.parse(input);
    const res = await createAssembly(ctx.orgId, ctx.user.id, v);
    await markOnboarding(ctx.orgId, "assembly");
    return res;
  });
}

async function ownAssembly(orgId: string, id: string) {
  const a = await getAssembly(orgId, z.string().uuid().parse(id));
  if (!a) throw new DomainError("Adunarea nu există.");
  return a;
}

export async function setPresenceAction(input: {
  assemblyId: string;
  commonerId: string;
  presence: "absent" | "present" | "proxy";
  proxyName?: string | null;
}) {
  return run(async (ctx) => {
    const a = await ownAssembly(ctx.orgId, input.assemblyId);
    if (a.status === "closed") throw new DomainError("Adunarea este închisă. Redeschide-o pentru modificări.");
    const presence = z.enum(["absent", "present", "proxy"]).parse(input.presence);
    await db
      .update(schema.assemblyRoll)
      .set({ presence, proxyName: presence === "proxy" ? input.proxyName?.trim() || null : null, checkedInAt: presence === "absent" ? null : new Date() })
      .where(
        and(
          eq(schema.assemblyRoll.organizationId, ctx.orgId),
          eq(schema.assemblyRoll.assemblyId, a.id),
          eq(schema.assemblyRoll.commonerId, z.string().uuid().parse(input.commonerId)),
        ),
      );
    if (a.status === "draft") await db.update(schema.assembly).set({ status: "open" }).where(eq(schema.assembly.id, a.id));
    if (presence === "absent") {
      const ids = a.items.map((i) => i.id);
      if (ids.length) await db.delete(schema.vote).where(and(inArray(schema.vote.agendaItemId, ids), eq(schema.vote.commonerId, input.commonerId)));
    }
    return null;
  });
}

export async function setVoteAction(input: { assemblyId: string; agendaItemId: string; commonerId: string; choice: "for" | "against" | "abstain" | null }) {
  return run(async (ctx) => {
    const a = await ownAssembly(ctx.orgId, input.assemblyId);
    if (a.status === "closed") throw new DomainError("Adunarea este închisă.");
    const item = a.items.find((i) => i.id === input.agendaItemId);
    const rollRow = a.roll.find((r) => r.commonerId === input.commonerId);
    if (!item || !rollRow) throw new DomainError("Punct de ordine de zi sau membru invalid.");
    if (rollRow.presence === "absent") throw new DomainError("Doar membrii prezenți sau reprezentați pot vota.");
    await db.delete(schema.vote).where(and(eq(schema.vote.agendaItemId, item.id), eq(schema.vote.commonerId, rollRow.commonerId)));
    if (input.choice)
      await db.insert(schema.vote).values({
        organizationId: ctx.orgId,
        agendaItemId: item.id,
        commonerId: rollRow.commonerId,
        choice: z.enum(["for", "against", "abstain"]).parse(input.choice),
      });
    return null;
  });
}

/** Record the same choice for every present member who has not voted yet ("restul pentru"). */
export async function fillVotesAction(input: { assemblyId: string; agendaItemId: string; choice: "for" | "against" | "abstain" }) {
  return run(async (ctx) => {
    const a = await ownAssembly(ctx.orgId, input.assemblyId);
    if (a.status === "closed") throw new DomainError("Adunarea este închisă.");
    const item = a.items.find((i) => i.id === input.agendaItemId);
    if (!item) throw new DomainError("Punct de ordine de zi invalid.");
    const voted = new Set(a.votes.filter((v) => v.agendaItemId === item.id).map((v) => v.commonerId));
    const rows = a.roll
      .filter((r) => r.presence !== "absent" && !voted.has(r.commonerId))
      .map((r) => ({
        organizationId: ctx.orgId,
        agendaItemId: item.id,
        commonerId: r.commonerId,
        choice: z.enum(["for", "against", "abstain"]).parse(input.choice),
      }));
    if (rows.length) await db.insert(schema.vote).values(rows);
    return { count: rows.length };
  });
}

export async function closeAssemblyAction(input: { assemblyId: string; chair?: string; secretary?: string; reopen?: boolean }) {
  return run(async (ctx) => {
    const a = await ownAssembly(ctx.orgId, input.assemblyId);
    await db
      .update(schema.assembly)
      .set(
        input.reopen
          ? { status: "open", closedAt: null }
          : { status: "closed", closedAt: new Date(), chair: input.chair?.trim() || a.chair, secretary: input.secretary?.trim() || a.secretary },
      )
      .where(and(eq(schema.assembly.organizationId, ctx.orgId), eq(schema.assembly.id, a.id)));
    await audit(db, ctx.orgId, ctx.user.id, input.reopen ? "reopen" : "close", "assembly", a.id);
    return null;
  });
}

export async function refreshRollAction(assemblyId: string) {
  return run(async (ctx) => {
    const a = await ownAssembly(ctx.orgId, assemblyId);
    if (a.status !== "draft") throw new DomainError("Lista se poate actualiza doar înainte de începerea adunării.");
    const eligible = await eligibleForRoll(ctx.orgId);
    await db.transaction(async (tx) => {
      await tx.delete(schema.assemblyRoll).where(eq(schema.assemblyRoll.assemblyId, a.id));
      const rows = eligible.map((r) => ({ organizationId: ctx.orgId, assemblyId: a.id, commonerId: r.id, sharesUnits: r.units }));
      for (let i = 0; i < rows.length; i += 500) await tx.insert(schema.assemblyRoll).values(rows.slice(i, i + 500));
    });
    return { count: eligible.length };
  });
}

export async function deleteAssemblyAction(assemblyId: string, restore = false) {
  return run(async (ctx) => {
    await db
      .update(schema.assembly)
      .set({ deletedAt: restore ? null : new Date() })
      .where(and(eq(schema.assembly.organizationId, ctx.orgId), eq(schema.assembly.id, z.string().uuid().parse(assemblyId))));
    await audit(db, ctx.orgId, ctx.user.id, restore ? "restore" : "delete", "assembly", assemblyId);
    return null;
  });
}
