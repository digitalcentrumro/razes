import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { DOC_MAX_FILE, DOC_TYPES, type DocKind, docKindOf, extOf, storageLimit } from "@/lib/documents";
import { contentMatchesExtension } from "@/lib/file-sniff";
import { db, schema } from "./db";
import { bucketConfig, deleteObject, documentKey, getObject, putObject } from "./file-store";
import { audit, DomainError } from "./repo";

const { document, documentFile, commoner, mutation, assembly } = schema;

export type DocLinks = { commonerId?: string | null; mutationId?: string | null; assemblyId?: string | null };
export type DocMeta = { title: string; kind: DocKind; docNumber: string | null; docDate: string | null } & DocLinks;

/** The archive's documents (no bytes), newest first, with what each one is linked to. */
export async function listDocuments(orgId: string, filter: DocLinks = {}) {
  const where = [eq(document.organizationId, orgId)];
  if (filter.commonerId) where.push(eq(document.commonerId, filter.commonerId));
  if (filter.assemblyId) where.push(eq(document.assemblyId, filter.assemblyId));
  if (filter.mutationId) where.push(eq(document.mutationId, filter.mutationId));
  return db
    .select({
      id: document.id,
      title: document.title,
      kind: document.kind,
      docNumber: document.docNumber,
      docDate: document.docDate,
      fileName: document.fileName,
      mime: document.mime,
      size: document.size,
      createdAt: document.createdAt,
      commonerId: document.commonerId,
      commonerName: commoner.fullName,
      registryNo: commoner.registryNo,
      mutationId: document.mutationId,
      mutationSummary: mutation.summary,
      assemblyId: document.assemblyId,
      assemblyTitle: assembly.title,
      uploaderName: schema.user.name,
    })
    .from(document)
    .leftJoin(commoner, eq(commoner.id, document.commonerId))
    .leftJoin(mutation, eq(mutation.id, document.mutationId))
    .leftJoin(assembly, eq(assembly.id, document.assemblyId))
    .leftJoin(schema.user, eq(schema.user.id, document.uploadedBy))
    .where(and(...where))
    .orderBy(desc(document.createdAt));
}
export type DocRow = Awaited<ReturnType<typeof listDocuments>>[number];

/** Bytes used by the archive and its allowance (Number.MAX_SAFE_INTEGER when unlimited). */
export async function storageUse(orgId: string) {
  const [[u], [p]] = await Promise.all([
    db
      .select({ used: sql<number>`coalesce(sum(${document.size}), 0)`.mapWith(Number), count: sql<number>`count(*)`.mapWith(Number) })
      .from(document)
      .where(eq(document.organizationId, orgId)),
    db.select({ isDemo: schema.commonsProfile.isDemo }).from(schema.commonsProfile).where(eq(schema.commonsProfile.organizationId, orgId)),
  ]);
  const limit = storageLimit({ isDemo: !!p?.isDemo, limitGb: Number(process.env.ARCHIVE_LIMIT_GB) || null });
  return {
    used: u?.used ?? 0,
    count: u?.count ?? 0,
    limit: limit ?? Number.MAX_SAFE_INTEGER,
    unlimited: limit === null,
    demo: !!p?.isDemo,
  };
}

/** A member, register change or assembly may only be linked when it belongs to the same commons. */
async function checkLinks(orgId: string, l: DocLinks) {
  const own = async (table: typeof commoner | typeof mutation | typeof assembly, id: string) => {
    const [r] = await db
      .select({ id: table.id })
      .from(table)
      .where(and(eq(table.organizationId, orgId), eq(table.id, id)))
      .limit(1);
    if (!r) throw new DomainError("Legătura aleasă nu face parte din această obște.");
  };
  if (l.commonerId) await own(commoner, l.commonerId);
  if (l.mutationId) await own(mutation, l.mutationId);
  if (l.assemblyId) await own(assembly, l.assemblyId);
}

export async function createDocument(orgId: string, userId: string, file: { name: string; data: Buffer }, meta: DocMeta) {
  // A demo is open to anyone without an account: nothing a visitor picks is ever stored. The demo shows the upload in
  // the visitor's own browser instead (components/documents: local documents).
  const use = await storageUse(orgId);
  if (use.demo) throw new DomainError("În demo, documentele nu se încarcă pe server.");
  const ext = extOf(file.name);
  const mime = DOC_TYPES[ext];
  if (!mime) throw new DomainError("Se pot încărca PDF, imagini (JPG, PNG, WEBP, HEIC) și fișiere Word sau Excel.");
  if (file.data.length === 0) throw new DomainError("Fișierul „{name}” este gol.", { name: file.name });
  if (file.data.length > DOC_MAX_FILE) throw new DomainError("Fișierul „{name}” are peste 15 MB. Scanați-l la o rezoluție mai mică.", { name: file.name });
  if (!contentMatchesExtension(ext, file.data)) throw new DomainError("Conținutul fișierului „{name}” nu se potrivește cu tipul lui.", { name: file.name });
  if (use.used + file.data.length > use.limit)
    throw new DomainError(
      "Arhiva obștii a ajuns la limita stabilită pentru această instalare. Ștergeți documente vechi sau cereți administratorului să o mărească.",
    );
  await checkLinks(orgId, meta);
  const toBucket = !!bucketConfig();
  return db.transaction(async (tx) => {
    const [d] = await tx
      .insert(document)
      .values({
        organizationId: orgId,
        title: meta.title,
        kind: docKindOf(meta.kind),
        docNumber: meta.docNumber,
        docDate: meta.docDate,
        fileName: file.name.slice(0, 240),
        mime,
        size: file.data.length,
        storage: toBucket ? "s3" : "db",
        commonerId: meta.commonerId ?? null,
        mutationId: meta.mutationId ?? null,
        assemblyId: meta.assemblyId ?? null,
        uploadedBy: userId,
      })
      .returning({ id: document.id });
    // Inside the transaction: if the bucket refuses the file, no document row is left pointing at nothing.
    if (toBucket) await putObject(documentKey(orgId, d.id), file.data, mime);
    else await tx.insert(documentFile).values({ documentId: d.id, data: file.data });
    await audit(tx, orgId, userId, "upload", "document", d.id, { title: meta.title, file: file.name, size: file.data.length });
    return { id: d.id };
  });
}

/** One document with its bytes, only from the given commons, wherever its bytes are stored. */
export async function readDocument(orgId: string, id: string) {
  const [d] = await db
    .select({ id: document.id, fileName: document.fileName, mime: document.mime, storage: document.storage, inDb: documentFile.data })
    .from(document)
    .leftJoin(documentFile, eq(documentFile.documentId, document.id))
    .where(and(eq(document.organizationId, orgId), eq(document.id, id)))
    .limit(1);
  if (!d) return null;
  const data = d.storage === "s3" ? await getObject(documentKey(orgId, d.id)) : d.inDb;
  return data ? { id: d.id, fileName: d.fileName, mime: d.mime, data } : null;
}

/** The bucket copies of documents whose rows were just deleted (a failure only leaves an unreachable file, logged). */
export async function removeStoredFiles(orgId: string, docs: { id: string; storage: string }[]) {
  for (const d of docs)
    if (d.storage === "s3")
      await deleteObject(documentKey(orgId, d.id)).catch((e) => console.error("[documents] bucket delete failed", d.id, e instanceof Error ? e.message : e));
}

async function ownDocument(orgId: string, id: string) {
  const [d] = await db
    .select({ id: document.id, title: document.title, storage: document.storage })
    .from(document)
    .where(and(eq(document.organizationId, orgId), eq(document.id, id)))
    .limit(1);
  if (!d) throw new DomainError("Documentul nu există.");
  return d;
}

export async function updateDocument(orgId: string, userId: string, id: string, meta: DocMeta) {
  const d = await ownDocument(orgId, id);
  await checkLinks(orgId, meta);
  await db
    .update(document)
    .set({
      title: meta.title,
      kind: docKindOf(meta.kind),
      docNumber: meta.docNumber,
      docDate: meta.docDate,
      commonerId: meta.commonerId ?? null,
      mutationId: meta.mutationId ?? null,
      assemblyId: meta.assemblyId ?? null,
    })
    .where(eq(document.id, d.id));
  await audit(db, orgId, userId, "update", "document", d.id, { title: meta.title });
}

export async function deleteDocument(orgId: string, userId: string, id: string) {
  const d = await ownDocument(orgId, id);
  await db.delete(document).where(eq(document.id, d.id));
  await removeStoredFiles(orgId, [d]);
  await audit(db, orgId, userId, "delete", "document", d.id, { title: d.title });
}
