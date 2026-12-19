"use server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { parseBirthDate } from "@/lib/domain/egalitarian";
import { duplicateGroups } from "@/lib/duplicates";
import { planUpdates } from "@/lib/member-update";
import { db, schema } from "../db";
import { removeStoredFiles } from "../documents";
import { importRowSchema, toImportRow } from "../import-rows";
import { audit, DomainError, getCommoner, getProfile, importCommoners, listCommoners, markOnboarding, removeFromRegister } from "../repo";
import { run } from "./_run";

const today = () => new Date().toISOString().slice(0, 10);

const rowSchema = importRowSchema;

async function isEgalitarian(orgId: string) {
  return (await getProfile(orgId))?.registerMode === "egalitarian";
}

export async function importMembersAction(input: { rows: z.input<typeof rowSchema>[]; docNumber?: string; docDate?: string; docType?: string }) {
  return run(async (ctx) => {
    const rows = z.array(rowSchema).min(1).max(10000).parse(input.rows);
    const egal = await isEgalitarian(ctx.orgId);
    const parsed = rows.map((r, i) => toImportRow(r, i + 1, egal));
    // A register number may be used again only if its holder was taken out as a wrong entry.
    const wanted = new Set(parsed.map((r) => r.registryNo).filter((n): n is number => n != null));
    if (wanted.size) {
      const taken = (await listCommoners(ctx.orgId, { includeDeleted: true })).filter((c) => !c.voidedAt && wanted.has(c.registryNo)).map((c) => c.registryNo);
      if (taken.length)
        throw new DomainError("Numerele {nos} sunt deja în registru. Alegeți „— nu se importă —” la coloana cu numărul sau corectați numerele.", {
          nos: taken.slice(0, 8).join(", "),
        });
    }
    // Only members who get shares / a right count (minors on an egalitarian list do not).
    const { t } = await getT();
    const res = await importCommoners(ctx.orgId, ctx.user.id, parsed, {
      effectiveDate: input.docDate || today(),
      doc: { docType: input.docType || t("Anexa validată / listă membri"), docNumber: input.docNumber || null, docDate: input.docDate || null },
      summary: `Import: ${parsed.length} membri`,
    });
    await markOnboarding(ctx.orgId, "registry");
    return { mutationId: res.mutationId, count: res.count };
  });
}

export async function addMemberAction(input: {
  fullName: string;
  locality?: string;
  address?: string;
  phone?: string;
  email?: string;
  shares?: string;
  birthDate?: string;
  status?: "active" | "deceased" | "succession" | "suspended";
}) {
  return run(async (ctx) => {
    const r = toImportRow(rowSchema.parse(input), null, await isEgalitarian(ctx.orgId));
    const res = await importCommoners(ctx.orgId, ctx.user.id, [r], {
      effectiveDate: today(),
      summary: `Membru adăugat: ${r.fullName}`,
    });
    return { mutationId: res.mutationId, count: res.count };
  });
}

const updateSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string().trim().min(2).max(160),
  locality: z.string().trim().max(120).optional().nullable(),
  address: z.string().trim().max(240).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  email: z
    .union([z.literal(""), z.email().max(160)])
    .optional()
    .nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  status: z.enum(["active", "deceased", "succession", "suspended", "minor", "exited"]),
  deathDate: z.string().trim().max(10).optional().nullable(),
  birthDate: z.string().trim().max(20).optional().nullable(),
});

export async function updateMemberAction(input: z.input<typeof updateSchema>) {
  return run(async (ctx) => {
    const v = updateSchema.parse(input);
    const egal = await isEgalitarian(ctx.orgId);
    const birthDate = parseBirthDate(v.birthDate);
    if (v.birthDate && !birthDate) throw new DomainError("Data nașterii „{value}” nu este validă (ex. 14.03.1962).", { value: v.birthDate });
    const c = await getCommoner(ctx.orgId, v.id);
    if (!c) throw new DomainError("Membrul nu există.");
    if (egal && v.status !== c.status && (["minor", "exited", "deceased"].includes(v.status) || ["minor", "exited", "deceased"].includes(c.status)))
      throw new DomainError("Intrarea și ieșirea de pe tabel se înregistrează cu actul lor, din pagina membrului, nu din editarea datelor.");
    if (!egal && (v.status === "minor" || v.status === "exited")) throw new DomainError("Date invalide. Verifică câmpurile marcate.");
    if (!egal && v.status === "deceased" && c.units > 0)
      throw new DomainError("Un membru care încă are cote se marchează „Succesiune în curs”. „Decedat” rezultă din înregistrarea moștenirii.");
    const res = await db
      .update(schema.commoner)
      .set({ ...v, birthDate, email: v.email || null, deathDate: v.deathDate || null })
      .where(and(eq(schema.commoner.organizationId, ctx.orgId), eq(schema.commoner.id, v.id)))
      .returning({ id: schema.commoner.id });
    if (!res.length) throw new DomainError("Membrul nu există.");
    await audit(db, ctx.orgId, ctx.user.id, "update", "commoner", v.id, { status: v.status });
    return null;
  });
}

export async function archiveMemberAction(id: string, restore = false) {
  return run(async (ctx) => {
    const c = await getCommoner(ctx.orgId, z.string().uuid().parse(id));
    if (!c) throw new DomainError("Membrul nu există.");
    // Archived members hold no shares, so restoring one never changes the active-member count.
    if (!restore && c.units > 0)
      throw (await isEgalitarian(ctx.orgId))
        ? new DomainError("Membrul este încă pe tabel. Înregistrează întâi ieșirea de pe tabel.")
        : new DomainError("Membrul încă deține cote. Înregistrează întâi moștenirea sau transferul cotelor.");
    await db
      .update(schema.commoner)
      .set({ deletedAt: restore ? null : new Date() })
      .where(and(eq(schema.commoner.organizationId, ctx.orgId), eq(schema.commoner.id, c.id)));
    await audit(db, ctx.orgId, ctx.user.id, restore ? "restore" : "archive", "commoner", c.id);
    return null;
  });
}

export async function dismissOnboardingAction() {
  return run(async (ctx) => {
    await markOnboarding(ctx.orgId, "dismissed");
    return null;
  });
}

/**
 * GDPR erasure for a single person: keeps the share history (the register must stay consistent and auditable)
 * but removes everything that identifies them. Only for archived members with no shares.
 */
export async function anonymizeMemberAction(id: string) {
  return run(async (ctx) => {
    const c = await getCommoner(ctx.orgId, z.string().uuid().parse(id));
    if (!c) throw new DomainError("Membrul nu există.");
    if (!c.deletedAt || c.units > 0) throw new DomainError("Se pot anonimiza doar membrii arhivați, fără cote.");
    const { t } = await getT();
    const anon = t("Persoană anonimizată (nr. {n})", { n: c.registryNo });
    let erased: { id: string; storage: string }[] = [];
    await db.transaction(async (tx) => {
      await tx
        .update(schema.commoner)
        .set({
          fullName: anon,
          locality: null,
          address: null,
          phone: null,
          email: null,
          notes: null,
          deathDate: null,
          birthDate: null,
        })
        .where(and(eq(schema.commoner.organizationId, ctx.orgId), eq(schema.commoner.id, c.id)));
      // Acts attached to the person (certificates, contracts) carry the very data being erased: they go too.
      erased = await tx
        .delete(schema.document)
        .where(and(eq(schema.document.organizationId, ctx.orgId), eq(schema.document.commonerId, c.id)))
        .returning({ id: schema.document.id, storage: schema.document.storage });
      // The register history keeps every entry, but the sentences describing them ("Transfer de la X către Y",
      // "Moștenire după X") no longer name the person.
      if (c.fullName.trim().length >= 3) {
        const touched = tx
          .select({ id: schema.shareEntry.mutationId })
          .from(schema.shareEntry)
          .where(and(eq(schema.shareEntry.organizationId, ctx.orgId), eq(schema.shareEntry.commonerId, c.id)));
        await tx
          .update(schema.mutation)
          .set({ summary: sql`replace(${schema.mutation.summary}, ${c.fullName}, ${anon})` })
          .where(and(eq(schema.mutation.organizationId, ctx.orgId), inArray(schema.mutation.id, touched)));
      }
    });
    await removeStoredFiles(ctx.orgId, erased);
    await audit(db, ctx.orgId, ctx.user.id, "anonymize", "commoner", c.id);
    return null;
  });
}

/** The members already in the commons, for the import to flag rows that repeat one of them (plus every number in use). */
export async function existingMembersAction() {
  return run(async (ctx) => {
    const all = await listCommoners(ctx.orgId, { includeDeleted: true });
    return {
      members: all
        .filter((c) => !c.deletedAt)
        .map((c) => ({
          id: c.id,
          status: c.status,
          units: c.units,
          registryNo: c.registryNo,
          fullName: c.fullName,
          locality: c.locality,
          address: c.address,
          phone: c.phone,
          email: c.email,
          birthDate: c.birthDate,
        })),
      // Numbers of entries taken out as mistakes are free again; every other number (archived members too) is not.
      takenNos: all.filter((c) => !c.voidedAt).map((c) => c.registryNo),
    };
  });
}

/** "Verifică duplicatele": members of the register that look like the same person (see lib/duplicates). */
export async function findDuplicatesAction() {
  return run(async (ctx) => {
    const all = await listCommoners(ctx.orgId);
    return duplicateGroups(all).map((g) => ({
      identical: g.identical,
      members: g.members.map((c) => ({
        id: c.id,
        registryNo: c.registryNo,
        fullName: c.fullName,
        locality: c.locality,
        address: c.address,
        phone: c.phone,
        email: c.email,
        birthDate: c.birthDate,
        status: c.status,
        units: c.units,
      })),
    }));
  });
}

const removeSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(20000),
  reason: z.string().trim().min(3).max(200),
});

/** "Scoate din registru" for members entered by mistake: one correction in the register, then archived (see repo). */
export async function removeMembersAction(input: z.input<typeof removeSchema>) {
  return run(async (ctx) => {
    const v = removeSchema.parse(input);
    return removeFromRegister(ctx.orgId, ctx.user.id, { ids: v.ids, reason: v.reason, effectiveDate: today() });
  });
}

const sheetUpdateSchema = z.object({
  overwrite: z.boolean(),
  rows: z
    .array(
      z.object({
        registryNo: z.number().int().positive().nullable(),
        fullName: z.string().trim().max(160).nullable().optional(),
        locality: z.string().trim().max(120).nullable().optional(),
        address: z.string().trim().max(240).nullable().optional(),
        phone: z.string().trim().max(40).nullable().optional(),
        email: z
          .union([z.literal(""), z.email().max(160)])
          .nullable()
          .optional(),
        birthDate: z.string().trim().max(20).nullable().optional(),
        status: z.enum(["active", "deceased", "succession", "suspended"]).nullable().optional(),
      }),
    )
    .min(1)
    .max(20000),
});

/**
 * "Actualizez membrii existenți": fills in (or corrects) member details from a spreadsheet, matched by register number,
 * with the same rules the preview showed (lib/member-update). Shares are never touched; an empty cell erases nothing.
 */
export async function updateMembersFromSheetAction(input: z.input<typeof sheetUpdateSchema>) {
  return run(async (ctx) => {
    const v = sheetUpdateSchema.parse(input);
    const egal = await isEgalitarian(ctx.orgId);
    const members = await listCommoners(ctx.orgId);
    const plans = planUpdates(v.rows, members, { overwrite: v.overwrite, egalitarian: egal }).filter((p) => p.member && p.changes.length);
    await db.transaction(async (tx) => {
      for (const p of plans) {
        const set: Record<string, string | null> = {};
        for (const c of p.changes) set[c.field] = c.to;
        await tx
          .update(schema.commoner)
          .set(set)
          .where(and(eq(schema.commoner.organizationId, ctx.orgId), eq(schema.commoner.id, (p.member as { id: string }).id)));
      }
      await audit(tx, ctx.orgId, ctx.user.id, "sheet_update", "commoner", null, {
        count: plans.length,
        fields: [...new Set(plans.flatMap((p) => p.changes.map((c) => c.field)))],
      });
    });
    return { updated: plans.length };
  });
}

const contactSchema = z.object({
  id: z.string().uuid(),
  locality: z.string().trim().max(120),
  address: z.string().trim().max(240),
  phone: z.string().trim().max(40),
});

/** "Completează" from the missing-contact report: only the locality, address and phone, nothing else of the member. */
export async function updateContactAction(input: z.input<typeof contactSchema>) {
  return run(async (ctx) => {
    const v = contactSchema.parse(input);
    const res = await db
      .update(schema.commoner)
      .set({ locality: v.locality || null, address: v.address || null, phone: v.phone || null })
      .where(and(eq(schema.commoner.organizationId, ctx.orgId), eq(schema.commoner.id, v.id)))
      .returning({ id: schema.commoner.id });
    if (!res.length) throw new DomainError("Membrul nu există.");
    await audit(db, ctx.orgId, ctx.user.id, "update", "commoner", v.id, { contact: true });
    return null;
  });
}
