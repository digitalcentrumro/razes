import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { localizeSummary } from "@/i18n/summary";
import { makeT, plural } from "@/i18n/translate";

describe("i18n", () => {
  it("every key has exactly one Hungarian translation", () => {
    expect(() => execFileSync(process.execPath, ["scripts/i18n-check.mjs"], { stdio: "pipe" })).not.toThrow();
  });

  it("localizes stored Romanian mutation summaries", () => {
    const hu = makeT("hu");
    expect(localizeSummary("Moștenire după Kovács István → 3 moștenitori", hu)).toBe("Öröklés Kovács István után → 3 örökös");
    expect(localizeSummary("Anulare: Transfer de la A către B", hu)).toBe("Visszavonás: Átruházás A részéről B javára");
    expect(localizeSummary("text liber", hu)).toBe("text liber");
    expect(localizeSummary("Corecție cotă Pop Ion", makeT("ro"))).toBe("Corecție cotă Pop Ion");
  });

  it("applies Romanian plural rules and keeps Hungarian singular", () => {
    expect(plural("ro", 1, "1 membru", "{n} membri", "{n} de membri")).toBe("1 membru");
    expect(plural("ro", 5, "1 membru", "{n} membri", "{n} de membri")).toBe("5 membri");
    expect(plural("ro", 25, "1 membru", "{n} membri", "{n} de membri")).toBe("25 de membri");
    expect(plural("hu", 25, "1 membru", "{n} membri", "{n} de membri")).toBe("25 tag");
  });
});

describe("Hungarian dates inside sentences", () => {
  it("drops the date's own dot before a sentence dot or a suffix", async () => {
    const { translate } = await import("@/i18n/translate");
    expect(translate("hu", "Procesul-verbal a fost încheiat la {date}.", { date: "2026. 03. 22." })).toBe("A jegyzőkönyv lezárásának napja: 2026. 03. 22.");
    expect(translate("ro", "Procesul-verbal a fost încheiat la {date}.", { date: "22.03.2026" })).toBe("Procesul-verbal a fost încheiat la 22.03.2026.");
  });
});
