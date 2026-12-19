import { describe, expect, it } from "vitest";
import { buildRows, detectColumns } from "@/lib/import-map";
import { planUpdates } from "@/lib/member-update";

const member = (o: Partial<Parameters<typeof planUpdates>[1][number]> & { registryNo: number }) => ({
  id: `m${o.registryNo}`,
  fullName: "Pop Ion",
  locality: "Arini",
  address: null,
  phone: null,
  email: null,
  birthDate: null,
  status: "active",
  units: 2_000_000,
  ...o,
});

describe("update existing members from a spreadsheet", () => {
  it("matches by number, fills empty fields and keeps different values unless asked", () => {
    const members = [member({ registryNo: 1, phone: "0740 111 222" }), member({ registryNo: 2, fullName: "Stan Maria" })];
    const rows = [
      { registryNo: 1, phone: "0755 000 000", address: "Nr. 12" },
      { registryNo: 2, fullName: "Stan Maria", email: "maria@exemplu.ro" },
      { registryNo: 9, phone: "0700 000 000" },
    ];
    const keep = planUpdates(rows, members, { overwrite: false, egalitarian: false });
    expect(keep[0].changes).toEqual([{ field: "address", from: null, to: "Nr. 12" }]);
    expect(keep[0].kept.map((c) => c.field)).toEqual(["phone"]);
    expect(keep[1].changes).toEqual([{ field: "email", from: null, to: "maria@exemplu.ro" }]);
    expect(keep[2].error).toBeTruthy();
    const replace = planUpdates(rows, members, { overwrite: true, egalitarian: false });
    expect(replace[0].changes.map((c) => c.field)).toEqual(["address", "phone"]);
  });

  it("never erases with an empty cell, ignores formatting-only differences and keeps 'deceased' for members without shares", () => {
    const members = [member({ registryNo: 1, phone: "0740111222", birthDate: "1962-03-14" }), member({ registryNo: 2, units: 0 })];
    const plans = planUpdates(
      [
        { registryNo: 1, phone: "0740 111 222", birthDate: "14.03.1962", locality: "" },
        { registryNo: 2, status: "deceased" },
      ],
      members,
      { overwrite: true, egalitarian: false },
    );
    expect(plans[0].changes).toEqual([]);
    expect(plans[1].changes).toEqual([{ field: "status", from: "active", to: "deceased" }]);
  });

  it("marks a member who still holds shares as in succession, not deceased", () => {
    const plans = planUpdates([{ registryNo: 1, status: "deceased" }], [member({ registryNo: 1 })], { overwrite: true, egalitarian: false });
    expect(plans[0].changes).toEqual([{ field: "status", from: "active", to: "succession" }]);
  });

  it("in update mode the sheet needs the number, not the name or the share", () => {
    const grid = [
      ["Nr", "Telefon"],
      ["1", "0740 111 222"],
      ["", "0755 000 000"],
    ];
    const rows = buildRows(grid, { ...detectColumns(grid), update: true });
    expect(rows[0].errors).toEqual([]);
    expect(rows[1].errors).toContain("Lipsește Nr. registru");
  });
});

describe("update existing members of an egalitarian commons", () => {
  const today = "2026-12-16";
  it("fills in birth dates and contacts but never moves anyone on or off the table", () => {
    const members = [
      member({ registryNo: 1, units: 1_000_000 }), // on the table, no birth date
      member({ registryNo: 2, units: 0, status: "minor", birthDate: "2010-05-01" }),
      member({ registryNo: 3, units: 1_000_000, birthDate: null }),
    ];
    const plans = planUpdates(
      [
        { registryNo: 1, birthDate: "14.03.1962", phone: "0740 111 222" },
        { registryNo: 2, birthDate: "01.05.2000" },
        { registryNo: 3, birthDate: "01.01.2015", status: "deceased" },
      ],
      members,
      { overwrite: true, egalitarian: true, today },
    );
    expect(plans[0].changes.map((c) => c.field)).toEqual(["phone", "birthDate"]);
    expect(plans[1].changes).toEqual([]);
    expect(plans[1].kept[0].note).toMatch(/intrarea pe tabel/);
    expect(plans[2].changes).toEqual([]);
    expect(plans[2].kept[0].note).toMatch(/ieșirea de pe tabel/);
  });
});

describe("county and locality lists", () => {
  it("finds the county from how it is usually written and searches villages without diacritics", async () => {
    const { countyByName, searchPlaces } = await import("@/lib/geo/match");
    const { COUNTIES } = await import("@/lib/geo/counties");
    expect(COUNTIES).toHaveLength(42);
    expect(countyByName("Mures")?.slug).toBe("mures");
    expect(countyByName("Județul Bistrița-Năsăud")?.slug).toBe("bistrita-nasaud");
    expect(countyByName("Municipiul București")?.slug).toBe("bucuresti");
    expect(countyByName("Atlantida")).toBeNull();
    const places = [
      { name: "Abud", of: "com. Ghindari" },
      { name: "Abuș", of: "com. Mica" },
      { name: "Ghindari", of: "" },
    ];
    expect(searchPlaces(places, "abus").map((p) => p.name)).toEqual(["Abuș"]);
    expect(searchPlaces(places, "ghindari").map((p) => p.name)).toEqual(["Ghindari", "Abud"]);
  });
});
