"use server";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { admitMembers, DomainError, getProfile, markOnboarding, removeMember } from "../repo";
import { run } from "./_run";

const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const doc = z.object({
  docType: z.string().trim().max(120).optional().nullable(),
  docNumber: z.string().trim().max(60).optional().nullable(),
  docDate: z.string().trim().max(10).optional().nullable(),
  docIssuer: z.string().trim().max(160).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

async function requireEgalitarian(orgId: string) {
  if ((await getProfile(orgId))?.registerMode !== "egalitarian") throw new DomainError("Această operație este doar pentru obștile egalitare.");
}

/** Put people who turned 18 on the owners' table (usually after the general assembly that approves the yearly table). */
export async function admitAction(input: { ids: string[]; effectiveDate: string; doc?: z.input<typeof doc> }) {
  return run(async (ctx) => {
    await requireEgalitarian(ctx.orgId);
    const v = z.object({ ids: z.array(z.string().uuid()).min(1).max(5000), effectiveDate: iso, doc: doc.optional() }).parse(input);
    const { t } = await getT();
    const res = await admitMembers(ctx.orgId, ctx.user.id, {
      ids: v.ids,
      effectiveDate: v.effectiveDate,
      doc: { ...v.doc, docType: v.doc?.docType || t("Hotărârea adunării generale"), docDate: v.doc?.docDate || null },
    });
    await markOnboarding(ctx.orgId, "mutation");
    return res;
  });
}

/** Take a member off the owners' table: death (with the death certificate), renunciation or another reason. */
export async function removeAction(input: {
  id: string;
  reason: "death" | "renounce" | "other";
  deathDate?: string | null;
  effectiveDate: string;
  doc?: z.input<typeof doc>;
}) {
  return run(async (ctx) => {
    await requireEgalitarian(ctx.orgId);
    const v = z
      .object({
        id: z.string().uuid(),
        reason: z.enum(["death", "renounce", "other"]),
        deathDate: iso.optional().nullable().or(z.literal("")),
        effectiveDate: iso,
        doc: doc.optional(),
      })
      .parse(input);
    // The register has legal value: a death leaves the table with its certificate, like an inheritance needs its certificate.
    if (v.reason === "death" && !v.doc?.docNumber?.trim()) throw new DomainError("Completează numărul certificatului de deces.");
    if (v.reason !== "death" && !v.doc?.notes && !v.doc?.docNumber) throw new DomainError("Motivează ieșirea: un act sau o notă explicativă.");
    const { t } = await getT();
    const docType = v.doc?.docType || (v.reason === "death" ? t("Certificat de deces") : v.reason === "renounce" ? t("Cerere de renunțare") : null);
    const out = await removeMember(ctx.orgId, ctx.user.id, {
      id: v.id,
      reason: v.reason,
      deathDate: v.deathDate || null,
      effectiveDate: v.effectiveDate,
      doc: { ...v.doc, docType, docDate: v.doc?.docDate || null },
    });
    return out;
  });
}
