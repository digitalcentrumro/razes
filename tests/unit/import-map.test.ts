import { describe, expect, it } from "vitest";
import { buildRows, detectColumns, fieldForHeader, gridFromText, splitCsvLine } from "@/lib/import-map";

describe("assisted import: column detection", () => {
  it("reads Romanian and Hungarian headers, with or without diacritics", () => {
    expect(fieldForHeader("Nr. crt.")).toBe("registryNo");
    expect(fieldForHeader("Numele și prenumele")).toBe("fullName");
    expect(fieldForHeader("Prenume")).toBe("firstName");
    expect(fieldForHeader("Localitatea")).toBe("locality");
    expect(fieldForHeader("Cota (stânjeni)")).toBe("shares");
    expect(fieldForHeader("Data nașterii")).toBe("birthDate");
    expect(fieldForHeader("Név")).toBe("fullName");
    expect(fieldForHeader("Sorszám")).toBe("registryNo");
    expect(fieldForHeader("Település")).toBe("locality");
    expect(fieldForHeader("Hatar")).toBeNull();
    expect(fieldForHeader("")).toBeNull();
  });

  it("finds the header below a title line and maps the columns", () => {
    const grid = [
      ["Composesoratul Valea Brazilor - anexa 1"],
      ["Nr.", "Nume", "Prenume", "Localitate", "Cota"],
      ["1", "Pop", "Ion", "Arini", "2,5"],
      ["2", "Stan", "Maria", "Arini", "1"],
    ];
    const d = detectColumns(grid);
    expect(d.headerRow).toBe(1);
    expect(d.fields).toEqual(["registryNo", "fullName", "firstName", "locality", "shares"]);
    const rows = buildRows(grid, d);
    expect(rows.map((r) => [r.registryNo, r.fullName, r.locality, r.shares, r.errors.length])).toEqual([
      [1, "Pop Ion", "Arini", "2,5", 0],
      [2, "Stan Maria", "Arini", "1", 0],
    ]);
    expect(rows[0].units).toBeGreaterThan(rows[1].units);
  });

  it("guesses columns from the content when there is no header", () => {
    const grid = [
      ["1", "Pop Ion", "Arini", "14.03.1962"],
      ["2", "Stan Maria", "Arini", "02.11.1970"],
    ];
    const d = detectColumns(grid, { egalitarian: true });
    expect(d.headerRow).toBe(-1);
    expect(d.fields).toEqual(["registryNo", "fullName", "locality", "birthDate"]);
    const rows = buildRows(grid, { ...d, egalitarian: true });
    expect(rows.every((r) => r.errors.length === 0)).toBe(true);
  });
});

describe("assisted import: validation", () => {
  const grid = [
    ["Nr", "Nume", "Localitate", "Cota"],
    ["1", "Pop Ion", "Arini", "2"],
    ["1", "Stan Maria", "Arini", "x"],
    ["3", "", "Arini", "1"],
    ["4", "Pop Ion", "Arini", ""],
    ["", "", "", ""],
    ["Total", "", "", "3"],
  ];
  const d = detectColumns(grid);

  it("flags missing names, bad shares, duplicate numbers and repeated names; skips totals and blank lines", () => {
    const rows = buildRows(grid, { ...d, existingNos: new Set([4]) });
    expect(rows).toHaveLength(4);
    expect(rows[0].errors).toContain("Nr. registru apare de mai multe ori");
    expect(rows[1].errors).toEqual(expect.arrayContaining(["Cota nu e un număr", "Nr. registru apare de mai multe ori"]));
    expect(rows[2].errors).toContain("Lipsește numele");
    expect(rows[3].errors).toEqual(expect.arrayContaining(["Lipsește cota", "Nr. registru există deja în obște"]));
    expect(rows[0].warnings).toContain("Același nume și localitate apar de mai multe ori");
  });

  it("applies the admin's corrections and skipped rows", () => {
    const rows = buildRows(grid, { ...d, edits: { 2: { shares: "1,5", registryNo: "2" }, 3: { fullName: "Bucur Aurel" } }, skip: new Set([4]) });
    expect(rows.map((r) => r.errors)).toEqual([[], [], []]);
    expect(rows[1].shares).toBe("1,5");
    expect(rows[2].fullName).toBe("Bucur Aurel");
  });
});

describe("assisted import: text and CSV", () => {
  it("splits pasted text and quoted CSV", () => {
    expect(gridFromText("1\tPop Ion\t2,5\n2\tStan Maria\t1")).toEqual([
      ["1", "Pop Ion", "2,5"],
      ["2", "Stan Maria", "1"],
    ]);
    expect(splitCsvLine('1,"Pop, Ion","str. ""Mare"" 3",2', ",")).toEqual(["1", "Pop, Ion", 'str. "Mare" 3', "2"]);
  });
});

describe("rows repeated inside the same file", () => {
  const grid = [
    ["Nr.", "Nume", "Sat", "Data nașterii"],
    ["3", "Rusu Gheorghe", "Podu Nărujei", "15/06/1990"],
    ["4", "Rusu Gheorghe", "Podu Nărujei", "15/06/1990"],
    ["5", "Rusu Gheorghe", "Podu Nărujei", "01/01/1960"],
  ];
  it("marks an identical repeat with the row it repeats, not a namesake with another birth date", () => {
    const d = detectColumns(grid, { egalitarian: true });
    const rows = buildRows(grid, { ...d, egalitarian: true });
    expect(rows[0].repeatOfRow).toBeUndefined();
    expect(rows[1].repeatOfRow).toBe(2);
    expect(rows[2].repeatOfRow).toBeUndefined();
    expect(rows[2].warnings).toContain("Același nume și localitate apar de mai multe ori");
  });
  it("shares: a different share is not a repeat", () => {
    const g = [
      ["Nr", "Nume", "Localitate", "Cotă"],
      ["1", "Pop Ion", "Bădeni", "1,5"],
      ["2", "Pop Ion", "Bădeni", "1,5"],
      ["3", "Pop Ion", "Bădeni", "2"],
    ];
    const rows = buildRows(g, detectColumns(g));
    expect(rows.map((r) => r.repeatOfRow)).toEqual([undefined, 2, undefined]);
  });
});
