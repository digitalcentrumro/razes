import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Deleting a commons or an account, and the archive of all the person's commons, against a real throwaway database with the app's migrations.
 */
vi.mock("server-only", () => ({}));

const dir = mkdtempSync(path.join(tmpdir(), "razes-deletion-"));
process.env.DATABASE_URL = `pglite://${path.join(dir, "db")}`;
for (const k of ["DOCUMENTS_S3_ENDPOINT", "DOCUMENTS_S3_BUCKET"]) delete process.env[k];

async function unzip(stream: NodeJS.ReadableStream) {
  const chunks: Buffer[] = [];
  for await (const c of stream) chunks.push(Buffer.from(c as Buffer));
  return JSZip.loadAsync(Buffer.concat(chunks));
}

describe("deletion and the account archive", async () => {
  const { db, schema, dbHolder } = await import("@/server/db");
  const del = await import("@/server/deletion");
  const ex = await import("@/server/export/account-export");
  const { makeT } = await import("@/i18n/translate");
  const { eq } = await import("drizzle-orm");
  const profile = async (org: string) => (await db.select().from(schema.commonsProfile).where(eq(schema.commonsProfile.organizationId, org)))[0];
  const user = async (id: string) => (await db.select().from(schema.user).where(eq(schema.user.id, id)))[0];

  beforeAll(async () => {
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    // biome-ignore lint/suspicious/noExplicitAny: driver-specific db instance
    await migrate(dbHolder.db as any, { migrationsFolder: path.join(process.cwd(), "drizzle") });
    await db.insert(schema.user).values([
      { id: "ana", name: "Ana", email: "ana@example.test" },
      { id: "ion", name: "Ion", email: "ion@example.test" },
      { id: "adm", name: "Admin", email: "admin@example.test" },
    ]);
    // Ana alone in Brazi and Fagi (owner), owner with Ion in Stejari; Ion only a reader in Pini.
    for (const [id, name] of [
      ["brazi", "Obștea Brazi"],
      ["fagi", "Obștea Brazi"],
      ["stejari", "Composesoratul Stejari"],
      ["pini", "Obștea Pini"],
    ]) {
      await db.insert(schema.organization).values({ id, name, slug: id });
      await db.insert(schema.commonsProfile).values({ organizationId: id, legalName: name });
    }
    const m = (id: string, org: string, userId: string, role: string) => ({ id, organizationId: org, userId, role, createdAt: new Date() });
    await db
      .insert(schema.member)
      .values([
        m("m1", "brazi", "ana", "owner"),
        m("m2", "fagi", "ana", "owner"),
        m("m3", "stejari", "ana", "owner"),
        m("m4", "stejari", "ion", "admin"),
        m("m5", "pini", "ana", "member"),
        m("m6", "pini", "ion", "owner"),
      ]);
    await db.insert(schema.commoner).values({ organizationId: "brazi", registryNo: 1, fullName: "Pop Ion" });
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("the account archive: a folder per commons the person owns or administers (same names kept apart), plus the account's data", async () => {
    const commons = await ex.accountExportCommons("ana");
    expect(commons.map((c) => c.orgId).sort()).toEqual(["brazi", "fagi", "stejari"]);
    const zip = await unzip(ex.accountZip({ id: "ana", name: "Ana", email: "ana@example.test" }, makeT("ro"), "ro", commons));
    const names = Object.keys(zip.files);
    expect(names).toContain("Obștea Brazi/registrul-obstii.xlsx");
    expect(names).toContain("Obștea Brazi (2)/registrul-obstii.xlsx");
    expect(names).toContain("Composesoratul Stejari/CITITI-MA.txt");
    expect(names.some((n) => n.startsWith("Obștea Pini"))).toBe(false);
    const account = JSON.parse(await zip.file("contul-meu.json")!.async("string"));
    expect(account.account.email).toBe("ana@example.test");
    expect(account.commons).toHaveLength(4);
    expect(await zip.file("CITITI-MA.txt")!.async("string")).toContain("Obștea Brazi (2)/");
  });

  it("one archive every 10 minutes", async () => {
    const now = new Date();
    expect(await ex.claimAccountExport("ana", now)).toBe(true);
    expect(await ex.claimAccountExport("ana", new Date(now.getTime() + 60_000))).toBe(false);
    expect(await ex.accountExportWait("ana", new Date(now.getTime() + 60_000))).toBe(9);
    expect(await ex.claimAccountExport("ana", new Date(now.getTime() + 11 * 60_000))).toBe(true);
  });

  it("an account cannot go while it is the only owner of a commons others use", async () => {
    await expect(del.scheduleAccountDeletion("ana", { userId: "ana", name: "Ana" })).rejects.toThrow(/singurul proprietar/);
  });

  it("the owner schedules a commons' deletion: 30 days, asking twice keeps the date, cancelling brings it back", async () => {
    const when = await del.scheduleCommonsDeletion("stejari", { userId: "ana", name: "Ana" });
    expect(Math.round((when.getTime() - Date.now()) / 86_400_000)).toBe(30);
    expect((await profile("stejari")).deletionRequestedBy).toBe("ana");
    expect((await del.scheduleCommonsDeletion("stejari", { userId: "ana", name: "Ana" })).getTime()).toBe(when.getTime());
    expect(await del.cancelCommonsDeletion("stejari", "ana")).toBe(true);
    expect((await profile("stejari")).deletionScheduledAt).toBeNull();
  });

  it("an account goes with the commons only it uses: signed out, restored as it was when cancelled", async () => {
    await db.update(schema.member).set({ role: "owner" }).where(eq(schema.member.id, "m4"));
    await db
      .insert(schema.session)
      .values({ id: "s1", userId: "ana", token: "tok", expiresAt: new Date(Date.now() + 86_400_000), createdAt: new Date(), updatedAt: new Date() });
    const when = await del.scheduleAccountDeletion("ana", { userId: "ana", name: "Ana" });
    expect((await user("ana")).deletionScheduledAt?.getTime()).toBe(when.getTime());
    expect((await profile("brazi")).deletionScheduledAt?.getTime()).toBe(when.getTime());
    expect((await profile("fagi")).deletionScheduledAt?.getTime()).toBe(when.getTime());
    expect((await profile("stejari")).deletionScheduledAt).toBeNull();
    expect(await db.select().from(schema.session).where(eq(schema.session.userId, "ana"))).toHaveLength(0);
    // During the 30 days the owner still gets the commons that go with the account.
    expect((await ex.accountExportCommons("ana")).map((c) => c.orgId).sort()).toEqual(["brazi", "fagi", "stejari"]);
    expect(await del.cancelAccountDeletion("ana")).toBe(true);
    expect((await user("ana")).deletionScheduledAt).toBeNull();
    expect((await profile("brazi")).deletionScheduledAt).toBeNull();
    expect((await profile("fagi")).deletionScheduledAt).toBeNull();
  });

  it("a commons being deleted is left out of the archive for anyone but its owner", async () => {
    await db.update(schema.member).set({ role: "admin" }).where(eq(schema.member.id, "m4"));
    await del.scheduleCommonsDeletion("stejari", { userId: "ana", name: "Ana" });
    expect((await ex.accountExportCommons("ion")).map((c) => c.orgId)).toEqual(["pini"]);
    expect((await ex.accountExportCommons("ana")).map((c) => c.orgId)).toContain("stejari");
  });
});
