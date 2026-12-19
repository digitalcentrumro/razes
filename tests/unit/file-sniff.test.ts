import { describe, expect, it } from "vitest";
import { contentMatchesExtension } from "@/lib/file-sniff";

const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(16).fill(0x20)]);
const text = (s: string) => new TextEncoder().encode(s);

describe("upload content sniffing", () => {
  it("accepts real files", () => {
    expect(contentMatchesExtension("xlsx", bytes(0x50, 0x4b, 0x03, 0x04))).toBe(true);
    expect(contentMatchesExtension("PDF", text("%PDF-1.7 ..."))).toBe(true);
    expect(contentMatchesExtension("jpg", bytes(0xff, 0xd8, 0xff, 0xe0))).toBe(true);
    expect(contentMatchesExtension("png", bytes(0x89, 0x50, 0x4e, 0x47))).toBe(true);
    expect(contentMatchesExtension("webp", text("RIFF\u0000\u0000\u0000\u0000WEBPVP8 "))).toBe(true);
    expect(contentMatchesExtension("heic", text("\u0000\u0000\u0000\u0018ftypheic"))).toBe(true);
    expect(contentMatchesExtension("csv", text("Nr;Nume;Cotă\n1;Popa Ion;2,5"))).toBe(true);
  });
  it("refuses renamed files", () => {
    expect(contentMatchesExtension("pdf", text("MZ\u0090\u0000"))).toBe(false); // an .exe renamed to .pdf
    expect(contentMatchesExtension("xlsx", text("Nr;Nume"))).toBe(false); // a CSV renamed to .xlsx
    expect(contentMatchesExtension("csv", bytes(0x50, 0x4b, 0x03, 0x04, 0x00))).toBe(false); // binary named .csv
    expect(contentMatchesExtension("exe", text("anything"))).toBe(false);
  });
});
