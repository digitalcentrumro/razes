"use server";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { isWhole, parseQuota, parseShare, sumFractions } from "@/lib/domain/shares";
import { DomainError, getProfile, markOnboarding, recordCorrection, recordInheritance, recordTransfer, reverseMutation } from "../repo";
import { run } from "./_run";

const doc = z.object({
  docType: z.string().trim().max(160).optional().nullable(),
  docNumber: z.string().trim().max(80).optional().nullable(),
  docDate: z.string().trim().max(10).optional().nullable(),
  docIssuer: z.string().trim().max(160).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

const inheritanceSchema = z.object({
  deceasedId: z.string().uuid(),
  deathDate: z.string().max(10).optional().nullable(),
  effectiveDate: z.string().min(8).max(10),
  doc,
  heirs: z
    .array(
      z.object({
        existingId: z.string().uuid().optional().nullable(),
        fullName: z.string().trim().max(160).optional().nullable(),
        locality: z.string().trim().max(120).optional().nullable(),
        quota: z.string().trim().min(1).max(20),
      }),
    )
    .min(1)
    .max(30),
});

/** Inheritance, transfer and correction move shares: an egalitarian register has none (entries and exits have their own acts). */
async function assertShareRegister(orgId: string) {
  if ((await getProfile(orgId))?.registerMode === "egalitarian")
    throw new DomainError("Într-o obște egalitară nu există cote: intrările și ieșirile de pe tabel se înregistrează din Actualizarea anuală a tabelului.");
}

export async function inheritanceAction(input: z.input<typeof inheritanceSchema>) {
  return run(async (ctx) => {
    await assertShareRegister(ctx.orgId);
    const v = inheritanceSchema.parse(input);
    if (!v.doc.docNumber) throw new DomainError("Completează numărul certificatului de moștenitor (sau al actului).");
    const quotas = v.heirs.map((h, i) => {
      const q = parseQuota(h.quota);
      if (!q || q.num === 0n) throw new DomainError("Moștenitorul {n}: cota „{quota}” nu este validă (ex. 1/2, 25%, 0,5).", { n: i + 1, quota: h.quota });
      return q;
    });
    if (!isWhole(sumFractions(quotas))) throw new DomainError("Cotele moștenitorilor trebuie să însumeze exact 1 (100 %).");
    const _newHeirs = v.heirs.filter((h) => !h.existingId).length;
    const { t } = await getT();
    const res = await recordInheritance(ctx.orgId, ctx.user.id, {
      deceasedId: v.deceasedId,
      deathDate: v.deathDate || null,
      effectiveDate: v.effectiveDate,
      doc: { ...v.doc, docType: v.doc.docType || t("Certificat de moștenitor") },
      heirs: v.heirs.map((h, i) => ({ existingId: h.existingId || null, fullName: h.fullName, locality: h.locality, quota: quotas[i], quotaLabel: h.quota })),
    });
    await markOnboarding(ctx.orgId, "mutation");
    return res;
  });
}

const transferSchema = z.object({
  fromId: z.string().uuid(),
  toId: z.string().uuid().optional().nullable(),
  toName: z.string().trim().max(160).optional().nullable(),
  toLocality: z.string().trim().max(120).optional().nullable(),
  shares: z.string().trim(),
  effectiveDate: z.string().min(8).max(10),
  doc,
});

export async function transferAction(input: z.input<typeof transferSchema>) {
  return run(async (ctx) => {
    await assertShareRegister(ctx.orgId);
    const v = transferSchema.parse(input);
    const units = parseShare(v.shares);
    if (units === null) throw new DomainError("Cota transferată nu este un număr valid.");
    const res = await recordTransfer(ctx.orgId, ctx.user.id, { ...v, units, doc: { ...v.doc, docType: v.doc.docType || "Act de transfer" } });
    await markOnboarding(ctx.orgId, "mutation");
    return res;
  });
}

const correctionSchema = z.object({
  commonerId: z.string().uuid(),
  shares: z.string().trim(),
  effectiveDate: z.string().min(8).max(10),
  doc,
});

export async function correctionAction(input: z.input<typeof correctionSchema>) {
  return run(async (ctx) => {
    await assertShareRegister(ctx.orgId);
    const v = correctionSchema.parse(input);
    const units = parseShare(v.shares);
    if (units === null) throw new DomainError("Cota nouă nu este un număr valid.");
    if (!v.doc.notes && !v.doc.docNumber) throw new DomainError("Motivează corecția: un act sau o notă explicativă.");
    const { t } = await getT();
    return recordCorrection(ctx.orgId, ctx.user.id, {
      commonerId: v.commonerId,
      newUnits: units,
      effectiveDate: v.effectiveDate,
      doc: { ...v.doc, docType: v.doc.docType || t("Corecție") },
    });
  });
}

export async function reverseAction(mutationId: string) {
  return run(async (ctx) => reverseMutation(ctx.orgId, ctx.user.id, z.string().uuid().parse(mutationId)));
}
