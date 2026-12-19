"use server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "../db";
import { audit, createDistribution, DomainError, getProfile, markOnboarding } from "../repo";
import { run } from "./_run";

const num = z
  .string()
  .trim()
  .transform((s) =>
    Number(
      s
        .replace(/\s/g, "")
        .replace(/\.(?=\d{3}(\D|$))/g, "")
        .replace(",", "."),
    ),
  )
  .pipe(z.number().finite().nonnegative());

const createSchema = z.object({
  title: z.string().trim().min(3).max(200),
  kind: z.enum(["wood", "money"]),
  total: num,
  basis: z.enum(["shares", "equal"]),
  cap: z.string().trim().optional().nullable(),
  taxPct: z.string().trim().optional().nullable(),
  decidedBy: z.string().trim().max(300).optional().nullable(),
});

export async function createDistributionAction(input: z.input<typeof createSchema>) {
  return run(async (ctx) => {
    const v = createSchema.parse(input);
    if (v.total <= 0) throw new DomainError("Cantitatea totală trebuie să fie mai mare decât zero.");
    const cap = v.cap ? num.parse(v.cap) : null;
    const taxPct = v.taxPct ? num.parse(v.taxPct) : 0;
    if (taxPct > 100) throw new DomainError("Impozitul reținut nu poate depăși 100 %.");
    // An egalitarian commons has no shares to split by: always equal parts.
    const basis = (await getProfile(ctx.orgId))?.registerMode === "egalitarian" ? "equal" : v.basis;
    const res = await createDistribution(ctx.orgId, ctx.user.id, { ...v, basis, cap: cap || null, taxPct });
    await markOnboarding(ctx.orgId, "distribution");
    return res;
  });
}

export async function finalizeDistributionAction(id: string, back = false) {
  return run(async (ctx) => {
    await db
      .update(schema.distribution)
      .set({ status: back ? "draft" : "final" })
      .where(and(eq(schema.distribution.organizationId, ctx.orgId), eq(schema.distribution.id, z.string().uuid().parse(id))));
    await audit(db, ctx.orgId, ctx.user.id, back ? "unfinalize" : "finalize", "distribution", id);
    return null;
  });
}

export async function toggleDeliveredAction(allocationId: string, delivered: boolean) {
  return run(async (ctx) => {
    const res = await db
      .update(schema.allocation)
      .set({ deliveredAt: delivered ? new Date() : null })
      .where(and(eq(schema.allocation.organizationId, ctx.orgId), eq(schema.allocation.id, z.string().uuid().parse(allocationId))))
      .returning({ id: schema.allocation.id });
    if (!res.length) throw new DomainError("Rândul nu există.");
    return null;
  });
}

export async function deleteDistributionAction(id: string, restore = false) {
  return run(async (ctx) => {
    await db
      .update(schema.distribution)
      .set({ deletedAt: restore ? null : new Date() })
      .where(and(eq(schema.distribution.organizationId, ctx.orgId), eq(schema.distribution.id, z.string().uuid().parse(id))));
    await audit(db, ctx.orgId, ctx.user.id, restore ? "restore" : "delete", "distribution", id);
    return null;
  });
}
