import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const fs = await import("@/server/file-store");

const env = {
  DOCUMENTS_S3_ENDPOINT: "https://t3.storageapi.dev",
  DOCUMENTS_S3_BUCKET: "razes-docs",
  DOCUMENTS_S3_ACCESS_KEY_ID: "id",
  DOCUMENTS_S3_SECRET_ACCESS_KEY: "secret",
};

describe("documents bucket settings", () => {
  it("is off until every credential is there", () => {
    expect(fs.bucketConfig({})).toBeNull();
    expect(fs.bucketConfig({ ...env, DOCUMENTS_S3_SECRET_ACCESS_KEY: "" })).toBeNull();
    expect(fs.bucketConfig(env)?.region).toBe("auto");
  });
  it("builds virtual-hosted URLs, or path-style when asked, encoding each part of the key", () => {
    const cfg = fs.bucketConfig(env);
    if (!cfg) throw new Error("no config");
    expect(fs.objectUrl(cfg, "documents/org 1/doc").href).toBe("https://razes-docs.t3.storageapi.dev/documents/org%201/doc");
    const path = fs.bucketConfig({ ...env, DOCUMENTS_S3_PATH_STYLE: "true" });
    if (!path) throw new Error("no config");
    expect(fs.objectUrl(path, "documents/a/b").href).toBe("https://t3.storageapi.dev/razes-docs/documents/a/b");
  });
  it("keeps each commons' files under its own prefix", () => {
    expect(fs.documentKey("org1", "doc1")).toBe("documents/org1/doc1");
  });
});

// Against the real bucket, only when its credentials are in the environment (never in CI by default).
describe.skipIf(!fs.bucketConfig())("documents bucket, live", () => {
  it("stores, reads, lists and deletes a file, then purges a whole commons", async () => {
    const org = `test-${randomUUID()}`;
    const data = Buffer.from(`%PDF-1.4 razes test ${Date.now()} ăîșțâ`);
    await fs.putObject(fs.documentKey(org, "a"), data, "application/pdf");
    await fs.putObject(fs.documentKey(org, "b"), data, "application/pdf");
    expect(await fs.getObject(fs.documentKey(org, "a"))).toEqual(data);
    expect((await fs.listObjects(`documents/${org}/`)).sort()).toEqual([fs.documentKey(org, "a"), fs.documentKey(org, "b")]);
    await fs.deleteObject(fs.documentKey(org, "a"));
    expect(await fs.getObject(fs.documentKey(org, "a"))).toBeNull();
    await fs.deleteOrgFiles(org);
    expect(await fs.listObjects(`documents/${org}/`)).toEqual([]);
  }, 60_000);
});
