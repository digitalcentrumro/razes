import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/** The archive against a real (embedded, throwaway) database with the app's migrations. */
vi.mock("server-only", () => ({}));

const dir = mkdtempSync(path.join(tmpdir(), "razes-docs-"));
process.env.DATABASE_URL = `pglite://${path.join(dir, "db")}`;

const pdf = (kb: number) => Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(kb * 1024 - 9, 32)]);
const meta = (over: Record<string, unknown> = {}) => ({ title: "Statut", kind: "statute" as const, docNumber: null, docDate: null, ...over });

describe("document archive", async () => {
  const { db, schema, dbHolder } = await import("@/server/db");
  const docs = await import("@/server/documents");
  const store = await import("@/server/file-store");
  // With DOCUMENTS_S3_* set, the same tests run against the real bucket; otherwise files stay in the database.
  const live = !!store.bucketConfig();
  const ids = { a1: "", b1: "", mutation: "", assembly: "" };

  beforeAll(async () => {
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    // biome-ignore lint/suspicious/noExplicitAny: driver-specific db instance
    await migrate(dbHolder.db as any, { migrationsFolder: path.join(process.cwd(), "drizzle") });
    for (const [org, demo] of [
      ["A", false],
      ["B", false],
      ["C", true],
    ] as const) {
      await db.insert(schema.organization).values({ id: org, name: org, slug: org });
      await db.insert(schema.commonsProfile).values({ organizationId: org, legalName: org, isDemo: demo });
    }
    await db.insert(schema.user).values({ id: "u", name: "U", email: "u@example.test" });
    const [a1] = await db.insert(schema.commoner).values({ organizationId: "A", registryNo: 1, fullName: "Pop Ion" }).returning({ id: schema.commoner.id });
    const [b1] = await db.insert(schema.commoner).values({ organizationId: "B", registryNo: 1, fullName: "Rus Ana" }).returning({ id: schema.commoner.id });
    const [m] = await db
      .insert(schema.mutation)
      .values({ organizationId: "A", kind: "inheritance", effectiveDate: "2025-01-01", summary: "Moștenire" })
      .returning({ id: schema.mutation.id });
    const [as] = await db
      .insert(schema.assembly)
      .values({ organizationId: "A", title: "AGA", heldAt: "2026-03-15", votingMode: "equal", quorumBasis: "members", quorumPct: 51 })
      .returning({ id: schema.assembly.id });
    Object.assign(ids, { a1: a1.id, b1: b1.id, mutation: m.id, assembly: as.id });
  });
  afterAll(async () => {
    if (live) for (const org of ["A", "B", "C"]) await store.deleteOrgFiles(org);
    await dbHolder.client.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it("stores a document with its links and serves its bytes only to its own commons", async () => {
    const r = await docs.createDocument(
      "A",
      "u",
      { name: "cert.pdf", data: pdf(10) },
      meta({ commonerId: ids.a1, mutationId: ids.mutation, assemblyId: ids.assembly }),
    );
    const list = await docs.listDocuments("A", { commonerId: ids.a1 });
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ commonerName: "Pop Ion", mutationSummary: "Moștenire", assemblyTitle: "AGA", mime: "application/pdf", size: 10 * 1024 });
    expect((await docs.readDocument("A", r.id))?.data.subarray(0, 4).toString()).toBe("%PDF");
    const [row] = await db.select({ storage: schema.document.storage }).from(schema.document);
    expect(row.storage).toBe(live ? "s3" : "db");
    if (live) expect(await store.listObjects("documents/A/")).toEqual([store.documentKey("A", r.id)]);
    expect(await docs.readDocument("B", r.id)).toBeNull();
    expect(await docs.listDocuments("B")).toEqual([]);
    const journal = await db.select().from(schema.auditLog);
    expect(journal.map((j) => `${j.action}:${j.entity}`)).toContain("upload:document");
  });
  it("refuses another commons' member, a wrong type, a disguised file and a too large one", async () => {
    await expect(docs.createDocument("A", "u", { name: "x.pdf", data: pdf(1) }, meta({ commonerId: ids.b1 }))).rejects.toThrow("Legătura aleasă");
    await expect(docs.createDocument("A", "u", { name: "x.exe", data: pdf(1) }, meta())).rejects.toThrow("Se pot încărca");
    await expect(docs.createDocument("A", "u", { name: "x.pdf", data: Buffer.from("MZ not a pdf") }, meta())).rejects.toThrow("nu se potrivește");
    await expect(docs.createDocument("A", "u", { name: "x.pdf", data: pdf(16 * 1024) }, meta())).rejects.toThrow("peste 15 MB");
    await expect(docs.createDocument("A", "u", { name: "x.pdf", data: Buffer.alloc(0) }, meta())).rejects.toThrow("este gol");
  });
  it("has no limit by default, and stops at the space the installation sets (ARCHIVE_LIMIT_GB)", async () => {
    expect(await docs.storageUse("B")).toMatchObject({ limit: Number.MAX_SAFE_INTEGER, unlimited: true, demo: false });
    process.env.ARCHIVE_LIMIT_GB = "5";
    const free = await docs.storageUse("B");
    expect(free).toMatchObject({ limit: 5 * 1024 * 1024 * 1024, unlimited: false, demo: false });
    // An archive almost full: three recorded documents of nearly 5 GB together (the bytes are not needed to count the space).
    const part = Math.floor((free.limit - 1024) / 3);
    const big = await db
      .insert(schema.document)
      .values([1, 2, 3].map((i) => ({ organizationId: "B", title: `Mare ${i}`, kind: "other", fileName: "mare.pdf", mime: "application/pdf", size: part })))
      .returning({ id: schema.document.id });
    await expect(docs.createDocument("B", "u", { name: "one-more.pdf", data: pdf(2) }, meta())).rejects.toThrow("Arhiva obștii a ajuns la limita stabilită");
    await db.delete(schema.document).where(
      (await import("drizzle-orm")).inArray(
        schema.document.id,
        big.map((b) => b.id),
      ),
    );
    delete process.env.ARCHIVE_LIMIT_GB;
  });
  it("never stores anything a demo visitor picks", async () => {
    await expect(docs.createDocument("C", "u", { name: "x.pdf", data: pdf(1) }, meta())).rejects.toThrow("În demo, documentele nu se încarcă");
    expect(await docs.listDocuments("C")).toEqual([]);
    if (live) expect(await store.listObjects("documents/C/")).toEqual([]);
  });
  it("corrects details, and deleting removes the file too", async () => {
    const [d] = await docs.listDocuments("A", { commonerId: ids.a1 });
    await docs.updateDocument("A", "u", d.id, meta({ title: "Certificat nr. 5", kind: "inheritance", commonerId: null, mutationId: null, assemblyId: null }));
    expect(await docs.listDocuments("A", { commonerId: ids.a1 })).toEqual([]);
    await expect(docs.updateDocument("B", "u", d.id, meta())).rejects.toThrow("Documentul nu există");
    await expect(docs.deleteDocument("B", "u", d.id)).rejects.toThrow("Documentul nu există");
    await docs.deleteDocument("A", "u", d.id);
    expect(await docs.readDocument("A", d.id)).toBeNull();
    expect((await db.select().from(schema.documentFile)).some((f) => f.documentId === d.id)).toBe(false);
    if (live) expect(await store.listObjects("documents/A/")).not.toContain(store.documentKey("A", d.id));
  });
  it("keeps the document when its member is deleted, without the link", async () => {
    const r = await docs.createDocument("A", "u", { name: "c.pdf", data: pdf(1) }, meta({ commonerId: ids.a1 }));
    for (const d of await docs.listDocuments("A")) if (d.id !== r.id) await docs.deleteDocument("A", "u", d.id);
    await db.delete(schema.commoner).where((await import("drizzle-orm")).eq(schema.commoner.id, ids.a1));
    const [left] = await docs.listDocuments("A");
    expect(left).toMatchObject({ id: r.id, commonerId: null });
  });
});
