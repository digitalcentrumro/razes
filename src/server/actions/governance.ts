"use server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { MANDATE_ROLES } from "@/lib/domain/governance";
import { db, schema } from "../db";
import { listDecisions } from "../governance";
import { audit, DomainError } from "../repo";
import { run } from "./_run";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((s) => s || null);

const mandateSchema = z
  .object({
    id: z.string().uuid().optional().nullable(),
    role: z.enum(MANDATE_ROLES),
    roleTitle: optText(80),
    personName: z.string().trim().min(2).max(160),
    commonerId: z.string().uuid().optional().nullable(),
    startDate: isoDate,
    endDate: isoDate
      .optional()
      .nullable()
      .or(z.literal("").transform(() => null)),
    electedBy: optText(240),
  })
  .refine((v) => v.role !== "other" || !!v.roleTitle, { path: ["roleTitle"] });

async function ownMandate(orgId: string, id: string) {
  const [m] = await db
    .select()
    .from(schema.boardMandate)
    .where(and(eq(schema.boardMandate.organizationId, orgId), eq(schema.boardMandate.id, z.string().uuid().parse(id))))
    .limit(1);
  if (!m) throw new DomainError("Mandatul nu există.");
  return m;
}

/** Add a mandate, or correct one (a typo, a wrong date). Changing the end of the term re-arms the e-mail reminder. */
export async function saveMandateAction(input: z.input<typeof mandateSchema>) {
  return run(async (ctx) => {
    const v = mandateSchema.parse(input);
    if (v.endDate && v.endDate < v.startDate) throw new DomainError("Sfârșitul mandatului nu poate fi înaintea începutului.");
    if (v.commonerId) {
      const [c] = await db
        .select({ id: schema.commoner.id })
        .from(schema.commoner)
        .where(and(eq(schema.commoner.organizationId, ctx.orgId), eq(schema.commoner.id, v.commonerId)));
      if (!c) throw new DomainError("Membrul ales nu face parte din această obște.");
    }
    const values = {
      role: v.role,
      roleTitle: v.role === "other" ? v.roleTitle : null,
      personName: v.personName,
      commonerId: v.commonerId ?? null,
      startDate: v.startDate,
      endDate: v.endDate ?? null,
      electedBy: v.electedBy,
    };
    if (v.id) {
      const old = await ownMandate(ctx.orgId, v.id);
      await db.update(schema.boardMandate).set(values).where(eq(schema.boardMandate.id, old.id));
      await audit(db, ctx.orgId, ctx.user.id, "update", "mandate", old.id, { role: v.role, person: v.personName });
      return { id: old.id };
    }
    const [m] = await db
      .insert(schema.boardMandate)
      .values({ organizationId: ctx.orgId, ...values })
      .returning({ id: schema.boardMandate.id });
    await audit(db, ctx.orgId, ctx.user.id, "create", "mandate", m.id, { role: v.role, person: v.personName, until: values.endDate });
    return { id: m.id };
  });
}

/** End a mandate before its term (resignation, revocation, death), or undo that (endedOn null). */
export async function endMandateAction(input: { id: string; endedOn: string | null; endReason?: string | null }) {
  return run(async (ctx) => {
    const m = await ownMandate(ctx.orgId, input.id);
    const endedOn = input.endedOn ? isoDate.parse(input.endedOn) : null;
    if (endedOn && endedOn < m.startDate) throw new DomainError("Mandatul nu se poate încheia înainte să înceapă.");
    const endReason = endedOn ? optText(240).parse(input.endReason ?? null) : null;
    await db.update(schema.boardMandate).set({ endedOn, endReason }).where(eq(schema.boardMandate.id, m.id));
    await audit(db, ctx.orgId, ctx.user.id, endedOn ? "end" : "resume", "mandate", m.id, { person: m.personName, endedOn, endReason });
    return null;
  });
}

/** Delete a mandate entered by mistake. Mandates that simply ended are kept: they are the commons' history. */
export async function deleteMandateAction(id: string) {
  return run(async (ctx) => {
    const m = await ownMandate(ctx.orgId, id);
    await db.delete(schema.boardMandate).where(eq(schema.boardMandate.id, m.id));
    await audit(db, ctx.orgId, ctx.user.id, "delete", "mandate", m.id, { role: m.role, person: m.personName });
    return null;
  });
}

const followSchema = z.object({
  agendaItemId: z.string().uuid(),
  status: z.enum(["todo", "in_progress", "done"]),
  owner: optText(160),
  due: isoDate
    .optional()
    .nullable()
    .or(z.literal("").transform(() => null)),
  note: optText(600),
});

/** Record how far an adopted decision has got. Only decisions adopted by a closed assembly can be followed up. */
export async function setDecisionFollowAction(input: z.input<typeof followSchema>) {
  return run(async (ctx) => {
    const v = followSchema.parse(input);
    const adopted = (await listDecisions(ctx.orgId)).flatMap((g) => g.decisions).find((d) => d.id === v.agendaItemId);
    if (!adopted) throw new DomainError("Se pot urmări doar hotărârile adoptate de o adunare încheiată.");
    await db
      .update(schema.agendaItem)
      .set({ followStatus: v.status, followOwner: v.owner, followDue: v.due ?? null, followNote: v.note, followUpdatedAt: new Date() })
      .where(and(eq(schema.agendaItem.organizationId, ctx.orgId), eq(schema.agendaItem.id, v.agendaItemId)));
    if (adopted.status !== v.status)
      await audit(db, ctx.orgId, ctx.user.id, "follow", "decision", v.agendaItemId, { title: adopted.title, from: adopted.status, to: v.status });
    return null;
  });
}
