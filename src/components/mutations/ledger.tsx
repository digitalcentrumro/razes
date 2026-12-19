"use client";
import { ArrowCounterClockwiseIcon, CaretRightIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Help } from "@/components/app/help";
import { Pagination, usePaged } from "@/components/app/pagination";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLocale, useT } from "@/i18n/client";
import { mutationKindLabel } from "@/i18n/ro";
import { localizeSummary } from "@/i18n/summary";
import { formatShare } from "@/lib/domain/shares";
import { fmtDate } from "@/lib/format";
import { toast } from "@/lib/toast";
import { showError } from "@/lib/toast-result";
import { cn } from "@/lib/utils";
import { reverseAction } from "@/server/actions/mutations";

type Entry = { mutationId: string; commonerId: string; delta: number; fullName: string; registryNo: number };
type Row = {
  id: string;
  kind: string;
  summary: string;
  docType: string | null;
  docNumber: string | null;
  docDate: string | null;
  docIssuer: string | null;
  notes: string | null;
  effectiveDate: string;
  createdAt: string;
  author: string;
  reversedById: string | null;
  reversesId: string | null;
  entries: Entry[];
};

const kindTone: Record<string, string> = {
  import: "bg-secondary text-secondary-foreground",
  initial: "bg-secondary text-secondary-foreground",
  inheritance: "bg-brand-soft text-brand",
  transfer: "bg-[oklch(0.95_0.03_240)] text-[oklch(0.45_0.1_250)]",
  correction: "bg-warning-soft text-[oklch(0.48_0.11_65)]",
  reversal: "bg-muted text-muted-foreground",
};

export function Ledger({ rows, unit, decimals, egalitarian = false }: { rows: Row[]; unit: string; decimals: number; egalitarian?: boolean }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Row | null>(null);
  const [pending, start] = useTransition();
  const [filter, setFilter] = useState("all");
  const filtered = rows.filter((r) => filter === "all" || r.kind === filter);
  const paged = usePaged(filtered, 25, filter);
  const shown = paged.slice;

  if (rows.length === 0)
    return (
      <div className="rounded-lg border border-dashed border-input px-10 py-14 text-center text-muted-foreground">
        {t("Nicio schimbare încă. Prima apare când încarci lista membrilor.")}
      </div>
    );

  return (
    <>
      <div className="mb-3 filters w-fit">
        {["all", "inheritance", "transfer", "correction", "import", "reversal"].map((k) => (
          <button key={k} type="button" onClick={() => setFilter(k)} aria-pressed={filter === k}>
            {k === "all" ? t("Toate") : t(mutationKindLabel[k])}
          </button>
        ))}
      </div>
      <ol id="mutatii-lista-mobil" className="scroll-mt-20 divide-y divide-border overflow-hidden rounded-lg border border-border bg-card desk:hidden">
        {shown.map((r) => {
          const isOpen = open === r.id;
          return (
            <li key={r.id} className={cn("px-3.5 py-3", r.reversedById && "text-muted-foreground")}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                <span className={cn("inline-flex min-h-6 items-center rounded-md px-2 font-medium", kindTone[r.kind])}>{t(mutationKindLabel[r.kind])}</span>
                <span className="tabular text-muted-foreground">{fmtDate(r.effectiveDate, locale)}</span>
                {r.reversedById && <span className="ml-auto text-muted-foreground">{t("anulată")}</span>}
              </div>
              <div className={cn("mt-1.5 font-medium wrap-anywhere", r.reversedById && "line-through decoration-muted-foreground/50")}>
                {localizeSummary(r.summary, t)}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground wrap-anywhere">
                {r.docType ?? t("fără act")}
                {r.docNumber ? ` ${t("nr.")} ${r.docNumber}` : ""}
                {r.docDate ? ` / ${fmtDate(r.docDate, locale)}` : ""} ·{" "}
                {r.author === "sistem" ? t("sistem") : r.author === "echipa" ? t("Echipa Răzeș") : r.author}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.id)}>
                  <CaretRightIcon className={cn("transition-transform", isOpen && "rotate-90")} /> {t("{n} rânduri", { n: r.entries.length })}
                </Button>
                {!r.reversedById && r.kind !== "reversal" && r.kind !== "import" && (
                  <Button variant="ghost" size="sm" onClick={() => setConfirm(r)}>
                    <ArrowCounterClockwiseIcon /> {t("Anulează")}
                  </Button>
                )}
              </div>
              {isOpen && (
                <div className="mt-3 rounded-md bg-sidebar px-3 py-2">
                  <ul className="divide-y divide-border">
                    {r.entries.slice(0, 60).map((e) => (
                      <li key={`${e.commonerId}-${e.delta}`} className="flex items-baseline gap-2 py-2 text-base">
                        <span className="w-7 shrink-0 text-right text-xs tabular text-muted-foreground">{e.registryNo}</span>
                        <Link href={`/app/membri/${e.commonerId}`} className="min-w-0 flex-1 wrap-anywhere text-brand">
                          {e.fullName}
                        </Link>
                        <span className={cn("shrink-0 text-right font-medium tabular", e.delta > 0 ? "text-brand" : "text-muted-foreground")}>
                          {egalitarian
                            ? e.delta > 0
                              ? t("intră pe tabel")
                              : t("iese de pe tabel")
                            : `${e.delta > 0 ? "+" : "−"}${formatShare(Math.abs(e.delta), decimals, locale)} ${unit}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {r.entries.length > 60 && <p className="py-2 text-xs text-muted-foreground">{t("… și încă {n} rânduri", { n: r.entries.length - 60 })}</p>}
                  {(r.docIssuer || r.notes) && (
                    <div className="space-y-1 border-t border-border pt-2 text-xs text-muted-foreground">
                      {r.docIssuer && <div>{t("Emitent: {name}", { name: r.docIssuer })}</div>}
                      {r.notes && <div>{t("Note: {text}", { text: r.notes })}</div>}
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <div id="mutatii-lista" className="@container scroll-mt-20 overflow-x-auto rounded-lg border border-border mobile:hidden">
        <table className="register min-w-[56rem]">
          <thead className="border-b border-border">
            <tr className="border-b border-border">
              <th className="w-8" />
              <th className="w-[7.8571rem] px-3 py-2 font-medium">{t("În vigoare")}</th>
              <th className="w-[8.5714rem] px-3 py-2 font-medium">{t("Tip")}</th>
              <th className="px-3 py-2 font-medium">{t("Ce s-a schimbat")}</th>
              <th className="w-[12rem] px-3 py-2 font-medium">{t("Act")}</th>
              <th className="w-[10rem] px-3 py-2 font-medium">{t("Înregistrată de")}</th>
              <th className="w-[7.8571rem]" />
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const isOpen = open === r.id;
              return (
                <FragmentRow key={r.id}>
                  <tr className={cn("h-11 border-b border-border", r.reversedById && "text-muted-foreground")}>
                    <td className="pl-2">
                      <button
                        type="button"
                        aria-label={t("Detalii")}
                        aria-expanded={isOpen}
                        onClick={() => setOpen(isOpen ? null : r.id)}
                        className="rounded p-2 text-brand hover:bg-accent"
                      >
                        <CaretRightIcon className={cn("size-3.5 transition-transform", isOpen && "rotate-90")} />
                      </button>
                    </td>
                    <td className="px-3 tabular">{fmtDate(r.effectiveDate, locale)}</td>
                    <td className="px-3">
                      <span className={cn("inline-flex min-h-7 items-center rounded-md px-2 text-xs font-medium", kindTone[r.kind])}>
                        {t(mutationKindLabel[r.kind])}
                      </span>
                    </td>
                    <td className="px-3">
                      <span className={cn("font-medium", r.reversedById && "line-through decoration-muted-foreground/50")}>
                        {localizeSummary(r.summary, t)}
                      </span>
                      <span className="ml-2 text-xs text-muted-foreground">{t("{n} rânduri", { n: r.entries.length })}</span>
                    </td>
                    <td className="wrap-anywhere px-3 text-muted-foreground">
                      {r.docType ?? "—"}
                      {r.docNumber ? ` ${t("nr.")} ${r.docNumber}` : ""}
                      {r.docDate ? ` / ${fmtDate(r.docDate, locale)}` : ""}
                    </td>
                    <td className="px-3 text-muted-foreground">
                      {r.author === "sistem" ? t("sistem") : r.author === "echipa" ? t("Echipa Răzeș") : r.author}
                      <div className="text-xs tabular">{fmtDate(r.createdAt, locale)}</div>
                    </td>
                    <td className="px-3 text-right">
                      {!r.reversedById && r.kind !== "reversal" && r.kind !== "import" && (
                        <Button variant="ghost" size="sm" onClick={() => setConfirm(r)}>
                          <ArrowCounterClockwiseIcon /> {t("Anulează")}
                        </Button>
                      )}
                      {r.reversedById && <span className="text-xs">{t("anulată")}</span>}
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="border-b border-border bg-sidebar">
                      <td />
                      <td colSpan={6} className="px-3 py-3">
                        <div>
                          <table className="w-full text-base">
                            <tbody>
                              {r.entries.slice(0, 60).map((e) => (
                                <tr key={`${e.commonerId}-${e.delta}`} className="h-7">
                                  <td className="w-12 text-right tabular text-muted-foreground">{e.registryNo}</td>
                                  <td className="px-3">
                                    <Link href={`/app/membri/${e.commonerId}`} className="hover:underline">
                                      {e.fullName}
                                    </Link>
                                  </td>
                                  <td className={cn("text-right font-medium tabular", e.delta > 0 ? "text-brand" : "text-muted-foreground")}>
                                    {egalitarian ? (
                                      e.delta > 0 ? (
                                        t("intră pe tabel")
                                      ) : (
                                        t("iese de pe tabel")
                                      )
                                    ) : (
                                      <>
                                        {e.delta > 0 ? "+" : "−"}
                                        {formatShare(Math.abs(e.delta), decimals, locale)} {unit}
                                      </>
                                    )}
                                  </td>
                                </tr>
                              ))}
                              {r.entries.length > 60 && (
                                <tr>
                                  <td />
                                  <td className="px-3 text-muted-foreground">{t("… și încă {n} rânduri", { n: r.entries.length - 60 })}</td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                          {/* Under the rows, on one line, so nothing has to line up with them. */}
                          <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 border-t border-border pt-2.5 text-base text-muted-foreground">
                            {r.docIssuer && <div>{t("Emitent: {name}", { name: r.docIssuer })}</div>}
                            {r.notes && <div>{t("Note: {text}", { text: r.notes })}</div>}
                            <div hidden={egalitarian}>
                              {t("Sold net: {value} {unit}", {
                                value: formatShare(
                                  r.entries.reduce((a, e) => a + e.delta, 0),
                                  decimals,
                                  locale,
                                ),
                                unit,
                              })}
                              {r.kind === "inheritance" || r.kind === "transfer" ? ` ${t("(totalul obștii neschimbat)")}` : ""}
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </FragmentRow>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pagination page={paged.page} pageSize={25} total={filtered.length} onPage={paged.setPage} scrollTo="#mutatii-lista, #mutatii-lista-mobil" />
      <Dialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <DialogContent className="sm:max-w-[34.2857rem]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {t("Anulezi schimbarea?")} <Help topic="contra" />
            </DialogTitle>
            <DialogDescription>
              {t(
                "„{what}” rămâne în registru, iar Răzeș adaugă o contra-înregistrare care readuce cotele la starea dinainte. Anularea în sine nu se mai poate anula.",
                { what: confirm ? localizeSummary(confirm.summary, t) : "" },
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              {t("Renunță")}
            </Button>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  if (!confirm) return;
                  const r = await reverseAction(confirm.id);
                  setConfirm(null);
                  if (!r.ok) return void showError(r.error);
                  toast.success(t("Schimbarea a fost anulată printr-o contra-înregistrare."));
                  router.refresh();
                })
              }
            >
              {t("Anulează schimbarea")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function FragmentRow({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
