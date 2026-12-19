"use client";
import { ArrowDownIcon, ArrowUpIcon, DownloadSimpleIcon, MicrosoftExcelLogoIcon, PrinterIcon, TrashIcon, XIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ListSearch } from "@/components/app/list-search";
import { Pagination, usePaged } from "@/components/app/pagination";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { useLocale, useT } from "@/i18n/client";
import { statusLabel } from "@/i18n/ro";
import { ageOn } from "@/lib/domain/egalitarian";
import { formatPct, formatShare, percentOf } from "@/lib/domain/shares";
import { fmtDate } from "@/lib/format";
import { matches } from "@/lib/search";
import { cn } from "@/lib/utils";
import { DuplicatesButton, RemoveMembersDialog } from "./members-bulk";

type Row = {
  id: string;
  registryNo: number;
  fullName: string;
  locality: string | null;
  status: string;
  units: number;
  phone: string | null;
  birthDate?: string | null;
};
type SortKey = "registryNo" | "fullName" | "units" | "birthDate";
const SHARE_FILTERS = ["all", "active", "succession", "suspended", "deceased"];
const EGAL_FILTERS = ["all", "active", "minor", "suspended", "deceased", "exited"];
const PAGE = 25;

export function MembersTable({
  rows,
  unit,
  decimals,
  initialStatus,
  egalitarian = false,
  canEdit = false,
}: {
  rows: Row[];
  unit: string;
  decimals: number;
  initialStatus: string;
  /** Egalitarian commons: one equal right per member, birth dates instead of shares. */
  egalitarian?: boolean;
  /** Administrators can select members and take them out of the register, and check for duplicates. */
  canEdit?: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState(initialStatus);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "registryNo", dir: 1 });
  const [cursor, setCursor] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [removing, setRemoving] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const total = useMemo(() => rows.reduce((a, r) => a + r.units, 0), [rows]);
  const maxUnits = useMemo(() => Math.max(1, ...rows.map((r) => r.units)), [rows]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows.length };
    for (const r of rows) c[r.status] = (c[r.status] ?? 0) + 1;
    return c;
  }, [rows]);

  const filtered = useMemo(() => {
    const out = rows.filter((r) => {
      if (status !== "all" && r.status !== status) return false;
      return matches([r.registryNo, r.fullName, r.locality], q);
    });
    out.sort((a, b) => {
      const va = a[sort.key] ?? "";
      const vb = b[sort.key] ?? "";
      return (typeof va === "string" ? va.localeCompare(vb as string, "ro") : (va as number) - (vb as number)) * sort.dir;
    });
    return out;
  }, [rows, q, status, sort]);

  // Reset keyboard cursor whenever the visible list changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: filtered is the trigger, not a dependency of the body
  useEffect(() => setCursor(0), [filtered]);
  const paged = usePaged(filtered, PAGE, filtered);
  const shown = paged.slice;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new page starts at its first row
  useEffect(() => setCursor(0), [paged.page]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName);
      if (e.key === "/" && !typing) {
        e.preventDefault();
        search.current?.focus();
        return;
      }
      if (document.querySelector("[role=dialog]")) return;
      if (e.key === "ArrowDown" || (e.key === "j" && !typing)) {
        e.preventDefault();
        setCursor((c) => Math.min(c + 1, shown.length - 1));
      } else if (e.key === "ArrowUp" || (e.key === "k" && !typing)) {
        e.preventDefault();
        setCursor((c) => Math.max(c - 1, 0));
      } else if (e.key === "ArrowRight" && !typing && paged.page < paged.pages) {
        paged.setPage(paged.page + 1);
      } else if (e.key === "ArrowLeft" && !typing && paged.page > 1) {
        paged.setPage(paged.page - 1);
      } else if (e.key === "Enter" && shown[cursor] && (!typing || t === search.current)) {
        router.push(`/app/membri/${shown[cursor].id}`);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shown, cursor, paged, router]);

  useEffect(() => {
    document.querySelector(`[data-row="${cursor}"]`)?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  // Rows that leave the list (after a removal or a refresh) leave the selection too.
  useEffect(() => {
    const ids = new Set(rows.map((r) => r.id));
    setSelected((s) => (Array.from(s).every((id) => ids.has(id)) ? s : new Set(Array.from(s).filter((id) => ids.has(id)))));
  }, [rows]);
  const allFiltered = filtered.length > 0 && filtered.every((r) => selected.has(r.id));
  const somePage = shown.some((r) => selected.has(r.id));
  const toggleOne = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const toggleAll = () => setSelected(allFiltered ? new Set() : new Set(filtered.map((r) => r.id)));
  const selectedRows = useMemo(() => rows.filter((r) => selected.has(r.id)), [rows, selected]);

  const toggleSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: (s.dir * -1) as 1 | -1 } : { key, dir: key === "units" ? -1 : 1 }));

  function exportCsv() {
    // Quote every cell and neutralise spreadsheet formulas (=, +, -, @) to prevent CSV injection.
    const cell = (v: string | number) => {
      let s = String(v);
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const row = (cells: (string | number)[]) => cells.map(cell).join(";");
    const lines = egalitarian
      ? [
          row([t("Nr."), t("Nume"), t("Localitate"), t("Data nașterii"), t("Pe tabel"), t("Stare")]),
          ...filtered.map((r) =>
            row([
              r.registryNo,
              r.fullName,
              r.locality ?? "",
              r.birthDate ? fmtDate(r.birthDate, locale) : "",
              r.units > 0 ? t("da") : t("nu"),
              t(statusLabel[r.status]),
            ]),
          ),
        ]
      : [
          row([t("Nr."), t("Nume"), t("Localitate"), t("Cotă ({unit})", { unit }), t("Procent"), t("Stare")]),
          ...filtered.map((r) =>
            row([
              r.registryNo,
              r.fullName,
              r.locality ?? "",
              // No thousands separator (Excel would read "1.234,5" or a non-breaking space as text): decimal comma only.
              formatShare(r.units, decimals, locale).replace(/[.\s\u00a0\u202f]/g, ""),
              percentOf(r.units, total).toFixed(4).replace(".", ","),
              t(statusLabel[r.status]),
            ]),
          ),
        ];

    const blob = new Blob([`\ufeff${lines.join("\n")}`], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${t("registru-membri")}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  }

  const filteredUnits = filtered.reduce((a, r) => a + r.units, 0);
  // Excel and print take the same filter as the list on screen (the CSV is built from `filtered` directly).
  const filterQuery = [status !== "all" ? `stare=${encodeURIComponent(status)}` : "", q.trim() ? `q=${encodeURIComponent(q.trim())}` : ""]
    .filter(Boolean)
    .join("&");
  const today = new Date().toISOString().slice(0, 10);
  const onTable = filtered.filter((r) => r.units > 0).length;
  const minors = filtered.filter((r) => r.status === "minor").length;
  const cols = canEdit ? 7 : 6;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <ListSearch shortcut="/" ref={search} value={q} onChange={(e) => setQ(e.target.value)} label={t("Caută după nume, nr. sau localitate")} />
        <div className="filters order-last w-full" role="group" aria-label={t("Filtru stare")}>
          {(egalitarian ? EGAL_FILTERS : SHARE_FILTERS).map((s) => (
            <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)}>
              {s === "all" ? t("Toți") : t(statusLabel[s])}
              <span className="ml-1.5 tabular text-xs text-muted-foreground">{counts[s] ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-3 text-base text-muted-foreground mobile:ml-0">
          {egalitarian ? (
            <span className="tabular">{t("{n} pe tabel · {m} minori", { n: onTable, m: minors })}</span>
          ) : (
            <span className="tabular">
              {t("{n} membri", { n: filtered.length.toLocaleString(locale === "hu" ? "hu-HU" : "ro-RO") })} · {formatShare(filteredUnits, decimals, locale)}{" "}
              {unit}
            </span>
          )}
          {canEdit && <DuplicatesButton unit={unit} decimals={decimals} egalitarian={egalitarian} />}
          <Button variant="outline" size="sm" onClick={exportCsv} className="mobile:hidden">
            <DownloadSimpleIcon /> {t("Export CSV")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            render={<a href={`/api/export/xlsx?ce=membri${filterQuery ? `&${filterQuery}` : ""}`} download />}
            className="mobile:hidden"
          >
            <MicrosoftExcelLogoIcon /> {t("Export Excel")}
          </Button>
          {status !== "all" && (
            <Button variant="outline" size="sm" render={<a href={`/print/membri?stare=${encodeURIComponent(status)}`} />} className="mobile:hidden">
              <PrinterIcon /> {t("Tipărește doar „{status}”", { status: t(statusLabel[status] ?? status) })}
            </Button>
          )}
        </div>
      </div>
      <MobileList
        rows={shown}
        total={total}
        unit={unit}
        decimals={decimals}
        egalitarian={egalitarian}
        empty={
          <button
            type="button"
            className="font-medium text-foreground underline underline-offset-2"
            onClick={() => {
              setQ("");
              setStatus("all");
            }}
          >
            {t("Șterge filtrele")}
          </button>
        }
      />
      {canEdit && selected.size > 0 && (
        <div className="sticky top-[4.5rem] z-10 mb-3 flex flex-wrap items-center justify-end gap-3 rounded-lg border border-border bg-card px-3 py-2 shadow-sm mobile:hidden">
          <span className="mr-auto text-base font-medium">{t("{n} membri selectați", { n: selected.size })}</span>
          {!allFiltered && filtered.length > selected.size && (
            <button type="button" className="text-base underline underline-offset-2" onClick={() => setSelected(new Set(filtered.map((r) => r.id)))}>
              {t("Selectează toți cei {n} din listă", { n: filtered.length })}
            </button>
          )}
          <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
            <XIcon /> {t("Deselectează")}
          </Button>
          <Button variant="destructive" size="sm" onClick={() => setRemoving(true)}>
            <TrashIcon /> {t("Scoate din registru")}
          </Button>
        </div>
      )}
      {canEdit && (
        <RemoveMembersDialog
          open={removing}
          onOpenChange={setRemoving}
          members={selectedRows}
          unit={unit}
          decimals={decimals}
          egalitarian={egalitarian}
          onDone={() => setSelected(new Set())}
        />
      )}
      <div id="membri-lista" className="scroll-mt-20 overflow-x-auto rounded-lg border border-border mobile:hidden">
        <table className="register">
          <thead className="border-b border-border">
            <tr className="border-b border-border">
              {canEdit && (
                <th className="w-10 px-3 py-2">
                  <input
                    type="checkbox"
                    aria-label={allFiltered ? t("Deselectează toți") : t("Selectează toți cei {n} din listă", { n: filtered.length })}
                    className="size-4 align-middle accent-[var(--brand)]"
                    checked={allFiltered}
                    ref={(el) => {
                      if (el) el.indeterminate = !allFiltered && (somePage || selected.size > 0);
                    }}
                    onChange={toggleAll}
                  />
                </th>
              )}
              <Th onClick={() => toggleSort("registryNo")} active={sort.key === "registryNo"} dir={sort.dir} className="w-[5.1429rem] text-right">
                {t("Nr.")}
              </Th>
              <Th onClick={() => toggleSort("fullName")} active={sort.key === "fullName"} dir={sort.dir}>
                {t("Nume")}
              </Th>
              <th className="px-3 py-2 font-medium">{t("Localitate")}</th>
              {egalitarian ? (
                <>
                  <Th onClick={() => toggleSort("birthDate")} active={sort.key === "birthDate"} dir={sort.dir} className="w-[11.4286rem] text-right">
                    {t("Data nașterii")}
                  </Th>
                  <th className="w-[12rem] px-3 py-2 font-medium">{t("Vârsta")}</th>
                </>
              ) : (
                <>
                  <Th onClick={() => toggleSort("units")} active={sort.key === "units"} dir={sort.dir} className="w-[10rem] text-right">
                    {t("Cotă ({unit})", { unit })}
                  </Th>
                  <th className="w-[12rem] px-3 py-2 font-medium">{t("Din totalul obștii")}</th>
                </>
              )}
              <th className="w-[9rem] px-3 py-2 font-medium">{t("Stare")}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => {
              const pct = percentOf(r.units, total);
              return (
                <tr
                  key={r.id}
                  data-row={i}
                  onClick={() => router.push(`/app/membri/${r.id}`)}
                  onMouseEnter={() => setCursor(i)}
                  className={cn(
                    "min-h-12 cursor-pointer border-b border-border last:border-0",
                    i === cursor && "bg-brand-soft",
                    selected.has(r.id) && "bg-brand-soft/60",
                  )}
                >
                  {canEdit && (
                    // biome-ignore lint/a11y/useKeyWithClickEvents: the cell only stops the row's navigation; the checkbox inside is keyboard-reachable
                    <td className="px-3" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={t("Selectează {name}", { name: r.fullName })}
                        className="size-4 align-middle accent-[var(--brand)]"
                        checked={selected.has(r.id)}
                        onChange={() => toggleOne(r.id)}
                      />
                    </td>
                  )}
                  <td className="px-3 text-right tabular text-muted-foreground">{r.registryNo}</td>
                  <td className="px-3 font-medium">
                    <Link
                      href={`/app/membri/${r.id}`}
                      className="font-semibold text-brand outline-none hover:underline focus-visible:underline"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {r.fullName}
                    </Link>
                  </td>
                  <td className="px-3 text-muted-foreground">{r.locality ?? "—"}</td>
                  {egalitarian ? (
                    <>
                      <td className="px-3 text-right tabular">
                        {r.birthDate ? fmtDate(r.birthDate, locale) : <span className="text-muted-foreground">—</span>}
                      </td>
                      <td className="px-3 tabular text-muted-foreground">
                        {r.birthDate && r.status !== "deceased" ? t("{n} ani", { n: ageOn(r.birthDate, today) }) : ""}
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="px-3 text-right font-medium tabular">
                        {r.units > 0 ? formatShare(r.units, decimals, locale) : <span className="text-muted-foreground">0</span>}
                      </td>
                      <td className="px-3">
                        <div className="flex items-center gap-2.5">
                          <div className="h-1.5 w-[clamp(2rem,7cqw,7rem)] overflow-hidden rounded-full bg-muted">
                            <div className="h-full rounded-full bg-brand/70" style={{ width: `${(r.units / maxUnits) * 100}%` }} />
                          </div>
                          <span className="tabular text-xs text-muted-foreground">{formatPct(pct, 3, locale)}</span>
                        </div>
                      </td>
                    </>
                  )}
                  <td className="px-3">
                    <StatusBadge status={r.status} />
                  </td>
                </tr>
              );
            })}
            {shown.length === 0 && (
              <tr>
                <td colSpan={cols} className="px-3 py-14 text-center text-muted-foreground">
                  {t("Niciun membru nu corespunde filtrului.")}{" "}
                  <button
                    type="button"
                    className="font-medium text-foreground underline underline-offset-2"
                    onClick={() => {
                      setQ("");
                      setStatus("all");
                    }}
                  >
                    {t("Șterge filtrele")}
                  </button>
                </td>
              </tr>
            )}
          </tbody>
          {shown.length > 0 && (
            <tfoot>
              {egalitarian ? (
                <tr className="h-10 border-t border-border bg-secondary/60 text-base">
                  {canEdit && <td />}
                  <td />
                  <td className="px-3 font-medium">{t("Total pe tabel")}</td>
                  <td />
                  <td className="px-3 text-right font-semibold tabular">{rows.filter((r) => r.units > 0).length}</td>
                  <td className="px-3 text-xs text-muted-foreground">{t("fiecare cu un drept egal")}</td>
                  <td />
                </tr>
              ) : (
                <tr className="h-10 border-t border-border bg-secondary/60 text-base">
                  {canEdit && <td />}
                  <td />
                  <td className="px-3 font-medium">{t("Total obște")}</td>
                  <td />
                  <td className="px-3 text-right font-semibold tabular">{formatShare(total, decimals, locale)}</td>
                  <td className="px-3 text-xs text-muted-foreground">
                    100 % = {formatShare(total, decimals, locale)} {unit}
                  </td>
                  <td />
                </tr>
              )}
            </tfoot>
          )}
        </table>
      </div>
      <Pagination page={paged.page} pageSize={PAGE} total={filtered.length} onPage={paged.setPage} scrollTo="#membri-lista, #membri-lista-mobil" />
    </div>
  );
}

/** Phones: one tappable row per member (number, name, village, share or age, status), no horizontal scrolling. */
function MobileList({
  rows,
  total,
  unit,
  decimals,
  egalitarian,
  empty,
}: {
  rows: Row[];
  total: number;
  unit: string;
  decimals: number;
  egalitarian: boolean;
  empty: React.ReactNode;
}) {
  const t = useT();
  const locale = useLocale();
  const today = new Date().toISOString().slice(0, 10);
  return (
    <ul id="membri-lista-mobil" className="scroll-mt-20 divide-y divide-border overflow-hidden rounded-lg border border-border bg-card desk:hidden">
      {rows.map((r) => (
        <li key={r.id}>
          <Link href={`/app/membri/${r.id}`} className="flex min-h-16 items-center gap-3 px-3.5 py-3 active:bg-brand-soft/60">
            <span className="w-8 shrink-0 text-right tabular text-xs text-muted-foreground">{r.registryNo}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-brand wrap-anywhere">{r.fullName}</span>
              <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                {r.locality && <span>{r.locality}</span>}
                {/* Long status labels ("Hagyatéki eljárás folyamatban") wrap instead of running under the share column. */}
                {r.status !== "active" && <StatusBadge status={r.status} className="max-w-full py-1 whitespace-normal" />}
              </span>
            </span>
            <span className="shrink-0 text-right tabular">
              {egalitarian ? (
                <span className="block text-base">{r.birthDate && r.status !== "deceased" ? t("{n} ani", { n: ageOn(r.birthDate, today) }) : "—"}</span>
              ) : (
                <>
                  <span className="block font-semibold">
                    {formatShare(r.units, decimals, locale)} <span className="font-normal text-muted-foreground">{unit}</span>
                  </span>
                  <span className="block text-xs text-muted-foreground">{formatPct(percentOf(r.units, total), 3, locale)}</span>
                </>
              )}
            </span>
          </Link>
        </li>
      ))}
      {rows.length === 0 && (
        <li className="px-4 py-10 text-center text-muted-foreground">
          {t("Niciun membru nu corespunde filtrului.")} {empty}
        </li>
      )}
    </ul>
  );
}

function Th({
  children,
  onClick,
  active,
  dir,
  className,
}: {
  children: React.ReactNode;
  onClick: () => void;
  active: boolean;
  dir: 1 | -1;
  className?: string;
}) {
  return (
    <th className={cn("px-3 py-2 font-medium", className)} aria-sort={active ? (dir === 1 ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={onClick} className={cn("inline-flex items-center gap-1 hover:text-foreground", active && "text-foreground")}>
        {children}
        {active && (dir === 1 ? <ArrowUpIcon className="size-3" /> : <ArrowDownIcon className="size-3" />)}
      </button>
    </th>
  );
}
