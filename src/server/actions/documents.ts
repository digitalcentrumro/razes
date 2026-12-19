"use server";
import { z } from "zod";
import { DOC_KINDS } from "@/lib/documents";
import { deleteDocument, updateDocument } from "../documents";
import { run } from "./_run";

const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((s) => s || null);
const link = z
  .string()
  .uuid()
  .optional()
  .nullable()
  .or(z.literal("").transform(() => null));

const metaSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1).max(200),
  kind: z.enum(DOC_KINDS),
  docNumber: opt(80),
  docDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable()
    .or(z.literal("").transform(() => null)),
  commonerId: link,
  mutationId: link,
  assemblyId: link,
});

/** Correct a document's title, kind, number, date or what it is linked to (the file itself stays). */
export async function updateDocumentAction(input: z.input<typeof metaSchema>) {
  return run(async (ctx) => {
    const v = metaSchema.parse(input);
    await updateDocument(ctx.orgId, ctx.user.id, v.id, { ...v, docDate: v.docDate ?? null });
    return null;
  });
}

export async function deleteDocumentAction(id: string) {
  return run(async (ctx) => {
    await deleteDocument(ctx.orgId, ctx.user.id, z.string().uuid().parse(id));
    return null;
  });
}
