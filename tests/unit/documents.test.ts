import { describe, expect, it } from "vitest";
import { DOC_TYPES, docKindOf, extOf, formatBytes, opensInline, storageLimit, titleFromFileName } from "@/lib/documents";
import { contentMatchesExtension } from "@/lib/file-sniff";

const MB = 1024 * 1024;

describe("document rules", () => {
  it("has no archive limit unless the installation sets one; the demo stays small", () => {
    expect(storageLimit()).toBeNull();
    expect(storageLimit({ limitGb: 20 })).toBe(20 * 1024 * MB);
    expect(storageLimit({ limitGb: 0 })).toBeNull();
    expect(storageLimit({ isDemo: true, limitGb: 20 })).toBe(25 * MB);
  });
  it("starts the title from the file name", () => {
    expect(titleFromFileName("certificat_mostenitor Pop  Ion.pdf")).toBe("certificat mostenitor Pop Ion");
    expect(titleFromFileName(".pdf")).toBe(".pdf");
    expect(titleFromFileName(`${"a".repeat(300)}.pdf`)).toHaveLength(200);
  });
  it("knows the types it accepts and which ones open in the browser", () => {
    expect(extOf("Scan 01.JPG")).toBe("jpg");
    expect(extOf("fara-extensie")).toBe("");
    expect(DOC_TYPES[extOf("a.exe")]).toBeUndefined();
    expect(opensInline("application/pdf")).toBe(true);
    expect(opensInline("image/heic")).toBe(false);
    expect(opensInline("application/vnd.openxmlformats-officedocument.wordprocessingml.document")).toBe(false);
    expect(docKindOf("court")).toBe("court");
    expect(docKindOf("bogus")).toBe("other");
  });
  it("checks the content, not only the name", () => {
    const pdf = new TextEncoder().encode("%PDF-1.4 ...");
    const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0]);
    expect(contentMatchesExtension("pdf", pdf)).toBe(true);
    expect(contentMatchesExtension("docx", zip)).toBe(true);
    expect(contentMatchesExtension("pdf", zip)).toBe(false);
    expect(contentMatchesExtension("jpg", pdf)).toBe(false);
  });
  it("writes sizes people can read", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(1.5 * MB)).toBe("1,5 MB");
    expect(formatBytes(2048 * MB)).toBe("2 GB");
  });
});
