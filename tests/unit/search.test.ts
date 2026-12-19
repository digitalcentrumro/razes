import { describe, expect, it } from "vitest";
import { matches, normalizeSearch } from "@/lib/search";

describe("diacritic-insensitive search", () => {
  it("ignores Romanian diacritics in both comma and cedilla forms", () => {
    expect(matches("Bârsan Vasile", "barsan")).toBe(true);
    expect(matches("Ștefan Ion", "stefan")).toBe(true);
    expect(matches("Ştefan Ion", "stefan")).toBe(true);
    expect(matches("Țurcanu Valeriu", "turcanu")).toBe(true);
    expect(matches("Ţurcanu Valeriu", "ţurcanu")).toBe(true);
  });
  it("ignores Hungarian accents", () => {
    expect(matches("Székely Mária", "szekely")).toBe(true);
    expect(matches("Kőrösi Győző", "korosi gyozo")).toBe(true);
  });
  it("matches words in any order and across fields", () => {
    expect(matches(["Pop Maria", "Poiana Mare", 12], "maria poiana")).toBe(true);
    expect(matches(["Pop Maria", "Poiana Mare", 12], "12")).toBe(true);
    expect(matches("Pop Maria", "ion")).toBe(false);
    expect(normalizeSearch("  Ana   Ștefănescu ")).toBe("ana stefanescu");
  });
});
