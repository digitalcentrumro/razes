"use client";
import { CheckIcon, DeviceMobileIcon, MicrosoftExcelLogoIcon, PrinterIcon, SealCheckIcon, TrashIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { ConfirmAction } from "@/components/app/confirm-action";
import { ListSearch } from "@/components/app/list-search";
import { Pagination, usePaged } from "@/components/app/pagination";
import { Tape } from "@/components/tape";
import { Button } from "@/components/ui/button";
import { useLocale, useT } from "@/i18n/client";
import { rich } from "@/i18n/rich";
import { formatShare } from "@/lib/domain/shares";
import { fmtDate, fmtFixed } from "@/lib/format";
import { matches } from "@/lib/search";
import { toast } from "@/lib/toast";
import { showError } from "@/lib/toast-result";
import { cn } from "@/lib/utils";
import { deleteDistributionAction, finalizeDistributionAction, toggleDeliveredAction } from "@/server/actions/distributions";

type D = {
  id: string;
  title: string;
  kind: "wood" | "money";
  unit: string;
  totalAmount: number;
  basis: string;
  capPerMember: number | null;
  taxPct: number;
  status: string;
  decidedBy: string | null;
  createdAt: string;
};
type Row = {
  id: string;
  commonerId: string;
  fullName: string;
  registryNo: number;
  locality: string | null;
  shares: number;
  amount: number;
  tax: number;
  net: number;
  deliveredAt: string | null;
};

const PAGE_SIZE = 50;

export function DistributionSheet({
  d,
  rows: rows0,
  shareUnit,
  decimals,
  egalitarian = false,
  readOnly = false,
}: {
  d: D;
  rows: Row[];
  shareUnit: string;
  decimals: number;
  egalitarian?: boolean;
  /** A read-only colleague (and the public demo): sees and prints everything, ticks and changes nothing. */
  readOnly?: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const [rows, setRows] = useState(rows0);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "todo" | "done">("all");
  const [pending, start] = useTransition();
  const money = d.kind === "money";
  const digits = money ? 2 : 1;
  const allocated = rows.reduce((a, r) => a + r.amount, 0);
  const delivered = rows.filter((r) => r.deliveredAt).length;
  const unit = d.unit === "lei" ? t("lei") : d.unit;

  const shown = useMemo(() => {
    return rows.filter(
      (r) => (filter === "all" || (filter === "todo" ? !r.deliveredAt : !!r.deliveredAt)) && matches([r.registryNo, r.fullName, r.locality], q),
    );
  }, [rows, q, filter]);
  const sheetPage = usePaged(shown, PAGE_SIZE, `${q}|${filter}`);

  async function toggle(r: Row) {
    if (readOnly) return;
    const next = !r.deliveredAt;
    setRows((rs) => rs.map((x) => (x.id === r.id ? { ...x, deliveredAt: next ? new Date().toISOString() : null } : x)));
    const res = await toggleDeliveredAction(r.id, next);
    if (!res.ok) {
      setRows((rs) => rs.map((x) => (x.id === r.id ? r : x)));
      showError(res.error);
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4 mobile:mb-5">
        <div>
          <div className="flex flex-wrap items-center gap-3 mobile:gap-2">
            <h1 className="text-page font-semibold mobile:text-[1.625rem] mobile:leading-tight">{d.title}</h1>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs font-medium",
                d.status === "final" ? "bg-brand-soft text-brand" : "bg-warning-soft text-[oklch(0.48_0.11_65)]",
              )}
            >
              {d.status === "final" ? t("Aprobată") : t("Propunere")}
            </span>
          </div>
          <p className="mt-1 text-muted-foreground mobile:text-xs">
            {fmtFixed(d.totalAmount, 2, locale)} {unit} ·{" "}
            {d.basis === "shares" ? t("proporțional cu cotele") : egalitarian ? t("în părți egale, pentru fiecare membru de pe tabel") : t("în părți egale")}
            {d.capPerMember ? ` · ${t("plafon {value} {unit}/membru", { value: fmtFixed(d.capPerMember, digits, locale), unit })}` : ""}
            {money && d.taxPct ? ` · ${t("impozit {pct} %", { pct: fmtFixed(d.taxPct, 0, locale) })}` : ""}
            {d.decidedBy ? ` · ${d.decidedBy}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 mobile:w-full">
          {d.status === "final" && !readOnly && (
            <Button className="mobile:order-first mobile:min-h-12 mobile:w-full" variant="outline" render={<Link href={`/app/impartiri/${d.id}/predare`} />}>
              <DeviceMobileIcon /> {money ? t("Plată pe telefon") : t("Predare pe telefon")}
            </Button>
          )}
          <Button variant="outline" render={<Link href={`/print/impartire/${d.id}`} target="_blank" />}>
            <PrinterIcon /> {t("Tabel de semnături")}
          </Button>
          <Button variant="outline" className="mobile:hidden" render={<a href={`/api/export/xlsx?ce=impartire&id=${d.id}`} download />}>
            <MicrosoftExcelLogoIcon /> {t("Export Excel")}
          </Button>
          {!readOnly && (
            <>
              <Button
                variant="outline"
                size="icon"
                aria-label={t("Șterge împărțirea")}
                disabled={pending}
                className="ml-2 text-destructive mobile:ml-0"
                onClick={() => setDeleting(true)}
              >
                <TrashIcon />
              </Button>
              <ConfirmAction
                open={deleting}
                onOpenChange={setDeleting}
                subject={d.title}
                action={t("Șterge împărțirea")}
                onConfirm={() =>
                  start(async () => {
                    const r = await deleteDistributionAction(d.id);
                    if (!r.ok) return void showError(r.error);
                    router.push("/app/impartiri");
                    toast(t("„{title}” a fost ștearsă.", { title: d.title }), {
                      duration: 8000,
                      action: {
                        label: t("Anulează"),
                        onClick: async () => {
                          await deleteDistributionAction(d.id, true);
                          router.push(`/app/impartiri/${d.id}`);
                        },
                      },
                    });
                  })
                }
              />
              <Button
                disabled={pending}
                variant={d.status === "final" ? "outline" : "default"}
                className="mobile:w-full"
                onClick={() =>
                  start(async () => {
                    const r = await finalizeDistributionAction(d.id, d.status === "final");
                    if (!r.ok) return void showError(r.error);
                    toast.success(d.status === "final" ? t("Împărțirea a revenit la propunere.") : t("Împărțirea este aprobată. Poți bifa predările."));
                    router.refresh();
                  })
                }
              >
                <SealCheckIcon /> {d.status === "final" ? t("Înapoi la propunere") : t("Marchează aprobată")}
              </Button>
            </>
          )}
        </div>
      </div>

      <section className="mb-8 grid items-center gap-5 rounded-lg bg-sidebar px-5 py-5 @min-[64rem]:grid-cols-[minmax(0,1fr)_auto] mobile:mb-6 mobile:gap-4 mobile:px-4 mobile:py-4">
        <div>
          <div className="mb-2 flex justify-between text-base text-muted-foreground mobile:gap-3">
            <span>
              {money
                ? t("{done} din {total} plătiți", { done: delivered, total: rows.length })
                : t("{done} din {total} au primit lemnele", { done: delivered, total: rows.length })}
            </span>
            <span className="tabular">{rows.length ? ((delivered / rows.length) * 100).toFixed(0) : 0} %</span>
          </div>
          <Tape value={rows.length ? (delivered / rows.length) * 100 : 0} size="lg" label={money ? t("Plăți") : t("Predări")} />
        </div>
        {/* On phones the big total gets its own row: "183 999,99 lej" is wider than a third of the screen. */}
        <dl className="grid grid-cols-3 gap-4 text-right mobile:grid-cols-2 mobile:gap-3 mobile:text-left mobile:[&_dd]:[overflow-wrap:normal]">
          <div className="mobile:col-span-2">
            <dt className="text-xs text-muted-foreground">{t("Împărțit")}</dt>
            <dd className="font-heading text-[1.7143rem] leading-tight font-semibold tabular mobile:text-[1.25rem]">
              {fmtFixed(allocated, digits, locale)} <span className="text-[1.0714rem] font-medium text-muted-foreground">{unit}</span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{t("Neîmpărțit")}</dt>
            <dd className="text-[1.0714rem] font-medium tabular">
              {fmtFixed(Math.max(0, d.totalAmount - allocated), 2, locale)} {unit}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{money ? t("Impozit reținut") : t("Beneficiari")}</dt>
            <dd className="text-[1.0714rem] font-medium tabular">
              {money
                ? `${fmtFixed(
                    rows.reduce((a, r) => a + r.tax, 0),
                    2,
                    locale,
                  )} ${t("lei")}`
                : rows.length}
            </dd>
          </div>
        </dl>
      </section>

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <ListSearch value={q} onChange={(e) => setQ(e.target.value)} label={t("Caută beneficiarul")} />
        <div className="filters">
          {(["all", "todo", "done"] as const).map((f) => (
            <button key={f} type="button" onClick={() => setFilter(f)} aria-pressed={filter === f}>
              {f === "all" ? t("Toți") : f === "todo" ? (money ? t("Neplătite") : t("Nepredate")) : money ? t("Plătite") : t("Predate")}
            </button>
          ))}
        </div>
        {d.status !== "final" && <span className="text-base text-muted-foreground mobile:text-xs">{t("Bifezi predările după ce împărțirea e aprobată.")}</span>}
      </div>

      <ul id="tabel-impartire-mobil" className="scroll-mt-20 divide-y divide-border overflow-hidden rounded-lg border border-border bg-card desk:hidden">
        {sheetPage.slice.map((r) => (
          <li key={r.id} className="flex items-center gap-3 px-3.5 py-3">
            <span className="w-7 shrink-0 self-start pt-0.5 text-right text-xs tabular text-muted-foreground">{r.registryNo}</span>
            <span className="min-w-0 flex-1">
              <Link href={`/app/membri/${r.commonerId}`} className="block py-1 font-medium wrap-anywhere">
                {r.fullName}
              </Link>
              <span className="block text-xs text-muted-foreground tabular">
                {money ? `${fmtFixed(r.net, 2, locale)} ${t("lei")} ${t("net")}` : `${fmtFixed(r.amount, digits, locale)} ${unit}`}
                {r.locality ? ` · ${r.locality}` : ""}
              </span>
            </span>
            <button
              type="button"
              aria-pressed={!!r.deliveredAt}
              disabled={d.status !== "final" || readOnly}
              onClick={() => toggle(r)}
              className={cn(
                // At most ~half the row: "átadva: 2026. 10. 23." wraps after the colon instead of squeezing the name.
                "flex min-h-11 max-w-[9.5rem] shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-left text-[0.9375rem] leading-tight font-medium disabled:opacity-50",
                r.deliveredAt ? "border-brand bg-brand text-brand-foreground" : "border-input bg-background text-foreground",
              )}
            >
              {r.deliveredAt ? (
                <CheckIcon className="size-4 shrink-0" weight="bold" />
              ) : (
                <span aria-hidden className="size-4 shrink-0 rounded-[0.25rem] border-2 border-input" />
              )}
              <span className="min-w-0">
                {r.deliveredAt
                  ? money
                    ? rich(t("plătit {date}"), { date: <span className="whitespace-nowrap">{fmtDate(r.deliveredAt, locale)}</span> })
                    : rich(t("predat {date}"), { date: <span className="whitespace-nowrap">{fmtDate(r.deliveredAt, locale)}</span> })
                  : money
                    ? t("neplătit")
                    : t("nepredat")}
              </span>
            </button>
          </li>
        ))}
        {sheetPage.slice.length === 0 && <li className="px-4 py-10 text-center text-muted-foreground">—</li>}
      </ul>
      <div id="tabel-impartire" className="scroll-mt-20 overflow-x-auto rounded-lg border border-border mobile:hidden">
        <table className="register">
          <thead className="border-b border-border">
            <tr className="border-b border-border">
              <th className="w-16 px-3 py-2 text-right font-medium">{t("Nr.")}</th>
              <th className="px-3 py-2 font-medium">{t("Beneficiar")}</th>
              {!egalitarian && <th className="w-[9.2857rem] px-3 py-2 text-right font-medium">{t("Cotă ({unit})", { unit: shareUnit })}</th>}
              <th className="w-[9.2857rem] px-3 py-2 text-right font-medium">{money ? t("Brut (lei)") : t("Cantitate (m³)")}</th>
              {money && <th className="w-[7.8571rem] px-3 py-2 text-right font-medium">{t("Impozit")}</th>}
              {money && <th className="w-[8.5714rem] px-3 py-2 text-right font-medium">{t("Net (lei)")}</th>}
              <th className="w-[14.2857rem] px-3 py-2 font-medium">{money ? t("Plată") : t("Predare")}</th>
            </tr>
          </thead>
          <tbody>
            {sheetPage.slice.map((r) => (
              <tr key={r.id} className="h-10 border-b border-border last:border-0">
                <td className="px-3 text-right tabular text-muted-foreground">{r.registryNo}</td>
                <td className="px-3">
                  <Link href={`/app/membri/${r.commonerId}`} className="font-medium hover:underline">
                    {r.fullName}
                  </Link>
                  {r.locality && <span className="ml-2 text-xs text-muted-foreground">{r.locality}</span>}
                </td>
                {!egalitarian && <td className="px-3 text-right tabular text-muted-foreground">{formatShare(r.shares, decimals, locale)}</td>}
                <td className="px-3 text-right font-medium tabular">{fmtFixed(r.amount, digits, locale)}</td>
                {money && <td className="px-3 text-right tabular text-muted-foreground">{fmtFixed(r.tax, 2, locale)}</td>}
                {money && <td className="px-3 text-right font-medium tabular">{fmtFixed(r.net, 2, locale)}</td>}
                <td className="px-3">
                  <label className={cn("flex w-fit items-center gap-2", d.status !== "final" && "opacity-50")}>
                    <input
                      type="checkbox"
                      className="size-4 accent-[var(--brand)]"
                      checked={!!r.deliveredAt}
                      disabled={d.status !== "final" || readOnly}
                      onChange={() => toggle(r)}
                    />
                    <span className={cn("text-base", r.deliveredAt ? "text-foreground" : "text-muted-foreground")}>
                      {r.deliveredAt
                        ? money
                          ? t("plătit {date}", { date: fmtDate(r.deliveredAt, locale) })
                          : t("predat {date}", { date: fmtDate(r.deliveredAt, locale) })
                        : money
                          ? t("neplătit")
                          : t("nepredat")}
                    </span>
                  </label>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination
        page={sheetPage.page}
        pageSize={PAGE_SIZE}
        total={shown.length}
        onPage={sheetPage.setPage}
        scrollTo="#tabel-impartire, #tabel-impartire-mobil"
      />
    </div>
  );
}
