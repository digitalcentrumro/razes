import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/** The full export (zip: Excel, documents, JSON, read-me) against a real throwaway database with the app's migrations. */
vi.mock("server-only", () => ({}));

const dir = mkdtempSync(path.join(tmpdir(), "razes-export-"));
process.env.DATABASE_URL = `pglite://${path.join(dir, "db")}`;

const pdf = (text: string) => Buffer.from(`%PDF-1.4\n${text}\n%%EOF\n`);

async function unzip(stream: NodeJS.ReadableStream) {
  const chunks: Buffer[] = [];
  for await (const c of stream) chunks.push(Buffer.from(c as Buffer));
  return JSZip.loadAsync(Buffer.concat(chunks));
}

describe("full export", async () => {
  const { db, schema, dbHolder } = await import("@/server/db");
  const { makeT } = await import("@/i18n/translate");
  const { buildFullExport, excelDateTime, isoLocal, safeName } = await import("@/server/export/full-export");
  const { exportZip } = await import("@/server/export/zip");
  const docs = await import("@/server/documents");
  const store = await import("@/server/file-store");
  const live = !!store.bucketConfig();
  const ORG = "exp-org";
  const ids = { pop: "", rus: "", item: "", assembly: "", mutation: "" };

  beforeAll(async () => {
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    // biome-ignore lint/suspicious/noExplicitAny: driver-specific db instance
    await migrate(dbHolder.db as any, { migrationsFolder: path.join(process.cwd(), "drizzle") });
    await db.insert(schema.organization).values({ id: ORG, name: "Composesoratul Test", slug: "test" });
    await db.insert(schema.commonsProfile).values({ organizationId: ORG, legalName: "Composesoratul Șoimeni", shareUnit: "stânjeni", shareDecimals: 2 });
    await db.insert(schema.user).values({ id: "u1", name: "Ana Secretar", email: "ana@example.test" });
    const [pop] = await db
      .insert(schema.commoner)
      .values({ organizationId: ORG, registryNo: 1, fullName: "Pop Ion", locality: "Șoimeni" })
      .returning({ id: schema.commoner.id });
    const [rus] = await db
      .insert(schema.commoner)
      .values({ organizationId: ORG, registryNo: 2, fullName: "Rus Ana", locality: "Șoimeni" })
      .returning({ id: schema.commoner.id });
    const [m] = await db
      .insert(schema.mutation)
      .values({
        organizationId: ORG,
        kind: "import",
        effectiveDate: "2001-06-12",
        summary: "Înscris din anexa validată",
        docType: "Anexa",
        docNumber: "1187",
        createdBy: "u1",
        createdAt: new Date("2026-12-17T21:33:10Z"),
      })
      .returning({ id: schema.mutation.id });
    await db.insert(schema.shareEntry).values([
      { organizationId: ORG, mutationId: m.id, commonerId: pop.id, deltaUnits: 2_000_000 },
      { organizationId: ORG, mutationId: m.id, commonerId: rus.id, deltaUnits: 3_500_000 },
    ]);
    const [a] = await db
      .insert(schema.assembly)
      .values({ organizationId: ORG, title: "AGA 2026", heldAt: "2026-03-15", votingMode: "weighted", quorumBasis: "shares", quorumPct: 51, status: "closed" })
      .returning({ id: schema.assembly.id });
    await db.insert(schema.assemblyRoll).values([
      { organizationId: ORG, assemblyId: a.id, commonerId: pop.id, sharesUnits: 2_000_000, presence: "present" },
      { organizationId: ORG, assemblyId: a.id, commonerId: rus.id, sharesUnits: 3_500_000, presence: "proxy", proxyName: "Rus Maria" },
    ]);
    const [item] = await db
      .insert(schema.agendaItem)
      .values({ organizationId: ORG, assemblyId: a.id, position: 1, title: "Aprobarea bugetului", followStatus: "in_progress", followOwner: "Consiliul" })
      .returning({ id: schema.agendaItem.id });
    await db.insert(schema.vote).values([
      { organizationId: ORG, agendaItemId: item.id, commonerId: pop.id, choice: "for" },
      { organizationId: ORG, agendaItemId: item.id, commonerId: rus.id, choice: "for" },
    ]);
    const [d] = await db
      .insert(schema.distribution)
      .values({ organizationId: ORG, title: "Lemne 2026", kind: "wood", unit: "m³", totalAmount: "11.00", basis: "shares", status: "final" })
      .returning({ id: schema.distribution.id });
    await db.insert(schema.allocation).values([
      { organizationId: ORG, distributionId: d.id, commonerId: pop.id, amount: "4.00", tax: "0", net: "4.00", deliveredAt: new Date("2026-10-04T07:00:00Z") },
      { organizationId: ORG, distributionId: d.id, commonerId: rus.id, amount: "7.00", tax: "0", net: "7.00" },
    ]);
    await db
      .insert(schema.boardMandate)
      .values({ organizationId: ORG, role: "president", personName: "Pop Ion", commonerId: pop.id, startDate: "2024-03-10", endDate: "2028-03-10" });
    await db
      .insert(schema.auditLog)
      .values({ organizationId: ORG, actorId: "u1", action: "inheritance", entity: "mutation", at: new Date("2026-05-09T09:00:00Z") });
    Object.assign(ids, { pop: pop.id, rus: rus.id, item: item.id, assembly: a.id, mutation: m.id });
    // Two documents with the same date and title: both must reach the zip, under different names.
    for (const n of [1, 2])
      await docs.createDocument(
        ORG,
        "u1",
        { name: `cert${n}.pdf`, data: pdf(`cert ${n}`) },
        {
          title: "Certificat: Pop/Ion?",
          kind: "inheritance",
          docNumber: "119",
          docDate: "2026-05-09",
          commonerId: pop.id,
        },
      );
  });
  afterAll(async () => {
    if (live) await store.deleteOrgFiles(ORG);
    await dbHolder.client.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it("shows times as Romanian wall-clock time and makes names safe for every system", () => {
    // 21:33 UTC in December is 23:33 in Romania (UTC+2); in July 08:00 UTC is 11:00 (UTC+3).
    expect(excelDateTime("2026-12-17T21:33:10Z")?.toISOString()).toBe("2026-12-17T23:33:10.000Z");
    expect(isoLocal("2026-12-17T21:33:10Z")).toBe("2026-12-17T23:33:10+02:00");
    expect(isoLocal("2026-07-01T08:00:00Z")).toBe("2026-07-01T11:00:00+03:00");
    expect(safeName('Certificat: Pop/Ion? "x"')).toBe("Certificat Pop-Ion x");
    expect(safeName("Certificat nr. 119/2026")).toBe("Certificat nr. 119-2026");
    expect(safeName("  ...  ")).toBe("document");
  });

  it("puts the workbook, the documents in folders, the JSON and the read-me in one zip", async () => {
    const t = makeT("ro");
    const ex = await buildFullExport(ORG, t, "ro", "Ana Secretar");
    expect(ex.name).toMatch(/^razes-export-composesoratul-soimeni-\d{4}-\d{2}-\d{2}$/);
    const zip = await unzip(exportZip(ORG, ex, t));
    const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
    expect(names).toEqual(
      expect.arrayContaining([
        "registrul-obstii.xlsx",
        "date-complete.json",
        "CITITI-MA.txt",
        "documente/Certificat de moștenitor/2026-05-09 Certificat Pop-Ion.pdf",
        "documente/Certificat de moștenitor/2026-05-09 Certificat Pop-Ion (2).pdf",
      ]),
    );
    // The files are the uploaded bytes.
    const first = await zip.file("documente/Certificat de moștenitor/2026-05-09 Certificat Pop-Ion.pdf")?.async("string");
    expect(first).toContain("cert ");

    const readme = (await zip.file("CITITI-MA.txt")?.async("string")) ?? "";
    expect(readme).toContain("Composesoratul Șoimeni");
    expect(readme).toContain("ora României");
    expect(readme).not.toContain("Nu s-au putut include");

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await zip.file("registrul-obstii.xlsx")?.async("nodebuffer")) as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      "Obștea",
      "Membri și cote",
      "Schimbări în registru",
      "Adunări",
      "Prezență",
      "Hotărâri",
      "Voturi",
      "Împărțiri",
      "Ce a primit fiecare",
      "Conducere",
      "Documente",
      "Jurnal",
    ]);
    const members = wb.getWorksheet("Membri și cote");
    expect(members?.getRow(1).getCell(4).value).toBe("Cotă (stânjeni)");
    // Shares in the commons' unit (2 stânjeni), not the stored micro-units (2,000,000).
    expect(members?.getRow(2).getCell(2).value).toBe("Pop Ion");
    expect(members?.getRow(2).getCell(4).value).toBe(2);
    const changes = wb.getWorksheet("Schimbări în registru");
    // Recorded at 21:33 UTC, shown as 23:33 Romanian time.
    const at = changes?.getRow(2).getCell(14).value as Date;
    expect(at.toISOString()).toBe("2026-12-17T23:33:10.000Z");
    expect(changes?.getRow(2).getCell(14).numFmt).toBe("dd.mm.yyyy hh:mm");
    expect(changes?.getRow(2).getCell(13).value).toBe("Ana Secretar");
    const roll = wb.getWorksheet("Prezență");
    expect(roll?.getRow(3).values).toEqual(expect.arrayContaining(["Rus Ana", "Prin procură", "Rus Maria"]));
    const decisions = wb.getWorksheet("Hotărâri");
    expect(decisions?.getRow(2).values).toEqual(expect.arrayContaining(["Aprobarea bugetului", "Adoptată", "În lucru", "Consiliul"]));
    const votes = wb.getWorksheet("Voturi");
    expect(votes?.getRow(2).values).toEqual(expect.arrayContaining(["Pop Ion", "Pentru"]));
    const got = wb.getWorksheet("Ce a primit fiecare");
    expect(got?.getRow(3).values).toEqual(expect.arrayContaining(["Lemne 2026", "Rus Ana", 7]));
    expect(wb.getWorksheet("Conducere")?.getRow(2).values).toEqual(expect.arrayContaining(["Președinte", "Pop Ion"]));
    expect(wb.getWorksheet("Jurnal")?.getRow(2).values).toEqual(expect.arrayContaining(["Ana Secretar", "a înregistrat o moștenire"]));
    const docSheet = wb.getWorksheet("Documente");
    expect(docSheet?.getRow(2).values).toEqual(expect.arrayContaining(["documente/Certificat de moștenitor/2026-05-09 Certificat Pop-Ion.pdf"]));

    const json = JSON.parse((await zip.file("date-complete.json")?.async("string")) ?? "{}");
    expect(json.format).toBe("razes-export");
    expect(json.exportedAt).toMatch(/\+0[23]:00$/);
    expect(json.members[0]).toMatchObject({ registryNo: 1, name: "Pop Ion", share: 2 });
    expect(json.members[0]).not.toHaveProperty("organizationId");
    expect(json.assemblies[0].roll[1]).toMatchObject({ registryNo: 2, name: "Rus Ana", presence: "proxy", share: 3.5 });
    expect(json.assemblies[0].agenda[0]).toMatchObject({ result: "adopted", votes: [{ registryNo: 1, name: "Pop Ion", choice: "for" }, expect.anything()] });
    expect(json.registerChanges[0].recordedAt).toBe("2026-12-17T23:33:10+02:00");
    expect(json.documents[0].file).toBe("documente/Certificat de moștenitor/2026-05-09 Certificat Pop-Ion.pdf");
    const raw = JSON.stringify(json);
    for (const internal of ["organizationId", "metadata", "membersOverSince", "demoExpiresAt", "reminderSentAt"]) expect(raw).not.toContain(internal);
  });

  it("names a document it could not read in the read-me and still finishes the zip", async () => {
    const t = makeT("ro");
    const ex = await buildFullExport(ORG, t, "ro", "Ana Secretar");
    // A document whose bytes are gone (row left without its file).
    const [row] = await db
      .insert(schema.document)
      .values({ organizationId: ORG, title: "Act pierdut", kind: "other", fileName: "pierdut.pdf", mime: "application/pdf", size: 10, storage: "db" })
      .returning({ id: schema.document.id });
    ex.files.push({ id: row.id, path: "documente/Alt document/pierdut.pdf", title: "Act pierdut" });
    const zip = await unzip(exportZip(ORG, ex, t));
    expect(zip.file("documente/Alt document/pierdut.pdf")).toBeNull();
    const readme = (await zip.file("CITITI-MA.txt")?.async("string")) ?? "";
    expect(readme).toContain("Nu s-au putut include 1 documente");
    expect(readme).toContain("Act pierdut");
  });

  it("writes everything in Hungarian for a Hungarian reader", async () => {
    const t = makeT("hu");
    const ex = await buildFullExport(ORG, t, "hu", "Ana Secretar");
    const zip = await unzip(exportZip(ORG, ex, t));
    const names = Object.keys(zip.files);
    expect(names).toEqual(expect.arrayContaining(["kozbirtokossagi-nyilvantartas.xlsx", "teljes-adatok.json", "OLVASS-EL.txt"]));
    expect(names.some((n) => n.startsWith("dokumentumok/"))).toBe(true);
  });
});
