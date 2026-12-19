import { NextResponse } from "next/server";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { DOC_KINDS, DOC_MAX_FILE } from "@/lib/documents";
import { canWrite, errorText } from "@/server/actions/_run";
import { createDocument } from "@/server/documents";
import { DomainError, getProfile } from "@/server/repo";
import { orgContext } from "@/server/session";

const metaSchema = z.object({
  title: z.string().trim().min(1).max(200),
  kind: z.enum(DOC_KINDS),
  docNumber: z
    .string()
    .trim()
    .max(80)
    .transform((s) => s || null),
  docDate: z
    .string()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/)
    .transform((s) => s || null),
  commonerId: z
    .string()
    .uuid()
    .or(z.literal(""))
    .transform((s) => s || null),
  mutationId: z
    .string()
    .uuid()
    .or(z.literal(""))
    .transform((s) => s || null),
  assemblyId: z
    .string()
    .uuid()
    .or(z.literal(""))
    .transform((s) => s || null),
});

/** Upload one document to the commons' archive (multipart: file + its details). Owners and admins only. */
export async function POST(req: Request) {
  const { t } = await getT();
  const fail = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });
  const ctx = await orgContext();
  if (!ctx) return fail(t("Sesiunea a expirat. Autentifică-te din nou."), 401);
  if (!canWrite(ctx.role)) return fail(t("Ai acces doar pentru citire în această obște. Cere unui administrator să facă modificarea."), 403);
  // A demo never stores what a visitor picks: refused before the body is even read.
  if ((await getProfile(ctx.orgId))?.isDemo) return fail(t("În demo, documentele nu se încarcă pe server."), 403);
  if (Number(req.headers.get("content-length") ?? 0) > DOC_MAX_FILE + 64 * 1024)
    return fail(t("Fișierul are peste 15 MB. Scanați-l la o rezoluție mai mică."), 413);
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail(t("Fișierul nu a putut fi citit. Încercați din nou."));
  }
  const file = form.get("file");
  if (!file || typeof file !== "object" || !("arrayBuffer" in file)) return fail(t("Alegeți un fișier."));
  const field = (k: string) => String(form.get(k) ?? "");
  const meta = metaSchema.safeParse({
    title: field("title"),
    kind: field("kind") || "other",
    docNumber: field("docNumber"),
    docDate: field("docDate"),
    commonerId: field("commonerId"),
    mutationId: field("mutationId"),
    assemblyId: field("assemblyId"),
  });
  if (!meta.success) return fail(t("Date invalide. Verifică câmpurile marcate."));
  try {
    const r = await createDocument(ctx.orgId, ctx.user.id, { name: file.name, data: Buffer.from(await file.arrayBuffer()) }, meta.data);
    return NextResponse.json({ ok: true, id: r.id });
  } catch (e) {
    if (e instanceof DomainError) return fail(await errorText(e));
    console.error("[document upload]", e instanceof Error ? e.message : "unknown error");
    return fail(t("A apărut o eroare neașteptată. Încearcă din nou."), 500);
  }
}
