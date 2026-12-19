import { describe, expect, it } from "vitest";
import { duplicateGroups, nameKey, samePerson } from "@/lib/duplicates";
import { buildRows, detectColumns, fieldForHeader, parseStatus } from "@/lib/import-map";

describe("duplicates: same person or not", () => {
  it("ignores diacritics, case, punctuation and word order in names", () => {
    expect(nameKey("Bârsan  Vasile")).toBe(nameKey("vasile BARSAN"));
    expect(nameKey("Pop-Ion")).toBe(nameKey("Ion Pop"));
  });

  it("needs the same village, and different birth dates or phones mean two people", () => {
    const a = { fullName: "Pop Ion", locality: "Arini", birthDate: "1962-03-14", phone: "0740 123 456" };
    expect(samePerson(a, { fullName: "Ion Pop", locality: "ARINI", birthDate: "14.03.1962", phone: "+40 740 123 456" })).toEqual({ identical: true });
    expect(samePerson(a, { fullName: "Pop Ion", locality: "Poiana" })).toBeNull();
    expect(samePerson(a, { fullName: "Pop Ion", locality: "Arini", birthDate: "1990-01-01" })).toBeNull();
    expect(samePerson(a, { fullName: "Pop Ion", locality: "Arini", phone: "0755 000 000" })).toBeNull();
    // Missing data cannot tell them apart: a possible duplicate, not an identical one.
    expect(samePerson(a, { fullName: "Pop Ion", locality: "Arini" })).toEqual({ identical: false });
  });

  it("groups the register, keeping the lowest number first", () => {
    const people = [
      { registryNo: 7, fullName: "Pop Ion", locality: "Arini" },
      { registryNo: 2, fullName: "Ion Pop", locality: "Arini" },
      { registryNo: 3, fullName: "Stan Maria", locality: "Arini" },
      { registryNo: 9, fullName: "Pop Ion", locality: "Poiana" },
    ];
    const g = duplicateGroups(people);
    expect(g).toHaveLength(1);
    expect(g[0].members.map((m) => m.registryNo)).toEqual([2, 7]);
    expect(g[0].identical).toBe(true);
  });
});

describe("import: every column a register can have", () => {
  it("recognises percent, status and email headers", () => {
    expect(fieldForHeader("Procent")).toBe("percent");
    expect(fieldForHeader("%")).toBe("percent");
    expect(fieldForHeader("Stare")).toBe("status");
    expect(fieldForHeader("E-mail")).toBe("email");
    expect(fieldForHeader("Állapot")).toBe("status");
  });

  it("reads status words and rejects unknown ones", () => {
    expect(parseStatus("Activ")).toBe("active");
    expect(parseStatus("decedată")).toBe("deceased");
    expect(parseStatus("Succesiune în curs")).toBe("succession");
    expect(parseStatus("suspendat")).toBe("suspended");
    expect(parseStatus("plecat")).toBeNull();
  });

  it("maps the full example table and ignores the percent column", () => {
    const grid = [
      ["Nr", "Nume", "Localitate", "Cotă", "Procent", "Stare", "Telefon", "Email", "Adresă"],
      ["1", "Moldovan Ioan", "Valea Brazilor", "2,5", "0,29%", "Activ", "0740 123 456", "", "Str. Principală 12"],
      ["2", "Pop Maria", "Poiana Mare", "1,75", "0,20%", "Decedat", "", "maria.pop@exemplu.ro", ""],
      ["3", "Stan Elena", "Poiana Mare", "3", "0,35%", "plecat", "", "nu-e-email", ""],
    ];
    const d = detectColumns(grid);
    expect(d.fields).toEqual(["registryNo", "fullName", "locality", "shares", "percent", "status", "phone", "email", "address"]);
    const rows = buildRows(grid, d);
    expect(rows[0]).toMatchObject({ status: "active", phone: "0740 123 456", address: "Str. Principală 12", errors: [] });
    expect(rows[1]).toMatchObject({ status: "deceased", email: "maria.pop@exemplu.ro", errors: [] });
    expect(rows[2].errors).toHaveLength(2);
  });

  it("flags rows that repeat a member already in the commons, without a numbering error for the same person", () => {
    const grid = [
      ["Nr", "Nume", "Localitate", "Cotă"],
      ["4", "Pop Ion", "Arini", "2"],
      ["5", "Ion Pop", "Arini", "1"],
      ["6", "Stan Maria", "Arini", "1"],
      ["7", "Vlad Ana", "Arini", "1"],
    ];
    const existing = [
      { registryNo: 4, fullName: "Pop Ion", locality: "Arini" },
      { registryNo: 7, fullName: "Moraru Petru", locality: "Arini" },
    ];
    const rows = buildRows(grid, { ...detectColumns(grid), existing });
    expect(rows.map((r) => r.duplicateOf?.registryNo ?? null)).toEqual([4, 4, null, null]);
    expect(rows[0].errors).toEqual([]);
    expect(rows[3].errors).toContain("Nr. registru există deja în obște");
  });
});

describe("import: structures seen in real registers", () => {
  it("does not take phone, request or file numbers for the register number", () => {
    expect(fieldForHeader("Nr. telefon")).toBe("phone");
    expect(fieldForHeader("Nr. stânjeni")).toBe("shares");
    expect(fieldForHeader("Număr drepturi")).toBe("shares");
    expect(fieldForHeader("Nr. cerere")).toBeNull();
    expect(fieldForHeader("Nr. dosar")).toBeNull();
    expect(fieldForHeader("Nr. CF")).toBeNull();
    expect(fieldForHeader("Iktatószám")).toBeNull();
    expect(fieldForHeader("Adresa de e-mail")).toBe("email");
  });

  it("takes the heir, not the ancestor, from reconstitution annexes", () => {
    const grid = [
      ["Nr. crt.", "Numele autorului", "Suprafața (ha)", "Moștenitor (solicitant)", "Nr. cerere"],
      ["1", "Pop Gheorghe", "3", "Pop Ion", "112"],
    ];
    const d = detectColumns(grid);
    expect(d.fields).toEqual(["registryNo", "ignore", "shares", "fullName", "ignore"]);
    expect(buildRows(grid, d)[0]).toMatchObject({ registryNo: 1, fullName: "Pop Ion", shares: "3", errors: [] });
  });

  it("joins a share written as jugăr/hold and öl, or ha and ari", () => {
    const hold = [
      ["Sorszám", "Név", "Hold", "Négyszögöl"],
      ["1", "Kovács István", "2", "800"],
    ];
    const d = detectColumns(hold);
    expect(d.fields).toEqual(["registryNo", "fullName", "shares", "sharesOl"]);
    expect(buildRows(hold, d)[0]).toMatchObject({ shares: "2,5", errors: [] });
    const ha = [
      ["Nr", "Nume", "Ha", "Ari"],
      ["1", "Pop Ion", "1", "25"],
    ];
    expect(buildRows(ha, detectColumns(ha))[0]).toMatchObject({ shares: "1,25", errors: [] });
    // Only öl, no hold column: öl is the share itself.
    const ol = [
      ["Nr", "Nume", "Öl"],
      ["1", "Pop Ion", "545"],
    ];
    expect(detectColumns(ol).fields).toEqual(["registryNo", "fullName", "shares"]);
  });

  it("refuses two columns both chosen as the share", () => {
    const grid = [
      ["Nr", "Nume", "Cotă", "Cotă"],
      ["1", "Pop Ion", "2", "5"],
    ];
    const rows = buildRows(grid, { headerRow: 0, fields: ["registryNo", "fullName", "shares", "shares"] });
    expect(rows[0].errors).toContain("„Cotă” e aleasă la mai multe coloane; alegeți-o la una singură");
  });
});
