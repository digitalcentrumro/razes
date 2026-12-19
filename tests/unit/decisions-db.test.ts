import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/** Decisions to follow up, computed from a real (embedded, throwaway) database with the app's migrations. */
vi.mock("server-only", () => ({}));

const dir = mkdtempSync(path.join(tmpdir(), "razes-decisions-"));
process.env.DATABASE_URL = `pglite://${path.join(dir, "db")}`;

describe("adopted decisions", async () => {
  const { db, schema, dbHolder } = await import("@/server/db");
  const { listDecisions, openDecisionCount, currentPresident } = await import("@/server/governance");
  const ids = { closed: "", open: "" };

  beforeAll(async () => {
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    // biome-ignore lint/suspicious/noExplicitAny: driver-specific db instance
    await migrate(dbHolder.db as any, { migrationsFolder: path.join(process.cwd(), "drizzle") });
    await db.insert(schema.organization).values({ id: "o1", name: "Obștea", slug: "o1" });
    await db.insert(schema.commonsProfile).values({ organizationId: "o1", legalName: "Obștea" });
    const [a, b] = await db
      .insert(schema.commoner)
      .values([
        { organizationId: "o1", registryNo: 1, fullName: "A" },
        { organizationId: "o1", registryNo: 2, fullName: "B" },
      ])
      .returning({ id: schema.commoner.id });
    const assembly = (status: string, title: string) => ({
      organizationId: "o1",
      title,
      heldAt: "2026-03-15",
      status,
      votingMode: "equal",
      quorumBasis: "members",
      quorumPct: 51,
    });
    const [closed, open] = await db
      .insert(schema.assembly)
      .values([assembly("closed", "AGA 2026"), assembly("open", "AGA 2027")])
      .returning({ id: schema.assembly.id });
    ids.closed = closed.id;
    ids.open = open.id;
    for (const asm of [closed, open])
      await db.insert(schema.assemblyRoll).values([
        { organizationId: "o1", assemblyId: asm.id, commonerId: a.id, sharesUnits: 1, presence: "present" },
        { organizationId: "o1", assemblyId: asm.id, commonerId: b.id, sharesUnits: 1, presence: "present" },
      ]);
    const items = await db
      .insert(schema.agendaItem)
      .values([
        { organizationId: "o1", assemblyId: closed.id, position: 1, title: "Adoptată" },
        { organizationId: "o1", assemblyId: closed.id, position: 2, title: "Respinsă" },
        { organizationId: "o1", assemblyId: closed.id, position: 3, title: "Nevotată" },
        { organizationId: "o1", assemblyId: closed.id, position: 4, title: "Îndeplinită", followStatus: "done" },
        { organizationId: "o1", assemblyId: open.id, position: 1, title: "Din adunarea deschisă" },
      ])
      .returning({ id: schema.agendaItem.id, title: schema.agendaItem.title });
    const item = (t: string) => items.find((i) => i.title === t)?.id ?? "";
    await db.insert(schema.vote).values([
      { organizationId: "o1", agendaItemId: item("Adoptată"), commonerId: a.id, choice: "for" },
      { organizationId: "o1", agendaItemId: item("Adoptată"), commonerId: b.id, choice: "for" },
      { organizationId: "o1", agendaItemId: item("Respinsă"), commonerId: a.id, choice: "against" },
      { organizationId: "o1", agendaItemId: item("Respinsă"), commonerId: b.id, choice: "against" },
      { organizationId: "o1", agendaItemId: item("Îndeplinită"), commonerId: a.id, choice: "for" },
      { organizationId: "o1", agendaItemId: item("Îndeplinită"), commonerId: b.id, choice: "for" },
      { organizationId: "o1", agendaItemId: item("Din adunarea deschisă"), commonerId: a.id, choice: "for" },
      { organizationId: "o1", agendaItemId: item("Din adunarea deschisă"), commonerId: b.id, choice: "for" },
    ]);
    await db.insert(schema.boardMandate).values([
      { organizationId: "o1", role: "president", personName: "Fost", startDate: "2019-03-16", endDate: "2023-03-15" },
      { organizationId: "o1", role: "president", personName: "Actual", startDate: "2023-03-16", endDate: "2027-03-15" },
      { organizationId: "o1", role: "president", personName: "Ales pentru mai târziu", startDate: "2027-03-16", endDate: "2031-03-15" },
    ]);
  });
  afterAll(async () => {
    await dbHolder.client.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it("lists only what closed assemblies adopted, with the follow-up status", async () => {
    const groups = await listDecisions("o1");
    expect(groups.map((g) => g.assembly.id)).toEqual([ids.closed]);
    expect(groups[0].decisions.map((d) => [d.title, d.status])).toEqual([
      ["Adoptată", "todo"],
      ["Îndeplinită", "done"],
    ]);
    expect(await openDecisionCount("o1")).toBe(1);
    expect(await listDecisions("someone-else")).toEqual([]);
  });
  it("finds the president in office on a given day", async () => {
    expect(await currentPresident("o1", "2026-12-17")).toBe("Actual");
    expect(await currentPresident("o1", "2027-04-01")).toBe("Ales pentru mai târziu");
    expect(await currentPresident("o1", "2018-01-01")).toBeNull();
  });
});
