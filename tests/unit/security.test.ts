import { describe, expect, it } from "vitest";
import { breachCount } from "@/lib/password";
import { passwordScore } from "@/lib/password-strength";
import { decryptBackup, encryptBackup, keysToPrune, listKeys, signS3 } from "@/server/backup/crypto";

describe("passwords", () => {
  it("parses the HIBP range response", () => {
    const body = "0018A45C4D1DEF81644B54AB7F969B88D65:3\r\n00D4F6E8FA6EECAD2A3AA415EEC418D38EC:0\r\n";
    expect(breachCount(body, "0018a45c4d1def81644b54ab7f969b88d65")).toBe(3);
    expect(breachCount(body, "00D4F6E8FA6EECAD2A3AA415EEC418D38EC")).toBe(0);
    expect(breachCount(body, "FFFF")).toBe(0);
  });
  it("scores strength by length and variety", () => {
    expect(passwordScore("scurt")).toBe(0);
    expect(passwordScore("1234567890ab")).toBe(1);
    expect(passwordScore("Paduri-Vrancea-2026")).toBe(4);
  });
});

describe("off-site backup", () => {
  it("round-trips through AES-256-GCM and rejects a wrong key", () => {
    const data = Buffer.from("razes backup payload ".repeat(100));
    const file = encryptBackup(data, "o-fraza-lunga-de-test");
    expect(file.subarray(0, 4).toString()).toBe("RZB1");
    expect(decryptBackup(file, "o-fraza-lunga-de-test").equals(data)).toBe(true);
    expect(() => decryptBackup(file, "alta-fraza")).toThrow();
  });
  it("signs S3 requests like the AWS SigV4 reference example", () => {
    // AWS docs, "Example: GET Object" (sig-v4-header-based-auth).
    const h = signS3({
      method: "GET",
      url: new URL("https://examplebucket.s3.amazonaws.com/test.txt"),
      headers: { Range: "bytes=0-9" },
      accessKeyId: "AKIAIOSFODNN7EXAMPLE",
      secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
      region: "us-east-1",
      date: new Date("2013-05-24T00:00:00Z"),
    });
    expect(h.Authorization).toContain("SignedHeaders=host;range;x-amz-content-sha256;x-amz-date");
    expect(h.Authorization).toContain("Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41");
  });
  it("keeps the newest 8 backups", () => {
    const keys = Array.from({ length: 10 }, (_, i) => `razes/backup-2026-0${Math.floor(i / 9) + 1}-${String(10 + i).padStart(2, "0")}.rzb`);
    expect(keysToPrune(keys, 8)).toHaveLength(2);
    expect(listKeys("<Contents><Key>razes/backup-a.rzb</Key></Contents><Contents><Key>b&amp;c</Key></Contents>")).toEqual(["razes/backup-a.rzb", "b&c"]);
  });
});

describe("temporary passwords", () => {
  it("are three groups of four easy-to-read characters, different every time", async () => {
    const { temporaryPassword } = await import("@/lib/temp-password");
    const a = temporaryPassword();
    expect(a).toMatch(/^[a-km-np-z2-9]{4}-[a-km-np-z2-9]{4}-[a-km-np-z2-9]{4}$/);
    expect(a).not.toMatch(/[01ilo]/);
    expect(temporaryPassword()).not.toBe(a);
    expect(temporaryPassword(() => new Uint8Array(12))).toBe("aaaa-aaaa-aaaa");
  });
});
